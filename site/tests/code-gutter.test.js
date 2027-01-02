"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const SITE = path.resolve(__dirname, "..");
const { readLinkedStyles } = require("./helpers/site-styles");
const { readAppSource, appSources, scriptSources } = require("./helpers/app-source.js");

function readSite(name) {
  return fs.readFileSync(path.join(SITE, name), "utf8");
}

function ruleBody(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp("(?:^|\\n)" + escaped + "\\s*\\{([^}]*)\\}", "g");
  const bodies = [...css.matchAll(re)].map((match) => match[1]);
  assert.ok(bodies.length, "не найдено CSS-правило " + selector);
  // Один селектор может встречаться в нескольких правилах (например,
  // .code-lines есть и в общей типографике, и в геометрии gutter).
  return bodies.join("\n");
}

test("полоса изменённых строк: разметка, база из scene.code и модуль diff", () => {
  const app = readAppSource();
  const css = readLinkedStyles();
  const html = readSite("index.html");

  assert.match(app, /function codeMarksHtml\(base, current\) \{/);
  assert.match(app, /window\.LEARNING_CODE_DIFF/);
  assert.match(app, /diff\.runs\.forEach/);
  assert.match(app, /diff\.deletedAt\.forEach/);
  assert.match(app, /class="code-marks" id="code-marks"/);
  assert.match(app, /class="code-numbers" id="code-numbers"/);
  assert.match(app, /baseCode = A\.normalizeCode\(scene\.code \|\| ""\)/);

  // Номера обновляются в отдельном span, иначе textContent стирал бы полосы.
  assert.match(app, /numbersEl\.textContent = A\.codeLineNumbers\(lines\.length\)/);
  assert.doesNotMatch(app, /linesEl\.textContent = codeLineNumbers/);
  assert.match(app, /marksEl\.innerHTML = A\.codeMarksHtml\(baseCode, code\)/);

  assert.match(css, /\.code-marks \{[^}]*position: absolute;[^}]*pointer-events: none;/);
  assert.match(css, /\.code-mark\.is-added \{[^}]*--diff-add-mark/);
  assert.match(css, /\.code-mark\.is-modified \{[^}]*--diff-mod-mark/);
  assert.match(css, /\.code-mark\.is-deleted \{[^}]*--diff-del-mark/);
  assert.match(css, /--diff-mod-mark:/);
  assert.match(css, /--code-line-height: 1\.5/);
  assert.match(css, /line-height: var\(--code-line-height\)/);
  assert.match(
    app,
    /calc\(var\(--code-line-height, 1\.5\) \* 1em \* /
  );

  // Скрипт обязан идти до app-частей: иначе полос не будет.
  const sources = scriptSources(html);
  assert.ok(sources.indexOf("code-diff.js") !== -1);
  assert.ok(sources.indexOf("code-diff.js") < sources.indexOf(appSources().parts[0]));
});

test("added/modified — у правого края gutter, правее номеров; нумерация не сдвинута", () => {
  const css = readLinkedStyles();

  // Слой полос занимает весь gutter (inset: 0), поэтому right: 0 у полосы —
  // это правый край gutter, соседний с кодом (padding-right 0.5rem).
  const marks = ruleBody(css, ".code-marks");
  assert.match(marks, /position:\s*absolute;/);
  assert.match(marks, /inset:\s*0;/);
  assert.match(marks, /pointer-events:\s*none;/);

  const mark = ruleBody(css, ".code-mark");
  assert.match(mark, /position:\s*absolute;/);
  assert.match(mark, /right:\s*0;/);
  assert.doesNotMatch(mark, /(?:^|[;\s])left\s*:/);
  const width = /width:\s*([\d.]+)px;/.exec(mark);
  assert.ok(width, "ширина полосы должна задаваться в px");
  assert.ok(Number(width[1]) >= 4, "полоса должна быть не тоньше 4px");
  assert.match(mark, /border-radius:\s*2px;/);

  // Цветовые правила added/modified не переопределяют сторону и ширину:
  // обе полосы остаются у правого края gutter.
  const added = ruleBody(css, ".code-mark.is-added");
  const modified = ruleBody(css, ".code-mark.is-modified");
  assert.match(added, /background:\s*var\(--diff-add-mark\);/);
  assert.match(modified, /background:\s*var\(--diff-mod-mark\);/);
  assert.doesNotMatch(added, /(?:^|[;\s])(?:left|right|width)\s*:/);
  assert.doesNotMatch(modified, /(?:^|[;\s])(?:left|right|width)\s*:/);

  // Нумерация остаётся прежней: gutter по-прежнему с теми же padding и
  // выравниванием, а у .code-numbers нет собственных сдвигов.
  const lines = ruleBody(css, ".code-lines");
  assert.match(lines, /padding:\s*0 0\.5rem 0 calc\(1rem \+ 1px\);/);
  assert.match(lines, /text-align:\s*right;/);
  assert.match(lines, /white-space:\s*pre;/);
  assert.match(lines, /user-select:\s*none;/);
  const numbers = ruleBody(css, ".code-numbers");
  assert.match(numbers, /white-space:\s*pre;/);
  assert.doesNotMatch(numbers, /(?:^|[;\s])(?:margin|padding|left|right|width)\s*:/);

  // При корневом шрифте 16px полоса 4px целиком помещается в правом padding
  // 0.5rem (8px) и не наезжает на текст номеров: остаётся зазор 4px.
  const padding = /padding:\s*0\s+([\d.]+)rem\s+0\s+calc\(/.exec(lines);
  assert.ok(padding, "правый padding gutter не найден");
  assert.equal(Number(padding[1]) * 16 - Number(width[1]), 4);
});

test("deleted-маркер остаётся на всю ширину gutter", () => {
  const css = readLinkedStyles();
  const deleted = ruleBody(css, ".code-mark.is-deleted");
  assert.match(deleted, /left:\s*0;/);
  assert.match(deleted, /right:\s*0;/);
  assert.match(deleted, /width:\s*auto;/);
  assert.match(deleted, /height:\s*2px;/);
  assert.match(deleted, /border-radius:\s*0;/);
  assert.match(deleted, /background:\s*var\(--diff-del-mark\);/);
});

test("перед кодом зарезервирован зазор; textarea и <pre> начинают текст с одного отступа", () => {
  const css = readLinkedStyles();

  // Зазор задаёт .code-main: он сдвигает идущий в потоке <pre>, но не
  // трогает gutter, его правый край, полосу diff и номера.
  const main = ruleBody(css, ".code-main");
  const gap = /--code-content-gap:\s*([\d.]+)rem;/.exec(main);
  assert.ok(gap, "в .code-main не задан --code-content-gap");
  assert.ok(
    Number(gap[1]) >= 1.5 && Number(gap[1]) <= 2,
    "запас перед кодом должен быть заметным: 1.5–2rem"
  );
  assert.match(main, /padding-left:\s*var\(--code-content-gap\);/);

  // .code-view лежит в content-box .code-main и получает тот же сдвиг
  // через padding-left предка; собственного padding-left у него нет.
  const view = ruleBody(css, ".code-view");
  assert.match(view, /padding:\s*0;/);
  assert.doesNotMatch(view, /(?:^|[;\s])padding-left\s*:/);

  // Абсолютный .code-input не наследует padding предка, поэтому обязан
  // повторить зазор сам — иначе каретка и выделение уедут от <pre>.
  const input = ruleBody(css, ".code-input");
  assert.match(input, /position:\s*absolute;/);
  assert.match(input, /left:\s*0;/);
  assert.match(input, /width:\s*100%;/);
  assert.match(input, /padding:\s*0 0 0 var\(--code-content-gap\);/);

  // Старый padding gutter и его номера не менялись.
  const lines = ruleBody(css, ".code-lines");
  assert.match(lines, /padding:\s*0 0\.5rem 0 calc\(1rem \+ 1px\);/);
  assert.doesNotMatch(lines, /--code-content-gap/);
});
