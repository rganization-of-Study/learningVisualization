"use strict";

// Структура контроллера сайта: index.html — манифест classic-script частей
// site/app/. Части пишут в window.LEARNING_APP; агрегатора нет — app.js
// остался финальным bootstrap, который запускает DOM-инициализацию.
// DOM при загрузке частей не нужен, поэтому их можно проверять в VM.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const {
  SITE,
  readSite,
  scriptSources,
  appSources,
  readAppSource,
  loadAppParts,
} = require("./helpers/app-source.js");

// Порядок задаёт index.html и зависимости между частями. Переставлять
// строки нельзя: часть читает уже загруженные части из namespace.
const PARTS = [
  "app/env.js",
  "app/state.js",
  "app/history-state.js",
  "app/theme.js",
  "app/storage.js",
  "app/status-meta.js",
  "app/content-edits.js",
  "app/scene-order-store.js",
  "app/hidden.js",
  "app/scene-order.js",
  "app/scene-meta-edit.js",
  "app/prompt-build.js",
  "app/prompt-panel.js",
  "app/narration.js",
  "app/layout.js",
  "app/utils.js",
  "app/local-scenes.js",
  "app/local-subjects.js",
  "app/local-conspects.js",
  "app/local-cleanup.js",
  "app/add-remove.js",
  "app/scene-drag.js",
  "app/scene-drag-bind.js",
  "app/render-navigation.js",
  "app/render-home.js",
  "app/render-subject.js",
  "app/render-conspect.js",
  "app/notifications-state.js",
  "app/notifications-view.js",
  "app/notifications.js",
  "app/comments-integration.js",
  "app/inline-edit.js",
  "app/meta-edit.js",
  "app/tags.js",
  "app/scene-meta-edit-scene.js",
  "app/code-highlight.js",
  "app/code-render.js",
  "app/code-fullscreen.js",
  "app/code-editor.js",
  "app/render-scene.js",
  "app/long-hints.js",
  "app/history-store.js",
  "app/history-records.js",
  "app/history-actions.js",
  "app/history-ui.js",
  "app/commit-state.js",
  "app/commit-panel-size.js",
  "app/commit-plan.js",
  "app/commit-diff.js",
  "app/commit-selection.js",
  "app/commit-files.js",
  "app/commit-scroll.js",
  "app/commit-summary.js",
  "app/commit-subject.js",
  "app/commit-refresh.js",
  "app/commit-dialog.js",
  "app/commit-download.js",
  "app/commit-bind.js",
  "app/router.js",
];

function lineCount(content) {
  return content.endsWith("\n")
    ? content.slice(0, -1).split("\n").length
    : content.split("\n").length;
}

function codeFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push.apply(out, codeFiles(full));
    } else if (/\.(?:js|css|html)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

test("index.html: части app/ идут перед bootstrap в порядке зависимостей", () => {
  const sources = scriptSources(readSite("index.html"));
  const bootstrap = sources.indexOf("app.js");
  assert.ok(bootstrap !== -1, "index.html должен подключать app.js");
  assert.equal(sources[bootstrap], "app.js");
  assert.equal(bootstrap, sources.length - 1, "app.js — последний classic script");
  assert.deepEqual(
    sources.slice(bootstrap - PARTS.length, bootstrap),
    PARTS,
    "части app/ должны идти непосредственно перед app.js в порядке зависимостей"
  );
  assert.deepEqual(
    sources.filter(function (name) { return name.indexOf("app/") === 0; }),
    PARTS,
    "все части app/ подключены ровно один раз"
  );
  assert.deepEqual(appSources(), { bootstrap: "app.js", parts: PARTS });

  // Всё, что нужно bootstrap, загружается раньше app-частей.
  const firstApp = bootstrap - PARTS.length;
  for (const name of ["config.js", "identity.js", "data.js", "patch.js", "comments.js",
    "vendor/highlight.min.js", "python-highlight.js", "scene-order.js", "code-diff.js"]) {
    const index = sources.indexOf(name);
    assert.ok(index !== -1, "index.html должен подключать " + name);
    assert.ok(index < firstApp, name + " должен идти до app-частей");
  }
  assert.ok(sources.indexOf("config.js") < sources.indexOf("identity.js"));
});

test("все JS-файлы site/app/ достижимы из index.html и наоборот", () => {
  const onDisk = fs
    .readdirSync(path.join(SITE, "app"))
    .filter(function (name) { return name.endsWith(".js"); })
    .map(function (name) { return "app/" + name; })
    .sort();
  assert.deepEqual(PARTS.slice().sort(), onDisk);
});

test("все кодовые файлы site, кроме data.js, меньше 500 строк", () => {
  for (const full of codeFiles(SITE)) {
    const relative = path.relative(SITE, full).replace(/\\/g, "/");
    if (relative === "data.js") {
      continue;
    }
    const lines = lineCount(fs.readFileSync(full, "utf8"));
    assert.ok(lines > 0, relative + ": пустой файл");
    assert.ok(lines < 500, relative + ": " + lines + " строк (нужно строго меньше 500)");
  }
});

test("синтаксис всех JS-файлов site проверяется vm.Script", () => {
  for (const full of codeFiles(SITE)) {
    if (!full.endsWith(".js")) {
      continue;
    }
    const relative = path.relative(SITE, full).replace(/\\/g, "/");
    assert.doesNotThrow(function () {
      new vm.Script(fs.readFileSync(full, "utf8"), { filename: "site/" + relative });
    }, "синтаксис " + relative);
  }
});

test("все app-части — classic IIFE в namespace LEARNING_APP", () => {
  for (const name of PARTS) {
    const source = readSite(name);
    assert.match(source, /^\(function \(root\) \{\n  "use strict";/, name + ": нет IIFE");
    assert.match(source, /root\.LEARNING_APP = root\.LEARNING_APP \|\| \{\};/, name);
    assert.ok(source.endsWith("})(window);\n"), name + ": нет classic-обёртки");
    assert.doesNotMatch(source, /^\s*import\s/m, name + ": import запрещён");
    assert.doesNotMatch(source, /^\s*export\s/m, name + ": export запрещён");
  }
  const bootstrap = readSite("app.js");
  assert.match(bootstrap, /^\(function \(root\) \{/, "app.js: нет IIFE");
  assert.match(bootstrap, /LEARNING_APP = root\.LEARNING_APP \|\| \{\};/, "app.js");
  assert.doesNotMatch(bootstrap, /\bimport\s|\bexport\s/);
});

test("VM без DOM: части загружаются по одной и отдают весь объявленный API", () => {
  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.console = console;
  vm.createContext(sandbox);
  let api = null;
  for (const name of PARTS) {
    vm.runInContext(readSite(name), sandbox, { filename: "site/" + name });
    api = sandbox.window.LEARNING_APP;
    assert.ok(api && typeof api === "object", name + ": LEARNING_APP не создан");
  }
  assert.equal(sandbox.window.LEARNING_APP, api, "namespace должен быть одним объектом");
  assert.equal(vm.runInContext("typeof document", sandbox), "undefined");

  const all = readAppSource();
  const functions = all.match(/^  function ([A-Za-z_$][\w$]*)\(/gm) || [];
  const variables = all.match(/^  var ([A-Za-z_$][\w$]*)/gm) || [];
  assert.ok(functions.length > 300, "в app-частях должны быть функции");
  for (const line of functions) {
    const name = /function ([A-Za-z_$][\w$]*)\(/.exec(line)[1];
    assert.equal(typeof api[name], "function", name + " не экспортирована в LEARNING_APP");
  }
  for (const line of variables) {
    const name = /var ([A-Za-z_$][\w$]*)/.exec(line)[1];
    if (name === "A") {
      // Локальная ссылка на namespace, а не экспортируемое состояние.
      continue;
    }
    assert.ok(name in api, name + " не экспортирована в LEARNING_APP");
  }

  // Чистые функции доступны без DOM; мутабельное состояние читается и
  // меняется через accessor, а не через копию значения.
  assert.equal(api.esc("<b>"), "&lt;b&gt;");
  assert.equal(api.plural(2, "файл", "файла", "файлов"), "файла");
  assert.deepEqual(Array.from(api.parseHashString("#/subject/s")), ["subject", "s"]);
  api.sidebarWidth = 333;
  assert.equal(api.sidebarWidth, 333);
  api.sidebarWidth = 280;
  assert.equal(typeof api.attachPromptPanel, "function");
  assert.equal(typeof api.renderRoute, "function");
  assert.equal(typeof api.attachCommitPanel, "function");

  assert.equal(typeof sandbox.document, "undefined", "загрузка частей не должна трогать DOM");
});

test("VM без DOM: bootstrap app.js не запускает страницу", () => {
  const sandbox = loadAppParts();
  // Если bootstrap всё-таки начнёт инициализацию, этот вызов упадёт.
  sandbox.LEARNING_APP.rehydrate = function () {
    throw new Error("bootstrap не должен выполняться без DOM");
  };
  assert.doesNotThrow(function () {
    vm.runInContext(readSite("app.js"), sandbox, { filename: "site/app.js" });
  });
  assert.equal(typeof sandbox.document, "undefined");
});

test("Node: require(app.js) без DOM ничего не инициализирует", () => {
  assert.equal(typeof globalThis.document, "undefined", "тест ожидает Node без DOM");
  const previous = globalThis.LEARNING_APP;
  delete globalThis.LEARNING_APP;
  delete require.cache[require.resolve("../app.js")];
  let exported;
  assert.doesNotThrow(function () {
    exported = require("../app.js");
  });
  assert.equal(typeof globalThis.document, "undefined");
  assert.equal(typeof globalThis.LEARNING_APP, "object");
  assert.equal(globalThis.LEARNING_APP.renderRoute, undefined, "bootstrap не объявляет API");
  assert.deepEqual(exported, {});
  if (previous === undefined) {
    delete globalThis.LEARNING_APP;
  } else {
    globalThis.LEARNING_APP = previous;
  }
});
