/*
 * Python: лёгкий токенизатор и разбор строковых литералов без запуска
 * интерпретатора. Нужен для проверки сцен и поиска границ SCENE_META.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory();
  } else {
    var parts = root.LEARNING_PATCH_PARTS || (root.LEARNING_PATCH_PARTS = {});
    parts.python = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function decodePyValue(raw, prefix) {
    var flag = String(prefix || "").toLowerCase();
    if (flag.indexOf("f") !== -1) {
      return null;
    }
    // bytes-литерал не является строкой для ast.literal_eval в check_data.py.
    if (flag.indexOf("b") !== -1) {
      return null;
    }
    if (flag.indexOf("r") !== -1) {
      return raw;
    }
    var out = "";
    var index = 0;
    while (index < raw.length) {
      var ch = raw.charAt(index);
      if (ch !== "\\") {
        out += ch;
        index += 1;
        continue;
      }
      index += 1;
      if (index >= raw.length) {
        out += "\\";
        break;
      }
      var next = raw.charAt(index);
      index += 1;
      if (next === "\n") {
        continue;
      }
      if (next === "n") {
        out += "\n";
      } else if (next === "t") {
        out += "\t";
      } else if (next === "r") {
        out += "\r";
      } else if (next === "b") {
        out += "\b";
      } else if (next === "f") {
        out += "\f";
      } else if (next === "v") {
        out += "\v";
      } else if (next === "a") {
        out += "\x07";
      } else if (next === "x") {
        var hex2 = raw.substr(index, 2);
        index += 2;
        out += String.fromCharCode(parseInt(hex2, 16) || 0);
      } else if (next === "u") {
        var hex4 = raw.substr(index, 4);
        index += 4;
        out += String.fromCharCode(parseInt(hex4, 16) || 0);
      } else if (next === "U") {
        var hex8 = raw.substr(index, 8);
        index += 8;
        var code = parseInt(hex8, 16);
        out += isNaN(code) ? "" : String.fromCodePoint(code);
      } else if (next === "N" && raw.charAt(index) === "{") {
        // \N{...} требует таблицы имён Unicode: не угадываем значение,
        // иначе data.js разойдётся с check_data.py. Такой литерал считаем
        // неподходящим и сцену не включаем.
        return null;
      } else if (next >= "0" && next <= "7") {
        var octal = next;
        while (octal.length < 3 && /[0-7]/.test(raw.charAt(index))) {
          octal += raw.charAt(index);
          index += 1;
        }
        out += String.fromCharCode(parseInt(octal, 8));
      } else {
        out += next;
      }
    }
    return out;
  }

  // Разбирает строковый литерал, начиная с позиции start (префикс + кавычки).
  // Возвращает null, если литерал не закрыт.
  function readPyString(source, start) {
    var head = /^([rRbBuUfF]{0,2})("""|'''|"|')/.exec(source.substr(start, 6));
    if (!head) {
      return null;
    }
    var prefix = head[1] || "";
    var quote = head[2];
    var index = start + prefix.length + quote.length;
    var triple = quote.length === 3;
    while (index < source.length) {
      var ch = source.charAt(index);
      if (ch === "\\") {
        index += 2;
        continue;
      }
      if (triple) {
        if (source.substr(index, 3) === quote) {
          return {
            start: start,
            end: index + 3,
            prefix: prefix,
            quote: quote,
            raw: source.slice(start + prefix.length + 3, index),
            value: decodePyValue(
              source.slice(start + prefix.length + 3, index),
              prefix
            ),
          };
        }
      } else if (ch === quote) {
        return {
          start: start,
          end: index + 1,
          prefix: prefix,
          quote: quote,
          raw: source.slice(start + prefix.length + 1, index),
          value: decodePyValue(
            source.slice(start + prefix.length + 1, index),
            prefix
          ),
        };
      }
      index += 1;
    }
    return null;
  }

  // Токенизатор: имена, строки, числа и знаки. Комментарии и пробелы
  // пропускаются, переводы строк остаются отдельными токенами.
  function scanPyTokens(source) {
    var tokens = [];
    var index = 0;
    var length = source.length;
    while (index < length) {
      var ch = source.charAt(index);
      if (ch === "\n") {
        tokens.push({ type: "nl", value: "\n", start: index, end: index + 1 });
        index += 1;
        continue;
      }
      if (ch === " " || ch === "\t" || ch === "\r" || ch === "\f") {
        index += 1;
        continue;
      }
      if (ch === "#") {
        while (index < length && source.charAt(index) !== "\n") {
          index += 1;
        }
        continue;
      }
      if (ch === '"' || ch === "'" || /[rRbBuUfF]/.test(ch)) {
        var literal = readPyString(source, index);
        if (literal) {
          tokens.push({
            type: "string",
            value: literal.value,
            prefix: literal.prefix,
            start: literal.start,
            end: literal.end,
          });
          index = literal.end;
          continue;
        }
        if (ch === '"' || ch === "'") {
          return { ok: false, tokens: tokens, error: "незакрытая строка" };
        }
      }
      if (/[A-Za-z_]/.test(ch)) {
        var start = index;
        while (index < length && /[A-Za-z0-9_]/.test(source.charAt(index))) {
          index += 1;
        }
        tokens.push({
          type: "name",
          value: source.slice(start, index),
          start: start,
          end: index,
        });
        continue;
      }
      if (/[0-9]/.test(ch)) {
        var numberStart = index;
        while (index < length && /[0-9A-Za-z_.]/.test(source.charAt(index))) {
          index += 1;
        }
        tokens.push({
          type: "number",
          value: source.slice(numberStart, index),
          start: numberStart,
          end: index,
        });
        continue;
      }
      tokens.push({ type: "op", value: ch, start: index, end: index + 1 });
      index += 1;
    }
    return { ok: true, tokens: tokens };
  }

  function nextSignificant(tokens, index) {
    var current = index;
    while (current < tokens.length && tokens[current].type === "nl") {
      current += 1;
    }
    return current;
  }

  function literalEnd(tokens, start) {
    // Возвращает индекс после литерального значения (строка уже обработана
    // отдельно вызывающим кодом) либо -1, если значение не литеральное.
    var index = start;
    var depth = 0;
    while (index < tokens.length) {
      var token = tokens[index];
      if (token.type === "op") {
        if (token.value === "[" || token.value === "{" || token.value === "(") {
          depth += 1;
        } else if (
          token.value === "]" ||
          token.value === "}" ||
          token.value === ")"
        ) {
          if (depth === 0) {
            return index;
          }
          depth -= 1;
        } else if (token.value === "," && depth === 0) {
          return index;
        }
      } else if (
        token.type === "name" &&
        token.value !== "True" &&
        token.value !== "False" &&
        token.value !== "None"
      ) {
        return -1;
      } else if (token.type === "nl" && depth === 0) {
        // Перевод строки внутри литерала допустим только внутри скобок,
        // поэтому на нулевой глубине он завершает запись.
        return index;
      }
      index += 1;
    }
    return index;
  }

  return {
    decodePyValue: decodePyValue,
    readPyString: readPyString,
    scanPyTokens: scanPyTokens,
    nextSignificant: nextSignificant,
    literalEnd: literalEnd,
  };

});
