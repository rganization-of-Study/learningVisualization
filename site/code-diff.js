/*
 * Построчный diff кода фрагмента для полос изменённых строк в редакторе.
 *
 * Сравнение идёт с исходником из репозитория (`scene.code`): накопленная
 * локальная правка в `codeEdits` тоже видна, пока пользователь не вернул
 * оригинал. Добавленные строки отмечаются полосой одного цвета, изменённые —
 * другого, удалённые — отметкой на границе. Если изменений нет, разметки нет.
 *
 * Модуль подключается отдельным <script> до app.js и отдаёт
 * window.LEARNING_CODE_DIFF. Чистые функции можно require() в Node.
 */
(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory();
  } else {
    root.LEARNING_CODE_DIFF = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // Предел расстояния редактирования для Myers diff. Обычная правка (ввод,
  // вставка или удаление нескольких строк) укладывается в единицы шагов даже
  // на длинном файле, поэтому diff остаётся быстрым. Если правка огромна
  // (например, заменён весь файл), выравнивание не строится: изменившийся
  // кусок помечается целиком, и редактор не зависает.
  var MAX_EDIT_DISTANCE = 800;

  function normalize(text) {
    return String(text === null || text === undefined ? "" : text).replace(
      /\r\n?/g,
      "\n"
    );
  }

  // Пустой файл — ноль строк для сравнения; интерфейс всё равно показывает
  // одну пустую строку, поэтому результат дополняется до неё.
  function splitLines(text) {
    var value = normalize(text);
    return value === "" ? [] : value.split("\n");
  }

  function displayCount(lineCount) {
    return Math.max(1, lineCount);
  }

  function emptyResult(currentLines) {
    var count = displayCount(currentLines.length);
    var lines = [];
    for (var index = 0; index < count; index += 1) {
      lines.push(null);
    }
    return {
      lineCount: count,
      lines: lines,
      runs: [],
      deletedAt: [],
      changed: false,
    };
  }

  // Myers diff: пары совпавших строк в порядке возрастания. Возвращает null,
  // если расстояние редактирования больше предела.
  function matchedPairs(left, right) {
    var n = left.length;
    var m = right.length;
    if (!n && !m) {
      return [];
    }
    if (!n || !m) {
      return [];
    }
    var max = n + m;
    var limit = Math.min(max, MAX_EDIT_DISTANCE);
    var v = new Int32Array(2 * max + 1);
    var offset = max;
    var trace = [];
    var finished = -1;
    for (var d = 0; d <= limit && finished === -1; d += 1) {
      // Строка следов хранит только k из [-d, d] с шагом 2.
      var row = new Int32Array(2 * d + 1);
      trace.push(row);
      for (var k = -d; k <= d; k += 2) {
        var x;
        if (k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])) {
          x = v[offset + k + 1];
        } else {
          x = v[offset + k - 1] + 1;
        }
        var y = x - k;
        while (x < n && y < m && left[x] === right[y]) {
          x += 1;
          y += 1;
        }
        v[offset + k] = x;
        row[k + d] = x;
        if (x >= n && y >= m) {
          finished = d;
          break;
        }
      }
    }
    if (finished === -1) {
      return null;
    }

    // Обратный проход по сохранённым строкам восстанавливает диагональные
    // совпадения; всё, что между ними, обработчик считает изменением.
    var pairs = [];
    var px = n;
    var py = m;
    for (var step = finished; step > 0; step -= 1) {
      var diagonal = px - py;
      var previous = trace[step - 1];
      var previousK;
      if (
        diagonal === -step ||
        (diagonal !== step &&
          previous[diagonal - 1 + (step - 1)] <
            previous[diagonal + 1 + (step - 1)])
      ) {
        previousK = diagonal + 1;
      } else {
        previousK = diagonal - 1;
      }
      var previousX = previous[previousK + (step - 1)];
      var previousY = previousX - previousK;
      while (px > previousX && py > previousY) {
        pairs.push([px - 1, py - 1]);
        px -= 1;
        py -= 1;
      }
      px = previousX;
      py = previousY;
    }
    while (px > 0 && py > 0) {
      pairs.push([px - 1, py - 1]);
      px -= 1;
      py -= 1;
    }
    pairs.reverse();
    return pairs;
  }

  // Пары «удалено/добавлено» в одном месте считаем изменением: так обычная
  // правка строки не выглядит как удаление плюс добавление. Лишние строки
  // с одной стороны остаются добавленными или удалёнными.
  function applyGap(statuses, deletedAt, baseStart, baseCount, currentStart, currentCount, offset) {
    var paired = Math.min(baseCount, currentCount);
    for (var index = 0; index < currentCount; index += 1) {
      statuses[offset + currentStart + index] =
        index < paired ? "modified" : "added";
    }
    if (baseCount > currentCount) {
      deletedAt.push(offset + currentStart + paired);
    }
  }

  function buildRuns(statuses) {
    var runs = [];
    var start = -1;
    var kind = null;
    for (var index = 0; index < statuses.length; index += 1) {
      var status = statuses[index];
      if (status !== kind) {
        if (kind !== null) {
          runs.push({ kind: kind, start: start, count: index - start });
        }
        kind = status;
        start = status === null ? -1 : index;
      }
    }
    if (kind !== null) {
      runs.push({ kind: kind, start: start, count: statuses.length - start });
    }
    return runs;
  }

  function diffLines(baseText, currentText) {
    var base = normalize(baseText);
    var current = normalize(currentText);
    var baseLines = splitLines(base);
    var currentLines = splitLines(current);
    if (base === current) {
      return emptyResult(currentLines);
    }

    var statuses = [];
    var count = displayCount(currentLines.length);
    for (var index = 0; index < count; index += 1) {
      statuses.push(null);
    }
    var deletedAt = [];

    // Общий префикс и суффикс не участвуют в выравнивании: при обычном вводе
    // изменившийся кусок остаётся маленьким даже в длинном файле.
    var prefix = 0;
    var maxPrefix = Math.min(baseLines.length, currentLines.length);
    while (
      prefix < maxPrefix &&
      baseLines[prefix] === currentLines[prefix]
    ) {
      prefix += 1;
    }
    var suffix = 0;
    var maxSuffix = Math.min(
      baseLines.length - prefix,
      currentLines.length - prefix
    );
    while (
      suffix < maxSuffix &&
      baseLines[baseLines.length - 1 - suffix] ===
        currentLines[currentLines.length - 1 - suffix]
    ) {
      suffix += 1;
    }

    var baseMiddle = baseLines.slice(prefix, baseLines.length - suffix);
    var currentMiddle = currentLines.slice(prefix, currentLines.length - suffix);
    var pairs = matchedPairs(baseMiddle, currentMiddle);
    if (pairs === null) {
      // Правка слишком велика для точного выравнивания: честно помечаем
      // весь изменившийся кусок, не строя квадратичную таблицу.
      pairs = [];
    }

    var baseIndex = 0;
    var currentIndex = 0;
    for (var pairIndex = 0; pairIndex < pairs.length; pairIndex += 1) {
      var pair = pairs[pairIndex];
      applyGap(
        statuses,
        deletedAt,
        baseIndex,
        pair[0] - baseIndex,
        currentIndex,
        pair[1] - currentIndex,
        prefix
      );
      baseIndex = pair[0] + 1;
      currentIndex = pair[1] + 1;
    }
    applyGap(
      statuses,
      deletedAt,
      baseIndex,
      baseMiddle.length - baseIndex,
      currentIndex,
      currentMiddle.length - currentIndex,
      prefix
    );

    var runs = buildRuns(statuses);
    return {
      lineCount: statuses.length,
      lines: statuses,
      runs: runs,
      deletedAt: deletedAt,
      changed: runs.length > 0 || deletedAt.length > 0,
    };
  }

  return {
    MAX_EDIT_DISTANCE: MAX_EDIT_DISTANCE,
    normalize: normalize,
    splitLines: splitLines,
    diffLines: diffLines,
  };
});
