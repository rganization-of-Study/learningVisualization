(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function hasSceneMetaEdit(scene) {
    var edit = A.getSceneMetaEdit(scene);
    return Object.keys(edit).some(function (key) {
      return typeof edit[key] === "string" && edit[key].trim();
    });
  }

  function storeSceneMeta(scene, patch) {
    var edits = A.readStore(A.SCENE_META_KEY);
    var current =
      edits[scene.file] && typeof edits[scene.file] === "object"
        ? edits[scene.file]
        : {};
    Object.keys(patch).forEach(function (key) {
      var value = patch[key];
      if (typeof value !== "string" || !value.trim()) {
        delete current[key];
      } else {
        current[key] = value.trim();
      }
    });
    if (current.title === (scene.title || "").trim()) {
      delete current.title;
    }
    if (current.summary === (scene.summary || "").trim()) {
      delete current.summary;
    }
    if (current.id === A.sceneIdParts(scene).slug) {
      delete current.id;
    }
    if (Object.keys(current).length) {
      edits[scene.file] = current;
    } else {
      delete edits[scene.file];
    }
    A.writeStore(A.SCENE_META_KEY, edits);
  }

  // --- exports ---
  A.hasSceneMetaEdit = hasSceneMetaEdit;
  A.storeSceneMeta = storeSceneMeta;
})(window);
