(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  // Ширина классического скроллбара страницы. `overflow: hidden` у панели
  // убирает полосу, поэтому ширину надо измерить заранее и компенсировать.
  function commitScrollbarWidth() {
    return Math.max(0, window.innerWidth - document.documentElement.clientWidth);
  }

  // Блокировка прокрутки фона вместе с компенсацией ширины скроллбара:
  // иначе вьюпорт расширяется, и центрированная страница сдвигается вправо.
  function commitLockPageScroll() {
    document.documentElement.style.setProperty(
      "--commit-scrollbar-w",
      commitScrollbarWidth() + "px"
    );
    document.body.classList.add("commit-panel-open");
  }

  function commitUnlockPageScroll() {
    document.body.classList.remove("commit-panel-open");
    document.documentElement.style.removeProperty("--commit-scrollbar-w");
  }

  function openCommitPanel() {
    if (A.commitPanelOpen) {
      return;
    }
    var plan = A.buildCommitPlan();
    var state = A.commitPlanInfo(plan);
    if (!state.visible) {
      A.showToast("Нет изменений, которые войдут в патч");
      return;
    }
    A.commitPanelOpen = true;
    // Размер читается один раз при открытии: панель сразу получает
    // финальные width/height, а не подстраивается под ещё не пришедший отчёт.
    A.commitPanelSize = A.readCommitPanelSize();
    A.commitPanelApplySize();
    A.commitReport = null;
    A.commitCalculating = false;
    A.commitScrollIntent = null;
    A.commitFocusIntent = null;
    A.commitFullPlan = null;
    A.commitSelection = null;
    A.commitOpenFiles = {};
    A.commitLastFocus = document.activeElement;
    A.commitFileName = window.LEARNING_PATCH.fileName(
      new Date(),
      A.PATCH_IDENTITY ? A.PATCH_IDENTITY.fileNamePrefix : ""
    );
    A.commitBuildToken += 1;

    var backdrop = A.commitEl("commit-backdrop");
    if (backdrop) {
      backdrop.hidden = false;
    }
    commitLockPageScroll();

    var title = A.commitEl("commit-title");
    var description = A.commitEl("commit-description");
    var scope = A.commitEl("commit-scope");
    // Панель открывается с чистого листа: ручная правка раздела сбрасывается,
    // раздел заново подставится по плану.
    A.commitScopeTouched = false;
    if (title) {
      title.value = "";
    }
    if (description) {
      description.value = "";
    }
    if (scope) {
      scope.value = "";
      scope.style.width = "";
    }
    var type = A.commitEl("commit-type");
    if (type) {
      type.value = A.COMMIT_TYPE_DEFAULT;
    }
    A.commitRenderType();
    A.commitUpdateScopeAuto(
      plan.files.map(function (file) {
        return file.path;
      })
    );
    var result = A.commitEl("commit-result");
    if (result) {
      result.hidden = true;
      result.innerHTML = "";
    }
    var files = A.commitEl("commit-files");
    if (files) {
      files.innerHTML = "";
    }
    A.commitSetCalculating();
    A.commitUpdateSelectionUi();
    if (title) {
      title.focus();
    }
    A.commitScheduleRefresh(true);
  }

  function closeCommitPanel() {
    if (!A.commitPanelOpen) {
      return;
    }
    // Если панель закрыли сразу после перетаскивания, не теряем последний
    // размер из-за ещё не сработавшего таймера.
    A.commitPanelRememberSize();
    A.commitPanelOpen = false;
    if (A.commitRefreshTimer) {
      window.clearTimeout(A.commitRefreshTimer);
      A.commitRefreshTimer = 0;
    }
    A.commitBuildToken += 1;
    A.commitReport = null;
    A.commitCalculating = false;
    A.commitScrollIntent = null;
    A.commitFocusIntent = null;
    A.commitFullPlan = null;
    A.commitSelection = null;
    A.commitOpenFiles = {};
    var dialog = A.commitEl("commit-dialog");
    if (dialog) {
      dialog.style.removeProperty("width");
      dialog.style.removeProperty("height");
    }
    A.commitPanelSize = null;
    var backdrop = A.commitEl("commit-backdrop");
    if (backdrop) {
      backdrop.hidden = true;
    }
    commitUnlockPageScroll();
    var target = A.commitLastFocus;
    A.commitLastFocus = null;
    if (
      !target ||
      target === document.body ||
      !document.body.contains(target) ||
      target.hidden
    ) {
      target = A.commitEl("commit-toggle");
    }
    if (!target || target.hidden || !document.body.contains(target)) {
      target = A.commitEl("theme-toggle");
    }
    if (target && typeof target.focus === "function") {
      // Возврат фокуса не должен прокручивать страницу к шапке: иначе
      // закрытие панели сбрасывает позицию прокрутки наверх.
      target.focus({ preventScroll: true });
    }
  }

  function commitFocusable() {
    var dialog = A.commitEl("commit-dialog");
    if (!dialog) {
      return [];
    }
    var nodes = dialog.querySelectorAll(
      'button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])'
    );
    var list = [];
    Array.prototype.forEach.call(nodes, function (node) {
      if (node.disabled || node.hidden) {
        return;
      }
      var rects = node.getClientRects ? node.getClientRects() : [];
      if (!rects.length) {
        return;
      }
      list.push(node);
    });
    return list;
  }

  // Простой focus trap: Tab и Shift+Tab не уводят фокус за панель.
  function onCommitKeydown(event) {
    if (!A.commitPanelOpen) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      closeCommitPanel();
      return;
    }
    if (event.key !== "Tab") {
      return;
    }
    var list = commitFocusable();
    if (!list.length) {
      event.preventDefault();
      return;
    }
    var first = list[0];
    var last = list[list.length - 1];
    var active = document.activeElement;
    var inside = list.indexOf(active) !== -1;
    if (event.shiftKey) {
      if (!inside || active === first) {
        event.preventDefault();
        last.focus();
      }
      return;
    }
    if (!inside || active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  // --- exports ---
  A.commitScrollbarWidth = commitScrollbarWidth;
  A.commitLockPageScroll = commitLockPageScroll;
  A.commitUnlockPageScroll = commitUnlockPageScroll;
  A.openCommitPanel = openCommitPanel;
  A.closeCommitPanel = closeCommitPanel;
  A.commitFocusable = commitFocusable;
  A.onCommitKeydown = onCommitKeydown;
})(window);
