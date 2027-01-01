// Сборка git-патча из локальных правок сайта.
//
// Модуль не зависит от DOM и от app.js: на вход он получает исходные данные
// (`window.LEARNING_DATA` до слияния localStorage), сырые значения сторов и
// настройки репозитория, а на выход отдаёт:
//   plan(input)  — что войдёт в патч (синхронно, без сети);
//   build(plan)  — Promise с готовыми unified diff'ами и целевым data.js;
//   formatPatch(report, {type, title, scope, description, author, email}) —
//   mailbox-файл для `git am`; тип и раздел необязательны (без типа тема —
//   только название; без раздела скобок в теме нет). Имя и e-mail автора, а
//   также префикс имени файла задаёт вызывающий код из site/config.js.
//
// Патч — это изменения файлов репозитория, а не дамп localStorage: порядок
// фрагментов переименовывает файлы сцен (`rename`), а скрытие, переименования
// id через метаданные, комментарии и оформление в патч не попадают (см. блок
// «Не войдут в патч»).
window.LEARNING_PATCH = (function () {
  "use strict";

  var HEADER =
    "// Сгенерировано tools/build_site.py. Не редактируйте этот файл вручную:\n" +
    "// измените данные в data/ и выполните `python tools/build_site.py`.\n";
  var PATCH_FROM = "0000000000000000000000000000000000000000 Mon Sep 17 00:00:00 2001";
  var STATUSES = ["draft", "review", "published", "archived"];
  // Типы коммитов по Conventional Commits — единственный список для сайта:
  // app.js строит <option> из него, formatPatch проверяет тип по нему же.
  // Оставлены только типы, чьи изменения панель умеет собрать: патч-генератор
  // меняет data/**/*.json, scenes/NN_*.py (код и SCENE_META) и пересобранный
  // site/data.js. style/refactor/perf относятся к правкам кода сцен в
  // редакторе, поэтому возможны. test, build, ci и revert удалены: тестов,
  // файлов сборки/CI и истории git панель не создаёт — таких файлов в патче
  // не бывает.
  var COMMIT_TYPES = [
    { id: "feat", label: "новый материал или возможность" },
    { id: "fix", label: "исправление" },
    { id: "docs", label: "описания, текст, озвучка" },
    { id: "style", label: "форматирование кода" },
    { id: "refactor", label: "рефакторинг кода" },
    { id: "perf", label: "оптимизация" },
    { id: "chore", label: "теги, статус, метаданные" },
  ];
  // Правило репозитория (CONTRIBUTING.md): тема коммита до 72 символов.
  var SUBJECT_LIMIT = 72;
  // Раздел в скобках — короткий: верхняя папка правок или ручной ввод.
  var SCOPE_LIMIT = 20;
  var SCENE_BASES = {
    Scene: true,
    ThreeDScene: true,
    MovingCameraScene: true,
    ZoomedScene: true,
    VectorScene: true,
    LinearTransformationScene: true,
  };
  var SCENE_FILE_RE = /^(\d{2})_[a-z0-9]+(?:_[a-z0-9]+)*\.py$/;
  var DRAFT_ID_RE = /^(\d{2})_([a-z0-9]+(?:_[a-z0-9]+)*)$/;
  var KEBAB_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  var LOCAL_SUBJECT_RE = /^local-\d+$/;
  var JSON_INDENT = "  ";
  var DIFF_CONTEXT = 3;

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

  // ---------------------------------------------------------------------
  // Python: лёгкий разбор без запуска интерпретатора.
  //
  // Нужен ровно для двух вещей: проверить, что сцена пройдёт check_data.py
  // (SCENE_META — литеральный словарь, один класс-наследник Scene), и найти
  // границы литеральных значений SCENE_META, чтобы заменить только их,
  // сохранив остальной файл.
  // ---------------------------------------------------------------------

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

  function leadingIndent(source, position) {
    var lineStart = source.lastIndexOf("\n", position - 1) + 1;
    var match = /^[ \t]*/.exec(source.slice(lineStart, position));
    return match ? match[0] : "";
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

  // ---------------------------------------------------------------------
  // Unified diff: сопоставление строк по алгоритму, близкому к difflib
  // (самый длинный общий блок + рекурсия), с контекстом 3 строки.
  // ---------------------------------------------------------------------

  function splitTextLines(value) {
    var source = normalizeCode(value);
    if (source === "") {
      return { lines: [], finalNewline: false };
    }
    var finalNewline = source.charAt(source.length - 1) === "\n";
    var lines = source.split("\n");
    if (finalNewline) {
      lines.pop();
    }
    return { lines: lines, finalNewline: finalNewline };
  }

  // Ищет самый длинный общий непрерывный блок в диапазонах.
  function longestMatch(a, a0, a1, b, b0, b1) {
    var n = a1 - a0;
    var m = b1 - b0;
    if (n <= 0 || m <= 0) {
      return null;
    }
    var positions = {};
    var index;
    for (index = b0; index < b1; index += 1) {
      var line = b[index];
      if (!hasOwn(positions, line)) {
        positions[line] = [];
      }
      positions[line].push(index);
    }
    var popular = {};
    if (m >= 200) {
      var max = Math.floor(m / 100) + 1;
      Object.keys(positions).forEach(function (key) {
        if (positions[key].length > max) {
          popular[key] = true;
        }
      });
    }
    var best = { i: a0, j: b0, size: 0 };
    var previous = {};
    for (index = a0; index < a1; index += 1) {
      line = a[index];
      var current = {};
      if (!popular[line] && hasOwn(positions, line)) {
        var list = positions[line];
        for (var k = 0; k < list.length; k += 1) {
          var j = list[k];
          var length = (previous[j - 1] || 0) + 1;
          current[j] = length;
          if (length > best.size) {
            best = { i: index - length + 1, j: j - length + 1, size: length };
          }
        }
      }
      previous = current;
    }
    return best.size ? best : null;
  }

  function diffOps(a, b) {
    var ops = [];
    var stack = [{ a0: 0, a1: a.length, b0: 0, b1: b.length }];
    while (stack.length) {
      var range = stack.pop();
      if (range.match) {
        for (var offset = 0; offset < range.size; offset += 1) {
          ops.push({ type: "equal", text: a[range.i + offset] });
        }
        continue;
      }
      if (range.a0 >= range.a1 && range.b0 >= range.b1) {
        continue;
      }
      if (range.a0 >= range.a1) {
        for (var add = range.b0; add < range.b1; add += 1) {
          ops.push({ type: "add", text: b[add] });
        }
        continue;
      }
      if (range.b0 >= range.b1) {
        for (var del = range.a0; del < range.a1; del += 1) {
          ops.push({ type: "del", text: a[del] });
        }
        continue;
      }
      var match = longestMatch(a, range.a0, range.a1, b, range.b0, range.b1);
      if (!match) {
        for (var remove = range.a0; remove < range.a1; remove += 1) {
          ops.push({ type: "del", text: a[remove] });
        }
        for (var insert = range.b0; insert < range.b1; insert += 1) {
          ops.push({ type: "add", text: b[insert] });
        }
        continue;
      }
      stack.push({
        a0: match.i + match.size,
        a1: range.a1,
        b0: match.j + match.size,
        b1: range.b1,
      });
      stack.push({ match: true, i: match.i, size: match.size });
      stack.push({
        a0: range.a0,
        a1: match.i,
        b0: range.b0,
        b1: match.j,
      });
    }
    return ops;
  }

  // Unified diff одного файла без строки `diff --git`. Возвращает
  // {text, additions, deletions} либо null, если файлы совпадают.
  function unifiedDiff(oldText, newText) {
    var oldFile = splitTextLines(oldText);
    var newFile = splitTextLines(newText);
    var ops = diffOps(oldFile.lines, newFile.lines);
    if (
      oldFile.finalNewline !== newFile.finalNewline &&
      oldFile.lines.length &&
      newFile.lines.length &&
      oldFile.lines[oldFile.lines.length - 1] ===
        newFile.lines[newFile.lines.length - 1]
    ) {
      // Отличается только перевод строки в конце файла: показываем
      // последнюю строку как изменённую, иначе патч её потеряет.
      for (var last = ops.length - 1; last >= 0; last -= 1) {
        if (ops[last].type === "equal") {
          ops.splice(
            last,
            1,
            { type: "del", text: ops[last].text },
            { type: "add", text: ops[last].text }
          );
          break;
        }
      }
    }
    var hasChanges = ops.some(function (op) {
      return op.type !== "equal";
    });
    if (!hasChanges) {
      return null;
    }
    var aLine = 0;
    var bLine = 0;
    ops.forEach(function (op) {
      op.aLine = aLine + 1;
      op.bLine = bLine + 1;
      if (op.type === "equal") {
        aLine += 1;
        bLine += 1;
      } else if (op.type === "del") {
        aLine += 1;
      } else {
        bLine += 1;
      }
    });
    var changeIndexes = [];
    ops.forEach(function (op, index) {
      if (op.type !== "equal") {
        changeIndexes.push(index);
      }
    });
    var groups = [];
    var pointer = 0;
    while (pointer < changeIndexes.length) {
      var start = changeIndexes[pointer];
      var end = start;
      var next = pointer + 1;
      while (next < changeIndexes.length) {
        var equalCount = 0;
        for (var scan = end + 1; scan < changeIndexes[next]; scan += 1) {
          if (ops[scan].type === "equal") {
            equalCount += 1;
          }
        }
        if (equalCount > DIFF_CONTEXT * 2) {
          break;
        }
        end = changeIndexes[next];
        next += 1;
      }
      var from = start;
      var context = 0;
      while (from > 0 && context < DIFF_CONTEXT) {
        if (ops[from - 1].type !== "equal") {
          break;
        }
        from -= 1;
        context += 1;
      }
      var to = end;
      context = 0;
      while (to + 1 < ops.length && context < DIFF_CONTEXT) {
        if (ops[to + 1].type !== "equal") {
          break;
        }
        to += 1;
        context += 1;
      }
      groups.push({ from: from, to: to });
      pointer = next;
    }
    var output = [];
    var additions = 0;
    var deletions = 0;
    groups.forEach(function (group) {
      var first = ops[group.from];
      var aCount = 0;
      var bCount = 0;
      for (var index = group.from; index <= group.to; index += 1) {
        if (ops[index].type !== "add") {
          aCount += 1;
        }
        if (ops[index].type !== "del") {
          bCount += 1;
        }
      }
      var aStart = aCount ? first.aLine : first.aLine - 1;
      var bStart = bCount ? first.bLine : first.bLine - 1;
      output.push(
        "@@ -" + aStart + "," + aCount + " +" + bStart + "," + bCount + " @@\n"
      );
      for (var position = group.from; position <= group.to; position += 1) {
        var op = ops[position];
        var prefix = op.type === "equal" ? " " : op.type === "del" ? "-" : "+";
        output.push(prefix + op.text + "\n");
        if (op.type === "add") {
          additions += 1;
        } else if (op.type === "del") {
          deletions += 1;
        }
        var oldMissing =
          !oldFile.finalNewline &&
          (op.type === "equal" || op.type === "del") &&
          op.aLine === oldFile.lines.length;
        var newMissing =
          !newFile.finalNewline &&
          (op.type === "equal" || op.type === "add") &&
          op.bLine === newFile.lines.length;
        if (oldMissing || newMissing) {
          output.push("\\ No newline at end of file\n");
        }
      }
    });
    return {
      text: output.join(""),
      additions: additions,
      deletions: deletions,
    };
  }

  function filePatch(path, status, oldText, newText, from) {
    var diff = unifiedDiff(oldText, newText);
    if (!diff && !from) {
      return null;
    }
    if (from) {
      // `git am` понимает переименование и без hunks, если указан
      // similarity index; при изменённом содержимом hunks идут после
      // rename from/to (проверено на git apply и git am).
      var renameHeader = "diff --git a/" + from + " b/" + path + "\n";
      if (!diff) {
        return {
          path: path,
          status: status,
          additions: 0,
          deletions: 0,
          patch:
            renameHeader +
            "similarity index 100%\n" +
            "rename from " + from + "\n" +
            "rename to " + path + "\n",
        };
      }
      return {
        path: path,
        status: status,
        additions: diff.additions,
        deletions: diff.deletions,
        patch:
          renameHeader +
          "rename from " + from + "\n" +
          "rename to " + path + "\n" +
          "--- a/" + from + "\n" +
          "+++ b/" + path + "\n" +
          diff.text,
      };
    }
    var header = "diff --git a/" + path + " b/" + path + "\n";
    if (status === "added") {
      header += "new file mode 100644\n";
    } else if (status === "deleted") {
      header += "deleted file mode 100644\n";
    }
    header += "--- " + (status === "added" ? "/dev/null" : "a/" + path) + "\n";
    header += "+++ " + (status === "deleted" ? "/dev/null" : "b/" + path) + "\n";
    return {
      path: path,
      status: status,
      additions: diff.additions,
      deletions: diff.deletions,
      patch: header + diff.text,
    };
  }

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

  // Состояние кнопки коммита в шапке. В `files` — то, что войдёт в патч;
  // в `localOnly` — локальные правки вне патча, кроме оформления; в
  // `skipped` — черновики и правки, которые не прошли проверку. Пропущенные
  // тоже должны открывать панель: иначе пользователь видит черновик, но не
  // видит, почему его ещё нельзя закоммитить.
  function commitPlanState(planData) {
    var value = isObject(planData) ? planData : {};
    var files = Array.isArray(value.files) ? value.files.length : 0;
    var skipped = Array.isArray(value.skipped) ? value.skipped.length : 0;
    var localOnly = 0;
    (Array.isArray(value.excluded) ? value.excluded : []).forEach(function (item) {
      if (item && item.kind !== "presentation") {
        localOnly += 1;
      }
    });
    return {
      files: files,
      localOnly: localOnly,
      skipped: skipped,
      visible: files + localOnly + skipped > 0,
    };
  }

  function plan(input, options) {
    var source = isObject(input) ? input : {};
    var settings = isObject(options) ? options : {};
    var edits = filterEdits(normalizeEdits(source.edits), settings.include);
    var config = isObject(source.config) ? source.config : {};
    var base = isObject(source.base) ? source.base : { subjects: [] };
    var index = baseIndex(base);
    var result = {
      warnings: [],
      skipped: [],
      excluded: [],
      files: [],
      editCount: 0,
      subjects: [],
      config: {
        owner: text(config.owner, ""),
        repo: text(config.repo, ""),
        branch: text(config.branch, ""),
      },
      basePayload: {
        schema: 1,
        subjects: index.subjects,
      },
    };
    var subjectByDir = {};
    var conspectByDir = {};
    // Конспекты-черновики, которые не попали в план. Их сцены должны
    // говорить о пропущенном родителе, а не о том, что конспекта будто бы
    // не существует.
    var skippedConspects = {};
    var plannedFiles = {};
    var draftFiles = {};

    function warn(message) {
      if (result.warnings.indexOf(message) === -1) {
        result.warnings.push(message);
      }
    }

    function skip(message) {
      if (result.skipped.indexOf(message) === -1) {
        result.skipped.push(message);
      }
    }

    function skipConspect(dir, message) {
      skippedConspects[dir] = true;
      skip(message);
    }

    function reserve(path) {
      if (hasOwn(plannedFiles, path)) {
        return false;
      }
      plannedFiles[path] = true;
      return true;
    }

    index.subjects.forEach(function (subject) {
      var edit = isObject(edits.subjectMeta[subject.dir])
        ? edits.subjectMeta[subject.dir]
        : {};
      var target = {
        id: subject.id,
        dir: subject.dir,
        title: editedText(edit.title, subject.title),
        description: editedText(edit.description, subject.description),
        local: false,
        baseTitle: subject.title,
        baseDescription: subject.description,
        conspects: [],
      };
      result.subjects.push(target);
      subjectByDir[target.dir] = target;
    });

    Object.keys(edits.localSubjects).forEach(function (key) {
      var record = edits.localSubjects[key];
      if (!isObject(record)) {
        return;
      }
      var id = typeof record.id === "string" ? record.id.trim() : "";
      var title = typeof record.title === "string" ? record.title.trim() : "";
      if (!LOCAL_SUBJECT_RE.test(id) || !title) {
        skip("Локальный предмет «" + (title || key) + "» пропущен: неверные поля.");
        return;
      }
      var dir = "data/" + id;
      if (hasOwn(subjectByDir, dir) || hasOwn(index.subjectByDir, dir)) {
        skip("Локальный предмет «" + title + "» пропущен: папка " + dir + " уже есть.");
        return;
      }
      var edit = isObject(edits.subjectMeta[dir]) ? edits.subjectMeta[dir] : {};
      // check_data.py требует непустое описание. Пустой черновик «Новый
      // предмет» создаётся именно с description: "", поэтому без этой
      // проверки кнопка коммита собирала бы заведомо невалидный патч.
      var description = editedText(
        edit.description,
        text(record.description, "").trim()
      );
      if (!description) {
        skip(
          "Локальный предмет «" + title + "» пропущен: не заполнено описание " +
            "(check_data.py его не примет)."
        );
        return;
      }
      var target = {
        id: id,
        dir: dir,
        title: editedText(edit.title, title),
        description: description,
        local: true,
        baseTitle: "",
        baseDescription: "",
        conspects: [],
      };
      result.subjects.push(target);
      subjectByDir[dir] = target;
    });

    function targetTags(dir, baseTags) {
      var stored = edits.conspectTags[dir];
      var baseList = normalizeTags(baseTags);
      if (Array.isArray(stored)) {
        var list = normalizeTags(stored);
        var changed = !sameTags(list, baseList);
        return {
          // Устаревшая запись, совпавшая с базой, не должна менять data.js:
          // при отсутствии правки берём исходный массив как есть.
          tags: changed
            ? list
            : Array.isArray(baseTags)
            ? baseTags.slice()
            : [],
          changed: changed,
        };
      }
      return { tags: Array.isArray(baseTags) ? baseTags.slice() : [], changed: false };
    }

    function targetStatus(dir, baseStatus) {
      var override = edits.status[dir];
      if (typeof override === "string" && STATUSES.indexOf(override) !== -1) {
        return override;
      }
      return STATUSES.indexOf(baseStatus) !== -1 ? baseStatus : "draft";
    }

    index.subjects.forEach(function (subject) {
      var target = subjectByDir[subject.dir];
      (subject.conspectuses || []).forEach(function (conspect) {
        var meta = isObject(edits.conspectMeta[conspect.dir])
          ? edits.conspectMeta[conspect.dir]
          : {};
        var tags = targetTags(conspect.dir, conspect.tags);
        var status = targetStatus(conspect.dir, conspect.status);
        var entry = {
          id: conspect.id,
          dir: conspect.dir,
          title: editedText(meta.title, conspect.title),
          description: editedText(meta.description, conspect.description),
          status: status,
          tags: tags.tags,
          base: conspect,
          baseTags: conspect.tags,
          tagsChanged: tags.changed,
          local: false,
          newScenes: [],
          scenes: [],
        };
        target.conspects.push(entry);
        conspectByDir[entry.dir] = entry;
      });
    });

    Object.keys(edits.localConspects).forEach(function (dir) {
      var record = edits.localConspects[dir];
      if (!isObject(record)) {
        return;
      }
      var subjectId = typeof record.subjectId === "string" ? record.subjectId.trim() : "";
      var id = typeof record.id === "string" ? record.id.trim() : "";
      var title = typeof record.title === "string" ? record.title.trim() : "";
      if (!KEBAB_RE.test(subjectId)) {
        skipConspect(dir, "Черновик конспекта «" + (title || dir) + "» пропущен: неверный предмет.");
        return;
      }
      var subject = subjectByDir["data/" + subjectId];
      if (!subject) {
        skipConspect(dir, "Черновик конспекта «" + (title || dir) + "» пропущен: предмет не найден.");
        return;
      }
      if (!KEBAB_RE.test(id) || !title) {
        skipConspect(dir, "Черновик конспекта «" + (title || dir) + "» пропущен: неверный id или название.");
        return;
      }
      var targetDir = subject.dir + "/" + id;
      if (dir !== targetDir) {
        skipConspect(
          dir,
          "Черновик конспекта «" + title + "» пропущен: путь " + dir +
            " не совпадает с " + targetDir + "."
        );
        return;
      }
      if (hasOwn(conspectByDir, dir) || hasOwn(index.conspectByDir, dir)) {
        skipConspect(dir, "Черновик конспекта «" + title + "» пропущен: папка " + dir + " уже есть.");
        return;
      }
      var meta = isObject(edits.conspectMeta[dir]) ? edits.conspectMeta[dir] : {};
      // Как и у предмета: description обязателен по check_data.py, а
      // createLocalConspect создаёт конспект с description: "".
      var description = editedText(
        meta.description,
        text(record.description, "").trim()
      );
      if (!description) {
        skipConspect(
          dir,
          "Черновик конспекта «" + title + "» пропущен: не заполнено описание " +
            "(check_data.py его не примет)."
        );
        return;
      }
      var tags = targetTags(dir, []);
      var entry = {
        id: id,
        dir: dir,
        title: editedText(meta.title, title),
        description: description,
        status: targetStatus(dir, "draft"),
        tags: tags.tags,
        base: null,
        baseTags: [],
        tagsChanged: true,
        local: true,
        newScenes: [],
        scenes: [],
      };
      subject.conspects.push(entry);
      conspectByDir[entry.dir] = entry;
      warn(
        "Для нового конспекта «" + entry.title + "» не создаётся README.md: " +
          "python tools/check_data.py покажет предупреждение (это не ошибка)."
      );
    });

    // Черновики фрагментов: конспект ищется по dir, файл проверяется так же,
    // как его проверит tools/check_data.py.
    Object.keys(edits.localScenes).forEach(function (dir) {
      var list = edits.localScenes[dir];
      if (!Array.isArray(list)) {
        return;
      }
      var conspect = conspectByDir[dir];
      var parentSkipped = hasOwn(skippedConspects, dir);
      list.forEach(function (raw) {
        if (!isObject(raw)) {
          return;
        }
        var id = typeof raw.id === "string" ? raw.id.trim() : "";
        var title = typeof raw.title === "string" ? raw.title.trim() : "";
        var label = title || id || "без id";
        if (!conspect) {
          if (parentSkipped) {
            skip(
              "Черновик фрагмента «" + label + "» пропущен: родительский конспект " +
                "пропущен (см. причину выше)."
            );
          } else {
            skip(
              "Черновик фрагмента «" + label + "» пропущен: конспект " + dir +
                " не найден."
            );
          }
          return;
        }
        var match = DRAFT_ID_RE.exec(id);
        if (!match) {
          skip(
            "Черновик фрагмента «" + label +
              "» пропущен: имя файла должно быть NN_slug.py (ровно две цифры)."
          );
          return;
        }
        var path = conspect.dir + "/scenes/" + id + ".py";
        if (hasOwn(index.sceneByFile, path)) {
          skip(
            "Черновик фрагмента «" + label + "» пропущен: файл " + path +
              " уже есть в репозитории."
          );
          return;
        }
        if (hasOwn(draftFiles, path)) {
          skip("Черновик фрагмента «" + label + "» пропущен: путь " + path + " уже занят.");
          return;
        }
        draftFiles[path] = true;
        var code = normalizeCode(text(raw.code, ""));
        var info = sceneInfo(code);
        if (!info.ok) {
          skip(
            "Черновик фрагмента «" + label + "» пропущен: " + info.errors.join("; ") +
              " (check_data.py его не примет)."
          );
          return;
        }
        // У черновика нет отдельного `scene.code`: правки заголовка, описания
        // и озвучки лежат в sceneMetaEdits/narrationEdits по его будущему
        // пути. Переносим их в SCENE_META так же, как у реальных фрагментов,
        // иначе в патч попал бы код без правок, которые видит пользователь.
        var draftMeta = isObject(edits.sceneMeta[path]) ? edits.sceneMeta[path] : {};
        var draftValues = {};
        if (typeof draftMeta.title === "string" && draftMeta.title.trim()) {
          draftValues.title = draftMeta.title.trim();
        }
        if (typeof draftMeta.summary === "string" && draftMeta.summary.trim()) {
          draftValues.summary = draftMeta.summary.trim();
        }
        var draftNarration = edits.narration[path];
        if (typeof draftNarration === "string" && draftNarration.trim()) {
          draftValues.narration = draftNarration;
        }
        if (typeof draftMeta.id === "string" && draftMeta.id.trim()) {
          if (draftMeta.id.trim() !== match[2]) {
            result.excluded.push({
              kind: "renames",
              title: "Переименования фрагментов",
              detail:
                path + " → " + draftMeta.id.trim() +
                " (id и путь нового файла в патч не входят).",
            });
          }
        }
        if (Object.keys(draftValues).length) {
          var draftPatched = patchSceneMeta(code, draftValues);
          if (draftPatched) {
            code = draftPatched;
          }
          info = sceneInfo(code);
          if (!info.ok) {
            skip(
              "Черновик фрагмента «" + label + "» пропущен: правки SCENE_META " +
                "не удалось наложить (" + info.errors.join("; ") + ")."
            );
            return;
          }
        }
        conspect.newScenes.push({
          id: id,
          file: path,
          base: null,
          targetCode: code,
          info: info,
        });
      });
    });

    // Локальный конспект без единого валидного фрагмента в патч не идёт:
    // check_data.py требует непустую папку scenes/.
    result.subjects.forEach(function (subject) {
      subject.conspects = subject.conspects.filter(function (conspect) {
        if (conspect.local && !conspect.newScenes.length) {
          skip(
            "Черновик конспекта «" + conspect.title +
              "» пропущен: нет ни одного валидного фрагмента."
          );
          delete conspectByDir[conspect.dir];
          return false;
        }
        return true;
      });
    });

    function sceneTarget(baseScene, targetFile) {
      var file = baseScene.file;
      var target = targetFile || file;
      var meta = isObject(edits.sceneMeta[file]) ? edits.sceneMeta[file] : {};
      var narrationEdit = edits.narration[file];
      var codeEdit = edits.code[file];
      var hasNarration = typeof narrationEdit === "string" && !!narrationEdit.trim();
      var values;
      var fieldEdits = {};
      if (typeof meta.title === "string" && meta.title.trim()) {
        fieldEdits.title = meta.title.trim();
      }
      if (typeof meta.summary === "string" && meta.summary.trim()) {
        fieldEdits.summary = meta.summary.trim();
      }
      if (hasNarration) {
        fieldEdits.narration = narrationEdit;
      }
      if (typeof meta.id === "string" && meta.id.trim()) {
        var slug = baseScene.id.replace(/^\d+_/, "");
        if (meta.id.trim() !== slug) {
          result.excluded.push({
            kind: "renames",
            title: "Переименования фрагментов",
            detail:
              baseScene.file + " → " + meta.id.trim() +
              " (id и путь в патч не входят).",
          });
        }
      }
      var targetCode = null;
      var codeChanged = false;
      if (typeof codeEdit === "string") {
        var normalized = normalizeCode(codeEdit);
        if (trimCodeEnd(normalized) !== trimCodeEnd(text(baseScene.code, ""))) {
          var codeInfo = sceneInfo(normalized);
          if (!codeInfo.ok) {
            skip(
              "Правка кода " + baseScene.file + " не попала в патч: " +
                codeInfo.errors.join("; ") + " (check_data.py её не примет)."
            );
          } else {
            targetCode = normalized;
            codeChanged = true;
            var mismatches = [];
            ["title", "summary", "narration"].forEach(function (key) {
              if (!hasOwn(fieldEdits, key)) {
                return;
              }
              var effective = fieldEdits[key];
              var inCode = codeInfo.meta ? codeInfo.meta[key] : undefined;
              if (effective !== inCode) {
                mismatches.push(key);
              }
            });
            if (mismatches.length) {
              warn(
                "В " + baseScene.file + " изменён и код, и метаданные (" +
                  mismatches.join(", ") +
                  "): в патч попал код, правки метаданных с сайта не применены."
              );
            }
          }
        }
      }
      if (!codeChanged && Object.keys(fieldEdits).length) {
        var patched = patchSceneMeta(text(baseScene.code, ""), fieldEdits);
        if (patched && patched !== baseScene.code) {
          var patchedInfo = sceneInfo(patched);
          if (patchedInfo.ok) {
            targetCode = patched;
          } else {
            skip(
              "Правки метаданных " + baseScene.file + " не попали в патч: " +
                patchedInfo.errors.join("; ") + "."
            );
          }
        }
      }
      if (targetCode !== null) {
        var targetInfo = sceneInfo(targetCode);
        values = {
          className: targetInfo.className,
          // check_data.py отдаёт title/summary/narration уже обрезанными
          // через str.strip(), поэтому и в data.js они должны быть без
          // краевых пробелов.
          title: String(targetInfo.meta.title).trim(),
          summary: String(targetInfo.meta.summary).trim(),
          narration: hasOwn(targetInfo.meta, "narration")
            ? String(targetInfo.meta.narration).trim()
            : "",
          code: targetCode,
        };
      } else {
        values = {
          className: baseScene["class"],
          title: baseScene.title,
          summary: baseScene.summary,
          narration: baseScene.narration || "",
          code: text(baseScene.code, ""),
        };
      }
      return {
        id: stem(target),
        file: target,
        baseFile: file,
        base: baseScene,
        targetCode: targetCode,
        className: values.className,
        title: values.title,
        summary: values.summary,
        narration: values.narration,
        code: values.code,
      };
    }

    result.subjects.forEach(function (subject) {
      subject.conspects.forEach(function (conspect) {
        var baseConspect = index.conspectByDir[conspect.dir] || null;
        var baseScenes = baseConspect ? baseConspect.scenes || [] : [];
        var entries = [];
        baseScenes.forEach(function (baseScene, index) {
          entries.push({
            file: baseScene.file,
            baseOrder: index,
            base: baseScene,
            draft: null,
          });
        });
        conspect.newScenes.forEach(function (draft, index) {
          entries.push({
            file: draft.file,
            baseOrder: baseScenes.length + index,
            base: null,
            draft: draft,
          });
        });
        var ordered = sortSceneEntries(entries, edits.sceneOrder[conspect.dir]);
        if (ordered.hasOrder) {
          warn(
            "Порядок в конспекте «" + conspect.title +
              "» переименует файлы: старые hash-ссылки, README.md и привязка " +
              "комментариев к путям переставленных фрагментов могут перестать " +
              "совпадать."
          );
        }
        ordered.entries.forEach(function (item, index) {
          var sourceId = item.base ? item.base.id : item.draft.id;
          var targetPrefix = ordered.hasOrder
            ? padScenePrefix(index)
            : scenePrefix(sourceId);
          var targetFile =
            conspect.dir + "/scenes/" + targetPrefix + sceneSlug(sourceId) + ".py";
          if (item.base) {
            conspect.scenes.push(sceneTarget(item.base, targetFile));
            return;
          }
          var meta = item.draft.info.meta || {};
          conspect.scenes.push({
            id: stem(targetFile),
            file: targetFile,
            baseFile: item.draft.file,
            base: null,
            targetCode: item.draft.targetCode,
            className: item.draft.info.className,
            title: String(meta.title).trim(),
            summary: String(meta.summary).trim(),
            narration: hasOwn(meta, "narration")
              ? String(meta.narration).trim()
              : "",
            code: item.draft.targetCode,
          });
        });
        conspect.newScenes = [];
        conspect.scenes.sort(compareSceneFiles);
      });
      subject.conspects.sort(compareTitles);
    });
    result.subjects.sort(compareTitles);

    // Файлы. Порядок: data/... по пути, site/data.js добавляется последним.
    result.subjects.forEach(function (subject) {
      if (subject.local) {
        if (reserve(subject.dir + "/subject.json")) {
          result.files.push({
            kind: "json",
            jsonKind: "subject",
            status: "added",
            path: subject.dir + "/subject.json",
            desired: {
              title: subject.title,
              description: subject.description,
            },
          });
        }
      } else if (
        subject.title !== subject.baseTitle ||
        subject.description !== subject.baseDescription
      ) {
        var subjectFields = {};
        if (subject.title !== subject.baseTitle) {
          subjectFields.title = subject.title;
        }
        if (subject.description !== subject.baseDescription) {
          subjectFields.description = subject.description;
        }
        if (reserve(subject.dir + "/subject.json")) {
          result.files.push({
            kind: "json",
            jsonKind: "subject",
            status: "modified",
            path: subject.dir + "/subject.json",
            baseValues: {
              title: subject.baseTitle,
              description: subject.baseDescription,
            },
            fields: subjectFields,
            desired: {
              title: subject.title,
              description: subject.description,
            },
          });
        }
      }

      subject.conspects.forEach(function (conspect) {
        if (conspect.local) {
          if (reserve(conspect.dir + "/conspect.json")) {
            result.files.push({
              kind: "json",
              jsonKind: "conspect",
              status: "added",
              path: conspect.dir + "/conspect.json",
              desired: {
                title: conspect.title,
                description: conspect.description,
                status: conspect.status,
                tags: conspect.tags,
              },
            });
          }
        } else {
          var base = conspect.base;
          var fields = {};
          if (conspect.title !== base.title) {
            fields.title = conspect.title;
          }
          if (conspect.description !== base.description) {
            fields.description = conspect.description;
          }
          if (conspect.status !== base.status) {
            fields.status = conspect.status;
          }
          if (conspect.tagsChanged) {
            fields.tags = conspect.tags;
          }
          if (Object.keys(fields).length && reserve(conspect.dir + "/conspect.json")) {
            result.files.push({
              kind: "json",
              jsonKind: "conspect",
              status: "modified",
              path: conspect.dir + "/conspect.json",
              baseValues: {
                title: base.title,
                description: base.description,
                status: base.status,
                tags: Array.isArray(base.tags) ? base.tags : [],
              },
              fields: fields,
              desired: {
                title: conspect.title,
                description: conspect.description,
                status: conspect.status,
                tags: conspect.tags,
              },
            });
          }
        }

        conspect.scenes.forEach(function (scene) {
          if (!reserve(scene.file)) {
            return;
          }
          var baseScene = scene.base;
          if (!baseScene) {
            result.files.push({
              kind: "py",
              status: "added",
              path: scene.file,
              targetCode: scene.code,
            });
            return;
          }
          var baseFile = scene.baseFile || baseScene.file;
          if (baseFile !== scene.file) {
            result.files.push({
              kind: "py",
              status: "renamed",
              path: scene.file,
              from: baseFile,
              baseCode: text(baseScene.code, ""),
              targetCode: scene.code,
            });
            return;
          }
          if (scene.targetCode === null) {
            return;
          }
          if (
            trimCodeEnd(scene.code) !== trimCodeEnd(text(baseScene.code, ""))
          ) {
            result.files.push({
              kind: "py",
              status: "modified",
              path: scene.file,
              baseCode: text(baseScene.code, ""),
              targetCode: scene.code,
            });
          }
        });
      });
    });

    collectExcluded(result, source.excluded);
    result.editCount = result.files.length;
    return result;
  }

  // «Не войдут в патч»: локальные решения, которые не являются правкой
  // файлов репозитория. Это не ошибки.
  function collectExcluded(result, raw) {
    var excluded = isObject(raw) ? raw : {};

    var removedScenes = isObject(excluded.removedScenes) ? excluded.removedScenes : {};
    var removedSceneCount = 0;
    Object.keys(removedScenes).forEach(function (dir) {
      if (Array.isArray(removedScenes[dir])) {
        removedSceneCount += removedScenes[dir].length;
      }
    });
    if (removedSceneCount) {
      result.excluded.push({
        kind: "removed-scenes",
        title: "Скрытые фрагменты",
        detail:
          "Скрыто " + removedSceneCount + " фрагмент(ов). Скрытие живёт только " +
          "в браузере: файлы в репозитории остаются на месте.",
      });
    }

    var removedSubjects = isObject(excluded.removedSubjects)
      ? excluded.removedSubjects
      : {};
    var removedSubjectCount = Object.keys(removedSubjects).filter(function (dir) {
      return !!removedSubjects[dir];
    }).length;
    if (removedSubjectCount) {
      result.excluded.push({
        kind: "removed-subjects",
        title: "Скрытые предметы",
        detail:
          "Скрыто " + removedSubjectCount + " предмет(ов). Это локальное " +
          "скрытие, файлы репозитория не удаляются.",
      });
    }

    if (excluded.presentation) {
      result.excluded.push({
        kind: "presentation",
        title: "Оформление",
        detail:
          "Тема, ширина панелей, ширина страницы и стиль подсветки кода " +
          "остаются настройками браузера и в патч не входят.",
      });
    }
  }

  // ---------------------------------------------------------------------
  // Сборка: подтягивает исходные JSON из ветки, строит diff'ы и data.js.
  // ---------------------------------------------------------------------

  function rawJsonUrl(planData, path) {
    var config = planData.config;
    if (!config.owner || !config.repo || !config.branch) {
      return "";
    }
    var encoded = String(path)
      .split("/")
      .map(function (part) {
        return encodeURIComponent(part);
      })
      .join("/");
    return (
      "https://raw.githubusercontent.com/" +
      encodeURIComponent(config.owner) +
      "/" +
      encodeURIComponent(config.repo) +
      "/" +
      encodeURIComponent(config.branch) +
      "/" +
      encoded
    );
  }

  function fetchText(url) {
    if (!url || typeof window.fetch !== "function") {
      return Promise.reject(new Error("fetch недоступен"));
    }
    var options = { cache: "no-store", mode: "cors" };
    var timer = null;
    if (typeof window.AbortController === "function") {
      var controller = new window.AbortController();
      options.signal = controller.signal;
      timer = window.setTimeout(function () {
        controller.abort();
      }, 12000);
    }
    return window.fetch(url, options).then(
      function (response) {
        if (timer) {
          window.clearTimeout(timer);
        }
        if (!response.ok) {
          throw new Error("HTTP " + response.status);
        }
        return response.text();
      },
      function (error) {
        if (timer) {
          window.clearTimeout(timer);
        }
        throw error;
      }
    );
  }

  function sameJson(left, right) {
    return JSON.stringify(left) === JSON.stringify(right);
  }

  function build(planData) {
    if (!planData || !Array.isArray(planData.files)) {
      return Promise.reject(new Error("пустой план патча"));
    }
    var jsonFiles = planData.files.filter(function (file) {
      return file.kind === "json" && file.status === "modified";
    });
    var tasks = jsonFiles.map(function (file) {
      var url = rawJsonUrl(planData, file.path);
      return fetchText(url).then(
        function (content) {
          return { path: file.path, text: content, fetched: true };
        },
        function (error) {
          return {
            path: file.path,
            text: null,
            fetched: false,
            error: error && error.message ? error.message : "ошибка сети",
          };
        }
      );
    });
    return Promise.all(tasks).then(function (fetchedList) {
      var bases = {};
      fetchedList.forEach(function (item) {
        bases[item.path] = item;
      });
      var report = {
        files: [],
        warnings: planData.warnings.slice(),
        skipped: planData.skipped.slice(),
        excluded: planData.excluded.slice(),
        totals: { files: 0, additions: 0, deletions: 0 },
        basePayload: planData.basePayload,
      };

      function warn(message) {
        if (report.warnings.indexOf(message) === -1) {
          report.warnings.push(message);
        }
      }

      planData.files.forEach(function (file) {
        if (file.kind === "json") {
          var targetText;
          var baseText;
          if (file.status === "added") {
            targetText = renderJsonFile(file.jsonKind, file.desired);
            baseText = "";
          } else {
            var fetched = bases[file.path];
            baseText = fetched && fetched.text;
            if (!baseText) {
              baseText = renderJsonFile(file.jsonKind, file.baseValues);
              warn(
                "Не удалось загрузить " + file.path + " с GitHub (" +
                  (fetched && fetched.error ? fetched.error : "нет ответа") +
                  "). Файл собран заново из site/data.js — патч может не примениться."
              );
            } else {
              var parsed = null;
              try {
                parsed = JSON.parse(baseText);
              } catch (error) {
                parsed = null;
              }
              if (!parsed) {
                baseText = renderJsonFile(file.jsonKind, file.baseValues);
                warn(
                  file.path + " в ветке не разбирается как JSON — файл " +
                    "собран заново из site/data.js, патч может не примениться."
                );
              } else {
                var mismatch = Object.keys(file.baseValues).some(function (key) {
                  return !sameJson(parsed[key], file.baseValues[key]);
                });
                if (mismatch) {
                  warn(
                    file.path + " в ветке " + planData.config.branch +
                      " отличается от site/data.js: патч может отменить чужие " +
                      "правки. Пересоберите data.js перед коммитом."
                  );
                }
              }
            }
            targetText = patchJsonText(baseText, file.fields);
            var valid = false;
            if (targetText) {
              try {
                var check = JSON.parse(targetText);
                valid = Object.keys(file.fields).every(function (key) {
                  return sameJson(check[key], file.fields[key]);
                });
              } catch (error) {
                valid = false;
              }
            }
            if (!valid) {
              targetText = renderJsonFile(file.jsonKind, file.desired);
              warn(
                file.path + ": не удалось сохранить исходное форматирование — " +
                  "файл пересобран целиком."
              );
            }
          }
          var jsonPatch = filePatch(file.path, file.status, baseText, targetText);
          if (jsonPatch) {
            report.files.push(jsonPatch);
          }
          return;
        }
        var baseCode = file.status === "added" ? "" : text(file.baseCode, "");
        var patch = filePatch(
          file.path,
          file.status,
          baseCode,
          file.targetCode,
          file.from
        );
        if (patch) {
          report.files.push(patch);
        }
      });

      var payload = buildPayload(planData);
      var basePayloadText = renderJs(planData.basePayload || { schema: 1, subjects: [] });
      var targetPayloadText = renderJs(payload);
      if (basePayloadText !== targetPayloadText) {
        var dataPatch = filePatch(
          "site/data.js",
          "modified",
          basePayloadText,
          targetPayloadText
        );
        if (dataPatch) {
          report.files.push(dataPatch);
        }
      }

      report.files.sort(function (left, right) {
        if (left.path === "site/data.js") {
          return 1;
        }
        if (right.path === "site/data.js") {
          return -1;
        }
        if (left.path < right.path) {
          return -1;
        }
        if (left.path > right.path) {
          return 1;
        }
        return 0;
      });
      report.files.forEach(function (file) {
        report.totals.files += 1;
        report.totals.additions += file.additions;
        report.totals.deletions += file.deletions;
      });
      report.empty = report.files.length === 0;
      return report;
    });
  }

  function buildPayload(planData) {
    return {
      schema: 1,
      subjects: planData.subjects.map(function (subject) {
        return {
          id: subject.id,
          dir: subject.dir,
          title: subject.title,
          description: subject.description,
          conspectuses: subject.conspects.map(function (conspect) {
            return {
              id: conspect.id,
              dir: conspect.dir,
              title: conspect.title,
              description: conspect.description,
              status: conspect.status,
              tags: conspect.tags,
              scenes: conspect.scenes.map(function (scene) {
                return {
                  id: scene.id,
                  file: scene.file,
                  "class": scene.className,
                  title: scene.title,
                  summary: scene.summary,
                  narration: scene.narration,
                  code: scene.code,
                };
              }),
            };
          }),
        };
      }),
    };
  }

  function renderJs(payload) {
    return (
      HEADER +
      "window.LEARNING_DATA = " +
      JSON.stringify(payload, null, 2) +
      ";\n"
    );
  }

  // ---------------------------------------------------------------------
  // Mailbox-файл для `git am` и его имя.
  // ---------------------------------------------------------------------

  function pad2(value) {
    return value < 10 ? "0" + value : String(value);
  }

  var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var MONTHS = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];

  // RFC 2822: Tue, 30 Dec 2026 12:34:56 +0300
  function rfc2822(date) {
    var offset = -date.getTimezoneOffset();
    var sign = offset >= 0 ? "+" : "-";
    var absolute = Math.abs(offset);
    return (
      DAYS[date.getDay()] +
      ", " +
      pad2(date.getDate()) +
      " " +
      MONTHS[date.getMonth()] +
      " " +
      date.getFullYear() +
      " " +
      pad2(date.getHours()) +
      ":" +
      pad2(date.getMinutes()) +
      ":" +
      pad2(date.getSeconds()) +
      " " +
      sign +
      pad2(Math.floor(absolute / 60)) +
      pad2(absolute % 60)
    );
  }

  // prefix — безопасный slug из identity.patchIdentity(config) (обычно brand
  // или storagePrefix). Без него берётся нейтральное имя, без бренда.
  function fileName(date, prefix) {
    var when = date instanceof Date ? date : new Date();
    var slug = text(prefix, "").trim() || "site";
    return (
      slug +
      "-" +
      when.getFullYear() +
      pad2(when.getMonth() + 1) +
      pad2(when.getDate()) +
      "-" +
      pad2(when.getHours()) +
      pad2(when.getMinutes()) +
      ".patch"
    );
  }

  function patchSubject(title) {
    return String(title || "")
      .replace(/[\r\n]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  // Тип коммита по id; null — тип не задан. Неизвестный тип — ошибка:
  // молча подставлять другой нельзя, иначе тема разойдётся с выбором.
  function commitType(type) {
    var id = String(type === null || type === undefined ? "" : type).trim();
    if (!id) {
      return null;
    }
    for (var index = 0; index < COMMIT_TYPES.length; index += 1) {
      if (COMMIT_TYPES[index].id === id) {
        return COMMIT_TYPES[index];
      }
    }
    throw new Error(
      "неизвестный тип коммита «" + id + "»: допустимы " +
        COMMIT_TYPES.map(function (item) {
          return item.id;
        }).join(", ")
    );
  }

  // Обрезка по code points: эмодзи и другие суррогатные пары не рвутся.
  function sliceScope(value) {
    var chars = Array.from(String(value));
    if (chars.length <= SCOPE_LIMIT) {
      return String(value);
    }
    return chars.slice(0, SCOPE_LIMIT).join("");
  }

  // Раздел в скобках (`fix(data): …`) нормализуется: без служебных
  // символов, пробелов внутри и лишних дефисов по краям. Обрезка идёт
  // до финальной зачистки дефисов, иначе на границе лимита остаётся
  // дефис и повторная нормализация даёт другое значение.
  function normalizeScope(scope) {
    var clean = String(scope == null ? "" : scope)
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .replace(/[()]/g, "")
      .replace(/:/g, "")
      .replace(/\s+/g, "-")
      .trim()
      .replace(/^-+|-+$/g, "");
    return sliceScope(clean).replace(/^-+|-+$/g, "");
  }

  // Префикс темы: `тип` или `тип(раздел)`, затем `": "`. Без типа — пусто:
  // старые вызовы formatSubject(type, title) остаются без префикса.
  function subjectPrefix(type, scope) {
    var known = commitType(type);
    if (!known) return "";
    var clean = normalizeScope(scope);
    return known.id + (clean ? "(" + clean + ")" : "") + ": ";
  }

  // Тема коммита: `<тип>(<раздел>): <сообщение>`, без переводов строк
  // и лишних пробелов. Без типа (старый вызов) — прежняя тема, только
  // название; третий аргумент необязателен.
  function formatSubject(type, title, scope) {
    var subject = patchSubject(title);
    var prefix = subjectPrefix(type, scope);
    if (!prefix) return subject;
    return patchSubject(subject ? prefix + subject : "");
  }

  function patchDescription(description) {
    return String(description || "")
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map(function (line) {
        // Служебные строки не должны выглядеть как начало diff'а или
        // разделитель сообщения. Строку «From » экранируем по mboxrd:
        // иначе git am примет её за начало нового письма.
        if (/^From /.test(line)) {
          return ">" + line;
        }
        if (/^(---|diff --git |index )/.test(line)) {
          return " " + line;
        }
        return line.replace(/\s+$/, "");
      })
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  // report — результат build(); meta: {type, title, scope, description, date}.
  // author и email приходят из identity.patchIdentity(config) в app.js.
  function formatPatch(report, meta) {
    if (!report || !Array.isArray(report.files) || !report.files.length) {
      throw new Error("нечего включать в патч");
    }
    var info = isObject(meta) ? meta : {};
    var title = formatSubject(info.type, info.title, info.scope);
    if (!title) {
      throw new Error("не задано название коммита");
    }
    // Жёсткий предохранитель: панель тоже проверяет лимит, но патч можно
    // собрать и в обход неё — длинная тема ломает правило репозитория.
    if (title.length > SUBJECT_LIMIT) {
      throw new Error(
        "тема коммита длиннее " + SUBJECT_LIMIT + " символов"
      );
    }
    var when = info.date instanceof Date ? info.date : new Date();
    var author = text(info.author, "").replace(/[\r\n]+/g, " ").trim() || "site";
    var email =
      text(info.email, "").replace(/[\r\n]+/g, " ").trim() || "noreply@site.local";
    var lines = [];
    lines.push("From " + PATCH_FROM);
    lines.push("From: " + author + " <" + email + ">");
    lines.push("Date: " + rfc2822(when));
    lines.push("Subject: [PATCH] " + title);
    lines.push("");
    var description = patchDescription(info.description);
    if (description) {
      lines.push(description);
      lines.push("");
    }
    lines.push("---");
    var body = report.files
      .map(function (file) {
        return file.patch;
      })
      .join("");
    var out = lines.join("\n") + "\n" + body;
    if (out.charAt(out.length - 1) !== "\n") {
      out += "\n";
    }
    return out;
  }

  function statusLabel(status) {
    if (status === "added") {
      return "добавлен";
    }
    if (status === "deleted") {
      return "удалён";
    }
    if (status === "renamed") {
      return "переименован";
    }
    return "изменён";
  }

  function countLabel(additions, deletions) {
    return "+" + additions + " / −" + deletions;
  }

  return {
    plan: plan,
    build: build,
    formatPatch: formatPatch,
    fileName: fileName,
    statusLabel: statusLabel,
    countLabel: countLabel,
    // Кнопка коммита: есть ли файлы патча, правки вне патча или
    // незавершённые черновики, о которых нужно рассказать в панели.
    commitPlanState: commitPlanState,
    // Панель коммита берёт типы, лимит темы и сборку темы отсюда.
    commitTypes: COMMIT_TYPES,
    subjectLimit: SUBJECT_LIMIT,
    scopeLimit: SCOPE_LIMIT,
    formatSubject: formatSubject,
    normalizeScope: normalizeScope,
    subjectPrefix: subjectPrefix,
    // Разбор сцены без запуска Python — для проверки черновиков.
    sceneInfo: sceneInfo,
  };
})();
