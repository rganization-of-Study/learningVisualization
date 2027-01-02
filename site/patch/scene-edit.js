/*
 * Правка литеральных значений SCENE_META: меняются только значения,
 * остальной текст файла сцены остаётся как был.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(require("./text.js"), require("./scene.js"));
  } else {
    var parts = root.LEARNING_PATCH_PARTS || (root.LEARNING_PATCH_PARTS = {});
    parts.sceneEdit = factory(parts.text, parts.scene);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (text, scene) {
  "use strict";

  var hasOwn = text.hasOwn;
  var leadingIndent = text.leadingIndent;
  var sceneInfo = scene.sceneInfo;

  // Python-литерал строки. JSON-экранирование совместимо с Python
  // (кроме экранирования «/», которого JSON.stringify не делает).
  function pyLiteral(value, indent, multiline) {
    var literal = JSON.stringify(String(value));
    if (!multiline || literal.length + indent.length <= 88) {
      return literal;
    }
    var inner = String(value);
    var chunks = [];
    var limit = Math.max(24, 72 - indent.length);
    while (inner.length > limit) {
      var cut = inner.lastIndexOf(" ", limit);
      if (cut < limit / 2) {
        // Длинное слово без пробелов режем по границе, иначе строка
        // останется без переноса.
        cut = limit - 1;
        chunks.push(inner.slice(0, cut));
        inner = inner.slice(cut);
        continue;
      }
      // Пробел остаётся в конце строки — так же свёрстаны существующие
      // многострочные значения SCENE_META.
      chunks.push(inner.slice(0, cut + 1));
      inner = inner.slice(cut + 1);
    }
    chunks.push(inner);
    return chunks
      .map(function (chunk) {
        return JSON.stringify(chunk);
      })
      .join("\n" + indent);
  }

  // Заменяет только литеральные значения SCENE_META, остальной файл не
  // трогает. Возвращает новый текст или null, если заменить не удалось.
  function patchSceneMeta(source, values) {
    var info = sceneInfo(source);
    if (!info.ok || !info.meta) {
      return null;
    }
    var edits = [];
    var missing = [];
    Object.keys(values).forEach(function (key) {
      if (!hasOwn(values, key)) {
        return;
      }
      if (hasOwn(info.spans, key)) {
        if (info.meta[key] === values[key]) {
          return;
        }
        var span = info.spans[key];
        var indent = leadingIndent(info.source, span.start);
        var original = info.source.slice(span.start, span.end);
        edits.push({
          start: span.start,
          end: span.end,
          text: pyLiteral(values[key], indent, original.indexOf("\n") !== -1),
        });
      } else {
        missing.push(key);
      }
    });
    var result = info.source;
    edits
      .sort(function (left, right) {
        return right.start - left.start;
      })
      .forEach(function (edit) {
        result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
      });
    if (missing.length && info.closeStart >= 0) {
      // Замены значений могли сдвинуть закрывающую скобку.
      var delta = 0;
      edits.forEach(function (edit) {
        if (edit.start < info.closeStart) {
          delta += edit.text.length - (edit.end - edit.start);
        }
      });
      var closeStart = info.closeStart + delta;
      var before = result.slice(0, closeStart);
      var trimmed = before.replace(/\s+$/, "");
      var entries = missing
        .map(function (key) {
          return (
            JSON.stringify(key) +
            ": " +
            pyLiteral(values[key], info.keyIndent, false)
          );
        })
        .join(",\n" + info.keyIndent);
      if (/[{\[]$/.test(trimmed)) {
        // Пустой словарь: добавляем записи отдельными строками.
        var closeIndent = leadingIndent(result, closeStart);
        result =
          result.slice(0, trimmed.length) +
          "\n" +
          info.keyIndent +
          entries +
          "\n" +
          closeIndent +
          result.slice(closeStart);
      } else {
        var separator = /,$/.test(trimmed) ? "\n" : ",\n";
        result =
          result.slice(0, trimmed.length) +
          separator +
          info.keyIndent +
          entries +
          result.slice(trimmed.length);
      }
    }
    return result;
  }

  return {
    patchSceneMeta: patchSceneMeta,
  };

});
