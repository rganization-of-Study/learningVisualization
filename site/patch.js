/*
 * Сборка git-патча из локальных правок сайта.
 *
 * Модуль не зависит от DOM и от app.js: на вход он получает исходные данные
 * (`window.LEARNING_DATA` до слияния localStorage), сырые значения сторов и
 * настройки репозитория, а на выход отдаёт:
 *   plan(input)  — что войдёт в патч (синхронно, без сети);
 *   build(plan)  — Promise с готовыми unified diff'ами и целевым data.js;
 *   formatPatch(report, {type, title, scope, description, author, email}) —
 *   mailbox-файл для `git am`; тип и раздел необязательны (без типа тема —
 *   только название; без раздела скобок в теме нет). Имя и e-mail автора, а
 *   также префикс имени файла задаёт вызывающий код из site/config.js.
 *
 * Патч — это изменения файлов репозитория, а не дамп localStorage: порядок
 * фрагментов переименовывает файлы сцен (`rename`), а скрытие, переименования
 * id через метаданные, комментарии и оформление в патч не попадают (см. блок
 * «Не войдут в патч»).
 *
 * Агрегатор: подключается последним из частей site/patch/ и отдаёт
 * window.LEARNING_PATCH. В Node части требуются через require(), поэтому
 * require("site/patch.js") возвращает прежний публичный объект. Части не
 * трогают DOM при загрузке; fetch, AbortController и таймеры берутся из root.
 */
(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(root, {
      constants: require("./patch/constants.js"),
      text: require("./patch/text.js"),
      python: require("./patch/python.js"),
      scene: require("./patch/scene.js"),
      sceneEdit: require("./patch/scene-edit.js"),
      json: require("./patch/json.js"),
      diff: require("./patch/diff.js"),
      edits: require("./patch/edits.js"),
      order: require("./patch/order.js"),
      planContext: require("./patch/plan-context.js"),
      planSubjects: require("./patch/plan-subjects.js"),
      planConspects: require("./patch/plan-conspects.js"),
      planScenes: require("./patch/plan-scenes.js"),
      planFiles: require("./patch/plan-files.js"),
      planExcluded: require("./patch/plan-excluded.js"),
      plan: require("./patch/plan.js"),
      build: require("./patch/build.js"),
      format: require("./patch/format.js"),
      status: require("./patch/status.js"),
    });
  } else {
    root.LEARNING_PATCH = factory(root, root.LEARNING_PATCH_PARTS || {});
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (root, parts) {
  "use strict";

  var REQUIRED = [
    "constants", "text", "python", "scene", "sceneEdit", "json", "diff", "edits",
    "order", "planContext", "planSubjects", "planConspects", "planScenes",
    "planFiles", "planExcluded", "plan", "build", "format", "status"
  ];
  var missing = [];
  for (var index = 0; index < REQUIRED.length; index += 1) {
    if (!parts[REQUIRED[index]]) {
      missing.push(REQUIRED[index]);
    }
  }
  if (missing.length) {
    throw new Error(
      "patch: не загружены части (" + missing.join(", ") + "). " +
      "Подключите site/patch/*.js до patch.js в порядке из index.html."
    );
  }

  var constants = parts.constants;
  var scene = parts.scene;
  var planPart = parts.plan;
  var buildPart = parts.build;
  var format = parts.format;
  var status = parts.status;

  return {
    plan: planPart.plan,
    build: buildPart.build,
    formatPatch: format.formatPatch,
    fileName: format.fileName,
    statusLabel: status.statusLabel,
    countLabel: status.countLabel,
    // Кнопка коммита: есть ли файлы патча, правки вне патча или
    // незавершённые черновики, о которых нужно рассказать в панели.
    commitPlanState: status.commitPlanState,
    // Панель коммита берёт типы, лимит темы и сборку темы отсюда.
    commitTypes: constants.COMMIT_TYPES,
    subjectLimit: constants.SUBJECT_LIMIT,
    scopeLimit: constants.SCOPE_LIMIT,
    formatSubject: format.formatSubject,
    normalizeScope: format.normalizeScope,
    subjectPrefix: format.subjectPrefix,
    // Разбор сцены без запуска Python — для проверки черновиков.
    sceneInfo: scene.sceneInfo,
  };
});
