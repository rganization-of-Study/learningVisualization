/*
 * Предметы плана: существующие из base и локальные черновики с проверками
 * полей и папки. Заполняют result.subjects и subjectByDir.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(require("./text.js"), require("./constants.js"));
  } else {
    var parts = root.LEARNING_PATCH_PARTS || (root.LEARNING_PATCH_PARTS = {});
    parts.planSubjects = factory(parts.text, parts.constants);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (textParts, constants) {
  "use strict";

  var isObject = textParts.isObject;
  var hasOwn = textParts.hasOwn;
  var editedText = textParts.editedText;
  var text = textParts.text;
  var LOCAL_SUBJECT_RE = constants.LOCAL_SUBJECT_RE;

  function addBaseSubjects(context) {
    var index = context.index;
    var edits = context.edits;
    var result = context.result;
    var subjectByDir = context.subjectByDir;

    index.subjects.forEach(function (subject) {
      var edit = isObject(edits.subjectMeta[subject.dir])
        ? edits.subjectMeta[subject.dir]
        : {};
      var target = {
        id: subject.id,
        dir: subject.dir,
        title: editedText(edit.title, subject.title),
        description: editedText(edit.description, subject.description),
        local: false,
        baseTitle: subject.title,
        baseDescription: subject.description,
        conspects: [],
      };
      result.subjects.push(target);
      subjectByDir[target.dir] = target;
    });

  }

  function addLocalSubjects(context) {
    var edits = context.edits;
    var result = context.result;
    var subjectByDir = context.subjectByDir;
    var index = context.index;
    var skip = context.skip;

    Object.keys(edits.localSubjects).forEach(function (key) {
      var record = edits.localSubjects[key];
      if (!isObject(record)) {
        return;
      }
      var id = typeof record.id === "string" ? record.id.trim() : "";
      var title = typeof record.title === "string" ? record.title.trim() : "";
      if (!LOCAL_SUBJECT_RE.test(id) || !title) {
        skip("Локальный предмет «" + (title || key) + "» пропущен: неверные поля.");
        return;
      }
      var dir = "data/" + id;
      if (hasOwn(subjectByDir, dir) || hasOwn(index.subjectByDir, dir)) {
        skip("Локальный предмет «" + title + "» пропущен: папка " + dir + " уже есть.");
        return;
      }
      var edit = isObject(edits.subjectMeta[dir]) ? edits.subjectMeta[dir] : {};
      // check_data.py требует непустое описание. Пустой черновик «Новый
      // предмет» создаётся именно с description: "", поэтому без этой
      // проверки кнопка коммита собирала бы заведомо невалидный патч.
      var description = editedText(
        edit.description,
        text(record.description, "").trim()
      );
      if (!description) {
        skip(
          "Локальный предмет «" + title + "» пропущен: не заполнено описание " +
            "(check_data.py его не примет)."
        );
        return;
      }
      var target = {
        id: id,
        dir: dir,
        title: editedText(edit.title, title),
        description: description,
        local: true,
        baseTitle: "",
        baseDescription: "",
        conspects: [],
      };
      result.subjects.push(target);
      subjectByDir[dir] = target;
    });

  }

  return {
    addBaseSubjects: addBaseSubjects,
    addLocalSubjects: addLocalSubjects,
  };

});
