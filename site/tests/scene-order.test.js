"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const sceneOrder = require("../scene-order.js");

const FILES = [
  "data/s/c/scenes/00_title.py",
  "data/s/c/scenes/01_sequence.py",
  "data/s/c/scenes/02_definition.py",
  "data/s/c/scenes/03_example.py",
];

// Сцена из `data.js`: `_baseOrder` фиксирует её исходную позицию.
function scene(file, baseOrder) {
  return { file: file, _baseOrder: baseOrder };
}

function ordered(files) {
  return files.map(function (file) {
    return scene(file, FILES.indexOf(file));
  });
}

test("исходный порядок фрагментов не считается локальной правкой", () => {
  const scenes = ordered(FILES);

  assert.deepEqual(sceneOrder.baseFiles(scenes), FILES);
  assert.equal(sceneOrder.orderChanged(scenes), false);
});

test("перестановка первого фрагмента после второго помечает конспект изменённым", () => {
  // Ровно пользовательский сценарий: первый фрагмент перетащили после второго.
  const scenes = [
    scene(FILES[1], 1),
    scene(FILES[2], 2),
    scene(FILES[0], 0),
    scene(FILES[3], 3),
  ];

  assert.deepEqual(sceneOrder.baseFiles(scenes), FILES);
  assert.equal(sceneOrder.orderChanged(scenes), true);
});

test("перестановка нескольких фрагментов и возврат к исходному порядку", () => {
  const moved = [
    scene(FILES[2], 2),
    scene(FILES[0], 0),
    scene(FILES[3], 3),
    scene(FILES[1], 1),
  ];
  assert.equal(sceneOrder.orderChanged(moved), true);

  // Вернули ровно исходный порядок из data.js — метка снимается.
  assert.equal(sceneOrder.orderChanged(ordered(FILES)), false);
});

test("baseFiles восстанавливает исходный порядок из перемешанного массива", () => {
  const scenes = [
    scene(FILES[3], 3),
    scene(FILES[1], 1),
    scene(FILES[0], 0),
    scene(FILES[2], 2),
  ];

  assert.deepEqual(sceneOrder.baseFiles(scenes), FILES);
});

test("без _baseOrder порядок считается неизвестным, а не изменённым", () => {
  const scenes = [{ file: FILES[0] }, { file: FILES[1] }];

  assert.equal(sceneOrder.baseFiles(scenes), null);
  assert.equal(sceneOrder.orderChanged(scenes), false);
});

test("пустой конспект не считается изменённым", () => {
  assert.deepEqual(sceneOrder.baseFiles([]), []);
  assert.equal(sceneOrder.orderChanged([]), false);
  assert.equal(sceneOrder.orderChanged(null), false);
});

test("app.js: метка конспекта и подсказка о порядке используют фактический порядок", () => {
  const app = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");

  // Метка «изменён» не должна снова начать зависеть только от записи
  // sceneOrder в localStorage.
  assert.match(
    app,
    /function hasConspectLocalEdits\(conspect\) \{[\s\S]*?hasConspectTagEdit\(conspect\) \|\|\s*sceneOrderChanged\(conspect\) \|\|/
  );
  assert.match(
    app,
    /function renderSceneOrderHint\(conspect\) \{\s*if \(!sceneOrderChanged\(conspect\)\)/
  );
});

test("app.js: рядом с «изменён» есть кнопка «Сбросить», сброс работает из обоих мест", () => {
  const app = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");

  assert.match(
    app,
    /if \(sceneOrderChanged\(conspect\)\) \{\s*html \+= '<button type="button" class="button-link badge-reset" id="scene-order-reset-badge"/
  );
  assert.match(app, />Сбросить<\/button>/);
  assert.match(
    app,
    /\["scene-order-reset", "scene-order-reset-badge"\]\.forEach/
  );
});

test("style.css: кнопка «Сбросить» оформлена как ссылка размером с плашку", () => {
  const css = fs
    .readFileSync(path.join(__dirname, "..", "style.css"), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  const rule = /\.badge-reset\s*\{([^}]*)\}/.exec(css);

  assert.ok(rule, "нет правила .badge-reset");
  assert.match(rule[1], /font-size:\s*0\.76rem/);
});
