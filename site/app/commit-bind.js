(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function attachCommitPanel() {
    A.fillCommitTypes();
    // Лимит раздела живёт в patch.js; maxlength в разметке — только
    // запасное значение до инициализации.
    if (window.LEARNING_PATCH && window.LEARNING_PATCH.scopeLimit) {
      var scopeInput = A.commitEl("commit-scope");
      if (scopeInput) {
        scopeInput.maxLength = window.LEARNING_PATCH.scopeLimit;
      }
    }
    // Вьюпорт/зум изменились — сохранённый размер заново зажимается под
    // новые границы; на ≤560px inline-размер снимается, и работает CSS
    // полноэкранной панели.
    window.addEventListener("resize", function () {
      if (!A.commitPanelOpen) {
        return;
      }
      if (A.commitPanelResizeTimer) {
        window.clearTimeout(A.commitPanelResizeTimer);
        A.commitPanelResizeTimer = 0;
      }
      A.commitPanelApplySize();
    });
    var dialog = A.commitEl("commit-dialog");
    if (dialog) {
      if (typeof ResizeObserver === "function") {
        // Нативный resize: both меняет inline-размер без событий на ручке,
        // поэтому ловим новую геометрию наблюдателем за размером.
        new ResizeObserver(function () {
          A.commitPanelScheduleRememberSize();
        }).observe(dialog);
      } else {
        window.addEventListener("mouseup", function () {
          A.commitPanelScheduleRememberSize();
        });
      }
    }
    var button = A.commitEl("commit-toggle");
    if (button) {
      button.addEventListener("click", A.openCommitPanel);
    }
    var close = A.commitEl("commit-close");
    if (close) {
      close.addEventListener("click", A.closeCommitPanel);
    }
    var cancel = A.commitEl("commit-cancel");
    if (cancel) {
      cancel.addEventListener("click", A.closeCommitPanel);
    }
    var submit = A.commitEl("commit-submit");
    if (submit) {
      submit.addEventListener("click", A.commitNow);
    }
    var copy = A.commitEl("commit-copy");
    if (copy) {
      copy.addEventListener("click", A.copyCommitCommand);
    }
    var selectAll = A.commitEl("commit-select-all");
    if (selectAll) {
      selectAll.addEventListener("change", function () {
        A.commitToggleAll(!!selectAll.checked);
      });
    }
    var title = A.commitEl("commit-title");
    if (title) {
      title.addEventListener("input", A.updateCommitState);
    }
    var type = A.commitEl("commit-type");
    if (type) {
      type.addEventListener("change", function () {
        A.commitRenderType();
        A.updateCommitState();
      });
    }
    var scope = A.commitEl("commit-scope");
    if (scope) {
      // Скобки и двоеточие принадлежат оформлению строки — в значении
      // раздела их быть не должно, даже если пользователь их напечатал.
      scope.addEventListener("beforeinput", function (event) {
        if (event.inputType !== "insertText") {
          return;
        }
        var data = event.data;
        if (data && data.length === 1 && /[():]/.test(data)) {
          event.preventDefault();
        }
      });
      scope.addEventListener("paste", function (event) {
        event.preventDefault();
        var text = event.clipboardData ? event.clipboardData.getData("text") : "";
        var clean = A.commitNormalizeScope(text);
        A.commitScopeTouched = true;
        var start = scope.selectionStart == null ? scope.value.length : scope.selectionStart;
        var end = scope.selectionEnd == null ? start : scope.selectionEnd;
        scope.setRangeText(clean, start, end, "end");
        A.commitScopeNormalizeValue();
      });
      scope.addEventListener("input", function (event) {
        // Во время IME-композиции значение ещё не итоговое: правим только
        // ширину, нормализация — на compositionend.
        if (event.isComposing) {
          A.commitSyncScopeWidth();
          return;
        }
        A.commitScopeTouched = true;
        A.commitScopeChanged();
        A.updateCommitState();
      });
      scope.addEventListener("compositionstart", A.commitScopeCompositionStart);
      scope.addEventListener("compositionend", A.commitScopeCompositionEnd);
      scope.addEventListener("blur", A.commitScopeNormalizeValue);
      scope.addEventListener("change", A.commitScopeNormalizeValue);
    }
    var subjectLine = A.commitEl("commit-subject");
    if (subjectLine) {
      // Клик по пустому месту строки ведёт в сообщение, клик по обёртке
      // раздела (не по самому полю) — в раздел.
      subjectLine.addEventListener("click", function (event) {
        var target = event.target;
        if (!target || !target.tagName) {
          return;
        }
        if (target.tagName === "INPUT" || target.tagName === "SELECT") {
          return;
        }
        if (target.closest && target.closest(".commit-subject-type")) {
          return;
        }
        var scopeWrap = A.commitEl("commit-scope-wrap");
        if (scopeWrap && scopeWrap.contains(target)) {
          if (scope) {
            scope.focus();
          }
          return;
        }
        if (title) {
          title.focus();
        }
      });
    }
    window.addEventListener("resize", A.commitSyncScopeWidth);
    var backdrop = A.commitEl("commit-backdrop");
    if (backdrop) {
      // Закрываем панель только если нажатие началось на самой подложке.
      // Иначе отпускание указателя после перетаскивания ручки размера
      // (mousedown был на диалоге, а mouseup оказался уже за ним) порождало
      // click с target === backdrop и закрывало панель. Программный
      // backdrop.click() (detail === 0) по-прежнему закрывает её.
      var backdropPressed = false;
      backdrop.addEventListener("pointerdown", function (event) {
        backdropPressed = event.target === backdrop;
      });
      backdrop.addEventListener("mousedown", function (event) {
        if (typeof window.PointerEvent !== "function") {
          backdropPressed = event.target === backdrop;
        }
      });
      backdrop.addEventListener("click", function (event) {
        if (event.target !== backdrop) {
          return;
        }
        if (event.detail > 0 && !backdropPressed) {
          return;
        }
        A.closeCommitPanel();
      });
    }
    document.addEventListener("keydown", A.onCommitKeydown);
    // Отладочный доступ к снимку для временных headless-проверок.
    if (A.commitDebug && window.LEARNING_PATCH) {
      window.LEARNING_COMMIT_DEBUG = {
        input: A.commitInput,
        plan: A.buildCommitPlan,
        open: A.openCommitPanel,
        close: A.closeCommitPanel,
        status: function () {
          return {
            open: A.commitPanelOpen,
            files: A.commitReport ? A.commitReport.files.length : 0,
            name: A.commitFileName,
          };
        },
        subject: A.commitSubjectState,
        scopeFromPaths: A.commitScopeFromPaths,
        selectedPaths: A.commitSelectedPaths,
        setScope: function (value) {
          var input = A.commitEl("commit-scope");
          if (!input) {
            return;
          }
          A.commitScopeTouched = true;
          input.value = value == null ? "" : String(value);
          A.commitScopeChanged();
          A.updateCommitState();
        },
      };
    }
  }

  // --- exports ---
  A.attachCommitPanel = attachCommitPanel;
})(window);
