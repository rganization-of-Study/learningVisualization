/*
 * mount: виджет комментариев на странице фрагмента. Загружает данные
 * через клиент, рисует viewHtml, обрабатывает «Обновить», «Повторить»
 * и копирование кода; root/options делают окружение внедряемым.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(
      root,
      require("./constants.js"),
      require("./html.js"),
      require("./client.js"),
      require("./clipboard.js"),
      require("./github.js")
    );
  } else {
    var parts = root.LEARNING_COMMENTS_PARTS || (root.LEARNING_COMMENTS_PARTS = {});
    parts.mount = factory(root, parts.constants, parts.html, parts.client, parts.clipboard, parts.github);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (root, constants, html, commentsClient, clipboard, github) {
  "use strict";

  var COPY_CODE_LABEL = constants.COPY_CODE_LABEL;
  var COPIED_CODE_LABEL = constants.COPIED_CODE_LABEL;
  var COPY_FEEDBACK_MS = constants.COPY_FEEDBACK_MS;
  var viewHtml = html.viewHtml;
  var sharedClientForConfig = commentsClient.sharedClientForConfig;
  var copyTextToClipboard = clipboard.copyTextToClipboard;
  var isAbortError = github.isAbortError;

  function mount(container, options) {
    var settings = options || {};
    var context = settings.context || null;
    var noop = { destroy: function () {}, refresh: function () {}, getState: function () { return null; } };
    if (!container || typeof container.addEventListener !== "function" || !context || !context.isScene || context.local) {
      return noop;
    }
    var client = settings.client || sharedClientForConfig(settings.config || {}, settings.clientOptions || null);
    var state = { status: "loading" };
    var AbortControllerImpl = root && typeof root.AbortController === "function"
      ? root.AbortController
      : (typeof AbortController !== "undefined" ? AbortController : null);
    var destroyed = false;
    var sequence = 0;
    var controller = null;
    var copyTimers = [];
    var copyFeedbackMs =
      typeof settings.copyFeedbackMs === "number" && isFinite(settings.copyFeedbackMs) && settings.copyFeedbackMs >= 0
        ? settings.copyFeedbackMs
        : COPY_FEEDBACK_MS;
    // copyText — точка внедрения для тестов; по умолчанию работает
    // navigator.clipboard с запасными путями. settings.clipboard позволяет
    // подменить только clipboard API, не трогая fallback.
    var copyText = typeof settings.copyText === "function"
      ? settings.copyText
      : function (textValue, done, fail) {
          copyTextToClipboard(textValue, { clipboard: settings.clipboard }, done, fail);
        };

    function clearCopyTimers() {
      for (var index = 0; index < copyTimers.length; index += 1) {
        root.clearTimeout(copyTimers[index].timer);
      }
      copyTimers = [];
    }

    function render() {
      if (destroyed) {
        return;
      }
      clearCopyTimers();
      container.innerHTML = viewHtml(state, {
        context: context,
        isScene: true,
      });
    }

    function hasClass(node, name) {
      if (!node) {
        return false;
      }
      if (node.classList && typeof node.classList.contains === "function") {
        return node.classList.contains(name);
      }
      var value = node.className;
      return typeof value === "string" && (" " + value + " ").indexOf(" " + name + " ") !== -1;
    }

    function closestClass(node, name) {
      var current = node;
      while (current && current !== container) {
        if (hasClass(current, name)) {
          return current;
        }
        current = current.parentNode;
      }
      return null;
    }

    function queryWithin(from, selector) {
      if (!from || typeof from.querySelector !== "function") {
        return null;
      }
      try {
        return from.querySelector(selector);
      } catch (error) {
        return null;
      }
    }

    function findCodeNode(block) {
      return queryWithin(block, "code");
    }

    function findStatusNode(block) {
      return queryWithin(block, "[data-comments-code-status]");
    }

    function setCopyState(button, status, copied) {
      if (button.classList && typeof button.classList.toggle === "function") {
        button.classList.toggle("is-copied", copied);
      }
      var label = copied ? COPIED_CODE_LABEL : COPY_CODE_LABEL;
      if (typeof button.setAttribute === "function") {
        button.setAttribute("aria-label", label);
        button.setAttribute("title", label);
      }
      if (status) {
        status.textContent = copied ? label : "";
      }
    }

    function scheduleCopyReset(button, status) {
      for (var index = copyTimers.length - 1; index >= 0; index -= 1) {
        if (copyTimers[index].button === button) {
          root.clearTimeout(copyTimers[index].timer);
          copyTimers.splice(index, 1);
        }
      }
      var entry = { button: button };
      entry.timer = root.setTimeout(function () {
        var position = copyTimers.indexOf(entry);
        if (position !== -1) {
          copyTimers.splice(position, 1);
        }
        if (!destroyed) {
          setCopyState(button, status, false);
        }
      }, copyFeedbackMs);
      copyTimers.push(entry);
    }

    // Текст берётся из DOM (code.textContent), а не из HTML-атрибута:
    // сущности уже раскодированы, сама кнопка в текст не попадает.
    function copyCode(button) {
      var block = closestClass(button, "comment-code-block");
      var code = findCodeNode(block);
      if (!block || !code) {
        return;
      }
      var status = findStatusNode(block);
      var value = code.textContent == null ? "" : String(code.textContent);
      copyText(value, function () {
        if (destroyed) {
          return;
        }
        setCopyState(button, status, true);
        scheduleCopyReset(button, status);
      }, function () {
        // Копирование не удалось: виджет продолжает работать, состояние
        // успеха не показываем (пользователю уже показан prompt).
      });
    }

    // Результат загрузки или обновления — наружу, чтобы страница могла
    // обновить свой счётчик комментариев. Третий аргумент — было ли это
    // ручное «Обновить» (fresh). Ошибка приходит как null: прошлое значение
    // трогать нельзя, ложный 0 хуже устаревшего числа.
    function notify(result, error, fresh) {
      if (typeof settings.onUpdate !== "function") {
        return;
      }
      try {
        settings.onUpdate(result || null, error || null, !!fresh);
      } catch (callbackError) {}
    }

    function load(fresh) {
      sequence += 1;
      var currentSequence = sequence;
      if (controller && typeof controller.abort === "function") {
        try {
          controller.abort();
        } catch (error) {}
      }
      controller = AbortControllerImpl ? new AbortControllerImpl() : null;
      state = { status: "loading" };
      render();
      client.getSceneComments(context, {
        fresh: !!fresh,
        signal: controller ? controller.signal : undefined,
      }).then(function (result) {
        if (destroyed || currentSequence !== sequence) {
          return;
        }
        state = { status: "ready", data: result };
        render();
        notify(result, null, fresh);
      }, function (error) {
        if (destroyed || currentSequence !== sequence) {
          return;
        }
        if (isAbortError(error)) {
          return;
        }
        state = { status: "error", error: error };
        render();
        notify(null, error, fresh);
      });
    }

    function onClick(event) {
      var target = event.target;
      while (target && target !== container && !(target.getAttribute && target.getAttribute("data-comments-action"))) {
        target = target.parentNode;
      }
      if (!target || target === container) {
        return;
      }
      var action = target.getAttribute("data-comments-action");
      if (action === "refresh") {
        if (typeof event.preventDefault === "function") {
          event.preventDefault();
        }
        load(true);
      } else if (action === "retry") {
        if (typeof event.preventDefault === "function") {
          event.preventDefault();
        }
        load(false);
      } else if (action === "copy-code") {
        if (typeof event.preventDefault === "function") {
          event.preventDefault();
        }
        copyCode(target);
      }
    }

    container.addEventListener("click", onClick);
    load(false);

    return {
      destroy: function () {
        destroyed = true;
        sequence += 1;
        if (controller && typeof controller.abort === "function") {
          try {
            controller.abort();
          } catch (error) {}
        }
        controller = null;
        clearCopyTimers();
        container.removeEventListener("click", onClick);
        container.innerHTML = "";
      },
      refresh: function () {
        if (!destroyed) {
          load(true);
        }
      },
      getState: function () {
        return state;
      },
    };
  }


  return { mount: mount };
});
