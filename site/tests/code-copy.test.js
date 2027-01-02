"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const SITE = path.resolve(__dirname, "..");
const { readAppSource } = require("./helpers/app-source.js");

function readSite(name) {
  return fs.readFileSync(path.join(SITE, name), "utf8");
}

test("кнопка копирования кода: иконка без видимого текста, aria-label и title", () => {
  const app = readAppSource();

  assert.match(app, /function renderCopyIconButton\(id, label\) \{/);
  assert.match(app, /class="icon-button copy-button code-copy"/);
  assert.match(app, /COPY_ICON_SVG/);
  assert.match(app, /COPY_DONE_SVG/);
  assert.match(app, /renderCopyIconButton\("code-copy", "Скопировать код фрагмента"\)/);

  // Старая текстовая кнопка «Копировать» не должна вернуться в блок кода.
  assert.doesNotMatch(app, /class="button-link code-copy"/);
  assert.doesNotMatch(app, /code-copy[\s\S]{0,80}Копировать<\/button>/);

  // Иконки декоративные: имя живёт на кнопке.
  assert.match(app, /COPY_ICON_SVG =[\s\S]*?aria-hidden="true" focusable="false"/);
  assert.match(app, /COPY_DONE_SVG =[\s\S]*?aria-hidden="true" focusable="false"/);
});

test("успех копирования показывается галочкой, но остаётся доступным", () => {
  const app = readAppSource();

  assert.match(app, /copyButton\.classList\.toggle\("is-copied", copied\)/);
  assert.match(app, /copied \? copiedLabel : copyLabel/);
  assert.match(app, /id="code-copy-status" role="status"/);
  assert.match(app, /copyStatus\.textContent = copied \? copiedLabel : ""/);
  assert.match(app, /window\.setTimeout\(function \(\) \{\s*setCopied\(false\);\s*\}, 1500\)/);
});

test("текстовая кнопка «Копировать» в озвучке не изменилась", () => {
  const app = readAppSource();

  assert.match(
    app,
    /class="button-link narration-copy" id="narration-copy" title="Скопировать текст озвучки">Копировать<\/button>/
  );
  assert.match(app, /flash\(copyButton, "Скопировано"\)/);
  // В озвучке нет иконочного состояния — только текстовая кнопка.
  assert.doesNotMatch(app, /id="narration-copy"[\s\S]{0,400}icon-button/);
});
