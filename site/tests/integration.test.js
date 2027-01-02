"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const comments = require("../comments.js");
const { readAppSource, appSources } = require("./helpers/app-source.js");

const ROOT = path.resolve(__dirname, "..", "..");
const SITE = path.join(ROOT, "site");

function readSite(name) {
  return fs.readFileSync(path.join(SITE, name), "utf8");
}

test("JS сайта синтаксически валиден и подключается в правильном порядке", () => {
  const app = appSources();
  const names = ["vendor/highlight.min.js", "python-highlight.js", "comments.js", "scene-order.js", "code-diff.js", "patch.js", "config.js", "identity.js", "data.js"]
    .concat(app.parts)
    .concat(["app.js"]);
  for (const name of names) {
    assert.doesNotThrow(function () {
      new vm.Script(readSite(name), { filename: "site/" + name });
    }, "синтаксис " + name);
  }

  const html = readSite("index.html");
  const configIndex = html.indexOf('<script src="config.js"></script>');
  const identityIndex = html.indexOf('<script src="identity.js"></script>');
  const commentsIndex = html.indexOf('<script src="comments.js"></script>');
  const vendorIndex = html.indexOf('<script src="vendor/highlight.min.js"></script>');
  const pythonIndex = html.indexOf('<script src="python-highlight.js"></script>');
  const orderIndex = html.indexOf('<script src="scene-order.js"></script>');
  const diffIndex = html.indexOf('<script src="code-diff.js"></script>');
  const appIndex = html.indexOf('<script src="app.js"></script>');
  assert.ok(configIndex !== -1, "index.html должен подключать config.js");
  assert.ok(identityIndex !== -1, "index.html должен подключать identity.js");
  assert.ok(commentsIndex !== -1, "index.html должен подключать comments.js");
  assert.ok(vendorIndex !== -1, "index.html должен подключать vendor/highlight.min.js");
  assert.ok(orderIndex !== -1, "index.html должен подключать scene-order.js");
  assert.ok(diffIndex !== -1, "index.html должен подключать code-diff.js");
  assert.ok(pythonIndex !== -1, "index.html должен подключать python-highlight.js");
  assert.ok(appIndex !== -1, "index.html должен подключать app.js");
  assert.ok(vendorIndex < commentsIndex, "vendor/highlight.min.js должен идти до comments.js");
  assert.ok(pythonIndex < appIndex, "python-highlight.js должен идти до app.js");
  assert.ok(commentsIndex < appIndex, "comments.js должен идти до app.js");
  assert.ok(orderIndex < appIndex, "scene-order.js должен идти до app.js");
  assert.ok(diffIndex < appIndex, "code-diff.js должен идти до app.js");
  assert.ok(configIndex < identityIndex, "config.js должен идти до identity.js");
  assert.ok(identityIndex < html.indexOf("</head>"), "identity.js должен подключаться в <head>");
  assert.ok(identityIndex < html.indexOf('localStorage.getItem(key("theme"))'),
    "миграция и ключи должны быть доступны inline-скрипту темы");
  assert.equal(html.split('<script src="config.js"></script>').length - 1, 1,
    "config.js подключается один раз");
});

test("config.js: версия 1.0.8, brand/storagePrefix, метка comment и только публичные настройки", () => {
  const sandbox = { window: {} };
  vm.runInNewContext(readSite("config.js"), sandbox, { filename: "site/config.js" });
  const config = sandbox.window.SITE_CONFIG;
  assert.equal(config.version, "1.0.8");
  assert.equal(config.brand, "Scenebook");
  assert.equal(config.storagePrefix, "scenebook");
  assert.deepEqual(Array.from(config.legacyStoragePrefixes), ["learningVisualization"]);
  assert.equal(config.commentsLabel, "comment");
  assert.equal(config.owner, "study-commons");
  assert.equal(config.repo, "Scenebook");
  assert.equal(config.apiBase, undefined);
  assert.equal(config.oauth, undefined);
  assert.equal(config.worker, undefined);
  assert.ok(config.comments && config.comments.cacheTtlMs > 0);
});

test("версия согласована: package.json, config.js, comments.js и CHANGELOG", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const sandbox = { window: {} };
  vm.runInNewContext(readSite("config.js"), sandbox, { filename: "site/config.js" });
  const config = sandbox.window.SITE_CONFIG;
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/, "package.json: version в формате semver");
  assert.equal(config.version, pkg.version, "config.version должен совпадать с package.json");
  assert.equal(comments.version, pkg.version, "comments.version должен совпадать с package.json");
  const changelog = fs.readFileSync(path.join(SITE, "CHANGELOG.md"), "utf8");
  const hasRelease = changelog
    .split("\n")
    .some((line) => line.startsWith("## " + pkg.version + " — "));
  assert.ok(hasRelease, "в CHANGELOG должна быть запись текущей версии");
});

test("site/data.js больше не содержит старых счётчиков и списков комментариев", () => {
  const sandbox = { window: {} };
  vm.runInNewContext(readSite("data.js"), sandbox, { filename: "site/data.js" });
  const data = sandbox.window.LEARNING_DATA;
  let scenes = 0;
  for (const subject of data.subjects) {
    for (const conspect of subject.conspectuses) {
      for (const scene of conspect.scenes) {
        scenes += 1;
        assert.equal(Object.prototype.hasOwnProperty.call(scene, "comments"), false);
      }
    }
  }
  assert.ok(scenes > 0, "в данных должны быть фрагменты");
});

test("app.js: старый renderComments/issueUrl удалён, виджет монтируется только на сцене", () => {
  const app = readAppSource();
  assert.equal(/\brenderComments\(/.test(app), false);
  assert.equal(/\bcommentCount\b/.test(app), false);
  assert.equal(/\bissueUrl\b/.test(app), false);
  assert.equal(/scene\.comments/.test(app), false);

  assert.match(app, /html \+= A\.renderCommentsMount\(subject, conspect, scene\);/);
  assert.match(app, /mountCommentsWidget\(subject, conspect, scene\);/);
  assert.match(app, /function renderRoute\(\) \{\s*A\.hideLongHint\(\);\s*A\.destroyCommentsWidget\(\);/);
  assert.match(app, /function commentsAllowed\(subject, conspect, scene\) \{/);
});

test("старая comments.json-система удалена из репозитория", () => {
  const removed = [
    ".github/workflows/comments.yml",
    "tools/ingest_comment.py",
    "data/mathematics/limits-introduction/comments.json",
    "data/radio-materials/module-1-conductors-semiconductors/comments.json",
    "data/radio-materials/module-2-dielectrics-magnetics/comments.json",
    "data/radio-materials/module-3-magnetics-components/comments.json",
  ];
  for (const relative of removed) {
    assert.equal(fs.existsSync(path.join(ROOT, relative)), false, relative + " должен быть удалён");
  }
});
