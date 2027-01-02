/*
 * Выбор файлов для патча: нормализация сырых сторов и фильтрация правок по
 * выбранным путям до слияния. Вход не мутируется.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(require("./text.js"));
  } else {
    var parts = root.LEARNING_PATCH_PARTS || (root.LEARNING_PATCH_PARTS = {});
    parts.edits = factory(parts.text);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (text) {
  "use strict";

  var isObject = text.isObject;

  // ---------------------------------------------------------------------
  // План: какие файлы меняются и какими должны стать. Сеть не нужна.
  // ---------------------------------------------------------------------

  function normalizeEdits(raw) {
    var source = isObject(raw) ? raw : {};
    function part(key) {
      return isObject(source[key]) ? source[key] : {};
    }
    return {
      subjectMeta: part("subjectMeta"),
      conspectMeta: part("conspectMeta"),
      conspectTags: part("conspectTags"),
      status: part("status"),
      sceneMeta: part("sceneMeta"),
      narration: part("narration"),
      code: part("code"),
      sceneOrder: part("sceneOrder"),
      localScenes: part("localScenes"),
      localSubjects: part("localSubjects"),
      localConspects: part("localConspects"),
    };
  }

  // Выбор файлов в панели коммита. `include` — список путей, которые должны
  // попасть в патч; null/не задан означает «все файлы», пустой список — ни
  // одного. Фильтруются сами правки, а не готовый отчёт: site/data.js
  // собирается из plan.subjects, поэтому он всегда соответствует выбору.
  function selectedPaths(include) {
    if (include === null || include === undefined || !Array.isArray(include)) {
      return null;
    }
    var selected = {};
    include.forEach(function (path) {
      if (typeof path === "string" && path) {
        selected[path] = true;
      }
    });
    return selected;
  }

  function filterEdits(edits, include) {
    var selected = selectedPaths(include);
    if (!selected) {
      return edits;
    }
    // Порядок фрагментов — групповая правка конспекта: выбранные
    // переименования тянут за собой весь порядок, поэтому правки сцен такого
    // конспекта не режем по одному файлу. Иначе переименование без правки
    // метаданных или наоборот дало бы несогласованный патч.
    var orderedDirs = {};
    Object.keys(edits.sceneOrder).forEach(function (dir) {
      if (Array.isArray(edits.sceneOrder[dir]) && edits.sceneOrder[dir].length) {
        orderedDirs[dir] = true;
      }
    });

    function inOrderedDir(file) {
      var path = String(file == null ? "" : file);
      return Object.keys(orderedDirs).some(function (dir) {
        return path.indexOf(dir + "/") === 0;
      });
    }

    // Копия без мутации входа: план не должен менять сырые сторы.
    function filterPart(key, pathFor, keepAll) {
      var source = edits[key];
      var target = {};
      Object.keys(source).forEach(function (name) {
        if (selected[pathFor(name)] || (keepAll && keepAll(name))) {
          target[name] = source[name];
        }
      });
      return target;
    }
    var result = {
      subjectMeta: filterPart("subjectMeta", function (dir) {
        return dir + "/subject.json";
      }),
      conspectMeta: filterPart("conspectMeta", function (dir) {
        return dir + "/conspect.json";
      }),
      conspectTags: filterPart("conspectTags", function (dir) {
        return dir + "/conspect.json";
      }),
      status: filterPart("status", function (dir) {
        return dir + "/conspect.json";
      }),
      sceneMeta: filterPart("sceneMeta", function (file) {
        return file;
      }, inOrderedDir),
      narration: filterPart("narration", function (file) {
        return file;
      }, inOrderedDir),
      code: filterPart("code", function (file) {
        return file;
      }, inOrderedDir),
      sceneOrder: {},
      localScenes: {},
      localSubjects: {},
      localConspects: filterPart("localConspects", function (dir) {
        return dir + "/conspect.json";
      }),
    };
    Object.keys(edits.sceneOrder).forEach(function (dir) {
      var list = edits.sceneOrder[dir];
      if (!Array.isArray(list) || !list.length) {
        return;
      }
      var kept = Object.keys(selected).some(function (path) {
        return path.indexOf(dir + "/") === 0;
      });
      if (kept) {
        result.sceneOrder[dir] = list;
      }
    });
    Object.keys(edits.localSubjects).forEach(function (key) {
      var record = edits.localSubjects[key];
      if (!isObject(record)) {
        return;
      }
      var id = typeof record.id === "string" ? record.id.trim() : "";
      if (selected["data/" + id + "/subject.json"]) {
        result.localSubjects[key] = record;
      }
    });
    // У черновиков один файл на запись: оставляем только выбранные пути,
    // а пустую группу убираем целиком.
    Object.keys(edits.localScenes).forEach(function (dir) {
      var list = edits.localScenes[dir];
      if (!Array.isArray(list)) {
        return;
      }
      if (orderedDirs[dir]) {
        result.localScenes[dir] = list;
        return;
      }
      var kept = list.filter(function (raw) {
        if (!isObject(raw) || typeof raw.id !== "string") {
          return false;
        }
        var id = raw.id.trim();
        return !!id && !!selected[dir + "/scenes/" + id + ".py"];
      });
      if (kept.length) {
        result.localScenes[dir] = kept;
      }
    });
    return result;
  }

  return {
    normalizeEdits: normalizeEdits,
    filterEdits: filterEdits,
  };

});
