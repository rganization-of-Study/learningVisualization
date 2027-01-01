"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SITE = path.resolve(__dirname, "..");

function patchApi() {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(SITE, "patch.js"), "utf8"), sandbox, {
    filename: "site/patch.js",
  });
  return sandbox.window.LEARNING_PATCH;
}

function plan(excluded) {
  return patchApi().plan({
    base: { schema: 1, subjects: [] },
    edits: {},
    excluded: excluded || {},
    config: { owner: "o", repo: "r", branch: "main" },
  });
}

test("порядок фрагментов — локальная правка без файлов патча", () => {
  const result = plan({
    sceneOrder: {
      "data/s/c": ["data/s/c/scenes/01_b.py", "data/s/c/scenes/00_a.py"],
    },
  });

  assert.equal(result.files.length, 0);
  assert.equal(result.excluded.length, 1);
  assert.equal(result.excluded[0].kind, "order");
});

test("оформление не считается правкой данных для кнопки коммита", () => {
  const result = plan({ presentation: true });

  assert.equal(result.excluded.length, 1);
  assert.equal(result.excluded[0].kind, "presentation");
});

test("app.js: кнопка коммита учитывает локальные правки, которых нет в патче", () => {
  const app = fs.readFileSync(path.join(SITE, "app.js"), "utf8");

  assert.match(app, /function commitLocalOnlyCount\(plan\)/);
  assert.match(app, /var localOnly = commitLocalOnlyCount\(plan\);/);
  // Панель должна открываться и тогда, когда файлов для патча нет: иначе
  // пользователь не увидит объяснение из «Не войдут в патч».
  assert.match(
    app,
    /if \(!plan \|\| \(!plan\.files\.length && !commitLocalOnlyCount\(plan\)\)\)/
  );
  assert.match(
    app,
    /В патч нечего включить: изменения хранятся только в браузере\./
  );
});
