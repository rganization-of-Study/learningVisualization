/*
 * Текстовые помощники патч-генератора: нормализация строк, тегов и кода,
 * имена файлов сцен и отступ строки. Не зависят от DOM и сети.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory();
  } else {
    var parts = root.LEARNING_PATCH_PARTS || (root.LEARNING_PATCH_PARTS = {});
    parts.text = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function hasOwn(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  }

  function isObject(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }

  function text(value, fallback) {
    return typeof value === "string" ? value : fallback;
  }

  // Значение правки: пустая строка означает «вернуть исходное».
  function editedText(value, fallback) {
    return typeof value === "string" && value.trim() ? value.trim() : fallback;
  }

  function normalizeTag(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeTags(tags) {
    var result = [];
    if (!Array.isArray(tags)) {
      return result;
    }
    tags.forEach(function (tag) {
      var value = normalizeTag(tag);
      if (value) {
        result.push(value);
      }
    });
    return result;
  }

  function sameTags(left, right) {
    if (left.length !== right.length) {
      return false;
    }
    for (var index = 0; index < left.length; index += 1) {
      if (left[index] !== right[index]) {
        return false;
      }
    }
    return true;
  }

  function normalizeCode(value) {
    return String(value === null || value === undefined ? "" : value).replace(
      /\r\n?/g,
      "\n"
    );
  }

  function trimCodeEnd(value) {
    return normalizeCode(value).replace(/\s+$/, "");
  }

  function basename(path) {
    var parts = String(path).split("/");
    return parts[parts.length - 1];
  }

  function stem(path) {
    var name = basename(path);
    return name.slice(0, -3);
  }

  // Фрагмент — файл `NN_slug.py`: префикс задаёт порядок, slug — имя сцены.
  // Перестановка меняет только префикс, поэтому переименование сохраняет slug.
  function scenePrefix(id) {
    var match = /^(\d+_)/.exec(String(id == null ? "" : id));
    return match ? match[1] : "";
  }

  function sceneSlug(id) {
    var match = /^\d+_(.+)$/.exec(String(id == null ? "" : id));
    return match ? match[1] : String(id == null ? "" : id);
  }

  function padScenePrefix(index) {
    var value = String(index);
    while (value.length < 2) {
      value = "0" + value;
    }
    return value + "_";
  }

  function leadingIndent(source, position) {
    var lineStart = source.lastIndexOf("\n", position - 1) + 1;
    var match = /^[ \t]*/.exec(source.slice(lineStart, position));
    return match ? match[0] : "";
  }

  return {
    hasOwn: hasOwn,
    isObject: isObject,
    text: text,
    editedText: editedText,
    normalizeTag: normalizeTag,
    normalizeTags: normalizeTags,
    sameTags: sameTags,
    normalizeCode: normalizeCode,
    trimCodeEnd: trimCodeEnd,
    basename: basename,
    stem: stem,
    scenePrefix: scenePrefix,
    sceneSlug: sceneSlug,
    padScenePrefix: padScenePrefix,
    leadingIndent: leadingIndent,
  };

});
