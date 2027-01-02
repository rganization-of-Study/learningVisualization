(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  // Tab/Shift+Tab: без выделения — 4 пробела в позицию каретки, с выделением
  // нескольких строк — отступ/снятие отступа у всех строк.
  function indentCodeSelection(textarea, outdent) {
    var value = textarea.value;
    var start = textarea.selectionStart;
    var end = textarea.selectionEnd;
    if (!outdent && value.slice(start, end).indexOf("\n") === -1) {
      textarea.setRangeText("    ", start, end, "end");
      return true;
    }
    var first = A.codeLineStart(value, start);
    var lastStart = A.codeLineStart(value, end > start ? end - 1 : end);
    var blockEnd = value.indexOf("\n", lastStart);
    if (blockEnd === -1) {
      blockEnd = value.length;
    }
    var block = value.slice(first, blockEnd);
    var oldLines = block.split("\n");
    var newLines = oldLines.map(function (line) {
      if (outdent) {
        return line.replace(/^\t|^ {1,4}/, "");
      }
      return line ? "    " + line : line;
    });
    var next = newLines.join("\n");
    if (next === block) {
      return false;
    }
    textarea.setRangeText(next, first, blockEnd, "start");
    if (start === end) {
      var lineIndex = value.slice(first, start).split("\n").length - 1;
      var removed = oldLines[lineIndex].length - newLines[lineIndex].length;
      var caret = Math.max(first, start - removed);
      textarea.setSelectionRange(caret, caret);
    } else {
      textarea.setSelectionRange(first, first + next.length);
    }
    return true;
  }

  // Полноэкранный режим редактора кода — CSS-разворачивание блока поверх
  // вьюпорта. Состояние хранится отдельно от DOM: renderRoute обязан снять
  // классы и блокировку прокрутки, даже если редактор уже пересоздан.
  var codeFullscreenState = null;

  function isCodeFullscreen() {
    return codeFullscreenState !== null;
  }

  function syncCodeFullscreenButton(button, active) {
    if (!button) {
      return;
    }
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
    button.setAttribute(
      "aria-label",
      active ? A.CODE_FULLSCREEN_EXIT_LABEL : A.CODE_FULLSCREEN_LABEL
    );
    button.title = active
      ? A.CODE_FULLSCREEN_EXIT_LABEL + ". Escape — выйти."
      : A.CODE_FULLSCREEN_LABEL;
    button.setAttribute(
      "data-longhint",
      active ? A.CODE_FULLSCREEN_EXIT_HINT : A.CODE_FULLSCREEN_HINT
    );
  }

  // Ширина классического скроллбара страницы: пока режим открыт, body
  // не прокручивается, и без компенсации центрированная страница сдвигается.
  function codeFullscreenScrollbarWidth() {
    return Math.max(0, window.innerWidth - document.documentElement.clientWidth);
  }

  function enterCodeFullscreen(block, button) {
    if (codeFullscreenState) {
      return;
    }
    var scrollEl = block.querySelector(".code-scroll");
    var textarea = block.querySelector(".code-input");
    codeFullscreenState = {
      block: block,
      button: button,
      scrollEl: scrollEl,
      // Ссылка на исходный textarea: при выходе по ней понимаем, что
      // selectionStart/End всё ещё принадлежат тому же полю.
      textarea: textarea,
      scrollLeft: scrollEl ? scrollEl.scrollLeft : 0,
      scrollTop: scrollEl ? scrollEl.scrollTop : 0,
      caretStart: textarea ? textarea.selectionStart : 0,
      caretEnd: textarea ? textarea.selectionEnd : 0,
    };
    document.documentElement.style.setProperty(
      "--code-scrollbar-w",
      codeFullscreenScrollbarWidth() + "px"
    );
    document.body.classList.add("code-fullscreen-open");
    block.classList.add("is-fullscreen");
    syncCodeFullscreenButton(button, true);
    document.addEventListener("keydown", onCodeFullscreenKeydown, false);

    // Метрики блока меняются после переключения в fixed; прокрутку и каретку
    // возвращаем на следующем кадре, когда браузер уже пересчитал layout.
    window.requestAnimationFrame(function () {
      if (!codeFullscreenState || codeFullscreenState.block !== block) {
        return;
      }
      if (scrollEl) {
        scrollEl.scrollLeft = codeFullscreenState.scrollLeft;
        scrollEl.scrollTop = codeFullscreenState.scrollTop;
      }
      var active = block.querySelector(".code-input");
      if (active) {
        active.focus({ preventScroll: true });
        active.setSelectionRange(
          codeFullscreenState.caretStart,
          codeFullscreenState.caretEnd
        );
      }
    });
  }

  function exitCodeFullscreen(options) {
    var state = codeFullscreenState;
    if (!state) {
      return;
    }
    var focus = !!(options && options.focus);
    codeFullscreenState = null;
    document.removeEventListener("keydown", onCodeFullscreenKeydown, false);

    // Пока редактор был развёрнут, пользователь мог прокрутить код.
    // Возвращаем актуальную прокрутку, а не ту, что была при входе.
    var currentLeft = state.scrollEl ? state.scrollEl.scrollLeft : 0;
    var currentTop = state.scrollEl ? state.scrollEl.scrollTop : 0;
    state.block.classList.remove("is-fullscreen");
    document.body.classList.remove("code-fullscreen-open");
    document.documentElement.style.removeProperty("--code-scrollbar-w");
    syncCodeFullscreenButton(state.button, false);

    if (state.scrollEl) {
      state.scrollEl.scrollLeft = currentLeft;
      state.scrollEl.scrollTop = currentTop;
    }
    if (!focus) {
      return;
    }
    window.requestAnimationFrame(function () {
      var textarea = state.block.querySelector(".code-input");
      if (textarea) {
        // Каретка могла сдвинуться, пока редактор был развёрнут. Берём её
        // текущую позицию до focus(); сохранённую при входе используем
        // только если поле успели пересоздать.
        var start = state.caretStart;
        var end = state.caretEnd;
        if (
          textarea === state.textarea &&
          typeof textarea.selectionStart === "number" &&
          typeof textarea.selectionEnd === "number"
        ) {
          start = textarea.selectionStart;
          end = textarea.selectionEnd;
        }
        textarea.focus({ preventScroll: true });
        textarea.setSelectionRange(start, end);
      } else if (state.button && state.button.isConnected) {
        state.button.focus({ preventScroll: true });
      }
    });
  }

  // Вызывается из renderRoute: DOM страницы заменяется, поэтому режим надо
  // снять без возврата фокуса на исчезающий элемент.
  function resetCodeFullscreen() {
    exitCodeFullscreen({ focus: false });
  }

  function onCodeFullscreenKeydown(event) {
    if (event.key !== "Escape" || !codeFullscreenState) {
      return;
    }
    event.preventDefault();
    exitCodeFullscreen({ focus: true });
  }

  // --- exports ---
  A.indentCodeSelection = indentCodeSelection;
  Object.defineProperty(A, "codeFullscreenState", {
    enumerable: true,
    get: function () { return codeFullscreenState; },
    set: function (value) { codeFullscreenState = value; },
  });
  A.isCodeFullscreen = isCodeFullscreen;
  A.syncCodeFullscreenButton = syncCodeFullscreenButton;
  A.codeFullscreenScrollbarWidth = codeFullscreenScrollbarWidth;
  A.enterCodeFullscreen = enterCodeFullscreen;
  A.exitCodeFullscreen = exitCodeFullscreen;
  A.resetCodeFullscreen = resetCodeFullscreen;
  A.onCodeFullscreenKeydown = onCodeFullscreenKeydown;
})(window);
