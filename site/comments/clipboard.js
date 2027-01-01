/*
 * Копирование кода комментария: navigator.clipboard → legacy textarea →
 * prompt. root и options нужны для внедрения окружения в тестах.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(root, require("./constants.js"));
  } else {
    var parts = root.LEARNING_COMMENTS_PARTS || (root.LEARNING_COMMENTS_PARTS = {});
    parts.clipboard = factory(root, parts.constants);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (root, constants) {
  "use strict";

  var COPY_PROMPT_HINT = constants.COPY_PROMPT_HINT;

  // Запасной путь для браузеров без navigator.clipboard (небезопасный
  // контекст, старые движки). Возвращает true, если копирование удалось.
  function legacyCopyText(text) {
    var document = root && root.document;
    if (!document || typeof document.createElement !== "function") {
      return false;
    }
    var area = document.createElement("textarea");
    if (!area || !area.style) {
      return false;
    }
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    if (!document.body || typeof document.body.appendChild !== "function") {
      return false;
    }
    document.body.appendChild(area);
    var copied = false;
    try {
      if (typeof area.select === "function") {
        area.select();
      }
      copied = typeof document.execCommand === "function" && !!document.execCommand("copy");
    } catch (error) {
      copied = false;
    }
    document.body.removeChild(area);
    return copied;
  }

  function promptCopyText(text) {
    if (!root || typeof root.prompt !== "function") {
      return false;
    }
    root.prompt(COPY_PROMPT_HINT, text);
    return true;
  }

  // Копирование кода без поломки виджета: navigator.clipboard (или явно
  // переданный clipboard), затем скрытая textarea + execCommand, затем
  // prompt. onFail срабатывает и после prompt: успех в этом случае неизвестен.
  // options.legacyCopy/options.promptCopy нужны тестам, чтобы не трогать
  // реальные document.body и window.prompt.
  function copyTextToClipboard(text, options, onDone, onFail) {
    var settings = options || {};
    var value = String(text == null ? "" : text);
    var done = typeof onDone === "function" ? onDone : function () {};
    var fail = typeof onFail === "function" ? onFail : function () {};

    function finish() {
      try {
        done();
      } catch (error) {}
    }

    function fallback() {
      var legacy = typeof settings.legacyCopy === "function" ? settings.legacyCopy : legacyCopyText;
      var prompt = typeof settings.promptCopy === "function" ? settings.promptCopy : promptCopyText;
      var copied = false;
      try {
        copied = !!legacy(value);
      } catch (error) {
        copied = false;
      }
      if (copied) {
        finish();
        return;
      }
      try {
        prompt(value);
      } catch (error) {}
      try {
        fail();
      } catch (error) {}
    }

    var clipboard = settings.clipboard;
    if (clipboard === undefined) {
      clipboard = typeof navigator !== "undefined" ? navigator.clipboard : null;
    }
    if (clipboard && typeof clipboard.writeText === "function") {
      try {
        Promise.resolve(clipboard.writeText(value)).then(finish, fallback);
        return;
      } catch (error) {
        // Синхронное исключение writeText — переходим к запасным путям.
      }
    }
    fallback();
  }

  return { copyTextToClipboard: copyTextToClipboard };
});
