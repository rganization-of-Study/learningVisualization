(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  // Известные ключи правок. Незнакомые ключи с тем же префиксом попадают
  // в снимок автоматически; здесь — только стабильные подписи для них.
  var HISTORY_DATA_KEYS = [
    A.STATUS_KEY,
    A.NARRATION_KEY,
    A.SCENE_META_KEY,
    A.CODE_KEY,
    A.CONSPECT_META_KEY,
    A.CONSPECT_TAGS_KEY,
    A.LOCAL_SCENES_KEY,
    A.SCENE_ORDER_KEY,
    A.REMOVED_SCENES_KEY,
    A.SUBJECT_META_KEY,
    A.LOCAL_SUBJECTS_KEY,
    A.LOCAL_CONSPECTS_KEY,
    A.REMOVED_SUBJECTS_KEY,
  ];
  var HISTORY_KEY_LABELS = {};
  HISTORY_KEY_LABELS[A.STATUS_KEY] = { action: "изменён статус", noun: "статус" };
  HISTORY_KEY_LABELS[A.NARRATION_KEY] = {
    action: "изменена озвучка",
    noun: "озвучка",
  };
  HISTORY_KEY_LABELS[A.SCENE_META_KEY] = {
    action: "изменены метаданные фрагмента",
    noun: "фрагмент",
  };
  HISTORY_KEY_LABELS[A.CODE_KEY] = { action: "изменён код", noun: "код" };
  HISTORY_KEY_LABELS[A.CONSPECT_META_KEY] = {
    action: "изменены заголовок или описание конспекта",
    noun: "конспект",
  };
  HISTORY_KEY_LABELS[A.CONSPECT_TAGS_KEY] = {
    action: "изменены теги",
    noun: "теги",
  };
  HISTORY_KEY_LABELS[A.LOCAL_SCENES_KEY] = {
    action: "изменены черновики",
    noun: "черновик",
  };
  HISTORY_KEY_LABELS[A.SCENE_ORDER_KEY] = {
    action: "изменён порядок",
    noun: "порядок",
  };
  HISTORY_KEY_LABELS[A.REMOVED_SCENES_KEY] = {
    action: "изменены скрытые фрагменты",
    noun: "скрытые фрагменты",
  };
  HISTORY_KEY_LABELS[A.SUBJECT_META_KEY] = {
    action: "изменены название или описание предмета",
    noun: "предмет",
  };
  HISTORY_KEY_LABELS[A.LOCAL_SUBJECTS_KEY] = {
    action: "изменены локальные предметы",
    noun: "предмет",
  };
  HISTORY_KEY_LABELS[A.LOCAL_CONSPECTS_KEY] = {
    action: "изменены черновики конспектов",
    noun: "конспект",
  };
  HISTORY_KEY_LABELS[A.REMOVED_SUBJECTS_KEY] = {
    action: "изменены скрытые предметы",
    noun: "скрытые предметы",
  };
  var historyBaseData = null;
  var actionSeq = 0;
  var actionHistoryCache = null;
  var actionRedoCache = null;
  var SCENE_ID_RE = /^[a-z0-9]+(?:_[a-z0-9]+)*$/;
  // id конспекта и предмета: строчная латиница, цифры и дефисы.
  var LOCAL_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  var EDIT_MARK_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';

  // --- exports ---
  Object.defineProperty(A, "HISTORY_DATA_KEYS", {
    enumerable: true,
    get: function () { return HISTORY_DATA_KEYS; },
    set: function (value) { HISTORY_DATA_KEYS = value; },
  });
  Object.defineProperty(A, "HISTORY_KEY_LABELS", {
    enumerable: true,
    get: function () { return HISTORY_KEY_LABELS; },
    set: function (value) { HISTORY_KEY_LABELS = value; },
  });
  Object.defineProperty(A, "historyBaseData", {
    enumerable: true,
    get: function () { return historyBaseData; },
    set: function (value) { historyBaseData = value; },
  });
  Object.defineProperty(A, "actionSeq", {
    enumerable: true,
    get: function () { return actionSeq; },
    set: function (value) { actionSeq = value; },
  });
  Object.defineProperty(A, "actionHistoryCache", {
    enumerable: true,
    get: function () { return actionHistoryCache; },
    set: function (value) { actionHistoryCache = value; },
  });
  Object.defineProperty(A, "actionRedoCache", {
    enumerable: true,
    get: function () { return actionRedoCache; },
    set: function (value) { actionRedoCache = value; },
  });
  Object.defineProperty(A, "SCENE_ID_RE", {
    enumerable: true,
    get: function () { return SCENE_ID_RE; },
    set: function (value) { SCENE_ID_RE = value; },
  });
  Object.defineProperty(A, "LOCAL_ID_RE", {
    enumerable: true,
    get: function () { return LOCAL_ID_RE; },
    set: function (value) { LOCAL_ID_RE = value; },
  });
  Object.defineProperty(A, "EDIT_MARK_SVG", {
    enumerable: true,
    get: function () { return EDIT_MARK_SVG; },
    set: function (value) { EDIT_MARK_SVG = value; },
  });
})(window);
