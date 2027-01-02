(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function renderNarration(scene) {
    var localText = A.getNarrationEdit(scene);
    var original = scene.narration || "";
    var text = localText || original;
    var editHint = text
      ? "Двойной клик — редактировать; клик вне или Ctrl+Enter — сохранить, Escape — отменить. Правка останется только в этом браузере."
      : "Двойной клик — добавить текст; клик вне или Ctrl+Enter — сохранить, Escape — отменить. Правка останется только в этом браузере.";
    var html = '<section id="narration-section"><h2>Текст озвучки</h2>';

    html += '<div class="narration-block">';
    if (text) {
      html += '<button type="button" class="button-link narration-copy" id="narration-copy" title="Скопировать текст озвучки">Копировать</button>';
    }
    html += '<blockquote class="narration' + (text ? "" : " narration-empty") + '" id="narration-text" tabindex="0" ' +
      'data-longhint="' + A.esc(editHint) + '" ' +
      'aria-label="Текст озвучки. Двойной клик — редактировать."' +
      (text ? "" : ' data-placeholder="Двойной клик, чтобы добавить текст озвучки"') +
      ">" + A.esc(text) + "</blockquote>";
    html += "</div>";

    if (localText) {
      html += '<div class="local-notice">' +
        '<p class="local-hint">Изменена — в репозитории остался исходный текст.</p>' +
        '<button type="button" class="button-link" id="narration-reset">Вернуть оригинал</button>' +
        "</div>";
      if (original) {
        html += '<details class="narration-original"><summary>Оригинал из файла</summary>' +
          '<blockquote class="narration">' + A.esc(original) + "</blockquote></details>";
      }
    }

    html += "</section>";
    return html;
  }

  function setNarrationText(element, text) {
    if (text) {
      element.innerText = text;
    } else {
      element.textContent = "";
    }
  }

  function attachNarrationEditing(subject, conspect, quote, scene) {
    function begin() {
      if (quote.isContentEditable) {
        return;
      }
      var original = (quote.innerText || "").replace(/\r\n/g, "\n").trim();
      var cancelled = false;
      var finished = false;

      quote.setAttribute("contenteditable", "plaintext-only");
      quote.classList.add("is-editing");
      quote.focus({ preventScroll: true });

      function onKey(event) {
        if (event.key === "Escape") {
          event.preventDefault();
          cancelled = true;
          quote.blur();
        } else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          quote.blur();
        }
      }

      function finish() {
        if (finished) {
          return;
        }
        finished = true;
        var value = (quote.innerText || "").replace(/\r\n/g, "\n").trim();
        quote.removeEventListener("keydown", onKey);
        quote.removeAttribute("contenteditable");
        quote.classList.remove("is-editing");
        if (cancelled || !value) {
          setNarrationText(quote, original);
          return;
        }
        var baseText = (scene.narration || "").trim();
        A.performAction(
          {
            type: "narration",
            action:
              value === baseText
                ? "Возвращён исходный текст озвучки"
                : baseText
                ? "Изменён текст озвучки"
                : "Добавлен текст озвучки",
            ref: A.sceneRef(subject, conspect, scene),
          },
          function () {
            var edits = A.readStore(A.NARRATION_KEY);
            if (value !== baseText) {
              edits[scene.file] = value;
            } else {
              delete edits[scene.file];
            }
            A.writeStore(A.NARRATION_KEY, edits);
          }
        );
        setNarrationText(quote, value);
        window.setTimeout(A.render, 60);
      }

      quote.addEventListener("keydown", onKey);
      quote.addEventListener("blur", finish, { once: true });
    }

    quote.addEventListener("dblclick", function (event) {
      event.preventDefault();
      begin();
    });
    quote.addEventListener("keydown", function (event) {
      if (
        !quote.isContentEditable &&
        (event.key === "Enter" || event.key === "F2")
      ) {
        event.preventDefault();
        begin();
      }
    });
  }

  function attachNarrationTools(subject, conspect, scene) {
    var section = document.getElementById("narration-section");
    if (!section) {
      return;
    }

    function flash(button, message) {
      var original = button.textContent;
      button.textContent = message;
      window.setTimeout(function () {
        button.textContent = original;
      }, 1500);
    }

    var copyButton = document.getElementById("narration-copy");
    if (copyButton) {
      copyButton.addEventListener("click", function () {
        var text = A.getNarrationEdit(scene) || scene.narration || "";
        A.copyTextToClipboard(
          text,
          function () {
            flash(copyButton, "Скопировано");
          },
          function () {
            window.prompt("Скопируйте текст озвучки:", text);
          }
        );
      });
    }

    var resetButton = document.getElementById("narration-reset");
    if (resetButton) {
      resetButton.addEventListener("click", function () {
        A.performAction(
          {
            type: "narration",
            action: "Возвращён исходный текст озвучки",
            ref: A.sceneRef(subject, conspect, scene),
          },
          function () {
            var edits = A.readStore(A.NARRATION_KEY);
            delete edits[scene.file];
            A.writeStore(A.NARRATION_KEY, edits);
          }
        );
        A.render();
      });
    }

    var quote = document.getElementById("narration-text");
    if (quote) {
      attachNarrationEditing(subject, conspect, quote, scene);
    }
  }

  // --- exports ---
  A.renderNarration = renderNarration;
  A.setNarrationText = setNarrationText;
  A.attachNarrationEditing = attachNarrationEditing;
  A.attachNarrationTools = attachNarrationTools;
})(window);
