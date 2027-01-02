"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const identity = require("../identity.js");
const comments = require("../comments.js");
const { readLinkedStyles } = require("./helpers/site-styles");
const { loadPatchApi, patchSources } = require("./helpers/patch-api.js");
const { readAppSource, appSources } = require("./helpers/app-source.js");

const SITE = path.resolve(__dirname, "..");

function readSite(name) {
  return fs.readFileSync(path.join(SITE, name), "utf8");
}

function siteConfig() {
  const sandbox = { window: {} };
  vm.runInNewContext(readSite("config.js"), sandbox, { filename: "site/config.js" });
  return sandbox.window.SITE_CONFIG;
}

function makeStorage(initial, options) {
  const values = new Map(Object.entries(initial || {}));
  const settings = options || {};
  return {
    get length() {
      return values.size;
    },
    key: function (index) {
      return Array.from(values.keys())[index] == null
        ? null
        : Array.from(values.keys())[index];
    },
    getItem: function (key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem: function (key, value) {
      if (settings.failSetOn && key === settings.failSetOn) {
        throw new Error("quota");
      }
      values.set(key, String(value));
    },
    removeItem: function (key) {
      values.delete(key);
    },
    keys: function () {
      return Array.from(values.keys());
    },
  };
}

function patchApi() {
  // Тот же конструктор Date, что и у теста: иначе Date из другого realm
  // не проходит `instanceof Date` внутри vm (patch.js датирует файл).
  return loadPatchApi({ Date: Date });
}

test("identity: другое имя и namespace в config меняют видимые имена и ключи", () => {
  const alt = {
    brand: "Demo Library",
    storagePrefix: "demo",
    owner: "o",
    repo: "r",
  };

  assert.equal(identity.brand(alt), "Demo Library");
  assert.equal(identity.storagePrefix(alt), "demo");
  assert.equal(identity.storageKey(alt, "theme"), "demo.theme");
  assert.equal(identity.storageKey(alt, "codeStyle"), "demo.codeStyle");
  assert.equal(identity.pageTitle(alt, "Тема"), "Тема — Demo Library");
  assert.equal(identity.pageTitle(alt, ""), "Demo Library");

  const patch = identity.patchIdentity(alt);
  assert.equal(patch.name, "Demo Library");
  assert.equal(patch.email, "noreply@demo.local");
  assert.equal(patch.fileNamePrefix, "Demo-Library");

  const nodes = [{ textContent: "Scenebook" }, { textContent: "Scenebook" }];
  const document = {
    querySelectorAll: function (selector) {
      assert.equal(selector, "[data-site-brand]");
      return nodes;
    },
  };
  assert.equal(identity.applyBrand(document, alt), 2);
  assert.deepEqual(nodes.map(function (node) { return node.textContent; }), [
    "Demo Library",
    "Demo Library",
  ]);
});

test("identity: в JS сайта нет литерала имени или старого namespace", () => {
  const app = appSources();
  const names = ["identity.js", "app.js", "patch.js", "comments.js", "scene-order.js", "code-diff.js"]
    .concat(app.parts)
    .concat(patchSources().parts);
  for (const name of names) {
    const source = readSite(name);
    assert.equal(source.includes("Scenebook"), false, name + ": имя должно приходить из config");
    assert.equal(source.includes("learningVisualization"), false, name + ": старый namespace остался");
    assert.equal(source.includes("rganization"), false, name + ": старая организация осталась");
  }
});

test("index.html: имя-заглушка для no-JS и элементы data-site-brand", () => {
  const html = readSite("index.html");
  assert.match(html, /<title>Scenebook — открытые видео-конспекты<\/title>/);
  assert.match(html, /<span class="brand-text" data-site-brand>Scenebook<\/span>/);
  assert.match(html, /Статический сайт проекта <span data-site-brand>Scenebook<\/span>/);
  assert.equal((html.match(/data-site-brand/g) || []).length, 2);
});

test("index.html: inline-тема читает ключ из config после автмиграции", () => {
  const config = siteConfig();
  const legacy = config.legacyStoragePrefixes[0] + ".";
  const current = config.storagePrefix + ".";
  const localStorage = makeStorage({
    [legacy + "theme"]: "dark",
    [legacy + "codeStyle"]: "soft",
  });

  // Имитируем браузер: window === globalThis, как в странице.
  const attributes = {};
  const sandbox = {
    localStorage: localStorage,
    sessionStorage: makeStorage({}),
    document: {
      documentElement: {
        setAttribute: function (name, value) {
          attributes[name] = value;
        },
      },
    },
    matchMedia: function () {
      return { matches: false };
    },
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(readSite("config.js"), sandbox, { filename: "site/config.js" });
  vm.runInContext(readSite("identity.js"), sandbox, { filename: "site/identity.js" });
  assert.equal(localStorage.getItem(current + "theme"), "dark");
  assert.equal(localStorage.getItem(legacy + "theme"), null);
  assert.equal(localStorage.getItem(current + "codeStyle"), "soft");

  const inline = /<script>([\s\S]*?)<\/script>/.exec(readSite("index.html"));
  assert.ok(inline, "в index.html должен быть inline-скрипт темы");
  vm.runInContext(inline[1], sandbox, { filename: "site/index.html (тема)" });
  assert.equal(attributes["data-theme"], "dark");
  assert.equal(attributes["data-code-style"], "soft");
});

test("migration: старые ключи localStorage переносятся, новые не перезаписываются", () => {
  const config = siteConfig();
  const legacy = config.legacyStoragePrefixes[0] + ".";
  const current = config.storagePrefix + ".";
  const storage = makeStorage({
    [legacy + "theme"]: "dark",
    [legacy + "codeEdits"]: JSON.stringify({ "data/s/c/scenes/00_x.py": "..." }),
    "unrelated.key": "keep",
    [current + "codeStyle"]: "soft",
    [legacy + "codeStyle"]: "contrast",
  });

  const result = identity.migrateStorage(storage, config);
  assert.equal(storage.getItem(current + "theme"), "dark");
  assert.equal(storage.getItem(legacy + "theme"), null);
  assert.deepEqual(
    JSON.parse(storage.getItem(current + "codeEdits")),
    { "data/s/c/scenes/00_x.py": "..." }
  );
  assert.equal(storage.getItem(legacy + "codeEdits"), null);
  assert.equal(storage.getItem("unrelated.key"), "keep");
  assert.equal(storage.getItem(current + "codeStyle"), "soft");
  assert.equal(storage.getItem(legacy + "codeStyle"), "contrast");
  assert.ok(result.skipped.some(function (pair) {
    return pair.from === legacy + "codeStyle" && pair.to === current + "codeStyle";
  }));
  assert.equal(storage.getItem(current + "codeStyle"), "soft");

  // Повторный запуск идемпотентен: новых переносов и перезаписей нет.
  const again = identity.migrateStorage(storage, config);
  assert.equal(again.migrated.length, 0);
  assert.equal(storage.getItem(current + "theme"), "dark");
});

test("migration: старые ключи sessionStorage тоже переносятся", () => {
  const config = siteConfig();
  const legacy = config.legacyStoragePrefixes[0] + ".";
  const local = makeStorage({ [legacy + "theme"]: "light" });
  const session = makeStorage({
    [legacy + "comments.v1:o/r:comment:p:s"]: "{\"storedAt\":1}",
    [legacy + "comments.index.v1:o/r:comment"]: "{\"storedAt\":1}",
  });

  const result = identity.migrateStorages(config, {
    localStorage: local,
    sessionStorage: session,
  });
  assert.equal(result.local.migrated.length, 1);
  assert.equal(result.session.migrated.length, 2);
  assert.equal(local.getItem(config.storagePrefix + ".theme"), "light");
  assert.equal(
    session.getItem(config.storagePrefix + ".comments.v1:o/r:comment:p:s"),
    "{\"storedAt\":1}"
  );
  assert.equal(
    session.getItem(config.storagePrefix + ".comments.index.v1:o/r:comment"),
    "{\"storedAt\":1}"
  );
  assert.equal(session.getItem(legacy + "comments.v1:o/r:comment:p:s"), null);
});

test("migration: при ошибке записи старый ключ остаётся", () => {
  const config = siteConfig();
  const legacy = config.legacyStoragePrefixes[0] + ".";
  const current = config.storagePrefix + ".";
  const storage = makeStorage(
    { [legacy + "theme"]: "dark" },
    { failSetOn: current + "theme" }
  );

  const result = identity.migrateStorage(storage, config);
  assert.equal(result.failed.length, 1);
  assert.equal(storage.getItem(legacy + "theme"), "dark");
  assert.equal(storage.getItem(current + "theme"), null);
});

test("migration: ключи внутри снимков истории переводятся на новый namespace", () => {
  const config = siteConfig();
  const legacy = config.legacyStoragePrefixes[0] + ".";
  const current = config.storagePrefix + ".";
  const record = [
    {
      id: "a1",
      changes: [
        { key: legacy + "codeEdits", before: null, after: "{}" },
        { key: "unrelated.key", before: null, after: "{}" },
      ],
    },
  ];
  const storage = makeStorage({
    [legacy + "actionHistory"]: JSON.stringify(record),
  });

  identity.migrateStorage(storage, config);
  const migrated = JSON.parse(storage.getItem(current + "actionHistory"));
  assert.equal(migrated[0].changes[0].key, current + "codeEdits");
  assert.equal(migrated[0].changes[1].key, "unrelated.key");
  assert.equal(identity.remapStorageKey(config, legacy + "codeStyle"), current + "codeStyle");
  assert.equal(identity.remapStorageKey(config, "scenebook.codeStyle"), "scenebook.codeStyle");
  assert.equal(identity.remapHistoryValue(config, "not-json"), "not-json");
  assert.equal(identity.remapHistoryValue(config, "{}"), "{}");
});

test("patch: подпись автора и имя файла берутся из identity(config)", () => {
  const alt = { brand: "Demo Library", storagePrefix: "demo" };
  const id = identity.patchIdentity(alt);
  const api = patchApi();
  const report = { files: [{ patch: "diff --git a/x b/x\n" }] };
  const date = new Date(2027, 0, 2, 3, 4, 5);

  assert.equal(api.fileName(date, id.fileNamePrefix), "Demo-Library-20270102-0304.patch");
  const mailbox = api.formatPatch(report, {
    type: "feat",
    title: "test",
    author: id.name,
    email: id.email,
    date: date,
  });
  assert.match(mailbox, /^From: Demo Library <noreply@demo\.local>$/m);
  assert.doesNotMatch(mailbox, /Scenebook/);

  // Без переданной identity patch.js не подставляет имя проекта.
  const neutral = api.formatPatch(report, { type: "feat", title: "test", date: date });
  assert.match(neutral, /^From: site <noreply@site\.local>$/m);
  assert.match(api.fileName(date), /^site-20270102-0304\.patch$/);
});

test("comments: storagePrefix из config меняет ключи кеша комментариев", function () {
  const config = {
    owner: "o",
    repo: "r",
    commentsLabel: "comment",
    storagePrefix: "demo",
    comments: { cacheTtlMs: 300000 },
  };
  const entry = {
    storedAt: 0,
    complete: true,
    total: 1,
    pageIds: { "scene:s/c/00_x": 1 },
    files: {},
    pairs: {},
  };
  const storage = makeStorage({
    "demo.comments.index.v1:o/r:comment": JSON.stringify(entry),
  });
  const reader = comments.createCommentIndexReader(config, {
    storage: storage,
    now: function () { return 0; },
    fetchImpl: async function () {
      throw new Error("сеть не должна понадобиться");
    },
  });
  assert.equal(reader.read().total, 1);

  const client = comments.createCommentsClient({
    owner: "o",
    repo: "r",
    commentsLabel: "comment",
    storagePrefix: "demo",
    storage: storage,
    fetchImpl: async function () {
      throw new Error("сеть не должна понадобиться");
    },
  });
  assert.equal(
    client.cacheKey({ pageId: "scene:s/c/00_x", sceneFile: "data/s/c/scenes/00_x.py" }),
    "demo.comments.v1:o/r:comment:scene:s/c/00_x:data/s/c/scenes/00_x.py"
  );
  const other = comments.createCommentsClient({
    owner: "o",
    repo: "r",
    commentsLabel: "comment",
    storagePrefix: "other",
    storage: storage,
    fetchImpl: async function () {},
  });
  assert.notEqual(
    client.cacheKey({ pageId: "scene:s/c/00_x", sceneFile: "data/s/c/scenes/00_x.py" }),
    other.cacheKey({ pageId: "scene:s/c/00_x", sceneFile: "data/s/c/scenes/00_x.py" })
  );
});

test("app.js: видимые имена, ключи и патч подключены к config/identity", () => {
  const app = readAppSource();
  assert.match(app, /var THEME_KEY = A\.storageKey\("theme"\);/);
  assert.match(app, /var HISTORY_PREFIX = A\.STORAGE_PREFIX \? A\.STORAGE_PREFIX \+ "\." : "";/);
  assert.match(app, /A\.identity\.pageTitle\(A\.config, text\)/);
  assert.match(app, /A\.identity\.applyBrand\(document, A\.config\)/);
  assert.match(app, /identity\.patchIdentity\(config\)/);
  assert.match(app, /\*\*" \+ A\.siteBrand\(\) \+ "\*\*/);
  assert.match(app, /author: A\.PATCH_IDENTITY \? A\.PATCH_IDENTITY\.name : ""/);
  assert.match(app, /email: A\.PATCH_IDENTITY \? A\.PATCH_IDENTITY\.email : ""/);
  assert.match(app, /fileName\(\s*new Date\(\),\s*A\.PATCH_IDENTITY \? A\.PATCH_IDENTITY\.fileNamePrefix : ""\s*\)/);
  assert.match(app, /identity\.remapStorageKey\(config, key\)/);
  assert.match(app, /applySiteBrand\(\);/);
});

test("стили не содержат захардкоженного старого имени проекта", () => {
  const css = readLinkedStyles();
  assert.equal(/learningVisualization|rganization/i.test(css), false);
});
