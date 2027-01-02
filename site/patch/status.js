/*
 * Подписи и состояние панели коммита: файлы патча, локальные правки вне
 * патча и пропущенные черновики.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(require("./text.js"));
  } else {
    var parts = root.LEARNING_PATCH_PARTS || (root.LEARNING_PATCH_PARTS = {});
    parts.status = factory(parts.text);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (textPart) {
  "use strict";

  var isObject = textPart.isObject;

  function commitPlanState(planData) {
    var value = isObject(planData) ? planData : {};
    var files = Array.isArray(value.files) ? value.files.length : 0;
    var skipped = Array.isArray(value.skipped) ? value.skipped.length : 0;
    var localOnly = 0;
    (Array.isArray(value.excluded) ? value.excluded : []).forEach(function (item) {
      if (item && item.kind !== "presentation") {
        localOnly += 1;
      }
    });
    return {
      files: files,
      localOnly: localOnly,
      skipped: skipped,
      visible: files + localOnly + skipped > 0,
    };
  }

  function statusLabel(status) {
    if (status === "added") {
      return "добавлен";
    }
    if (status === "deleted") {
      return "удалён";
    }
    if (status === "renamed") {
      return "переименован";
    }
    return "изменён";
  }

  function countLabel(additions, deletions) {
    return "+" + additions + " / −" + deletions;
  }


  return {
    commitPlanState: commitPlanState,
    statusLabel: statusLabel,
    countLabel: countLabel,
  };

});
