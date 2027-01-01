"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const diff = require("../code-diff.js");

function displayedLines(text) {
  return Math.max(1, String(text).split("\n").length);
}

function kinds(result) {
  return result.runs.map(function (run) {
    return run.kind + ":" + run.start + ":" + run.count;
  });
}

test("неизменённый код не даёт ни полос, ни отметок удаления", () => {
  const result = diff.diffLines("a\nb\nc", "a\nb\nc");

  assert.equal(result.changed, false);
  assert.deepEqual(result.runs, []);
  assert.deepEqual(result.deletedAt, []);
  assert.deepEqual(result.lines, [null, null, null]);
  assert.equal(result.lineCount, 3);
});

test("добавленные строки отмечаются в начале, середине и конце", () => {
  assert.deepEqual(kinds(diff.diffLines("a\nb", "new\na\nb")), ["added:0:1"]);
  assert.deepEqual(kinds(diff.diffLines("a\nb", "a\nnew\nb")), ["added:1:1"]);
  assert.deepEqual(kinds(diff.diffLines("a\nb", "a\nb\nnew")), ["added:2:1"]);
});

test("несколько добавленных строк объединяются в один отрезок", () => {
  const result = diff.diffLines("a\nb", "a\nx\ny\nb");

  assert.deepEqual(kinds(result), ["added:1:2"]);
  assert.deepEqual(result.lines, [null, "added", "added", null]);
});

test("изменённая строка помечается как modified, а не added", () => {
  const result = diff.diffLines("a\nb\nc", "a\nB!\nc");

  assert.deepEqual(kinds(result), ["modified:1:1"]);
  assert.deepEqual(result.deletedAt, []);
});

test("замена блока: пары строк — modified, лишняя строка — added", () => {
  const result = diff.diffLines("a\nb\nc\nd", "a\nX\nY\nZ\nd");

  assert.deepEqual(kinds(result), ["modified:1:2", "added:3:1"]);
  assert.deepEqual(result.deletedAt, []);
});

test("удалённая строка отмечается на границе, а не полосой", () => {
  const result = diff.diffLines("a\nb\nc", "a\nc");

  assert.deepEqual(result.runs, []);
  assert.deepEqual(result.deletedAt, [1]);
  assert.equal(result.changed, true);
});

test("удаление нескольких строк и удаление в конце файла", () => {
  assert.deepEqual(diff.diffLines("a\nb\nc\nd", "a\nd").deletedAt, [1]);
  assert.deepEqual(diff.diffLines("a\nb\nc", "a\nb").deletedAt, [2]);
  assert.deepEqual(diff.diffLines("a\nb", "a").deletedAt, [1]);
});

test("пустой файл: добавление всех строк и удаление всего содержимого", () => {
  const added = diff.diffLines("", "a\nb");
  assert.deepEqual(kinds(added), ["added:0:2"]);
  assert.equal(added.lineCount, 2);

  const removed = diff.diffLines("a\nb", "");
  assert.deepEqual(removed.runs, []);
  assert.deepEqual(removed.deletedAt, [0]);
  assert.equal(removed.lineCount, 1);

  const bothEmpty = diff.diffLines("", "");
  assert.equal(bothEmpty.changed, false);
  assert.equal(bothEmpty.lineCount, 1);
  assert.deepEqual(bothEmpty.lines, [null]);
});

test("отсутствие завершающего перевода строки — это изменение последней строки", () => {
  const removedNewline = diff.diffLines("a\nb\n", "a\nb");
  assert.deepEqual(removedNewline.runs, []);
  assert.deepEqual(removedNewline.deletedAt, [2]);
  assert.equal(removedNewline.lineCount, displayedLines("a\nb"));

  const addedNewline = diff.diffLines("a\nb", "a\nb\n");
  assert.deepEqual(kinds(addedNewline), ["added:2:1"]);
  assert.equal(addedNewline.lineCount, displayedLines("a\nb\n"));
});

test("CRLF нормализуется и не даёт ложных изменений", () => {
  const result = diff.diffLines("a\r\nb\r\n", "a\nb\n");

  assert.equal(result.changed, false);
  assert.equal(result.lineCount, 3);
});

test("lineCount всегда совпадает с числом строк, которое показывает редактор", () => {
  const samples = ["", "a", "a\n", "a\nb", "a\nb\n", "\n", "\n\n"];
  for (const sample of samples) {
    assert.equal(
      diff.diffLines("base", sample).lineCount,
      displayedLines(sample),
      JSON.stringify(sample)
    );
  }
});

test("вставка и удаление строк в середине длинного файла — точечный diff", () => {
  const base = [];
  for (let index = 0; index < 5000; index += 1) {
    base.push("line " + index);
  }
  const current = base.slice();
  current.splice(2500, 1, "line 2500 changed", "inserted");
  current.splice(4000, 1);

  const started = Date.now();
  const result = diff.diffLines(base.join("\n"), current.join("\n"));
  const elapsed = Date.now() - started;

  assert.equal(result.changed, true);
  assert.deepEqual(kinds(result), ["modified:2500:1", "added:2501:1"]);
  assert.deepEqual(result.deletedAt, [4000]);
  assert.ok(elapsed < 1000, "diff длинного файла не должен быть квадратичным: " + elapsed + "ms");
});

test("огромный изменённый блок не выравнивается и помечается целиком", () => {
  const base = [];
  const current = [];
  for (let index = 0; index < 500; index += 1) {
    base.push("old " + index);
    current.push("new " + index);
  }

  const started = Date.now();
  const result = diff.diffLines(base.join("\n"), current.join("\n"));
  const elapsed = Date.now() - started;

  assert.equal(result.changed, true);
  assert.equal(result.lineCount, 500);
  assert.equal(result.runs.length, 1);
  assert.equal(result.runs[0].kind, "modified");
  assert.equal(result.runs[0].count, 500);
  assert.ok(elapsed < 1000, "fallback должен быть быстрым: " + elapsed + "ms");
});

test("splitLines: пустой файл — ноль строк, непустой — без потери хвоста", () => {
  assert.deepEqual(diff.splitLines(""), []);
  assert.deepEqual(diff.splitLines("a\nb\n"), ["a", "b", ""]);
  assert.deepEqual(diff.splitLines(null), []);
});
