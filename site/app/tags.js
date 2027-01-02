(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  // Теги правятся прямо в плашке: переименование — двойной клик или
  // Enter/F2 на тексте, удаление — крестик, добавление — «+». Плашка
  // остаётся бейджем, поэтому полей ввода, модалок и `window.prompt` нет.
  var activeTagText = null;
  var suppressTagRender = false;

  function selectTagText(element) {
    try {
      var range = document.createRange();
      range.selectNodeContents(element);
      var selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    } catch (error) {
      /* выделение может быть недоступно */
    }
  }

  // Плашки могут содержать одинаковые теги, поэтому операции правки идут
  // по индексу в effectiveConspectTags, а не по строковому значению тега.
  function tagIndex(wrapper) {
    var value = parseInt(wrapper.getAttribute("data-tag-index"), 10);
    return isNaN(value) ? -1 : value;
  }

  function reindexTagWrappers(container) {
    Array.prototype.slice
      .call(container.querySelectorAll(".badge-tag"))
      .forEach(function (wrapper, index) {
        wrapper.setAttribute("data-tag-index", String(index));
      });
  }

  function beginTagEditing(subject, conspect, wrapper, text, isNew) {
    if (text.isContentEditable) {
      return;
    }
    var original = wrapper.getAttribute("data-tag") || "";
    var cancelled = false;
    var finished = false;

    text.setAttribute("contenteditable", "plaintext-only");
    wrapper.classList.add("is-editing");
    text.focus({ preventScroll: true });
    if (!isNew) {
      selectTagText(text);
    }
    activeTagText = text;

    function scheduleRender() {
      // При переходе к «+» рендер откладывает вызывающий код, иначе новая
      // плашка исчезла бы вместе с введённым в неё текстом.
      if (suppressTagRender) {
        return;
      }
      window.setTimeout(A.render, 60);
    }

    function finish() {
      if (finished) {
        return;
      }
      finished = true;
      var value = A.normalizeTag(text.innerText || text.textContent || "");
      text.removeEventListener("keydown", onKey);
      text.removeAttribute("contenteditable");
      wrapper.classList.remove("is-editing");
      if (activeTagText === text) {
        activeTagText = null;
      }

      var index = tagIndex(wrapper);

      if (isNew) {
        // Пустой тег не сохраняется: плашка просто исчезает.
        if (cancelled || !value) {
          if (wrapper.parentNode) {
            wrapper.parentNode.removeChild(wrapper);
          }
          return;
        }
        text.textContent = value;
        text.removeAttribute("data-placeholder");
        var added = A.effectiveConspectTags(conspect);
        if (index < 0 || index > added.length) {
          index = added.length;
        }
        added.splice(index, 0, value);
        A.performAction(
          {
            type: "tags",
            action: "Добавлен тег «" + value + "»",
            ref: A.conspectRef(subject, conspect),
          },
          function () {
            A.storeConspectTags(conspect, added);
          }
        );
        scheduleRender();
        return;
      }

      if (cancelled) {
        text.textContent = original;
        return;
      }

      var tags = A.effectiveConspectTags(conspect);
      if (index < 0 || index >= tags.length) {
        text.textContent = original;
        return;
      }

      if (!value) {
        // Пустое значение удаляет только эту плашку.
        var removedTag = tags[index];
        tags.splice(index, 1);
        A.performAction(
          {
            type: "tags",
            action: "Удалён тег «" + removedTag + "»",
            ref: A.conspectRef(subject, conspect),
          },
          function () {
            A.storeConspectTags(conspect, tags);
          }
        );
        var container = wrapper.parentNode;
        if (container) {
          container.removeChild(wrapper);
          reindexTagWrappers(container);
        }
        scheduleRender();
        return;
      }

      if (value === tags[index]) {
        text.textContent = value;
        return;
      }

      var previousTag = tags[index];
      tags[index] = value;
      A.performAction(
        {
          type: "tags",
          action:
            "Тег «" + previousTag + "» переименован в «" + value + "»",
          ref: A.conspectRef(subject, conspect),
        },
        function () {
          A.storeConspectTags(conspect, tags);
        }
      );
      text.textContent = value;
      // Рендер после сохранения может быть отложен (переход к «+»),
      // поэтому данные плашки обновляем сразу, без него.
      wrapper.setAttribute("data-tag", value);
      text.setAttribute(
        "aria-label",
        "Тег «" + value + "». Двойной клик или Enter — переименовать."
      );
      var cross = wrapper.querySelector(".tag-remove");
      if (cross) {
        cross.setAttribute("aria-label", "Удалить тег «" + value + "»");
      }
      scheduleRender();
    }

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

    text.addEventListener("keydown", onKey);
    text.addEventListener("blur", finish, { once: true });
  }

  function attachConspectTagEditing(subject, conspect) {
    var badges = document.getElementById("conspect-badges");
    if (!badges) {
      return;
    }

    Array.prototype.slice
      .call(badges.querySelectorAll(".badge-tag"))
      .forEach(function (wrapper) {
        var text = wrapper.querySelector(".tag-text");
        var remove = wrapper.querySelector(".tag-remove");
        if (text) {
          text.addEventListener("dblclick", function (event) {
            event.preventDefault();
            beginTagEditing(subject, conspect, wrapper, text, false);
          });
          text.addEventListener("keydown", function (event) {
            if (
              !text.isContentEditable &&
              (event.key === "Enter" || event.key === "F2")
            ) {
              event.preventDefault();
              beginTagEditing(subject, conspect, wrapper, text, false);
            }
          });
        }
        if (remove) {
          remove.addEventListener("click", function () {
            var index = tagIndex(wrapper);
            var tags = A.effectiveConspectTags(conspect);
            if (index < 0 || index >= tags.length) {
              return;
            }
            var removedTag = tags[index];
            tags.splice(index, 1);
            A.performAction(
              {
                type: "tags",
                action: "Удалён тег «" + removedTag + "»",
                ref: A.conspectRef(subject, conspect),
              },
              function () {
                A.storeConspectTags(conspect, tags);
              }
            );
            A.render();
          });
        }
      });

    var addButton = document.getElementById("conspect-tag-add");
    if (addButton) {
      // Кнопка не должна забирать фокус у открытой правки: иначе правка
      // закроется и перерисует DOM раньше, чем начнётся новый тег.
      addButton.addEventListener("mousedown", function (event) {
        if (activeTagText && activeTagText.isContentEditable) {
          event.preventDefault();
        }
      });
      addButton.addEventListener("click", function () {
        if (activeTagText && activeTagText.isContentEditable) {
          suppressTagRender = true;
          activeTagText.blur();
          suppressTagRender = false;
        }
        var wrapper = document.createElement("span");
        wrapper.className = "badge badge-tag is-editing";
        wrapper.setAttribute("data-tag", "");
        wrapper.setAttribute(
          "data-tag-index",
          String(A.effectiveConspectTags(conspect).length)
        );
        var text = document.createElement("span");
        text.className = "tag-text";
        text.setAttribute("data-placeholder", "новый тег");
        text.setAttribute(
          "title",
          "Введите тег; Enter или клик вне — сохранить, Escape — отменить"
        );
        wrapper.appendChild(text);
        badges.insertBefore(wrapper, addButton);
        beginTagEditing(subject, conspect, wrapper, text, true);
      });
    }

    var reset = document.getElementById("conspect-tags-reset");
    if (reset) {
      reset.addEventListener("click", function () {
        A.performAction(
          {
            type: "tags",
            action: "Возвращены исходные теги",
            ref: A.conspectRef(subject, conspect),
          },
          function () {
            var edits = A.readStore(A.CONSPECT_TAGS_KEY);
            delete edits[conspect.dir];
            A.writeTagStore(edits);
          }
        );
        A.render();
      });
    }
  }

  // --- exports ---
  Object.defineProperty(A, "activeTagText", {
    enumerable: true,
    get: function () { return activeTagText; },
    set: function (value) { activeTagText = value; },
  });
  Object.defineProperty(A, "suppressTagRender", {
    enumerable: true,
    get: function () { return suppressTagRender; },
    set: function (value) { suppressTagRender = value; },
  });
  A.selectTagText = selectTagText;
  A.tagIndex = tagIndex;
  A.reindexTagWrappers = reindexTagWrappers;
  A.beginTagEditing = beginTagEditing;
  A.attachConspectTagEditing = attachConspectTagEditing;
})(window);
