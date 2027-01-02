(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  // Попадание в полосу прокрутки .code-scroll: цель события — сам скроллер,
  // а координаты лежат правее clientWidth или ниже clientHeight (включая
  // место под классический скроллбар). Такие клики не перехватываем, иначе
  // перетаскивание ползунка перестанет работать.
  function isCodeScrollbarHit(event, scrollEl) {
    if (!scrollEl || typeof event.clientX !== "number") {
      return false;
    }
    var rect = scrollEl.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX >= rect.right ||
      event.clientY < rect.top ||
      event.clientY >= rect.bottom
    ) {
      return false;
    }
    var x = event.clientX - rect.left - scrollEl.clientLeft;
    var y = event.clientY - rect.top - scrollEl.clientTop;
    return x >= scrollEl.clientWidth || y >= scrollEl.clientHeight;
  }

  function attachCodeEditing(subject, conspect, scene, block) {
    var highlightEl = document.getElementById("code-highlight");
    var linesEl = document.getElementById("code-lines");
    var numbersEl = document.getElementById("code-numbers");
    var marksEl = document.getElementById("code-marks");
    var mainEl = document.getElementById("code-main");
    var fullscreenButton = document.getElementById("code-fullscreen");
    if (!highlightEl || !linesEl || !mainEl) {
      return;
    }
    var original = A.effectiveSceneCode(scene);
    var baseCode = A.normalizeCode(scene.code || "");
    var textarea = null;
    var finished = false;

    function updateView(value) {
      var code = A.normalizeCode(value);
      var lines = code.split("\n");
      highlightEl.innerHTML = A.highlightedCodeHtml(code);
      if (numbersEl) {
        numbersEl.textContent = A.codeLineNumbers(lines.length);
      }
      linesEl.style.minWidth = String(lines.length).length + 1 + "ch";
      if (marksEl) {
        marksEl.innerHTML = A.codeMarksHtml(baseCode, code);
      }
    }

    function beginEditing() {
      if (textarea) {
        return;
      }
      finished = false;
      textarea = document.createElement("textarea");
      textarea.className = "code-input";
      textarea.id = "code-input";
      textarea.value = A.normalizeCode(original);
      textarea.setAttribute("spellcheck", "false");
      textarea.setAttribute("autocomplete", "off");
      textarea.setAttribute("autocapitalize", "off");
      textarea.setAttribute("wrap", "off");
      textarea.setAttribute(
        "aria-label",
        "Редактор кода фрагмента. Ctrl+Enter — сохранить, Escape — отменить."
      );
      mainEl.appendChild(textarea);
      block.classList.add("is-editing");

      textarea.addEventListener("input", function () {
        updateView(textarea.value);
      });
      textarea.addEventListener("keydown", function (event) {
        if (event.key === "Tab") {
          event.preventDefault();
          if (A.indentCodeSelection(textarea, event.shiftKey)) {
            updateView(textarea.value);
          }
        } else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          finishEditing(false);
        } else if (event.key === "Enter") {
          event.preventDefault();
          if (A.insertCodeNewline(textarea)) {
            updateView(textarea.value);
          }
        } else if (event.key === "Escape") {
          event.preventDefault();
          // В полном экране Escape сначала сворачивает редактор и только
          // второй Escape отменяет правку.
          if (A.isCodeFullscreen()) {
            A.exitCodeFullscreen({ focus: true });
            return;
          }
          finishEditing(true);
        }
      });
      textarea.addEventListener("blur", function () {
        finishEditing(false);
      });

      textarea.focus();
      textarea.setSelectionRange(0, 0);
      textarea.scrollTop = 0;
    }

    function finishEditing(cancelled) {
      if (finished) {
        return;
      }
      finished = true;
      if (A.isCodeFullscreen() && A.codeFullscreenState.block === block) {
        A.exitCodeFullscreen({ focus: false });
      }
      var value = A.normalizeCode(textarea.value);
      block.classList.remove("is-editing");
      if (textarea.parentNode) {
        textarea.parentNode.removeChild(textarea);
      }
      textarea = null;
      if (cancelled || value === original) {
        updateView(original);
        return;
      }
      var baseCode = A.normalizeCode(scene.code || "");
      A.performAction(
        {
          type: "code",
          action:
            A.trimCodeEnd(value) === A.trimCodeEnd(baseCode)
              ? "Возвращён исходный код фрагмента"
              : "Изменён код фрагмента",
          ref: A.sceneRef(subject, conspect, scene),
        },
        function () {
          A.storeSceneCode(conspect, scene, value);
        }
      );
      // render() отложен, как у озвучки: иначе клик по ссылке или кнопке,
      // который вызвал blur, теряется вместе с заменённым DOM.
      if (value.trim()) {
        block.classList.remove("code-block-empty");
        block.classList.add("has-copy");
        var emptyEl = block.querySelector(".code-empty");
        if (emptyEl && emptyEl.parentNode) {
          emptyEl.parentNode.removeChild(emptyEl);
        }
      }
      window.setTimeout(A.render, 60);
    }

    if (fullscreenButton) {
      // preventDefault на mousedown не даёт textarea потерять фокус: иначе
      // blur сохранил бы правку и render() убрал бы блок вместе с режимом.
      fullscreenButton.addEventListener("mousedown", function (event) {
        event.preventDefault();
      });
      fullscreenButton.addEventListener("click", function () {
        if (A.isCodeFullscreen()) {
          A.exitCodeFullscreen({ focus: true });
          return;
        }
        if (!textarea) {
          beginEditing();
        }
        A.enterCodeFullscreen(block, fullscreenButton);
      });
    }

    // В полноэкранном режиме клик по пустой области блока (padding
    // .code-scroll, gutter, пространство под последней строкой) не должен
    // через blur сохранять и закрывать редактор. Оставляем фокус в textarea
    // и ставим каретку в конец; кнопки действий и скроллбар не трогаем.
    // Вне fullscreen mousedown обрабатывается как прежде.
    block.addEventListener("mousedown", function (event) {
      if (!A.isCodeFullscreen() || !textarea) {
        return;
      }
      if (event.button !== undefined && event.button !== 0) {
        return;
      }
      if (event.target === textarea) {
        return;
      }
      if (event.target && event.target.closest && event.target.closest("button")) {
        return;
      }
      var scrollEl = block.querySelector(".code-scroll");
      if (isCodeScrollbarHit(event, scrollEl)) {
        return;
      }
      event.preventDefault();
      textarea.focus({ preventScroll: true });
      var end = textarea.value.length;
      textarea.setSelectionRange(end, end);
    });

    block.addEventListener("dblclick", function (event) {
      if (event.target && event.target.closest && event.target.closest("button")) {
        return;
      }
      event.preventDefault();
      beginEditing();
    });
    block.addEventListener("keydown", function (event) {
      if (block.classList.contains("is-editing")) {
        return;
      }
      if (event.key !== "Enter" && event.key !== "F2") {
        return;
      }
      if (event.target && event.target !== block) {
        return;
      }
      event.preventDefault();
      beginEditing();
    });
  }

  function attachSceneCode(subject, conspect, scene) {
    var block = document.getElementById("scene-code");
    if (!block) {
      return;
    }
    var copyButton = document.getElementById("code-copy");
    if (copyButton) {
      var copyStatus = document.getElementById("code-copy-status");
      var copyLabel = "Скопировать код фрагмента";
      var copiedLabel = "Код скопирован";

      function setCopied(copied) {
        copyButton.classList.toggle("is-copied", copied);
        copyButton.setAttribute(
          "aria-label",
          copied ? copiedLabel : copyLabel
        );
        copyButton.title = copied ? copiedLabel : copyLabel;
        if (copyStatus) {
          copyStatus.textContent = copied ? copiedLabel : "";
        }
      }

      copyButton.addEventListener("click", function () {
        var text = A.effectiveSceneCode(scene);
        A.copyTextToClipboard(
          text,
          function () {
            setCopied(true);
            window.setTimeout(function () {
              setCopied(false);
            }, 1500);
          },
          function () {
            window.prompt("Скопируйте код фрагмента:", text);
          }
        );
      });
    }

    var reset = document.getElementById("code-reset");
    if (reset) {
      reset.addEventListener("click", function () {
        A.performAction(
          {
            type: "code",
            action: "Возвращён исходный код фрагмента",
            ref: A.sceneRef(subject, conspect, scene),
          },
          function () {
            var edits = A.readStore(A.CODE_KEY);
            delete edits[scene.file];
            A.writeStore(A.CODE_KEY, edits);
          }
        );
        A.render();
      });
    }

    A.attachCodeStyleSwitch();
    attachCodeEditing(subject, conspect, scene, block);
  }

  // --- exports ---
  A.isCodeScrollbarHit = isCodeScrollbarHit;
  A.attachCodeEditing = attachCodeEditing;
  A.attachSceneCode = attachSceneCode;
})(window);
