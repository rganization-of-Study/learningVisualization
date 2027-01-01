"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SITE = path.resolve(__dirname, "..");
const DIR = "data/s/c";
const FILES = [DIR + "/scenes/00_title.py", DIR + "/scenes/01_next.py"];

function patchApi() {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(SITE, "patch.js"), "utf8"), sandbox, {
    filename: "site/patch.js",
  });
  return sandbox.window.LEARNING_PATCH;
}

function scene(id, title, className) {
  return {
    id: id,
    file: DIR + "/scenes/" + id + ".py",
    class: className,
    title: title,
    summary: "Кратко.",
    narration: "",
    code:
      '"""Фрагмент."""\n\nfrom manim import *\n\nSCENE_META = {\n' +
      '    "title": "' + title + '",\n' +
      '    "summary": "Кратко.",\n' +
      "}\n\n\nclass " + className + "(Scene):\n    def construct(self):\n        pass\n",
  };
}

const BASE = {
  schema: 1,
  subjects: [
    {
      id: "s",
      dir: "data/s",
      title: "Предмет",
      description: "",
      conspectuses: [
        {
          id: "c",
          dir: DIR,
          title: "Конспект",
          description: "",
          status: "draft",
          tags: [],
          scenes: [
            scene("00_title", "Титул", "TitleScene"),
            scene("01_next", "Дальше", "NextScene"),
          ],
        },
      ],
    },
  ],
};

function plan(edits, include) {
  return patchApi().plan(
    {
      base: BASE,
      edits: edits || {},
      excluded: {},
      config: { owner: "o", repo: "r", branch: "main" },
    },
    include === undefined ? undefined : { include: include }
  );
}

function swappedOrder() {
  return { [DIR]: [FILES[1], FILES[0]] };
}

test("перестановка фрагментов становится переименованием в патче", () => {
  const result = plan({ sceneOrder: swappedOrder() });

  assert.deepEqual(
    Array.from(result.files, function (file) {
      return file.status;
    }),
    ["renamed", "renamed"]
  );
  assert.equal(result.files[0].path, DIR + "/scenes/00_next.py");
  assert.equal(result.files[0].from, FILES[1]);
  assert.equal(result.files[1].path, DIR + "/scenes/01_title.py");
  assert.equal(result.files[1].from, FILES[0]);
  assert.deepEqual(
    Array.from(result.subjects[0].conspects[0].scenes, function (item) {
      return item.id;
    }),
    ["00_next", "01_title"]
  );
  assert.equal(
    result.excluded.some(function (item) {
      return item.kind === "order";
    }),
    false
  );
  assert.ok(
    result.warnings.some(function (warning) {
      return /переименует файлы/.test(warning);
    })
  );
});

test("переименование с правкой метаданных несёт изменённое содержимое", async () => {
  const sceneMeta = {};
  sceneMeta[FILES[1]] = { title: "Новое имя" };
  const result = plan({ sceneOrder: swappedOrder(), sceneMeta: sceneMeta });
  const renamed = result.files.filter(function (file) {
    return file.from === FILES[1];
  })[0];

  assert.equal(renamed.path, DIR + "/scenes/00_next.py");
  assert.match(renamed.targetCode, /"title": "Новое имя"/);

  const report = await patchApi().build(result);
  const built = report.files.filter(function (file) {
    return file.path === renamed.path;
  })[0];

  assert.equal(built.status, "renamed");
  assert.match(built.patch, /rename from data\/s\/c\/scenes\/01_next\.py/);
  assert.match(built.patch, /rename to data\/s\/c\/scenes\/00_next\.py/);
  assert.match(built.patch, /\+    "title": "Новое имя"/);
  assert.ok(
    report.files.some(function (file) {
      return file.path === "site/data.js";
    })
  );

  const mailbox = patchApi().formatPatch(report, {
    type: "fix",
    title: "reorder scenes",
  });
  assert.match(mailbox, /Subject: \[PATCH\] fix: reorder scenes/);
  assert.match(mailbox, /rename from data\/s\/c\/scenes\/01_next\.py/);
});

test("выбор файлов сохраняет порядок целиком и правки его сцен", () => {
  const sceneMeta = {};
  sceneMeta[FILES[1]] = { title: "Новое имя" };
  const selected = [DIR + "/scenes/00_next.py", DIR + "/scenes/01_title.py"];
  const kept = plan({ sceneOrder: swappedOrder(), sceneMeta: sceneMeta }, selected);

  assert.equal(kept.files.length, 2);
  const scene = kept.subjects[0].conspects[0].scenes.filter(function (item) {
    return item.id === "00_next";
  })[0];
  assert.equal(scene.title, "Новое имя");

  const dropped = plan({ sceneOrder: swappedOrder() }, ["site/data.js"]);
  assert.equal(dropped.files.length, 0);
  assert.deepEqual(
    Array.from(dropped.subjects[0].conspects[0].scenes, function (item) {
      return item.id;
    }),
    ["00_title", "01_next"]
  );
});

test("оформление не считается правкой данных для кнопки коммита", () => {
  const result = plan({}, undefined);
  const withPresentation = patchApi().plan({
    base: BASE,
    edits: {},
    excluded: { presentation: true },
    config: { owner: "o", repo: "r", branch: "main" },
  });

  assert.equal(result.excluded.length, 0);
  assert.equal(withPresentation.excluded.length, 1);
  assert.equal(withPresentation.excluded[0].kind, "presentation");
});

test("app.js: кнопку коммита показывают и файлы патча, и пропущенные черновики", () => {
  const app = fs.readFileSync(path.join(SITE, "app.js"), "utf8");

  assert.match(app, /function commitPlanInfo\(plan\)/);
  assert.match(app, /return window\.LEARNING_PATCH\.commitPlanState\(plan\);/);
  assert.match(app, /var state = commitPlanInfo\(plan\);/);
  assert.match(app, /button\.hidden = !state\.visible;/);
  assert.match(app, /if \(!state\.visible\) \{/);
  assert.match(app, /"Коммит изменений: файлов в плане — " \+ count/);
  assert.match(app, /commitSetSkippedSummary\(\);/);
  assert.match(app, /commitFullPlan\.skipped && commitFullPlan\.skipped\.length/);
  assert.match(app, /"Пропущено: " \+ item/);
  assert.match(app, /В патч нечего включить: изменения хранятся только в браузере\./);
  assert.match(app, /function commitRenamePaths\(plan\)/);
  assert.match(app, /file\.status === "renamed"/);
  assert.match(app, /var locked = commitRenamePaths\(commitFullPlan\);/);
});
