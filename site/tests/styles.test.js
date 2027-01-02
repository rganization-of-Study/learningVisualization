"use strict";

// Структура стилей: index.html — единственный манифест CSS-модулей.
// Тесты читают подключённые файлы через tests/helpers/site-styles.js.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  SITE_DIR,
  INDEX_FILE,
  stylesheetHrefs,
  stylesheetFiles,
  readLinkedStyles,
} = require("./helpers/site-styles");

function siteRelative(file) {
  return path.relative(SITE_DIR, file).split(path.sep).join("/");
}

function cssFilesOnDisk() {
  const found = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const entryPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(entryPath);
      } else if (entry.isFile() && entry.name.endsWith(".css")) {
        found.push(entryPath);
      }
    }
  }
  walk(SITE_DIR);
  return found.map(siteRelative).sort();
}

test("index.html подключает CSS-модули отдельными link в порядке каскада", () => {
  const html = fs.readFileSync(INDEX_FILE, "utf8");
  const hrefs = stylesheetHrefs(html);

  assert.ok(hrefs.length > 1, "стили должны быть разбиты на несколько модулей");
  assert.equal(new Set(hrefs).size, hrefs.length, "один модуль подключён дважды");
  for (const href of hrefs) {
    assert.match(href, /^styles\/[a-z0-9-]+\.css$/, "неожиданный путь стиля: " + href);
  }
  assert.equal(
    fs.existsSync(path.join(SITE_DIR, "style.css")),
    false,
    "монолитный style.css не должен возвращаться"
  );

  // Ссылки идут сверху вниз: именно этот порядок образует каскад.
  let previous = -1;
  for (const href of hrefs) {
    const position = html.indexOf('href="' + href + '"');
    assert.ok(position > previous, "link переставлен или потерян: " + href);
    previous = position;
  }

  assert.equal(
    (html.match(/<link\b[^>]*rel="stylesheet"[^>]*>/g) || []).length,
    hrefs.length,
    "в index.html остался ещё один табличный стиль?"
  );
});

test("порядок CSS-модулей — исходный каскад, перестановка меняет переопределения", () => {
  assert.deepEqual(stylesheetHrefs(), [
    "styles/tokens.css",
    "styles/base.css",
    "styles/layout.css",
    "styles/page.css",
    "styles/badges.css",
    "styles/scenes.css",
    "styles/scene-details.css",
    "styles/narration.css",
    "styles/code.css",
    "styles/code-editor.css",
    "styles/comments.css",
    "styles/comment-content.css",
    "styles/notifications.css",
    "styles/history.css",
    "styles/responsive.css",
    "styles/overlays.css",
    "styles/commit-panel.css",
    "styles/commit-subject.css",
    "styles/commit-changes.css",
    "styles/commit-footer.css",
  ]);
});

test("все CSS-файлы site/ достижимы из index.html и наоборот", () => {
  const linked = stylesheetFiles().map(siteRelative).sort();
  assert.deepEqual(linked, cssFilesOnDisk());
});

test("каждый CSS-модуль меньше 500 строк, без @import и с целыми правилами", () => {
  for (const file of stylesheetFiles()) {
    const css = fs.readFileSync(file, "utf8");
    const lines = css.endsWith("\n") ? css.slice(0, -1).split("\n").length : css.split("\n").length;
    const name = siteRelative(file);

    assert.ok(lines > 0, name + ": пустой модуль");
    assert.ok(lines < 500, name + ": " + lines + " строк (нужно строго меньше 500)");
    assert.doesNotMatch(css, /@import\b/i, name + ": @import создаёт цепочку загрузки");

    // Фигурные скобки должны быть сбалансированы: граница модуля не может
    // разрезать правило или @media. Комментарии и строки при подсчёте не важны.
    const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const opens = (withoutComments.match(/\{/g) || []).length;
    const closes = (withoutComments.match(/\}/g) || []).length;
    assert.equal(opens, closes, name + ": несбалансированные фигурные скобки");
    assert.ok(opens > 0, name + ": нет ни одного правила");
  }
});

test("CSS: правый край счётчика задан flex-правилом, а не text-align", () => {
  const css = readLinkedStyles();
  assert.match(css, /\.card \.card-meta \{[^}]*display: flex;/);
  assert.match(css, /\.meta-comments \{[^}]*margin-left: auto;/);
  assert.match(css, /\.meta-comments \{[^}]*flex: 0 0 auto;/);
  assert.match(css, /\.meta-comments \{[^}]*white-space: nowrap;/);
});
