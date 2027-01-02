(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  var toastEl = null;
  var toastTimer = 0;

  function ensureToast() {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "site-toast";
      toastEl.id = "site-toast";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      document.body.appendChild(toastEl);
    }
    return toastEl;
  }

  function showToast(message) {
    var el = ensureToast();
    el.textContent = message;
    el.classList.add("is-visible");
    if (toastTimer) {
      window.clearTimeout(toastTimer);
    }
    toastTimer = window.setTimeout(function () {
      el.classList.remove("is-visible");
      toastTimer = 0;
    }, 2600);
  }

  function editableTarget(target) {
    if (!target || !target.closest) {
      return false;
    }
    return !!target.closest("input, textarea, select, [contenteditable]");
  }

  // Ctrl+Z / Cmd+Z отменяет последнее действие, Ctrl+Shift+Z — повторяет.
  // В полях ввода и contenteditable не вмешиваемся: там работает нативная
  // отмена. `event.code` учитывает русскую раскладку (Ctrl+Я).
  function attachHistoryShortcuts() {
    document.addEventListener("keydown", function (event) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) {
        return;
      }
      if (event.defaultPrevented || event.isComposing) {
        return;
      }
      var key = (event.key || "").toLowerCase();
      if (event.code !== "KeyZ" && key !== "z" && key !== "я") {
        return;
      }
      if (editableTarget(event.target)) {
        return;
      }
      event.preventDefault();
      if (event.shiftKey) {
        A.redoLastAction();
      } else {
        A.undoLastAction();
      }
    });
  }

  function renderHistory() {
    var list = A.readActionHistory();
    var redo = A.readRedoHistory();
    var redoButton = redo.length
      ? '<button type="button" class="button-link" id="history-redo" ' +
        'aria-label="Повторить отменённое действие">Повторить отменённое (' +
        redo.length +
        ")</button>"
      : "";
    var clearButton =
      '<button type="button" class="danger-action" id="history-clear" ' +
      'aria-label="Очистить историю действий">Очистить историю</button>';
    var html =
      "<h1>История действий</h1>" +
      '<p class="muted">Локальные правки в этом браузере: предметы (создание, ' +
      "скрытие и возврат, название и описание), статус, заголовки, теги, " +
      "озвучка, код, порядок и черновики. Данные в репозитории не меняются. " +
      "Последнее действие можно отменить кнопкой или сочетанием Ctrl+Z " +
      "(Cmd+Z), повтор — Ctrl+Shift+Z.</p>";

    if (!list.length) {
      html +=
        '<p class="notice history-empty">Пока нет действий. Любая локальная правка ' +
        "появится здесь, и её можно будет отменить.</p>";
      // Отменённые действия можно вернуть, даже когда список опустел.
      if (redo.length) {
        html +=
          '<div class="history-toolbar"><span class="hint">История пуста, ' +
          "но отменённые действия можно повторить.</span>" +
          '<span class="history-toolbar-actions">' +
          redoButton +
          clearButton +
          "</span></div>";
      }
      return html;
    }

    html +=
      '<div class="history-toolbar">' +
      '<span class="hint">Записей: ' +
      list.length +
      " из " +
      A.HISTORY_LIMIT +
      " · хранятся только в этом браузере</span>" +
      '<span class="history-toolbar-actions">' +
      redoButton +
      clearButton +
      "</span></div>";

    html += '<ul class="history-list">';
    list.forEach(function (record, index) {
      var latest = index === 0;
      var action = record.action || A.describeHistoryChanges(record.changes);
      var object = record.object || "";
      html +=
        '<li class="history-item' +
        (latest ? " is-latest" : "") +
        '">' +
        '<time class="history-time" datetime="' +
        A.esc(A.actionTimeIso(record.ts)) +
        '">' +
        A.esc(A.formatActionTime(record.ts)) +
        "</time>" +
        '<div class="history-body"><p class="history-action">' +
        A.esc(action) +
        "</p>";
      if (object) {
        html +=
          '<p class="history-object">' +
          (record.href
            ? '<a href="' + A.esc(record.href) + '">' + A.esc(object) + "</a>"
            : A.esc(object)) +
          "</p>";
      }
      html += "</div>";
      if (latest) {
        html +=
          '<button type="button" class="button-link history-undo" ' +
          'data-history-undo="' +
          A.esc(record.id) +
          '" aria-label="Отменить действие: ' +
          A.esc(action + (object ? " — " + object : "")) +
          '">Отменить</button>';
      }
      html += "</li>";
    });
    html += "</ul>";
    return html;
  }

  function attachHistoryActions() {
    var undoButtons = document.querySelectorAll("[data-history-undo]");
    Array.prototype.forEach.call(undoButtons, function (button) {
      button.addEventListener("click", function () {
        A.undoLastAction();
      });
    });
    var redo = document.getElementById("history-redo");
    if (redo) {
      redo.addEventListener("click", function () {
        A.redoLastAction();
      });
    }
    var clear = document.getElementById("history-clear");
    if (clear) {
      clear.addEventListener("click", function () {
        var confirmed = window.confirm(
          "Очистить историю действий? Отменить прошлые правки будет нельзя."
        );
        if (!confirmed) {
          return;
        }
        A.clearActionHistory();
        A.render();
        A.refreshHistoryCount();
        showToast("История очищена");
      });
    }
  }

  // --- exports ---
  Object.defineProperty(A, "toastEl", {
    enumerable: true,
    get: function () { return toastEl; },
    set: function (value) { toastEl = value; },
  });
  Object.defineProperty(A, "toastTimer", {
    enumerable: true,
    get: function () { return toastTimer; },
    set: function (value) { toastTimer = value; },
  });
  A.ensureToast = ensureToast;
  A.showToast = showToast;
  A.editableTarget = editableTarget;
  A.attachHistoryShortcuts = attachHistoryShortcuts;
  A.renderHistory = renderHistory;
  A.attachHistoryActions = attachHistoryActions;
})(window);
