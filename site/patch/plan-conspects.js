/*
 * Конспекты плана: существующие из base и локальные черновики. Правки
 * метаданных, тегов и статуса применяются здесь; сцены собирает plan-scenes.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(require("./text.js"), require("./constants.js"));
  } else {
    var parts = root.LEARNING_PATCH_PARTS || (root.LEARNING_PATCH_PARTS = {});
    parts.planConspects = factory(parts.text, parts.constants);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (textParts, constants) {
  "use strict";

  var isObject = textParts.isObject;
  var hasOwn = textParts.hasOwn;
  var editedText = textParts.editedText;
  var text = textParts.text;
  var KEBAB_RE = constants.KEBAB_RE;

  function addBaseConspects(context) {
    var index = context.index;
    var edits = context.edits;
    var subjectByDir = context.subjectByDir;
    var conspectByDir = context.conspectByDir;
    var targetTags = context.targetTags;
    var targetStatus = context.targetStatus;

    index.subjects.forEach(function (subject) {
      var target = subjectByDir[subject.dir];
      (subject.conspectuses || []).forEach(function (conspect) {
        var meta = isObject(edits.conspectMeta[conspect.dir])
          ? edits.conspectMeta[conspect.dir]
          : {};
        var tags = targetTags(conspect.dir, conspect.tags);
        var status = targetStatus(conspect.dir, conspect.status);
        var entry = {
          id: conspect.id,
          dir: conspect.dir,
          title: editedText(meta.title, conspect.title),
          description: editedText(meta.description, conspect.description),
          status: status,
          tags: tags.tags,
          base: conspect,
          baseTags: conspect.tags,
          tagsChanged: tags.changed,
          local: false,
          newScenes: [],
          scenes: [],
        };
        target.conspects.push(entry);
        conspectByDir[entry.dir] = entry;
      });
    });

  }

  function addLocalConspects(context) {
    var edits = context.edits;
    var subjectByDir = context.subjectByDir;
    var conspectByDir = context.conspectByDir;
    var index = context.index;
    var skipConspect = context.skipConspect;
    var warn = context.warn;
    var targetTags = context.targetTags;
    var targetStatus = context.targetStatus;

    Object.keys(edits.localConspects).forEach(function (dir) {
      var record = edits.localConspects[dir];
      if (!isObject(record)) {
        return;
      }
      var subjectId = typeof record.subjectId === "string" ? record.subjectId.trim() : "";
      var id = typeof record.id === "string" ? record.id.trim() : "";
      var title = typeof record.title === "string" ? record.title.trim() : "";
      if (!KEBAB_RE.test(subjectId)) {
        skipConspect(dir, "Черновик конспекта «" + (title || dir) + "» пропущен: неверный предмет.");
        return;
      }
      var subject = subjectByDir["data/" + subjectId];
      if (!subject) {
        skipConspect(dir, "Черновик конспекта «" + (title || dir) + "» пропущен: предмет не найден.");
        return;
      }
      if (!KEBAB_RE.test(id) || !title) {
        skipConspect(dir, "Черновик конспекта «" + (title || dir) + "» пропущен: неверный id или название.");
        return;
      }
      var targetDir = subject.dir + "/" + id;
      if (dir !== targetDir) {
        skipConspect(
          dir,
          "Черновик конспекта «" + title + "» пропущен: путь " + dir +
            " не совпадает с " + targetDir + "."
        );
        return;
      }
      if (hasOwn(conspectByDir, dir) || hasOwn(index.conspectByDir, dir)) {
        skipConspect(dir, "Черновик конспекта «" + title + "» пропущен: папка " + dir + " уже есть.");
        return;
      }
      var meta = isObject(edits.conspectMeta[dir]) ? edits.conspectMeta[dir] : {};
      // Как и у предмета: description обязателен по check_data.py, а
      // createLocalConspect создаёт конспект с description: "".
      var description = editedText(
        meta.description,
        text(record.description, "").trim()
      );
      if (!description) {
        skipConspect(
          dir,
          "Черновик конспекта «" + title + "» пропущен: не заполнено описание " +
            "(check_data.py его не примет)."
        );
        return;
      }
      var tags = targetTags(dir, []);
      var entry = {
        id: id,
        dir: dir,
        title: editedText(meta.title, title),
        description: description,
        status: targetStatus(dir, "draft"),
        tags: tags.tags,
        base: null,
        baseTags: [],
        tagsChanged: true,
        local: true,
        newScenes: [],
        scenes: [],
      };
      subject.conspects.push(entry);
      conspectByDir[entry.dir] = entry;
      warn(
        "Для нового конспекта «" + entry.title + "» не создаётся README.md: " +
          "python tools/check_data.py покажет предупреждение (это не ошибка)."
      );
    });

  }

  return {
    addBaseConspects: addBaseConspects,
    addLocalConspects: addLocalConspects,
  };

});
