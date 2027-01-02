/*
 * Базовый индекс по data.js и сортировка: заголовки, файлы сцен и
 * сохранённый пользователем порядок фрагментов.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(require("./text.js"));
  } else {
    var parts = root.LEARNING_PATCH_PARTS || (root.LEARNING_PATCH_PARTS = {});
    parts.order = factory(parts.text);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (text) {
  "use strict";

  var hasOwn = text.hasOwn;
  var basename = text.basename;

  function baseIndex(base) {
    var subjects = Array.isArray(base.subjects) ? base.subjects : [];
    var byDir = {};
    var conspects = {};
    var scenes = {};
    subjects.forEach(function (subject) {
      byDir[subject.dir] = subject;
      (subject.conspectuses || []).forEach(function (conspect) {
        conspects[conspect.dir] = conspect;
        (conspect.scenes || []).forEach(function (scene) {
          scenes[scene.file] = scene;
        });
      });
    });
    return {
      subjects: subjects,
      subjectByDir: byDir,
      conspectByDir: conspects,
      sceneByFile: scenes,
    };
  }

  function compareTitles(left, right) {
    var a = String(left.title || "").toLowerCase();
    var b = String(right.title || "").toLowerCase();
    if (a < b) {
      return -1;
    }
    if (a > b) {
      return 1;
    }
    if (left.dir < right.dir) {
      return -1;
    }
    if (left.dir > right.dir) {
      return 1;
    }
    return 0;
  }

  function compareSceneFiles(left, right) {
    var a = basename(left.file);
    var b = basename(right.file);
    if (a < b) {
      return -1;
    }
    if (a > b) {
      return 1;
    }
    return 0;
  }

  // Раскладывает сцены по сохранённому порядку так же, как app.js:
  // известные файлы идут по позициям списка, остальные — после них в исходном
  // порядке. Без списка сохраняется исходный порядок data.js.
  function sortSceneEntries(entries, order) {
    var list = Array.isArray(order) ? order : [];
    var positions = {};
    list.forEach(function (file, index) {
      if (typeof file === "string" && file && !hasOwn(positions, file)) {
        positions[file] = index;
      }
    });
    var hasOrder = list.length > 0;
    var sorted = entries.slice().sort(function (left, right) {
      var leftIndex = hasOrder && hasOwn(positions, left.file)
        ? positions[left.file]
        : Infinity;
      var rightIndex = hasOrder && hasOwn(positions, right.file)
        ? positions[right.file]
        : Infinity;
      if (leftIndex !== rightIndex) {
        return leftIndex - rightIndex;
      }
      return left.baseOrder - right.baseOrder;
    });
    return { entries: sorted, hasOrder: hasOrder };
  }

  return {
    baseIndex: baseIndex,
    compareTitles: compareTitles,
    compareSceneFiles: compareSceneFiles,
    sortSceneEntries: sortSceneEntries,
  };

});
