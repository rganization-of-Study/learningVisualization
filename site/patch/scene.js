/*
 * Разбор сцены Manim: классы-наследники Scene, литеральный SCENE_META и
 * границы его значений. Ошибки повторяют требования tools/check_data.py.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(require("./text.js"), require("./constants.js"), require("./python.js"));
  } else {
    var parts = root.LEARNING_PATCH_PARTS || (root.LEARNING_PATCH_PARTS = {});
    parts.scene = factory(parts.text, parts.constants, parts.python);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (text, constants, python) {
  "use strict";

  var hasOwn = text.hasOwn;
  var normalizeCode = text.normalizeCode;
  var leadingIndent = text.leadingIndent;
  var SCENE_BASES = constants.SCENE_BASES;
  var nextSignificant = python.nextSignificant;
  var literalEnd = python.literalEnd;
  var scanPyTokens = python.scanPyTokens;

  // Разбирает литеральный словарь SCENE_META. Возвращает описание или null.
  function parseMetaDict(tokens, openIndex) {
    var meta = {};
    var spans = {};
    var order = [];
    var index = openIndex + 1;
    var closeStart = -1;
    var lastValueEnd = -1;
    while (index < tokens.length) {
      index = nextSignificant(tokens, index);
      if (index >= tokens.length) {
        break;
      }
      var token = tokens[index];
      if (token.type === "op" && token.value === "}") {
        closeStart = token.start;
        return {
          meta: meta,
          spans: spans,
          order: order,
          closeStart: closeStart,
          lastValueEnd: lastValueEnd,
        };
      }
      if (token.type !== "string") {
        return null;
      }
      var key = token.value;
      if (key === null) {
        return null;
      }
      index = nextSignificant(tokens, index + 1);
      if (
        index >= tokens.length ||
        tokens[index].type !== "op" ||
        tokens[index].value !== ":"
      ) {
        return null;
      }
      index = nextSignificant(tokens, index + 1);
      if (index >= tokens.length) {
        return null;
      }
      var valueToken = tokens[index];
      if (valueToken.type === "string") {
        var first = valueToken;
        var last = valueToken;
        var value = valueToken.value;
        if (valueToken.value === null) {
          return null;
        }
        index += 1;
        while (index < tokens.length) {
          var next = nextSignificant(tokens, index);
          if (next >= tokens.length || tokens[next].type !== "string") {
            break;
          }
          if (tokens[next].value === null) {
            return null;
          }
          value += tokens[next].value;
          last = tokens[next];
          index = next + 1;
        }
        meta[key] = value;
        spans[key] = { start: first.start, end: last.end };
        order.push(key);
        lastValueEnd = last.end;
      } else {
        var end = literalEnd(tokens, index);
        if (end < 0) {
          return null;
        }
        lastValueEnd = tokens[end - 1] ? tokens[end - 1].end : tokens[index].end;
        index = end;
      }
      index = nextSignificant(tokens, index);
      if (index >= tokens.length) {
        return null;
      }
      if (tokens[index].type === "op" && tokens[index].value === ",") {
        index += 1;
        continue;
      }
      if (tokens[index].type === "op" && tokens[index].value === "}") {
        closeStart = tokens[index].start;
        return {
          meta: meta,
          spans: spans,
          order: order,
          closeStart: closeStart,
          lastValueEnd: lastValueEnd,
        };
      }
      return null;
    }
    return null;
  }

  // Полный разбор сцены: классы-наследники Scene, SCENE_META и его границы.
  function sceneInfo(code) {
    var source = normalizeCode(code);
    var scanned = scanPyTokens(source);
    if (!scanned.ok) {
      return {
        ok: false,
        errors: [scanned.error || "не удалось разобрать файл"],
        classes: [],
        meta: null,
        spans: null,
      };
    }
    var tokens = scanned.tokens;
    var classes = [];
    var metaResult = null;
    var depth = 0;
    for (var index = 0; index < tokens.length; index += 1) {
      var token = tokens[index];
      if (token.type === "op") {
        if (token.value === "(" || token.value === "[" || token.value === "{") {
          depth += 1;
        } else if (
          token.value === ")" ||
          token.value === "]" ||
          token.value === "}"
        ) {
          depth = Math.max(0, depth - 1);
        }
        continue;
      }
      if (depth !== 0 || token.type !== "name") {
        continue;
      }
      // check_data.py смотрит только ast.Module.body: объявление должно
      // начинаться с нулевого столбца, иначе это код внутри функции/класса.
      if (leadingIndent(source, token.start) !== "") {
        continue;
      }
      if (token.value === "class") {
        var classInfo = readClassHeader(tokens, index);
        if (classInfo) {
          classes.push(classInfo);
          index = classInfo.end - 1;
        }
      } else if (token.value === "SCENE_META") {
        var assignment = readMetaAssignment(tokens, index);
        if (assignment) {
          metaResult = assignment;
          index = assignment.end - 1;
        }
      }
    }
    var classNames = classes
      .filter(function (item) {
        return item.scene;
      })
      .map(function (item) {
        return item.name;
      });
    var errors = [];
    var meta = metaResult ? metaResult.meta : null;
    if (!metaResult) {
      errors.push("не найден литеральный словарь SCENE_META");
    }
    if (classNames.length !== 1) {
      errors.push(
        "ожидается ровно один класс-наследник Scene, найдено " +
          classNames.length
      );
    }
    var metaOk = true;
    if (meta) {
      ["title", "summary"].forEach(function (key) {
        if (typeof meta[key] !== "string" || !meta[key].trim()) {
          metaOk = false;
          errors.push("поле SCENE_META «" + key + "» должно быть непустой строкой");
        }
      });
      if (hasOwn(meta, "narration")) {
        if (typeof meta.narration !== "string" || !meta.narration.trim()) {
          metaOk = false;
          errors.push("поле SCENE_META «narration» должно быть непустой строкой");
        }
      }
    }
    var keyIndent =
      metaResult && metaResult.order.length
        ? leadingIndent(source, metaResult.spans[metaResult.order[0]].start)
        : "    ";
    return {
      ok: !!metaResult && metaOk && classNames.length === 1,
      errors: errors,
      classes: classNames,
      className: classNames.length === 1 ? classNames[0] : "",
      meta: meta,
      spans: metaResult ? metaResult.spans : null,
      order: metaResult ? metaResult.order : [],
      keyIndent: keyIndent,
      closeStart: metaResult ? metaResult.closeStart : -1,
      lastValueEnd: metaResult ? metaResult.lastValueEnd : -1,
      source: source,
    };
  }

  // class Name(...) — интересуют только прямые базы из SCENE_BASES, как в
  // check_data.py. Возвращает {name, scene, end} или null.
  function readClassHeader(tokens, classIndex) {
    var index = nextSignificant(tokens, classIndex + 1);
    if (index >= tokens.length || tokens[index].type !== "name") {
      return null;
    }
    var name = tokens[index].value;
    index = nextSignificant(tokens, index + 1);
    if (
      index < tokens.length &&
      tokens[index].type === "op" &&
      tokens[index].value === "("
    ) {
      var bases = [];
      var current = "";
      var depth = 1;
      index += 1;
      while (index < tokens.length && depth > 0) {
        var token = tokens[index];
        if (token.type === "op") {
          if (token.value === "(" || token.value === "[" || token.value === "{") {
            depth += 1;
          } else if (
            token.value === ")" ||
            token.value === "]" ||
            token.value === "}"
          ) {
            depth -= 1;
            if (depth === 0) {
              if (current.trim()) {
                bases.push(current.trim());
              }
              break;
            }
          } else if (token.value === "," && depth === 1) {
            if (current.trim()) {
              bases.push(current.trim());
            }
            current = "";
            index += 1;
            continue;
          }
        }
        if (depth > 0 && token.type === "name") {
          current += token.value;
        } else if (depth > 0 && token.type === "op" && token.value === ".") {
          current += ".";
        }
        index += 1;
      }
      var scene = bases.some(function (base) {
        var parts = base.split(".");
        return !!SCENE_BASES[parts[parts.length - 1]];
      });
      return { name: name, scene: scene, end: index + 1 };
    }
    return { name: name, scene: false, end: index + 1 };
  }

  function readMetaAssignment(tokens, nameIndex) {
    var index = nextSignificant(tokens, nameIndex + 1);
    if (
      index >= tokens.length ||
      tokens[index].type !== "op" ||
      tokens[index].value !== "="
    ) {
      return null;
    }
    index = nextSignificant(tokens, index + 1);
    if (
      index >= tokens.length ||
      tokens[index].type !== "op" ||
      tokens[index].value !== "{"
    ) {
      return null;
    }
    var parsed = parseMetaDict(tokens, index);
    if (!parsed) {
      return null;
    }
    var end = index;
    while (end < tokens.length) {
      if (tokens[end].start === parsed.closeStart) {
        break;
      }
      end += 1;
    }
    return {
      meta: parsed.meta,
      spans: parsed.spans,
      order: parsed.order,
      closeStart: parsed.closeStart,
      lastValueEnd: parsed.lastValueEnd,
      end: end + 1,
    };
  }

  return {
    sceneInfo: sceneInfo,
  };

});
