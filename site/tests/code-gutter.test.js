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
