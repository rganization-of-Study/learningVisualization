(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  var STATUS_LABELS = {
    draft: "черновик",
    review: "на проверке",
    published: "опубликован",
    archived: "в архиве",
  };

  var THEME_KEY = A.storageKey("theme");
  var themeTransitionActive = false;
  var SIDEBAR_KEY = A.storageKey("sidebarWidth");
  var SIDEBAR_MIN = 180;
  var SIDEBAR_MAX = 480;
  var SIDEBAR_DEFAULT = 280;
  var sidebarWidth = SIDEBAR_DEFAULT;
  var LAYOUT_KEY = A.storageKey("layoutWidth");
  var LAYOUT_MIN = 720;
  var LAYOUT_MAX = 1800;
  var LAYOUT_DEFAULT = 1200;
  // Совпадает с media query в styles/responsive.css: там же скрыты маркеры.
  var LAYOUT_NARROW = 860;
  var layoutWidth = LAYOUT_DEFAULT;
  var COMMIT_PANEL_SIZE_KEY = A.storageKey("commitPanelSize");
  var COMMIT_PANEL_WIDTH = 780;
  var COMMIT_PANEL_HEIGHT = 720;
  var COMMIT_PANEL_MIN_WIDTH = 420;
  var COMMIT_PANEL_MIN_HEIGHT = 320;
  // Совпадает с padding: 1rem у .commit-backdrop (html { font-size: 16px }).
  var COMMIT_PANEL_INSET = 32;
  // Совпадает с media query в styles/commit-footer.css: на ≤560px панель занимает весь экран.
  var COMMIT_PANEL_MOBILE = 560;
  var STATUS_KEY = A.storageKey("statusOverrides");
  var NARRATION_KEY = A.storageKey("narrationEdits");
  var SCENE_META_KEY = A.storageKey("sceneMetaEdits");
  var CONSPECT_META_KEY = A.storageKey("conspectMetaEdits");
  var SUBJECT_META_KEY = A.storageKey("subjectMetaEdits");
  var CONSPECT_TAGS_KEY = A.storageKey("conspectTagEdits");
  var LOCAL_SCENES_KEY = A.storageKey("localScenes");
  var SCENE_ORDER_KEY = A.storageKey("sceneOrder");
  var REMOVED_SCENES_KEY = A.storageKey("removedScenes");
  var LOCAL_SUBJECTS_KEY = A.storageKey("localSubjects");
  var LOCAL_CONSPECTS_KEY = A.storageKey("localConspects");
  var REMOVED_SUBJECTS_KEY = A.storageKey("removedSubjects");
  // Скрытые фрагменты живут в localStorage как список файлов, а сами объекты
  // сцен остаются в рантайм-кэше: так их можно вернуть без перезагрузки и
  // сохранить `_orderPrefix`, `_baseOrder` и локальные правки.
  var removedSceneCache = {};
  // Скрытые предметы устроены так же: в localStorage — `dir: true`, а сами
  // объекты предметов с конспектами и фрагментами живут в рантайм-кэше.
  var removedSubjectCache = {};
  var CODE_KEY = A.storageKey("codeEdits");
  var CODE_STYLE_KEY = A.storageKey("codeStyle");
  var CODE_STYLES = ["classic", "soft", "contrast"];
  var CODE_STYLE_LABELS = {
    classic: "классический",
    soft: "спокойный",
    contrast: "контрастный",
  };
  // История локальных действий. Одна запись = одно действие пользователя;
  // снимки «до/после» хранятся сырыми строками localStorage, чтобы отмена
  // возвращала и удалённые ключи, и пустые объекты без искажений.
  var HISTORY_KEY = A.storageKey("actionHistory");
  var REDO_KEY = A.storageKey("actionRedo");
  // Прочитанные и скрытые уведомления — состояние просмотра, а не правка
  // данных: в историю действий оно не входит и отменой не меняется.
  var NOTIFICATION_STATE_KEY = A.storageKey("notificationState");
  var HISTORY_PREFIX = A.STORAGE_PREFIX ? A.STORAGE_PREFIX + "." : "";
  var HISTORY_LIMIT = 100;
  var REDO_LIMIT = 50;
  var HISTORY_MAX_BYTES = 400 * 1024;
  // Оформление и служебные ключи историей не отменяются: тема, ширины
  // и стиль подсветки — настройки просмотра, а не правки данных.
  var HISTORY_IGNORED_KEYS = [
    THEME_KEY,
    SIDEBAR_KEY,
    LAYOUT_KEY,
    COMMIT_PANEL_SIZE_KEY,
    CODE_STYLE_KEY,
    HISTORY_KEY,
    REDO_KEY,
    NOTIFICATION_STATE_KEY,
  ];

  // --- exports ---
  Object.defineProperty(A, "STATUS_LABELS", {
    enumerable: true,
    get: function () { return STATUS_LABELS; },
    set: function (value) { STATUS_LABELS = value; },
  });
  Object.defineProperty(A, "THEME_KEY", {
    enumerable: true,
    get: function () { return THEME_KEY; },
    set: function (value) { THEME_KEY = value; },
  });
  Object.defineProperty(A, "themeTransitionActive", {
    enumerable: true,
    get: function () { return themeTransitionActive; },
    set: function (value) { themeTransitionActive = value; },
  });
  Object.defineProperty(A, "SIDEBAR_KEY", {
    enumerable: true,
    get: function () { return SIDEBAR_KEY; },
    set: function (value) { SIDEBAR_KEY = value; },
  });
  Object.defineProperty(A, "SIDEBAR_MIN", {
    enumerable: true,
    get: function () { return SIDEBAR_MIN; },
    set: function (value) { SIDEBAR_MIN = value; },
  });
  Object.defineProperty(A, "SIDEBAR_MAX", {
    enumerable: true,
    get: function () { return SIDEBAR_MAX; },
    set: function (value) { SIDEBAR_MAX = value; },
  });
  Object.defineProperty(A, "SIDEBAR_DEFAULT", {
    enumerable: true,
    get: function () { return SIDEBAR_DEFAULT; },
    set: function (value) { SIDEBAR_DEFAULT = value; },
  });
  Object.defineProperty(A, "sidebarWidth", {
    enumerable: true,
    get: function () { return sidebarWidth; },
    set: function (value) { sidebarWidth = value; },
  });
  Object.defineProperty(A, "LAYOUT_KEY", {
    enumerable: true,
    get: function () { return LAYOUT_KEY; },
    set: function (value) { LAYOUT_KEY = value; },
  });
  Object.defineProperty(A, "LAYOUT_MIN", {
    enumerable: true,
    get: function () { return LAYOUT_MIN; },
    set: function (value) { LAYOUT_MIN = value; },
  });
  Object.defineProperty(A, "LAYOUT_MAX", {
    enumerable: true,
    get: function () { return LAYOUT_MAX; },
    set: function (value) { LAYOUT_MAX = value; },
  });
  Object.defineProperty(A, "LAYOUT_DEFAULT", {
    enumerable: true,
    get: function () { return LAYOUT_DEFAULT; },
    set: function (value) { LAYOUT_DEFAULT = value; },
  });
  Object.defineProperty(A, "LAYOUT_NARROW", {
    enumerable: true,
    get: function () { return LAYOUT_NARROW; },
    set: function (value) { LAYOUT_NARROW = value; },
  });
  Object.defineProperty(A, "layoutWidth", {
    enumerable: true,
    get: function () { return layoutWidth; },
    set: function (value) { layoutWidth = value; },
  });
  Object.defineProperty(A, "COMMIT_PANEL_SIZE_KEY", {
    enumerable: true,
    get: function () { return COMMIT_PANEL_SIZE_KEY; },
    set: function (value) { COMMIT_PANEL_SIZE_KEY = value; },
  });
  Object.defineProperty(A, "COMMIT_PANEL_WIDTH", {
    enumerable: true,
    get: function () { return COMMIT_PANEL_WIDTH; },
    set: function (value) { COMMIT_PANEL_WIDTH = value; },
  });
  Object.defineProperty(A, "COMMIT_PANEL_HEIGHT", {
    enumerable: true,
    get: function () { return COMMIT_PANEL_HEIGHT; },
    set: function (value) { COMMIT_PANEL_HEIGHT = value; },
  });
  Object.defineProperty(A, "COMMIT_PANEL_MIN_WIDTH", {
    enumerable: true,
    get: function () { return COMMIT_PANEL_MIN_WIDTH; },
    set: function (value) { COMMIT_PANEL_MIN_WIDTH = value; },
  });
  Object.defineProperty(A, "COMMIT_PANEL_MIN_HEIGHT", {
    enumerable: true,
    get: function () { return COMMIT_PANEL_MIN_HEIGHT; },
    set: function (value) { COMMIT_PANEL_MIN_HEIGHT = value; },
  });
  Object.defineProperty(A, "COMMIT_PANEL_INSET", {
    enumerable: true,
    get: function () { return COMMIT_PANEL_INSET; },
    set: function (value) { COMMIT_PANEL_INSET = value; },
  });
  Object.defineProperty(A, "COMMIT_PANEL_MOBILE", {
    enumerable: true,
    get: function () { return COMMIT_PANEL_MOBILE; },
    set: function (value) { COMMIT_PANEL_MOBILE = value; },
  });
  Object.defineProperty(A, "STATUS_KEY", {
    enumerable: true,
    get: function () { return STATUS_KEY; },
    set: function (value) { STATUS_KEY = value; },
  });
  Object.defineProperty(A, "NARRATION_KEY", {
    enumerable: true,
    get: function () { return NARRATION_KEY; },
    set: function (value) { NARRATION_KEY = value; },
  });
  Object.defineProperty(A, "SCENE_META_KEY", {
    enumerable: true,
    get: function () { return SCENE_META_KEY; },
    set: function (value) { SCENE_META_KEY = value; },
  });
  Object.defineProperty(A, "CONSPECT_META_KEY", {
    enumerable: true,
    get: function () { return CONSPECT_META_KEY; },
    set: function (value) { CONSPECT_META_KEY = value; },
  });
  Object.defineProperty(A, "SUBJECT_META_KEY", {
    enumerable: true,
    get: function () { return SUBJECT_META_KEY; },
    set: function (value) { SUBJECT_META_KEY = value; },
  });
  Object.defineProperty(A, "CONSPECT_TAGS_KEY", {
    enumerable: true,
    get: function () { return CONSPECT_TAGS_KEY; },
    set: function (value) { CONSPECT_TAGS_KEY = value; },
  });
  Object.defineProperty(A, "LOCAL_SCENES_KEY", {
    enumerable: true,
    get: function () { return LOCAL_SCENES_KEY; },
    set: function (value) { LOCAL_SCENES_KEY = value; },
  });
  Object.defineProperty(A, "SCENE_ORDER_KEY", {
    enumerable: true,
    get: function () { return SCENE_ORDER_KEY; },
    set: function (value) { SCENE_ORDER_KEY = value; },
  });
  Object.defineProperty(A, "REMOVED_SCENES_KEY", {
    enumerable: true,
    get: function () { return REMOVED_SCENES_KEY; },
    set: function (value) { REMOVED_SCENES_KEY = value; },
  });
  Object.defineProperty(A, "LOCAL_SUBJECTS_KEY", {
    enumerable: true,
    get: function () { return LOCAL_SUBJECTS_KEY; },
    set: function (value) { LOCAL_SUBJECTS_KEY = value; },
  });
  Object.defineProperty(A, "LOCAL_CONSPECTS_KEY", {
    enumerable: true,
    get: function () { return LOCAL_CONSPECTS_KEY; },
    set: function (value) { LOCAL_CONSPECTS_KEY = value; },
  });
  Object.defineProperty(A, "REMOVED_SUBJECTS_KEY", {
    enumerable: true,
    get: function () { return REMOVED_SUBJECTS_KEY; },
    set: function (value) { REMOVED_SUBJECTS_KEY = value; },
  });
  Object.defineProperty(A, "removedSceneCache", {
    enumerable: true,
    get: function () { return removedSceneCache; },
    set: function (value) { removedSceneCache = value; },
  });
  Object.defineProperty(A, "removedSubjectCache", {
    enumerable: true,
    get: function () { return removedSubjectCache; },
    set: function (value) { removedSubjectCache = value; },
  });
  Object.defineProperty(A, "CODE_KEY", {
    enumerable: true,
    get: function () { return CODE_KEY; },
    set: function (value) { CODE_KEY = value; },
  });
  Object.defineProperty(A, "CODE_STYLE_KEY", {
    enumerable: true,
    get: function () { return CODE_STYLE_KEY; },
    set: function (value) { CODE_STYLE_KEY = value; },
  });
  Object.defineProperty(A, "CODE_STYLES", {
    enumerable: true,
    get: function () { return CODE_STYLES; },
    set: function (value) { CODE_STYLES = value; },
  });
  Object.defineProperty(A, "CODE_STYLE_LABELS", {
    enumerable: true,
    get: function () { return CODE_STYLE_LABELS; },
    set: function (value) { CODE_STYLE_LABELS = value; },
  });
  Object.defineProperty(A, "HISTORY_KEY", {
    enumerable: true,
    get: function () { return HISTORY_KEY; },
    set: function (value) { HISTORY_KEY = value; },
  });
  Object.defineProperty(A, "REDO_KEY", {
    enumerable: true,
    get: function () { return REDO_KEY; },
    set: function (value) { REDO_KEY = value; },
  });
  Object.defineProperty(A, "NOTIFICATION_STATE_KEY", {
    enumerable: true,
    get: function () { return NOTIFICATION_STATE_KEY; },
    set: function (value) { NOTIFICATION_STATE_KEY = value; },
  });
  Object.defineProperty(A, "HISTORY_PREFIX", {
    enumerable: true,
    get: function () { return HISTORY_PREFIX; },
    set: function (value) { HISTORY_PREFIX = value; },
  });
  Object.defineProperty(A, "HISTORY_LIMIT", {
    enumerable: true,
    get: function () { return HISTORY_LIMIT; },
    set: function (value) { HISTORY_LIMIT = value; },
  });
  Object.defineProperty(A, "REDO_LIMIT", {
    enumerable: true,
    get: function () { return REDO_LIMIT; },
    set: function (value) { REDO_LIMIT = value; },
  });
  Object.defineProperty(A, "HISTORY_MAX_BYTES", {
    enumerable: true,
    get: function () { return HISTORY_MAX_BYTES; },
    set: function (value) { HISTORY_MAX_BYTES = value; },
  });
  Object.defineProperty(A, "HISTORY_IGNORED_KEYS", {
    enumerable: true,
    get: function () { return HISTORY_IGNORED_KEYS; },
    set: function (value) { HISTORY_IGNORED_KEYS = value; },
  });
})(window);
