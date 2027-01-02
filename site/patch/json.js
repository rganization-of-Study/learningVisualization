/*
 * JSON: разбор верхнего уровня и точечная замена литералов с сохранением
 * исходного форматирования. Полная пересборка — только как запасной путь.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(require("./text.js"), require("./constants.js"));
  } else {
    var parts = root.LEARNING_PATCH_PARTS || (root.LEARNING_PATCH_PARTS = {});
    parts.json = factory(parts.text, parts.constants);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (text, constants) {
  "use strict";

  var hasOwn = text.hasOwn;
  var leadingIndent = text.leadingIndent;
  var JSON_INDENT = constants.JSON_INDENT;

  // ---------------------------------------------------------------------
  // JSON: разбор верхнего уровня и точечная замена литералов.
  // ---------------------------------------------------------------------

  function skipJsonString(source, index) {
    var current = index + 1;
    while (current < source.length) {
      var ch = source.charAt(current);
      if (ch === "\\") {
        current += 2;
        continue;
      }
      if (ch === '"') {
        return current + 1;
      }
      current += 1;
    }
    return -1;
  }

  function skipJsonValue(source, index) {
    var ch = source.charAt(index);
    if (ch === '"') {
      return skipJsonString(source, index);
    }
    if (ch === "{" || ch === "[") {
      var depth = 0;
      var current = index;
      while (current < source.length) {
        var value = source.charAt(current);
        if (value === '"') {
          current = skipJsonString(source, current);
          if (current < 0) {
            return -1;
          }
          continue;
        }
        if (value === "{" || value === "[") {
          depth += 1;
        } else if (value === "}" || value === "]") {
          depth -= 1;
          if (depth === 0) {
            return current + 1;
          }
        }
        current += 1;
      }
      return -1;
    }
    var end = index;
    while (end < source.length && ",}] \n\r\t".indexOf(source.charAt(end)) === -1) {
      end += 1;
    }
    return end > index ? end : -1;
  }

  // Возвращает {text, entries, end, closeStart, lastValueEnd} для верхнего
  // JSON-объекта. entries[key] = {start, end, value}.
  function scanJsonObject(source) {
    var index = 0;
    while (index < source.length && /\s/.test(source.charAt(index))) {
      index += 1;
    }
    if (source.charAt(index) !== "{") {
      return null;
    }
    var entries = {};
    var order = [];
    var lastValueEnd = -1;
    index += 1;
    while (index < source.length) {
      while (index < source.length && /\s/.test(source.charAt(index))) {
        index += 1;
      }
      if (source.charAt(index) === "}") {
        return {
          text: source,
          entries: entries,
          order: order,
          closeStart: index,
          lastValueEnd: lastValueEnd,
          end: index + 1,
        };
      }
      if (source.charAt(index) !== '"') {
        return null;
      }
      var keyEnd = skipJsonString(source, index);
      if (keyEnd < 0) {
        return null;
      }
      var key;
      try {
        key = JSON.parse(source.slice(index, keyEnd));
      } catch (error) {
        return null;
      }
      index = keyEnd;
      while (index < source.length && /\s/.test(source.charAt(index))) {
        index += 1;
      }
      if (source.charAt(index) !== ":") {
        return null;
      }
      index += 1;
      while (index < source.length && /\s/.test(source.charAt(index))) {
        index += 1;
      }
      var valueEnd = skipJsonValue(source, index);
      if (valueEnd < 0) {
        return null;
      }
      var raw = source.slice(index, valueEnd);
      var parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (error) {
        return null;
      }
      entries[key] = { start: index, end: valueEnd, value: parsed };
      order.push(key);
      lastValueEnd = valueEnd;
      index = valueEnd;
      while (index < source.length && /\s/.test(source.charAt(index))) {
        index += 1;
      }
      if (source.charAt(index) === ",") {
        index += 1;
        continue;
      }
      if (source.charAt(index) === "}") {
        return {
          text: source,
          entries: entries,
          order: order,
          closeStart: index,
          lastValueEnd: lastValueEnd,
          end: index + 1,
        };
      }
      return null;
    }
    return null;
  }

  function jsonValueText(value, original, position) {
    if (Array.isArray(value)) {
      if (!value.length) {
        return "[]";
      }
      var serialized = value.map(function (item) {
        return JSON.stringify(item);
      });
      if (original && original.indexOf("\n") !== -1) {
        var indent = leadingIndent(original, position);
        return (
          "[\n" +
          serialized
            .map(function (item) {
              return indent + JSON_INDENT + item;
            })
            .join(",\n") +
          "\n" +
          indent +
          "]"
        );
      }
      return "[" + serialized.join(", ") + "]";
    }
    return JSON.stringify(value);
  }

  function patchJsonText(source, fields) {
    var scanned = scanJsonObject(source);
    if (!scanned) {
      return null;
    }
    var edits = [];
    var missing = [];
    Object.keys(fields).forEach(function (key) {
      if (!hasOwn(fields, key)) {
        return;
      }
      if (hasOwn(scanned.entries, key)) {
        var entry = scanned.entries[key];
        var replacement = jsonValueText(fields[key], entry.text ||
          source.slice(entry.start, entry.end), entry.start);
        if (replacement !== source.slice(entry.start, entry.end)) {
          edits.push({ start: entry.start, end: entry.end, text: replacement });
        }
      } else {
        missing.push(key);
      }
    });
    var result = source;
    edits
      .sort(function (left, right) {
        return right.start - left.start;
      })
      .forEach(function (edit) {
        result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
      });
    if (missing.length) {
      var closeStart = scanned.closeStart;
      var delta = 0;
      edits.forEach(function (edit) {
        if (edit.start < closeStart) {
          delta += edit.text.length - (edit.end - edit.start);
        }
      });
      closeStart += delta;
      var keyIndent = scanned.order.length
        ? leadingIndent(source, scanned.entries[scanned.order[0]].start)
        : JSON_INDENT;
      var insert = "";
      var hasEntries = !/\{\s*$/.test(
        result.slice(0, closeStart).replace(/\s+$/, "")
      );
      missing.forEach(function (key, index) {
        insert += index === 0 && !hasEntries ? "\n" : ",\n";
        insert +=
          keyIndent +
          JSON.stringify(key) +
          ": " +
          jsonValueText(fields[key], "", 0);
      });
      var before = result.slice(0, closeStart).replace(/\s+$/, "");
      var tail = result.slice(before.length, closeStart);
      result = before + insert + tail + result.slice(closeStart);
    }
    return result;
  }

  function renderJsonFile(kind, values) {
    var object;
    if (kind === "subject") {
      object = {
        title: values.title,
        description: values.description,
      };
    } else {
      object = {
        title: values.title,
        description: values.description,
        status: values.status,
        tags: values.tags,
      };
    }
    return JSON.stringify(object, null, 2) + "\n";
  }

  return {
    patchJsonText: patchJsonText,
    renderJsonFile: renderJsonFile,
  };

});
