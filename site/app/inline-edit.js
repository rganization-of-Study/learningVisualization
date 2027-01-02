(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function renderSceneMetaHint(scene) {
    if (!A.hasSceneMetaEdit(scene)) {
      return "";
    }
    return '<p class="hint scene-edit-hint">' +
      "Заголовок, описание или id изменены только в этом браузере — в репозитории остались исходные значения. " +
      '<button type="button" class="button-link" id="scene-meta-reset">Вернуть оригинал</button>' +
      "</p>";
  }

  function renderSceneIdRow(conspect, scene) {
    var prefix = A.effectiveScenePrefix(scene);
    var slug = A.effectiveSceneSlug(scene);
    var github =
      '<a class="scene-id-github" href="' +
      A.esc(
        A.isLocalScene(scene)
          ? A.repoNewFileUrl(
              conspect.dir + "/scenes",
              A.effectiveSceneId(scene) + ".py"
            )
          : A.repoUrl(A.scenePath(conspect, scene))
      ) +
      '" target="_blank" rel="noopener">' +
      (A.isLocalScene(scene) ? "Создать файл на GitHub" : "Открыть на GitHub") +
      "</a>";
    return (
      '<div class="scene-id-row">' +
      '<label class="scene-id-label" for="scene-id">id фрагмента</label>' +
      (prefix
        ? '<span class="scene-id-prefix" tabindex="0" aria-label="Числовой префикс ' +
          A.esc(prefix) +
          ' задаёт порядок фрагментов и не редактируется" ' +
          'data-longhint="Числовой префикс задаёт порядок фрагментов и не редактируется">' +
          A.esc(prefix) +
          "</span>"
        : "") +
      '<input type="text" id="scene-id" class="scene-id-input" value="' +
      A.esc(slug) +
      '" size="' +
      Math.max(8, slug.length + 2) +
      '" autocomplete="off" autocapitalize="off" spellcheck="false" ' +
      'aria-label="id фрагмента" data-longhint="Строчные латинские буквы, цифры и подчёркивания. id меняет имя файла фрагмента; числовой префикс задаёт порядок и не редактируется." />' +
      '<span class="scene-id-suffix">.py</span>' +
      '<span class="scene-id-status" id="scene-id-status" role="status" aria-live="polite"></span>' +
      github +
      "</div>"
    );
  }

  function setSceneHash(href) {
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, "", href);
      return true;
    }
    window.location.hash = href;
    return false;
  }

  // Правка «прямо в строке» для заголовков и описаний. `options.id` — id
  // элемента с разметкой `.inline-editable`, `options.save` получает новое
  // значение и сохраняет его, `options.onEmpty` вызывается при очистке
  // текста, если пустое значение означает больше, чем «вернуть прежний вид»
  // (сброс правки конспекта к исходнику из data.js).
  function attachInlineTextEditing(options) {
    var el = document.getElementById(options.id);
    if (!el) {
      return;
    }
    var text = el.querySelector(".inline-editable-text");
    if (!text) {
      return;
    }

    function begin() {
      if (text.isContentEditable) {
        return;
      }
      var original = text.textContent;
      var cancelled = false;
      var finished = false;

      text.setAttribute("contenteditable", "plaintext-only");
      el.classList.add("is-editing");
      text.focus({ preventScroll: true });

      function onKey(event) {
        if (event.key === "Enter") {
          event.preventDefault();
          text.blur();
        } else if (event.key === "Escape") {
          event.preventDefault();
          cancelled = true;
          text.blur();
        }
      }

      function finish() {
        if (finished) {
          return;
        }
        finished = true;
        var value = (text.innerText || text.textContent || "")
          .replace(/\s+/g, " ")
          .trim();
        var previous = original.replace(/\s+/g, " ").trim();
        text.removeEventListener("keydown", onKey);
        text.removeAttribute("contenteditable");
        text.classList.remove("is-editing");
        el.classList.remove("is-editing");
        if (cancelled || value === previous) {
          text.textContent = original;
          return;
        }
        if (!value) {
          text.textContent = original;
          if (options.onEmpty) {
            options.onEmpty();
            window.setTimeout(A.render, 60);
          }
          return;
        }
        text.textContent = value;
        options.save(value);
        window.setTimeout(A.render, 60);
      }

      text.addEventListener("keydown", onKey);
      text.addEventListener("blur", finish, { once: true });
    }

    el.addEventListener("dblclick", function (event) {
      event.preventDefault();
      begin();
    });
    el.addEventListener("keydown", function (event) {
      if (
        !text.isContentEditable &&
        (event.key === "Enter" || event.key === "F2")
      ) {
        event.preventDefault();
        begin();
      }
    });
    var mark = el.querySelector(".inline-edit-mark");
    if (mark) {
      mark.addEventListener("click", function (event) {
        event.stopPropagation();
        begin();
      });
    }
  }

  // --- exports ---
  A.renderSceneMetaHint = renderSceneMetaHint;
  A.renderSceneIdRow = renderSceneIdRow;
  A.setSceneHash = setSceneHash;
  A.attachInlineTextEditing = attachInlineTextEditing;
})(window);
