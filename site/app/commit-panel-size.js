(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  // Размер по умолчанию из CSS: 780×720, но не больше вьюпорта минус
  // отступы подложки (по 1rem с каждой стороны).
  function commitPanelDefaultSize() {
    var bounds = A.commitPanelBounds();
    return A.commitPanelClamp(
      Math.min(A.COMMIT_PANEL_WIDTH, bounds.maxWidth),
      Math.min(A.COMMIT_PANEL_HEIGHT, bounds.maxHeight)
    );
  }

  function commitPanelForgetSize() {
    try {
      window.localStorage.removeItem(A.COMMIT_PANEL_SIZE_KEY);
    } catch (error) {
      /* приватный режим: ключа всё равно нет */
    }
    A.invalidateStoreKey(A.COMMIT_PANEL_SIZE_KEY);
    A.scheduleCommitSync();
  }

  // Значение хранится объектом {width, height} в px. Битое или нечисловое
  // значение сбрасывается; выход за пределы вьюпорта — это не ошибка,
  // такой размер зажимается при применении.
  function readCommitPanelSize() {
    var raw;
    try {
      raw = window.localStorage.getItem(A.COMMIT_PANEL_SIZE_KEY);
    } catch (error) {
      return null;
    }
    if (raw === null) {
      return null;
    }
    var parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      parsed = null;
    }
    var valid =
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      typeof parsed.width === "number" &&
      typeof parsed.height === "number" &&
      isFinite(parsed.width) &&
      isFinite(parsed.height) &&
      parsed.width > 0 &&
      parsed.height > 0;
    if (!valid) {
      commitPanelForgetSize();
      return null;
    }
    return { width: parsed.width, height: parsed.height };
  }

  function writeCommitPanelSize(size) {
    try {
      window.localStorage.setItem(
        A.COMMIT_PANEL_SIZE_KEY,
        JSON.stringify({ width: size.width, height: size.height })
      );
    } catch (error) {
      /* приватный режим: размер применится, но не сохранится */
    }
    A.invalidateStoreKey(A.COMMIT_PANEL_SIZE_KEY);
    A.scheduleCommitSync();
  }

  // Текущий целевой размер: сохранённый (с клампингом) или размер из CSS.
  function commitPanelTargetSize() {
    return A.commitPanelSize
      ? A.commitPanelClamp(A.commitPanelSize.width, A.commitPanelSize.height)
      : commitPanelDefaultSize();
  }

  // Ставит inline width/height. На мобильном и без сохранённого размера
  // свойства снимаются, чтобы работали правила CSS (медиазапрос и min()).
  function commitPanelApplySize() {
    var dialog = A.commitEl("commit-dialog");
    if (!dialog) {
      return;
    }
    if (A.commitPanelIsMobile() || !A.commitPanelSize) {
      dialog.style.removeProperty("width");
      dialog.style.removeProperty("height");
      return;
    }
    var size = commitPanelTargetSize();
    dialog.style.width = size.width + "px";
    dialog.style.height = size.height + "px";
  }

  // После перетаскивания за угол браузер сам выставляет inline width/height.
  // Сверяем фактический размер с целевым: отличие значит, что пользователь
  // изменил панель, и этот размер нужно запомнить.
  function commitPanelRememberSize() {
    if (A.commitPanelResizeTimer) {
      window.clearTimeout(A.commitPanelResizeTimer);
      A.commitPanelResizeTimer = 0;
    }
    var dialog = A.commitEl("commit-dialog");
    if (!A.commitPanelOpen || !dialog || A.commitPanelIsMobile()) {
      return;
    }
    var rect = dialog.getBoundingClientRect();
    var width = Math.round(rect.width);
    var height = Math.round(rect.height);
    var target = commitPanelTargetSize();
    if (
      Math.abs(width - target.width) <= 1 &&
      Math.abs(height - target.height) <= 1
    ) {
      return;
    }
    A.commitPanelSize = A.commitPanelClamp(width, height);
    writeCommitPanelSize(A.commitPanelSize);
  }

  function commitPanelScheduleRememberSize() {
    if (!A.commitPanelOpen || A.commitPanelIsMobile()) {
      return;
    }
    if (A.commitPanelResizeTimer) {
      window.clearTimeout(A.commitPanelResizeTimer);
    }
    A.commitPanelResizeTimer = window.setTimeout(commitPanelRememberSize, 120);
  }

  // Оформление — тоже локальная настройка: в патч оно не входит, но блок
  // «Не войдут в патч» должен честно сказать, что такие ключи есть.
  function commitPresentation() {
    function stored(key) {
      try {
        return window.localStorage.getItem(key);
      } catch (error) {
        return null;
      }
    }
    return !!(
      stored(A.THEME_KEY) ||
      stored(A.SIDEBAR_KEY) ||
      stored(A.LAYOUT_KEY) ||
      stored(A.COMMIT_PANEL_SIZE_KEY) ||
      stored(A.CODE_STYLE_KEY)
    );
  }

  // --- exports ---
  A.commitPanelDefaultSize = commitPanelDefaultSize;
  A.commitPanelForgetSize = commitPanelForgetSize;
  A.readCommitPanelSize = readCommitPanelSize;
  A.writeCommitPanelSize = writeCommitPanelSize;
  A.commitPanelTargetSize = commitPanelTargetSize;
  A.commitPanelApplySize = commitPanelApplySize;
  A.commitPanelRememberSize = commitPanelRememberSize;
  A.commitPanelScheduleRememberSize = commitPanelScheduleRememberSize;
  A.commitPresentation = commitPresentation;
})(window);
