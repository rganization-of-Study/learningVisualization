(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  // -------------------------------------------------------------------
  // Коммит: кнопка в шапке и панель с git-патчем.
  //
  // Кнопка видна, когда есть правки в файлы репозитория (это решает
  // LEARNING_PATCH.plan, синхронно и без сети) или локальные правки, которые
  // в патч не войдут (порядок, скрытие, переименования): панель объясняет,
  // почему их нельзя закоммитить.
  // Панель показывает список файлов с diff'ами, блок «Не войдут в патч» и
  // предупреждения; «Коммит» скачивает mailbox-файл для `git am`.
  // -------------------------------------------------------------------

  var commitDebug =
    typeof window !== "undefined" &&
    window.location &&
    /(?:^|[?&])patch-debug=1(?:&|$)/.test(window.location.search || "");
  var commitPanelOpen = false;
  var commitBuildToken = 0;
  var commitReport = null;
  // Пока идёт пересчёт, в списке остаётся прошлый отчёт: высота панели не
  // схлопывается, а diff'ы и счётчики обновятся вместе с новым отчётом.
  // Кнопки при этом выключены (commitCalculating).
  var commitCalculating = false;
  var commitFullPlan = null;
  // Карта выбора: путь файла → включён ли он в патч. null — выбор ещё не
  // инициализирован (при открытии панели включены все файлы).
  var commitSelection = null;
  var commitOpenFiles = {};
  var commitRefreshTimer = 0;
  var commitFileName = "";
  var commitLastFocus = null;
  // Якорь прокрутки: путь файла у верхней границы области просмотра и его
  // смещение. applied — scrollTop, который мы выставили сами: если он не
  // изменился, пользователь не прокручивал панель и якорь надо сохранить.
  var commitScrollIntent = null;
  // Куда вернуть фокус после перерисовки: путь файла и вид элемента.
  var commitFocusIntent = null;
  // Размер панели коммита, выбранный пользователем. null — размер из CSS
  // (width/height: min(...)); при перезагрузке значение читается из
  // localStorage. Таймер склеивает изменения размера при перетаскивании.
  var commitPanelSize = null;
  var commitPanelResizeTimer = 0;
  var commitSyncTimer = 0;
  var commitBaseCache = null;
  // Задержка пересчёта: build ходит в сеть за исходными JSON, поэтому
  // переключение чекбоксов не должно запускать запрос на каждый клик.
  var COMMIT_REFRESH_DELAY = 250;
  // Тип по умолчанию: патч с сайта обычно исправляет локальные правки.
  var COMMIT_TYPE_DEFAULT = "fix";
  // Запасное значение, если patch.js не отдал subjectLimit.
  var COMMIT_SUBJECT_LIMIT = 72;
  // Раздел в скобках: длина (как в patch.js) и признак ручной правки.
  // Пока пользователь не трогал раздел, он подставляется по выбранным файлам.
  var COMMIT_SCOPE_LIMIT = 20;
  var commitScopeTouched = false;
  // Верхняя папка правок → раздел темы. Корневые *.md дают `docs`.
  var COMMIT_SCOPE_TOPS = {
    data: "data",
    site: "site",
    tools: "tools",
    ".github": "ci",
  };

  function commitEl(id) {
    return document.getElementById(id);
  }

  // Размер панели коммита. CSS задаёт его явно (width/height: min(...)), а
  // JS только подставляет сохранённое пользователем значение, зажатое под
  // текущий вьюпорт, и запоминает размер после перетаскивания за угол.
  function commitPanelIsMobile() {
    if (typeof window.matchMedia === "function") {
      return window.matchMedia(
        "(max-width: " + A.COMMIT_PANEL_MOBILE + "px)"
      ).matches;
    }
    return window.innerWidth <= A.COMMIT_PANEL_MOBILE;
  }

  function commitPanelBounds() {
    var maxWidth = Math.max(0, window.innerWidth - A.COMMIT_PANEL_INSET);
    var maxHeight = Math.max(0, window.innerHeight - A.COMMIT_PANEL_INSET);
    return {
      minWidth: Math.min(A.COMMIT_PANEL_MIN_WIDTH, maxWidth),
      minHeight: Math.min(A.COMMIT_PANEL_MIN_HEIGHT, maxHeight),
      maxWidth: maxWidth,
      maxHeight: maxHeight,
    };
  }

  function commitPanelClamp(width, height) {
    var bounds = commitPanelBounds();
    return {
      width: Math.round(
        Math.min(bounds.maxWidth, Math.max(bounds.minWidth, width))
      ),
      height: Math.round(
        Math.min(bounds.maxHeight, Math.max(bounds.minHeight, height))
      ),
    };
  }

  // --- exports ---
  Object.defineProperty(A, "commitDebug", {
    enumerable: true,
    get: function () { return commitDebug; },
    set: function (value) { commitDebug = value; },
  });
  Object.defineProperty(A, "commitPanelOpen", {
    enumerable: true,
    get: function () { return commitPanelOpen; },
    set: function (value) { commitPanelOpen = value; },
  });
  Object.defineProperty(A, "commitBuildToken", {
    enumerable: true,
    get: function () { return commitBuildToken; },
    set: function (value) { commitBuildToken = value; },
  });
  Object.defineProperty(A, "commitReport", {
    enumerable: true,
    get: function () { return commitReport; },
    set: function (value) { commitReport = value; },
  });
  Object.defineProperty(A, "commitCalculating", {
    enumerable: true,
    get: function () { return commitCalculating; },
    set: function (value) { commitCalculating = value; },
  });
  Object.defineProperty(A, "commitFullPlan", {
    enumerable: true,
    get: function () { return commitFullPlan; },
    set: function (value) { commitFullPlan = value; },
  });
  Object.defineProperty(A, "commitSelection", {
    enumerable: true,
    get: function () { return commitSelection; },
    set: function (value) { commitSelection = value; },
  });
  Object.defineProperty(A, "commitOpenFiles", {
    enumerable: true,
    get: function () { return commitOpenFiles; },
    set: function (value) { commitOpenFiles = value; },
  });
  Object.defineProperty(A, "commitRefreshTimer", {
    enumerable: true,
    get: function () { return commitRefreshTimer; },
    set: function (value) { commitRefreshTimer = value; },
  });
  Object.defineProperty(A, "commitFileName", {
    enumerable: true,
    get: function () { return commitFileName; },
    set: function (value) { commitFileName = value; },
  });
  Object.defineProperty(A, "commitLastFocus", {
    enumerable: true,
    get: function () { return commitLastFocus; },
    set: function (value) { commitLastFocus = value; },
  });
  Object.defineProperty(A, "commitScrollIntent", {
    enumerable: true,
    get: function () { return commitScrollIntent; },
    set: function (value) { commitScrollIntent = value; },
  });
  Object.defineProperty(A, "commitFocusIntent", {
    enumerable: true,
    get: function () { return commitFocusIntent; },
    set: function (value) { commitFocusIntent = value; },
  });
  Object.defineProperty(A, "commitPanelSize", {
    enumerable: true,
    get: function () { return commitPanelSize; },
    set: function (value) { commitPanelSize = value; },
  });
  Object.defineProperty(A, "commitPanelResizeTimer", {
    enumerable: true,
    get: function () { return commitPanelResizeTimer; },
    set: function (value) { commitPanelResizeTimer = value; },
  });
  Object.defineProperty(A, "commitSyncTimer", {
    enumerable: true,
    get: function () { return commitSyncTimer; },
    set: function (value) { commitSyncTimer = value; },
  });
  Object.defineProperty(A, "commitBaseCache", {
    enumerable: true,
    get: function () { return commitBaseCache; },
    set: function (value) { commitBaseCache = value; },
  });
  Object.defineProperty(A, "COMMIT_REFRESH_DELAY", {
    enumerable: true,
    get: function () { return COMMIT_REFRESH_DELAY; },
    set: function (value) { COMMIT_REFRESH_DELAY = value; },
  });
  Object.defineProperty(A, "COMMIT_TYPE_DEFAULT", {
    enumerable: true,
    get: function () { return COMMIT_TYPE_DEFAULT; },
    set: function (value) { COMMIT_TYPE_DEFAULT = value; },
  });
  Object.defineProperty(A, "COMMIT_SUBJECT_LIMIT", {
    enumerable: true,
    get: function () { return COMMIT_SUBJECT_LIMIT; },
    set: function (value) { COMMIT_SUBJECT_LIMIT = value; },
  });
  Object.defineProperty(A, "COMMIT_SCOPE_LIMIT", {
    enumerable: true,
    get: function () { return COMMIT_SCOPE_LIMIT; },
    set: function (value) { COMMIT_SCOPE_LIMIT = value; },
  });
  Object.defineProperty(A, "commitScopeTouched", {
    enumerable: true,
    get: function () { return commitScopeTouched; },
    set: function (value) { commitScopeTouched = value; },
  });
  Object.defineProperty(A, "COMMIT_SCOPE_TOPS", {
    enumerable: true,
    get: function () { return COMMIT_SCOPE_TOPS; },
    set: function (value) { COMMIT_SCOPE_TOPS = value; },
  });
  A.commitEl = commitEl;
  A.commitPanelIsMobile = commitPanelIsMobile;
  A.commitPanelBounds = commitPanelBounds;
  A.commitPanelClamp = commitPanelClamp;
})(window);
