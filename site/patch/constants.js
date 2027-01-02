/*
 * Константы сборки git-патча: заголовок data.js, статусы, типы коммитов,
 * лимиты темы и раздела, регулярные выражения и параметры diff.
 * Часть namespace LEARNING_PATCH_PARTS; подключается первой.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory();
  } else {
    var parts = root.LEARNING_PATCH_PARTS || (root.LEARNING_PATCH_PARTS = {});
    parts.constants = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var HEADER =
    "// Сгенерировано tools/build_site.py. Не редактируйте этот файл вручную:\n" +
    "// измените данные в data/ и выполните `python tools/build_site.py`.\n";
  var PATCH_FROM = "0000000000000000000000000000000000000000 Mon Sep 17 00:00:00 2001";
  var STATUSES = ["draft", "review", "published", "archived"];
  // Типы коммитов по Conventional Commits — единственный список для сайта:
  // app.js строит <option> из него, formatPatch проверяет тип по нему же.
  // Оставлены только типы, чьи изменения панель умеет собрать: патч-генератор
  // меняет data/**/*.json, scenes/NN_*.py (код и SCENE_META) и пересобранный
  // site/data.js. style/refactor/perf относятся к правкам кода сцен в
  // редакторе, поэтому возможны. test, build, ci и revert удалены: тестов,
  // файлов сборки/CI и истории git панель не создаёт — таких файлов в патче
  // не бывает.
  var COMMIT_TYPES = [
    { id: "feat", label: "новый материал или возможность" },
    { id: "fix", label: "исправление" },
    { id: "docs", label: "описания, текст, озвучка" },
    { id: "style", label: "форматирование кода" },
    { id: "refactor", label: "рефакторинг кода" },
    { id: "perf", label: "оптимизация" },
    { id: "chore", label: "теги, статус, метаданные" },
  ];
  // Правило репозитория (CONTRIBUTING.md): тема коммита до 72 символов.
  var SUBJECT_LIMIT = 72;
  // Раздел в скобках — короткий: верхняя папка правок или ручной ввод.
  var SCOPE_LIMIT = 20;
  var SCENE_BASES = {
    Scene: true,
    ThreeDScene: true,
    MovingCameraScene: true,
    ZoomedScene: true,
    VectorScene: true,
    LinearTransformationScene: true,
  };
  var SCENE_FILE_RE = /^(\d{2})_[a-z0-9]+(?:_[a-z0-9]+)*\.py$/;
  var DRAFT_ID_RE = /^(\d{2})_([a-z0-9]+(?:_[a-z0-9]+)*)$/;
  var KEBAB_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  var LOCAL_SUBJECT_RE = /^local-\d+$/;
  var JSON_INDENT = "  ";
  var DIFF_CONTEXT = 3;

  return {
    HEADER: HEADER,
    PATCH_FROM: PATCH_FROM,
    STATUSES: STATUSES,
    COMMIT_TYPES: COMMIT_TYPES,
    SUBJECT_LIMIT: SUBJECT_LIMIT,
    SCOPE_LIMIT: SCOPE_LIMIT,
    SCENE_BASES: SCENE_BASES,
    SCENE_FILE_RE: SCENE_FILE_RE,
    DRAFT_ID_RE: DRAFT_ID_RE,
    KEBAB_RE: KEBAB_RE,
    LOCAL_SUBJECT_RE: LOCAL_SUBJECT_RE,
    JSON_INDENT: JSON_INDENT,
    DIFF_CONTEXT: DIFF_CONTEXT,
  };

});
