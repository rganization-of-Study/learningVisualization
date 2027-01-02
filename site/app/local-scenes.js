(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function readLocalScenes() {
    var store = A.readStore(A.LOCAL_SCENES_KEY);
    return store && typeof store === "object" && !Array.isArray(store) ? store : {};
  }

  // Пустой список конспекта не остаётся в localStorage: ключ конспекта
  // удаляется, а когда черновиков не осталось — и общий ключ, как в
  // writeTagStore.
  function writeLocalScenesStore(store) {
    var cleaned = {};
    Object.keys(store).forEach(function (dir) {
      if (Array.isArray(store[dir]) && store[dir].length) {
        cleaned[dir] = store[dir];
      }
    });
    if (Object.keys(cleaned).length) {
      A.writeStore(A.LOCAL_SCENES_KEY, cleaned);
      return;
    }
    A.removeStoreKey(A.LOCAL_SCENES_KEY);
  }

  function findConspectByDir(dir) {
    for (var s = 0; s < A.data.subjects.length; s += 1) {
      var conspectuses = A.data.subjects[s].conspectuses || [];
      for (var c = 0; c < conspectuses.length; c += 1) {
        if (conspectuses[c].dir === dir) {
          return conspectuses[c];
        }
      }
    }
    return null;
  }

  function sceneIdTaken(conspect, id) {
    return (conspect.scenes || []).some(function (scene) {
      return scene.id === id || A.effectiveSceneId(scene) === id;
    });
  }

  // Черновик получает следующий свободный числовой префикс и slug `draft`.
  // Если id уже занят (в том числе правкой id реального фрагмента), к slug
  // добавляется числовой суффикс.
  function draftIdFor(conspect) {
    var prefix = A.nextScenePrefix(conspect);
    var slug = "draft";
    var suffix = 2;
    while (sceneIdTaken(conspect, prefix + slug)) {
      slug = "draft" + suffix;
      suffix += 1;
    }
    return prefix + slug;
  }

  function localSceneFile(conspect, id) {
    return conspect.dir + "/scenes/" + id + ".py";
  }

  function textField(value, fallback) {
    return typeof value === "string" ? value : fallback;
  }

  // Битые записи из localStorage не должны попадать в данные: поля
  // проверяются, путь пересчитывается от conspect.dir, `local` всегда true.
  function normalizeDraftScene(raw, conspect) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return null;
    }
    var id = typeof raw.id === "string" ? raw.id.trim() : "";
    var match = /^(\d{2,})_(.+)$/.exec(id);
    if (!match || !A.SCENE_ID_RE.test(match[2])) {
      return null;
    }
    return {
      id: id,
      file: localSceneFile(conspect, id),
      "class": textField(raw["class"], "Scene").trim() || "Scene",
      title: textField(raw.title, "").trim() || "Новый фрагмент",
      summary:
        textField(raw.summary, "").trim() ||
        "Черновик фрагмента: заполните заголовок и описание.",
      narration: textField(raw.narration, ""),
      code: textField(raw.code, ""),
      local: true,
    };
  }

  function createLocalDraft(conspect) {
    var id = draftIdFor(conspect);
    return {
      id: id,
      file: localSceneFile(conspect, id),
      "class": "Scene",
      title: "Новый фрагмент",
      summary: "Черновик фрагмента: заполните заголовок и описание.",
      narration: "",
      code: "",
      local: true,
    };
  }

  function storeLocalDraft(conspect, scene) {
    var store = readLocalScenes();
    var list = Array.isArray(store[conspect.dir]) ? store[conspect.dir] : [];
    list.push(scene);
    store[conspect.dir] = list;
    writeLocalScenesStore(store);
  }

  // Вливает черновики в данные до первого render(): существующие фрагменты
  // конспекта остаются на месте, черновики добавляются в конец. Конфликт id
  // с реальным фрагментом переводит черновик на следующий свободный id,
  // и это сразу сохраняется в localStorage.
  function mergeLocalScenes() {
    var store = readLocalScenes();
    var dirs = Object.keys(store);
    if (!dirs.length) {
      return;
    }
    dirs.forEach(function (dir) {
      var conspect = findConspectByDir(dir);
      if (!conspect || !Array.isArray(store[dir])) {
        delete store[dir];
        return;
      }
      var merged = [];
      store[dir].forEach(function (raw) {
        var scene = normalizeDraftScene(raw, conspect);
        if (!scene) {
          return;
        }
        if (sceneIdTaken(conspect, scene.id)) {
          scene.id = draftIdFor(conspect);
          scene.file = localSceneFile(conspect, scene.id);
        }
        conspect.scenes.push(scene);
        merged.push(scene);
      });
      if (merged.length) {
        store[dir] = merged;
      } else {
        delete store[dir];
      }
    });
    writeLocalScenesStore(store);
  }

  // --- exports ---
  A.readLocalScenes = readLocalScenes;
  A.writeLocalScenesStore = writeLocalScenesStore;
  A.findConspectByDir = findConspectByDir;
  A.sceneIdTaken = sceneIdTaken;
  A.draftIdFor = draftIdFor;
  A.localSceneFile = localSceneFile;
  A.textField = textField;
  A.normalizeDraftScene = normalizeDraftScene;
  A.createLocalDraft = createLocalDraft;
  A.storeLocalDraft = storeLocalDraft;
  A.mergeLocalScenes = mergeLocalScenes;
})(window);
