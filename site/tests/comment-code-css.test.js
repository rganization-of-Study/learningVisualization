"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { readLinkedStyles } = require("./helpers/site-styles");

// Возвращает тело правила по точному селектору в начале строки. Селектор
// должен быть записан в подключённых стилях одной строкой, как остальные правила.
function cssRule(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp("(?:^|\\n)\\s*" + escaped + "\\s*\\{([^}]*)\\}").exec(css);
  return match ? match[1] : null;
}

test("CSS комментария: код-блок растёт по содержимому, строки переносятся", () => {
  const css = readLinkedStyles();
  const block = cssRule(css, ".comment-code-block > pre");
  assert.ok(block, "нет правила .comment-code-block > pre");
  // Глобальные pre { max-height: 560px; overflow: auto } и
  // .comment-md pre { overflow-x: auto } перекрыты: ни высоты, ни скролла.
  assert.match(block, /(?:^|[\s;])max-height:\s*none\s*;/);
  assert.match(block, /(?:^|[\s;])overflow:\s*visible\s*;/);
  assert.equal((block.match(/max-height:/g) || []).length, 1);
  assert.equal((block.match(/overflow(?:-[xy])?:/g) || []).length, 1);
  // Верхний отступ под кнопку копирования сохранён.
  assert.match(block, /padding-top:\s*2rem\s*;/);

  const code = cssRule(css, ".comment-code-block > pre code");
  assert.ok(code, "нет правила .comment-code-block > pre code");
  assert.match(code, /white-space:\s*pre-wrap\s*;/);
  assert.match(code, /overflow-wrap:\s*anywhere\s*;/);

  // Селекторы с равной специфичностью обязаны идти после общих правил,
  // иначе каскад вернёт старую прокрутку.
  assert.ok(css.indexOf("\n.comment-code-block > pre {") > css.indexOf("\npre {"));
  assert.ok(css.indexOf("\n.comment-code-block > pre {") > css.indexOf("\n.comment-md pre {"));
  assert.ok(css.indexOf("\n.comment-code-block > pre code {") > css.indexOf("\n.comment-md pre code {"));

  // Кнопка копирования осталась абсолютной в правом верхнем углу обёртки.
  const button = cssRule(css, ".comment-code-block .comment-code-copy");
  assert.ok(button);
  assert.match(button, /position:\s*absolute\s*;/);
  assert.match(button, /top:\s*0\.25rem\s*;/);
  assert.match(button, /right:\s*0\.5rem\s*;/);
});

test("CSS: обычные pre (предпросмотр промпта и код-оригинал) не затронуты", () => {
  const css = readLinkedStyles();
  const base = cssRule(css, "pre");
  assert.ok(base, "нет глобального правила pre");
  assert.match(base, /max-height:\s*560px\s*;/);
  assert.match(base, /overflow:\s*auto\s*;/);

  const prompt = cssRule(css, ".prompt-preview pre");
  assert.ok(prompt, "предпросмотр промпта потерял ограничение высоты");
  assert.match(prompt, /max-height:\s*360px\s*;/);

  const original = cssRule(css, ".code-original pre");
  assert.ok(original, "код-оригинал потерял ограничение высоты");
  assert.match(original, /max-height:\s*360px\s*;/);

  // Новое ослабление ограничено обёрткой комментария, а не селектором pre.
  assert.equal(/^\s*pre\s*\{[^}]*max-height:\s*none/m.test(css), false);
  assert.equal(/^\s*pre\s*\{[^}]*overflow:\s*visible/m.test(css), false);
});
