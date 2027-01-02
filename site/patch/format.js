/*
 * Mailbox-файл для `git am`: тема, подпись автора, дата и имя патча.
 * Тип и раздел необязательны; author/email/prefix передаёт вызывающий код.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(require("./constants.js"), require("./text.js"));
  } else {
    var parts = root.LEARNING_PATCH_PARTS || (root.LEARNING_PATCH_PARTS = {});
    parts.format = factory(parts.constants, parts.text);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (constants, textPart) {
  "use strict";

  var PATCH_FROM = constants.PATCH_FROM;
  var COMMIT_TYPES = constants.COMMIT_TYPES;
  var SUBJECT_LIMIT = constants.SUBJECT_LIMIT;
  var SCOPE_LIMIT = constants.SCOPE_LIMIT;
  var text = textPart.text;
  var isObject = textPart.isObject;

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


  return {
    fileName: fileName,
    formatPatch: formatPatch,
    formatSubject: formatSubject,
    normalizeScope: normalizeScope,
    subjectPrefix: subjectPrefix,
  };

});
