(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  // Снимок для patch.js: исходные данные (до слияния localStorage) и сырые
  // значения сторов. historyBaseData хранит JSON исходных data.subjects.
  function commitInput() {
    // historyBaseData — строка примерно на мегабайт; plan() вызывается после
    // каждой перерисовки, поэтому разбираем её один раз.
    if (!A.commitBaseCache && A.historyBaseData) {
      try {
        A.commitBaseCache = JSON.parse(A.historyBaseData);
      } catch (error) {
        A.commitBaseCache = [];
      }
    }
    var baseSubjects = A.commitBaseCache || [];
    return {
      base: { schema: 1, subjects: baseSubjects },
      edits: {
        subjectMeta: A.readStore(A.SUBJECT_META_KEY),
        conspectMeta: A.readStore(A.CONSPECT_META_KEY),
        conspectTags: A.readStore(A.CONSPECT_TAGS_KEY),
        status: A.readStore(A.STATUS_KEY),
        sceneMeta: A.readStore(A.SCENE_META_KEY),
        narration: A.readStore(A.NARRATION_KEY),
        code: A.readStore(A.CODE_KEY),
        sceneOrder: A.readStore(A.SCENE_ORDER_KEY),
        localScenes: A.readStore(A.LOCAL_SCENES_KEY),
        localSubjects: A.readStore(A.LOCAL_SUBJECTS_KEY),
        localConspects: A.readStore(A.LOCAL_CONSPECTS_KEY),
      },
      excluded: {
        removedScenes: A.readStore(A.REMOVED_SCENES_KEY),
        removedSubjects: A.readStore(A.REMOVED_SUBJECTS_KEY),
        presentation: A.commitPresentation(),
      },
      config: {
        owner: A.config.owner,
        repo: A.config.repo,
        branch: A.config.branch,
      },
    };
  }

  // include === undefined — прежний вызов «весь план»; массив путей —
  // план только по выбранным правкам (site/data.js пересоберётся из них).
  function buildCommitPlan(include) {
    if (!window.LEARNING_PATCH || !A.historyBaseData) {
      return null;
    }
    try {
      var input = commitInput();
      if (include === undefined) {
        return window.LEARNING_PATCH.plan(input);
      }
      return window.LEARNING_PATCH.plan(input, { include: include });
    } catch (error) {
      return null;
    }
  }

  // Если patch.js не загружен или базовых данных ещё нет, кнопка ведёт себя
  // как при пустом плане — без исключения на каждом render().
  function commitPlanInfo(plan) {
    if (!plan || !window.LEARNING_PATCH || !window.LEARNING_PATCH.commitPlanState) {
      return { files: 0, localOnly: 0, skipped: 0, visible: false };
    }
    return window.LEARNING_PATCH.commitPlanState(plan);
  }

  // Вызывается после render(), записи в localStorage и из другой вкладки:
  // кнопка не должна «залипать» ни в одном состоянии.
  function syncCommitButton() {
    var button = A.commitEl("commit-toggle");
    if (!button) {
      return;
    }
    var plan = buildCommitPlan();
    var state = commitPlanInfo(plan);
    var count = state.files;
    // Локальные правки, которые не становятся файлами патча (порядок
    // фрагментов, скрытие, переименования), тоже должны открывать панель:
    // иначе кнопка пропадает, хотя конспект помечен «изменён», и пользователь
    // не видит объяснения из блока «Не войдут в патч». Туда же входят
    // пропущенные правки: минимальный фрагмент без SCENE_META и конспект
    // без валидных сцен пока не коммитятся, но панель должна объяснить почему.
    // Настройки оформления сюда не входят — они не являются правкой данных.
    var localOnly = state.localOnly;
    var skipped = state.skipped;
    button.hidden = !state.visible;
    if (!count) {
      if (localOnly) {
        button.title = "Только локальные изменения — в патч они не войдут";
        button.setAttribute(
          "aria-label",
          "Коммит изменений: только локальные правки, в патч они не войдут"
        );
      } else if (skipped) {
        button.title = "Есть правки, которые пока не войдут в патч — причины в панели";
        button.setAttribute(
          "aria-label",
          "Коммит изменений: есть правки, которые пока не войдут в патч"
        );
      } else {
        button.title = "Нет изменений для коммита";
        button.setAttribute("aria-label", "Коммит изменений: нет правок");
      }
      return;
    }
    button.title = "Коммит изменений";
    button.setAttribute(
      "aria-label",
      "Коммит изменений: файлов в плане — " + count
    );
  }

  function scheduleCommitSync() {
    if (A.commitSyncTimer) {
      window.clearTimeout(A.commitSyncTimer);
    }
    A.commitSyncTimer = window.setTimeout(function () {
      A.commitSyncTimer = 0;
      syncCommitButton();
    }, 40);
  }

  function commitStatusClass(status) {
    if (status === "added") {
      return " is-added";
    }
    if (status === "deleted") {
      return " is-deleted";
    }
    if (status === "renamed") {
      return " is-renamed";
    }
    return "";
  }

  // --- exports ---
  A.commitInput = commitInput;
  A.buildCommitPlan = buildCommitPlan;
  A.commitPlanInfo = commitPlanInfo;
  A.syncCommitButton = syncCommitButton;
  A.scheduleCommitSync = scheduleCommitSync;
  A.commitStatusClass = commitStatusClass;
})(window);
