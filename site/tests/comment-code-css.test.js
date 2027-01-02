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
  // Верхний padding под кнопку не резервируется: код начинается с обычного
  // padding-top .comment-md pre (0.75rem), который блок не перекрывает.
  assert.doesNotMatch(block, /(?:^|[\s;])padding-top\s*:/);
  assert.doesNotMatch(block, /(?:^|[\s;])padding\s*:/);
  // Бокового резерва под кнопку тоже нет: <pre> занимает всю ширину
  // .comment-code-block, как и обычный блок кода.
  assert.doesNotMatch(block, /padding/, "у <pre> не должно быть padding-резерва под кнопку");
  assert.doesNotMatch(block, /(?:^|[\s;])(?:width|max-width|margin-left|margin-right)\s*:/);
  const basePre = cssRule(css, ".comment-md pre");
  assert.ok(basePre, "нет правила .comment-md pre");
  assert.match(basePre, /padding:\s*0\.75rem 1rem\s*;/);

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

  // Кнопка — непрозрачный оверлей поверх <pre>: текст под ней не читается
  // сквозь фон; контур отделяет кнопку от кода.
  assert.match(button, /background:\s*var\(--code-bg\)\s*;/);
  assert.doesNotMatch(button, /background[^;]*\b(?:transparent|none)\b/);
  assert.match(button, /box-shadow:\s*0 0 0 1px var\(--line\)\s*;/);

  const iconButton = cssRule(css, ".icon-button");
  assert.ok(iconButton, "нет общего правила .icon-button");
  assert.match(iconButton, /width:\s*1\.5rem\s*;/);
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

test("CSS: токены комментариев используют общие .tok-* и палитру стиля кода", () => {
  const css = readLinkedStyles();
  for (const token of [
    "comment", "string", "keyword", "number", "decorator", "call", "self", "const",
  ]) {
    const rule = new RegExp("(?:^|\\n)\\.tok-" + token + "\\s*\\{([^}]*)\\}").exec(css);
    assert.ok(rule, "нет правила .tok-" + token);
    assert.match(rule[1], new RegExp("color:\\s*var\\(--tok-" + token + "\\)"));
  }
  // Правила не ограничены .code-block: span'ы внутри .comment-md получают те
  // же цвета, а soft/contrast/тема меняют их через переменные tokens.css.
  assert.equal(/\.code-block\s+\.tok-/.test(css), false);
  assert.match(css, /:root\[data-code-style="soft"\]/);
  assert.match(css, /:root\[data-code-style="contrast"\]/);
});
