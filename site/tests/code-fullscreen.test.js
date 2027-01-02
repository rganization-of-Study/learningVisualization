"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const SITE = path.resolve(__dirname, "..");
const { readLinkedStyles } = require("./helpers/site-styles");
const { readAppSource } = require("./helpers/app-source.js");

function readSite(name) {
  return fs.readFileSync(path.join(SITE, name), "utf8");
}

test("кнопка полного экрана: иконка, доступное имя, подсказка и статус", () => {
  const app = readAppSource();

  assert.match(app, /function renderCodeFullscreenButton\(\) \{/);
  assert.match(app, /class="icon-button code-fullscreen" id="code-fullscreen"/);
  assert.match(app, /aria-label="' \+ A\.esc\(CODE_FULLSCREEN_LABEL\)/);
  assert.match(app, /aria-pressed="false"/);
  assert.match(app, /data-longhint="' \+ A\.esc\(CODE_FULLSCREEN_HINT\)/);
  assert.match(app, /CODE_EXPAND_SVG/);
  assert.match(app, /CODE_COLLAPSE_SVG/);
  assert.match(app, /class="icon-button-icon icon-button-icon-main"/);
  assert.match(app, /class="icon-button-icon icon-button-icon-alt"/);

  assert.match(app, /function syncCodeFullscreenButton\(button, active\) \{/);
  assert.match(app, /button\.classList\.toggle\("is-active", active\)/);
  assert.match(app, /button\.setAttribute\(\s*"aria-pressed", active \? "true" : "false"\)/);
  assert.match(app, /CODE_FULLSCREEN_EXIT_LABEL/);
});

test("полный экран: CSS-режим, блокировка прокрутки и сохранение буфера", () => {
  const app = readAppSource();
  const css = readLinkedStyles();

  assert.match(app, /function enterCodeFullscreen\(block, button\) \{/);
  assert.match(app, /block\.classList\.add\("is-fullscreen"\)/);
  assert.match(app, /document\.body\.classList\.add\("code-fullscreen-open"\)/);
  assert.match(app, /--code-scrollbar-w/);
  assert.match(app, /scrollLeft: scrollEl \? scrollEl\.scrollLeft : 0/);
  assert.match(app, /scrollTop: scrollEl \? scrollEl\.scrollTop : 0/);
  assert.match(app, /textarea\.setSelectionRange/);
  assert.match(app, /function exitCodeFullscreen\(options\) \{/);
  assert.match(app, /function resetCodeFullscreen\(\) \{/);

  // Смена маршрута снимает режим до замены DOM.
  assert.match(app, /A\.destroyCommentsWidget\(\);\s*A\.resetCodeFullscreen\(\);/);
  // Escape в полном экране сворачивает редактор, а не отменяет правку.
  assert.match(
    app,
    /if \(A\.isCodeFullscreen\(\)\) \{\s*A\.exitCodeFullscreen\(\{ focus: true \}\);\s*return;\s*\}\s*finishEditing\(true\)/
  );
  // Кнопка не отбирает фокус у textarea до сохранения правки.
  assert.match(app, /fullscreenButton\.addEventListener\("mousedown", function \(event\) \{\s*event\.preventDefault\(\);/);
  // При завершении правки режим снимается вместе с textarea.
  assert.match(
    app,
    /if \(A\.isCodeFullscreen\(\) && A\.codeFullscreenState\.block === block\) \{\s*A\.exitCodeFullscreen\(\{ focus: false \}\);/
  );

  assert.match(css, /\.code-block\.is-fullscreen \{[^}]*position: fixed;[^}]*inset: 0;/);
  assert.match(css, /\.code-block\.is-fullscreen \.code-scroll \{[^}]*flex: 1 1 auto;/);
  assert.match(css, /body\.code-fullscreen-open \{[^}]*overflow: hidden;[^}]*padding-right: var\(--code-scrollbar-w, 0px\);/);
  assert.match(css, /\.code-block \.code-fullscreen \{\s*display: none;/);
  assert.match(css, /\.code-block\.has-copy \.code-fullscreen,\s*\.code-block\.is-editing \.code-fullscreen/);
});

test("полный экран виден по единому правилу для real и local, без has-code-edit", () => {
  const app = readAppSource();
  const css = readLinkedStyles();

  // Старое правило зависело от наличия сохранённой правки: у черновика и у
  // реального фрагмента после сохранения кнопка вела себя по-разному.
  assert.doesNotMatch(app, /has-code-edit/);
  assert.doesNotMatch(css, /has-code-edit/);
  assert.doesNotMatch(app, /hasCodeEdit/);
  assert.match(css, /\.code-block\.has-copy \.code-fullscreen,\s*\.code-block\.is-editing \.code-fullscreen/);
  // has-copy — это непустой код (он же показывает кнопку копирования),
  // is-editing добавляется при входе в правку, в том числе пустого блока.
  assert.match(app, /hasCode \? " has-copy" : " code-block-empty"/);
  assert.match(app, /block\.classList\.add\("is-editing"\)/);
});

test("выход из полного экрана сохраняет текущую каретку и прокрутку", () => {
  const app = readAppSource();
  const start = app.indexOf("function exitCodeFullscreen(options) {");
  const end = app.indexOf("function resetCodeFullscreen()");
  assert.ok(start !== -1 && end > start, "exitCodeFullscreen должен быть в app.js");
  const body = app.slice(start, end);

  assert.match(body, /textarea === state\.textarea/);
  assert.match(body, /start = textarea\.selectionStart;/);
  assert.match(body, /end = textarea\.selectionEnd;/);
  // Текущая позиция читается до focus(), сохранённая — только запасной путь.
  assert.ok(
    body.indexOf("start = textarea.selectionStart;") <
      body.indexOf("textarea.focus({ preventScroll: true });"),
    "каретка должна читаться до focus()"
  );
  assert.match(body, /var start = state\.caretStart;/);
  assert.match(body, /var end = state\.caretEnd;/);
  // Прокрутка, сделанная в fullscreen, не откатывается к позиции входа.
  assert.match(body, /state\.scrollEl \? state\.scrollEl\.scrollLeft : 0/);
  assert.match(body, /state\.scrollEl \? state\.scrollEl\.scrollTop : 0/);
});

test("клик по пустой области fullscreen фокусирует textarea, но не кнопки и скроллбар", () => {
  const app = readAppSource();

  assert.match(app, /function isCodeScrollbarHit\(event, scrollEl\) \{/);
  assert.match(app, /x >= scrollEl\.clientWidth \|\| y >= scrollEl\.clientHeight/);
  assert.match(app, /block\.addEventListener\("mousedown", function \(event\) \{/);
  assert.match(app, /event\.target === textarea/);
  assert.match(app, /event\.target\.closest\("button"\)/);
  assert.match(app, /isCodeScrollbarHit\(event, scrollEl\)/);
  assert.match(app, /textarea\.setSelectionRange\(end, end\)/);
  assert.match(app, /var end = textarea\.value\.length;/);
  assert.match(app, /textarea\.focus\(\{ preventScroll: true \}\);/);
});

test("иконочные кнопки используют общий класс, пригодный для других блоков", () => {
  const css = readLinkedStyles();

  assert.match(css, /\.icon-button \{/);
  assert.match(css, /\.icon-button-icon \{/);
  assert.match(css, /\.icon-button\.is-active \.icon-button-icon-main/);
  assert.match(css, /\.code-actions \{/);
  // Общая структура не привязана к id: будущий блок кода может переиспользовать
  // .icon-button без копирования CSS.
  assert.doesNotMatch(css, /#code-fullscreen\b/);
});

test("код редактора не тянет внешних зависимостей и не меняет ширину текста", () => {
  const css = readLinkedStyles();
  const app = readAppSource();

  assert.doesNotMatch(app, /import\s+.*from/);
  assert.doesNotMatch(css, /\.code-lines[^{]*\{[^}]*white-space:\s*normal/);
  assert.match(css, /\.code-view,\s*\.code-input,\s*\.code-lines \{/);
});
