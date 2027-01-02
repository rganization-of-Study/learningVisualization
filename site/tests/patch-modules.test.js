"use strict";

// Структура патч-генератора: index.html — манифест classic-script частей.
// В браузере части собираются в namespace LEARNING_PATCH_PARTS, а агрегатор
// patch.js отдаёт window.LEARNING_PATCH. В Node require() агрегатора
// собирает тот же публичный объект; DOM при загрузке частей не нужен.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const {
  SITE,
  readSite,
  scriptSources,
  patchSources,
  loadPatchApi,
  loadPatchSandbox,
} = require("./helpers/patch-api.js");

const PARTS = patchSources().parts;
const PART_KEYS = [
  "constants", "text", "python", "scene", "sceneEdit", "json", "diff", "edits",
  "order", "planContext", "planSubjects", "planConspects", "planScenes",
  "planFiles", "planExcluded", "plan", "build", "format", "status",
];
const API_KEYS = [
  "plan",
  "build",
  "formatPatch",
  "fileName",
  "statusLabel",
  "countLabel",
  "commitPlanState",
  "commitTypes",
  "subjectLimit",
  "scopeLimit",
  "formatSubject",
  "normalizeScope",
  "subjectPrefix",
  "sceneInfo",
];
const SCENE = [
  '"""Фрагмент."""',
  "",
  "from manim import *",
  "",
  "SCENE_META = {",
  '    "title": "Тема",',
  '    "summary": "Кратко.",',
  "}",
  "",
  "",
  "class DemoScene(Scene):",
  "    def construct(self):",
  "        pass",
  "",
].join("\n");

function lineCount(content) {
  return content.endsWith("\n")
    ? content.slice(0, -1).split("\n").length
    : content.split("\n").length;
}

test("index.html: части patch/ идут перед агрегатором в порядке зависимостей", () => {
  const sources = scriptSources(readSite("index.html"));
  const aggregator = sources.indexOf("patch.js");
  assert.ok(aggregator !== -1, "index.html должен подключать patch.js");
  assert.equal(
    sources.filter(function (name) { return name === "patch.js"; }).length,
    1,
    "агрегатор подключается один раз"
  );
  assert.deepEqual(
    sources.slice(aggregator - PARTS.length, aggregator),
    PARTS,
    "части должны идти непосредственно перед patch.js в порядке зависимостей"
  );
  assert.deepEqual(
    sources.filter(function (name) { return name.indexOf("patch/") === 0; }),
    PARTS,
    "все части patch/ подключены ровно один раз"
  );

  const app = sources.indexOf("app.js");
  assert.ok(app !== -1, "index.html должен подключать app.js");
  assert.ok(aggregator < app, "patch.js должен идти до app.js");
  for (const part of PARTS) {
    assert.ok(sources.indexOf(part) < app, part + " должен идти до app.js");
  }
});

test("все JS-файлы site/patch/ достижимы из index.html и наоборот", () => {
  const onDisk = fs
    .readdirSync(path.join(SITE, "patch"))
    .filter(function (name) { return name.endsWith(".js"); })
    .map(function (name) { return "patch/" + name; })
    .sort();
  assert.deepEqual(PARTS.slice().sort(), onDisk);
});

test("patch.js, его части, helper и тесты меньше 500 строк", () => {
  const files = ["patch.js", "tests/helpers/patch-api.js", "tests/patch-modules.test.js"]
    .concat(PARTS)
    .concat([
      "tests/commit-local.test.js",
      "tests/commit-drafts.test.js",
      "tests/identity.test.js",
    ]);
  for (const name of files) {
    const lines = lineCount(readSite(name));
    assert.ok(lines > 0, name + ": пустой файл");
    assert.ok(lines < 500, name + ": " + lines + " строк (нужно строго меньше 500)");
  }
});

test("Node: require(patch.js) отдаёт прежний публичный объект без DOM", () => {
  assert.equal(typeof globalThis.document, "undefined", "тест ожидает Node без DOM");
  assert.equal(typeof globalThis.window, "undefined", "тест ожидает Node без window");
  const api = require("../patch.js");
  assert.equal(require("../patch.js"), api, "CommonJS-модуль кэшируется");
  assert.deepEqual(Object.keys(api), API_KEYS);
  for (const key of [
    "plan", "build", "formatPatch", "fileName", "commitPlanState",
    "formatSubject", "normalizeScope", "subjectPrefix", "sceneInfo",
  ]) {
    assert.equal(typeof api[key], "function", key);
  }
  assert.deepEqual(
    Array.from(api.commitTypes, function (item) { return item.id; }),
    ["feat", "fix", "docs", "style", "refactor", "perf", "chore"]
  );
  assert.equal(api.subjectLimit, 72);
  assert.equal(api.scopeLimit, 20);
  assert.equal(api.formatSubject("feat", "test", "data"), "feat(data): test");
  assert.equal(api.normalizeScope(" data "), "data");
  const info = api.sceneInfo(SCENE);
  assert.equal(info.ok, true);
  assert.equal(info.className, "DemoScene");
  const planned = api.plan({
    base: { subjects: [] },
    edits: {},
    excluded: {},
    config: { owner: "o", repo: "r", branch: "main" },
  });
  assert.equal(planned.files.length, 0);
  assert.equal(planned.editCount, 0);
});

test("браузер без CommonJS: части и агрегатор дают window.LEARNING_PATCH", () => {
  // Date — тот же конструктор, что и у теста: иначе Date из другого realm не
  // проходит instanceof Date внутри vm и fileName возьмёт текущие часы.
  const sandbox = loadPatchSandbox({ Date: Date });
  assert.equal(vm.runInContext("typeof module", sandbox), "undefined");
  assert.equal(vm.runInContext("typeof require", sandbox), "undefined");
  assert.deepEqual(Object.keys(sandbox.LEARNING_PATCH_PARTS), PART_KEYS);
  const api = sandbox.window.LEARNING_PATCH;
  assert.ok(api, "window.LEARNING_PATCH должен быть определён");
  assert.deepEqual(Array.from(Object.keys(api)), API_KEYS);
  for (const key of [
    "plan", "build", "formatPatch", "fileName", "statusLabel", "countLabel",
    "commitPlanState", "formatSubject", "normalizeScope", "subjectPrefix",
    "sceneInfo",
  ]) {
    assert.equal(typeof api[key], "function", key);
  }
  assert.deepEqual(
    Array.from(api.commitTypes, function (item) { return item.id; }),
    ["feat", "fix", "docs", "style", "refactor", "perf", "chore"]
  );
  assert.equal(api.formatSubject("fix", "test", "scenes"), "fix(scenes): test");
  assert.equal(api.fileName(new Date(2027, 0, 2, 3, 4, 5), "demo"), "demo-20270102-0304.patch");
  const info = api.sceneInfo(SCENE);
  assert.equal(info.ok, true);
  assert.equal(info.className, "DemoScene");
  assert.equal(api.statusLabel("renamed"), "переименован");
  assert.equal(api.countLabel(3, 1), "+3 / −1");
  assert.equal(api.plan({ base: { subjects: [] }, edits: {} }).files.length, 0);
});

test("агрегатор без части называет недостающую часть", () => {
  const sandbox = {};
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  const sources = patchSources();
  for (const name of sources.parts) {
    if (name === "patch/status.js") {
      continue;
    }
    vm.runInContext(readSite(name), sandbox, { filename: "site/" + name });
  }
  assert.throws(function () {
    vm.runInContext(readSite(sources.aggregator), sandbox, {
      filename: "site/" + sources.aggregator,
    });
  }, /не загружены части.*status/);
});
