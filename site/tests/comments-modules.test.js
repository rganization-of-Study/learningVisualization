"use strict";

// Структура комментариев: index.html — манифест classic-script частей.
// В браузере части собираются в namespace LEARNING_COMMENTS_PARTS, а агрегатор
// comments.js отдаёт window.LEARNING_COMMENTS. В Node require() агрегатора
// собирает тот же публичный объект; DOM при загрузке частей не нужен.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SITE = path.resolve(__dirname, "..");

// Порядок задаёт index.html и зависимости между частями. Переставлять
// строки нельзя: часть читает уже загруженные части из namespace.
const PARTS = [
  "comments/constants.js",
  "comments/text.js",
  "comments/markdown.js",
  "comments/markdown-blocks.js",
  "comments/issues.js",
  "comments/urls.js",
  "comments/github.js",
  "comments/client-cache.js",
  "comments/client-index.js",
  "comments/client-scene.js",
  "comments/client-notifications.js",
  "comments/client.js",
  "comments/html.js",
  "comments/clipboard.js",
  "comments/index-reader.js",
  "comments/notifications-reader.js",
  "comments/mount.js",
];

const API_KEYS = [
  "version",
  "COMMENT_LABEL_DEFAULT",
  "DEFAULT_CACHE_TTL_MS",
  "COMMENT_PLACEHOLDER",
  "REACTION_TYPES",
  "escapeHtml",
  "sanitizeUrl",
  "safeHttpUrl",
  "renderMarkdown",
  "renderInline",
  "copyTextToClipboard",
  "scenePageId",
  "pageIdForScene",
  "issueNotificationId",
  "commentNotificationId",
  "notificationAnchorId",
  "parseIssueBody",
  "labelNames",
  "hasCommentLabel",
  "issueTags",
  "issueMatchesScene",
  "issueCount",
  "sumCounts",
  "normalizeReactions",
  "normalizeIssue",
  "normalizeComment",
  "formatDateTime",
  "isEdited",
  "buildSearchQuery",
  "buildNewIssueUrl",
  "allIssuesUrl",
  "createSceneContext",
  "createCommentsClient",
  "createCommentIndexReader",
  "createNotificationsReader",
  "viewHtml",
  "mount",
];

function readSite(name) {
  return fs.readFileSync(path.join(SITE, name), "utf8");
}

function scriptSources() {
  const html = readSite("index.html");
  const sources = [];
  const scriptRe = /<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/g;
  let match;
  while ((match = scriptRe.exec(html))) {
    sources.push(match[1]);
  }
  return sources;
}

function lineCount(content) {
  return content.endsWith("\n")
    ? content.slice(0, -1).split("\n").length
    : content.split("\n").length;
}

test("index.html: части comments/ идут перед агрегатором в порядке зависимостей", () => {
  const sources = scriptSources();
  const aggregator = sources.indexOf("comments.js");
  assert.ok(aggregator !== -1, "index.html должен подключать comments.js");
  assert.equal(
    sources.filter(function (name) { return name === "comments.js"; }).length,
    1,
    "агрегатор подключается один раз"
  );
  assert.deepEqual(
    sources.slice(aggregator - PARTS.length, aggregator),
    PARTS,
    "части должны идти непосредственно перед comments.js в порядке зависимостей"
  );
  assert.deepEqual(
    sources.filter(function (name) { return name.indexOf("comments/") === 0; }),
    PARTS,
    "все части comments/ подключены ровно один раз"
  );
  // markdown-blocks.js берёт highlight.js из window.hljs: вендоренный
  // highlight.min.js обязан идти до частей comments/ и до их агрегатора.
  const vendor = sources.indexOf("vendor/highlight.min.js");
  assert.ok(vendor !== -1, "index.html должен подключать vendor/highlight.min.js");
  assert.equal(
    sources.filter(function (name) { return name === "vendor/highlight.min.js"; }).length,
    1,
    "vendor/highlight.min.js подключается один раз"
  );
  assert.ok(
    vendor < aggregator - PARTS.length,
    "vendor/highlight.min.js должен идти до частей comments/"
  );

  const app = sources.indexOf("app.js");
  assert.ok(app !== -1, "index.html должен подключать app.js");
  assert.ok(aggregator < app, "comments.js должен идти до app.js");
  for (const part of PARTS) {
    assert.ok(sources.indexOf(part) < app, part + " должен идти до app.js");
  }
});

test("все JS-файлы site/comments/ достижимы из index.html и наоборот", () => {
  const onDisk = fs
    .readdirSync(path.join(SITE, "comments"))
    .filter(function (name) { return name.endsWith(".js"); })
    .map(function (name) { return "comments/" + name; })
    .sort();
  assert.deepEqual(PARTS.slice().sort(), onDisk);
});

test("comments.js, его части и разделённые client-тесты меньше 500 строк", () => {
  const files = ["comments.js"]
    .concat(PARTS)
    .concat([
      "tests/client-requests.test.js",
      "tests/client-cache.test.js",
      "tests/helpers/client-fixtures.js",
    ]);
  for (const name of files) {
    const lines = lineCount(readSite(name));
    assert.ok(lines > 0, name + ": пустой файл");
    assert.ok(lines < 500, name + ": " + lines + " строк (нужно строго меньше 500)");
  }
});

test("Node: require(comments.js) отдаёт прежний публичный объект без DOM", () => {
  assert.equal(typeof globalThis.document, "undefined", "тест ожидает Node без DOM");
  const api = require("../comments.js");
  assert.deepEqual(Object.keys(api), API_KEYS);
  for (const key of [
    "escapeHtml", "renderMarkdown", "renderInline", "parseIssueBody",
    "createCommentsClient", "createCommentIndexReader", "createNotificationsReader",
    "issueNotificationId", "commentNotificationId", "notificationAnchorId", "createSceneContext",
    "viewHtml", "mount", "copyTextToClipboard",
  ]) {
    assert.equal(typeof api[key], "function", key);
  }
  assert.equal(api.version, "1.1.1");
});

test("браузер без CommonJS: части и агрегатор дают window.LEARNING_COMMENTS", () => {
  const sandbox = {};
  vm.createContext(sandbox);
  sandbox.window = sandbox;
  sandbox.console = console;
  const sources = scriptSources();
  const aggregator = sources.indexOf("comments.js");
  const load = ["vendor/highlight.min.js"].concat(
    sources.slice(aggregator - PARTS.length, aggregator + 1)
  );
  for (const name of load) {
    vm.runInContext(readSite(name), sandbox, { filename: "site/" + name });
  }

  assert.equal(vm.runInContext("typeof module", sandbox), "undefined");
  assert.equal(vm.runInContext("typeof require", sandbox), "undefined");
  const api = sandbox.window.LEARNING_COMMENTS;
  assert.ok(api, "window.LEARNING_COMMENTS должен быть определён");
  assert.deepEqual(Array.from(Object.keys(api)), API_KEYS);
  for (const key of [
    "escapeHtml", "renderMarkdown", "renderInline", "parseIssueBody",
    "buildSearchQuery", "createCommentsClient", "createCommentIndexReader",
    "createNotificationsReader",
    "viewHtml", "mount", "copyTextToClipboard",
  ]) {
    assert.equal(typeof api[key], "function", key);
  }
  // Чистые функции работают без DOM и без CommonJS.
  assert.equal(api.escapeHtml("<b>"), "&lt;b&gt;");
  assert.equal(api.scenePageId("s", "c", "00_x"), "scene:s/c/00_x");

  // В браузерном режиме (без require) markdown-blocks берёт highlight.js из
  // глобального window.hljs и подсвечивает язык из info string.
  const highlighted = api.renderMarkdown("```javascript\nconst x = 1;\n```");
  assert.match(highlighted, /<span class="hljs-keyword">const<\/span>/);
  assert.match(highlighted, /<span class="hljs-number">1<\/span>/);
  assert.equal(typeof sandbox.window.hljs.highlight, "function");
  assert.equal(sandbox.window.hljs.versionString, "11.13.0");
});
