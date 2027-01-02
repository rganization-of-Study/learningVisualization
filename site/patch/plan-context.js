/*
 * Состояние плана патча: нормализованные и отфильтрованные правки, базовый
 * индекс data.js, счётчики и общие помощники фаз. Сеть и DOM не нужны.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(require("./text.js"), require("./constants.js"), require("./edits.js"), require("./order.js"));
  } else {
    var parts = root.LEARNING_PATCH_PARTS || (root.LEARNING_PATCH_PARTS = {});
    parts.planContext = factory(parts.text, parts.constants, parts.edits, parts.order);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (textParts, constants, editsPart, order) {
  "use strict";

  var isObject = textParts.isObject;
  var hasOwn = textParts.hasOwn;
  var text = textParts.text;
  var normalizeTags = textParts.normalizeTags;
  var sameTags = textParts.sameTags;
  var STATUSES = constants.STATUSES;
  var normalizeEdits = editsPart.normalizeEdits;
  var filterEdits = editsPart.filterEdits;
  var baseIndex = order.baseIndex;

  function createPlanContext(input, options) {
    var source = isObject(input) ? input : {};
    var settings = isObject(options) ? options : {};
    var edits = filterEdits(normalizeEdits(source.edits), settings.include);
    var config = isObject(source.config) ? source.config : {};
    var base = isObject(source.base) ? source.base : { subjects: [] };
    var index = baseIndex(base);
    var result = {
      warnings: [],
      skipped: [],
      excluded: [],
      files: [],
      editCount: 0,
      subjects: [],
      config: {
        owner: text(config.owner, ""),
        repo: text(config.repo, ""),
        branch: text(config.branch, ""),
      },
      basePayload: {
        schema: 1,
        subjects: index.subjects,
      },
    };
    var subjectByDir = {};
    var conspectByDir = {};
    // Конспекты-черновики, которые не попали в план. Их сцены должны
    // говорить о пропущенном родителе, а не о том, что конспекта будто бы
    // не существует.
    var skippedConspects = {};
    var plannedFiles = {};
    var draftFiles = {};

    function warn(message) {
      if (result.warnings.indexOf(message) === -1) {
        result.warnings.push(message);
      }
    }

    function skip(message) {
      if (result.skipped.indexOf(message) === -1) {
        result.skipped.push(message);
      }
    }

    function skipConspect(dir, message) {
      skippedConspects[dir] = true;
      skip(message);
    }

    function reserve(path) {
      if (hasOwn(plannedFiles, path)) {
        return false;
      }
      plannedFiles[path] = true;
      return true;
    }

    function targetTags(dir, baseTags) {
      var stored = edits.conspectTags[dir];
      var baseList = normalizeTags(baseTags);
      if (Array.isArray(stored)) {
        var list = normalizeTags(stored);
        var changed = !sameTags(list, baseList);
        return {
          // Устаревшая запись, совпавшая с базой, не должна менять data.js:
          // при отсутствии правки берём исходный массив как есть.
          tags: changed
            ? list
            : Array.isArray(baseTags)
            ? baseTags.slice()
            : [],
          changed: changed,
        };
      }
      return { tags: Array.isArray(baseTags) ? baseTags.slice() : [], changed: false };
    }

    function targetStatus(dir, baseStatus) {
      var override = edits.status[dir];
      if (typeof override === "string" && STATUSES.indexOf(override) !== -1) {
        return override;
      }
      return STATUSES.indexOf(baseStatus) !== -1 ? baseStatus : "draft";
    }

    return {
      source: source,
      edits: edits,
      index: index,
      result: result,
      subjectByDir: subjectByDir,
      conspectByDir: conspectByDir,
      skippedConspects: skippedConspects,
      plannedFiles: plannedFiles,
      draftFiles: draftFiles,
      warn: warn,
      skip: skip,
      skipConspect: skipConspect,
      reserve: reserve,
      targetTags: targetTags,
      targetStatus: targetStatus,
    };
  }

  return {
    createPlanContext: createPlanContext,
  };

});
