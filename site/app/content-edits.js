(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function getNarrationEdit(scene) {
    var text = A.readStore(A.NARRATION_KEY)[scene.file];
    return typeof text === "string" && text.trim() ? text : null;
  }

  function normalizeCode(value) {
    return String(value === null || value === undefined ? "" : value).replace(
      /\r\n?/g,
      "\n"
    );
  }

  // Сравнение правки с исходником идёт без хвостовых пробелов и переводов
  // строк: иначе один добавленный Enter считался бы правкой.
  function trimCodeEnd(value) {
    return normalizeCode(value).replace(/\s+$/, "");
  }

  function getCodeEdit(scene) {
    var text = A.readStore(A.CODE_KEY)[scene.file];
    return typeof text === "string" ? normalizeCode(text) : null;
  }

  function effectiveSceneCode(scene) {
    if (!A.isLocalScene(scene)) {
      var edit = getCodeEdit(scene);
      if (edit !== null) {
        return edit;
      }
    }
    return normalizeCode(scene.code || "");
  }

  // У черновика оригинала нет: правка живёт прямо в записи localScenes.
  function storeLocalSceneCode(conspect, scene, value) {
    var store = A.readLocalScenes();
    var list = Array.isArray(store[conspect.dir]) ? store[conspect.dir] : [];
    var found = false;
    for (var index = 0; index < list.length; index += 1) {
      if (list[index] && list[index].id === scene.id) {
        list[index].code = value;
        found = true;
      }
    }
    scene.code = value;
    if (found) {
      A.writeLocalScenesStore(store);
    }
  }

  function storeSceneCode(conspect, scene, value) {
    var code = normalizeCode(value);
    if (A.isLocalScene(scene)) {
      storeLocalSceneCode(conspect, scene, code);
      return;
    }
    var edits = A.readStore(A.CODE_KEY);
    if (trimCodeEnd(code) === trimCodeEnd(scene.code || "")) {
      delete edits[scene.file];
    } else {
      edits[scene.file] = code;
    }
    A.writeStore(A.CODE_KEY, edits);
  }

  function getSceneMetaEdit(scene) {
    var edit = A.readStore(A.SCENE_META_KEY)[scene.file];
    return edit && typeof edit === "object" && !Array.isArray(edit) ? edit : {};
  }

  function sceneTitle(scene) {
    var edit = getSceneMetaEdit(scene);
    return typeof edit.title === "string" && edit.title.trim()
      ? edit.title
      : scene.title;
  }

  function sceneSummary(scene) {
    var edit = getSceneMetaEdit(scene);
    return typeof edit.summary === "string" && edit.summary.trim()
      ? edit.summary
      : scene.summary;
  }

  function sceneIdParts(scene) {
    var match = /^(\d{2})_(.+)$/.exec(scene.id || "");
    if (match) {
      return { prefix: match[1] + "_", slug: match[2] };
    }
    return { prefix: "", slug: scene.id || "" };
  }

  function effectiveSceneSlug(scene) {
    var edit = getSceneMetaEdit(scene);
    return typeof edit.id === "string" && A.SCENE_ID_RE.test(edit.id)
      ? edit.id
      : sceneIdParts(scene).slug;
  }

  // Локальный порядок задаёт префикс поверх исходного из `scene.id`; сам id
  // в данных и имя файла в репозитории при этом не меняются.
  function effectiveScenePrefix(scene) {
    return typeof scene._orderPrefix === "string" && scene._orderPrefix
      ? scene._orderPrefix
      : sceneIdParts(scene).prefix;
  }

  function effectiveSceneId(scene) {
    return effectiveScenePrefix(scene) + effectiveSceneSlug(scene);
  }

  function scenePath(conspect, scene) {
    return conspect.dir + "/scenes/" + effectiveSceneId(scene) + ".py";
  }

  // --- exports ---
  A.getNarrationEdit = getNarrationEdit;
  A.normalizeCode = normalizeCode;
  A.trimCodeEnd = trimCodeEnd;
  A.getCodeEdit = getCodeEdit;
  A.effectiveSceneCode = effectiveSceneCode;
  A.storeLocalSceneCode = storeLocalSceneCode;
  A.storeSceneCode = storeSceneCode;
  A.getSceneMetaEdit = getSceneMetaEdit;
  A.sceneTitle = sceneTitle;
  A.sceneSummary = sceneSummary;
  A.sceneIdParts = sceneIdParts;
  A.effectiveSceneSlug = effectiveSceneSlug;
  A.effectiveScenePrefix = effectiveScenePrefix;
  A.effectiveSceneId = effectiveSceneId;
  A.scenePath = scenePath;
})(window);
