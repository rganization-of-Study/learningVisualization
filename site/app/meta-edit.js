(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function attachConspectMetaEditing(subject, conspect) {
    A.attachInlineTextEditing({
      id: "conspect-title",
      save: function (value) {
        A.performAction(
          {
            type: "conspect-meta",
            action: "Изменён заголовок конспекта",
            ref: A.conspectRef(subject, conspect),
          },
          function () {
            A.storeConspectMeta(conspect, { title: value });
          }
        );
      },
      onEmpty: function () {
        A.performAction(
          {
            type: "conspect-meta",
            action: "Возвращён исходный заголовок конспекта",
            ref: A.conspectRef(subject, conspect),
          },
          function () {
            A.storeConspectMeta(conspect, { title: "" });
          }
        );
      },
    });
    A.attachInlineTextEditing({
      id: "conspect-description",
      save: function (value) {
        A.performAction(
          {
            type: "conspect-meta",
            action: "Изменено описание конспекта",
            ref: A.conspectRef(subject, conspect),
          },
          function () {
            A.storeConspectMeta(conspect, { description: value });
          }
        );
      },
      onEmpty: function () {
        A.performAction(
          {
            type: "conspect-meta",
            action: "Возвращено исходное описание конспекта",
            ref: A.conspectRef(subject, conspect),
          },
          function () {
            A.storeConspectMeta(conspect, { description: "" });
          }
        );
      },
    });

    var reset = document.getElementById("conspect-meta-reset");
    if (reset) {
      reset.addEventListener("click", function () {
        A.performAction(
          {
            type: "conspect-meta",
            action: "Возвращены исходные заголовок и описание конспекта",
            ref: A.conspectRef(subject, conspect),
          },
          function () {
            var edits = A.readStore(A.CONSPECT_META_KEY);
            delete edits[conspect.dir];
            A.writeStore(A.CONSPECT_META_KEY, edits);
          }
        );
        A.render();
      });
    }
  }

  function attachSubjectMetaEditing(subject) {
    A.attachInlineTextEditing({
      id: "subject-title",
      save: function (value) {
        A.performAction(
          {
            type: "subject-meta",
            action: "Изменён заголовок предмета",
            ref: A.subjectRef(subject),
          },
          function () {
            A.storeSubjectMeta(subject, { title: value });
          }
        );
      },
      onEmpty: function () {
        A.performAction(
          {
            type: "subject-meta",
            action: "Возвращён исходный заголовок предмета",
            ref: A.subjectRef(subject),
          },
          function () {
            A.storeSubjectMeta(subject, { title: "" });
          }
        );
      },
    });
    A.attachInlineTextEditing({
      id: "subject-description",
      save: function (value) {
        A.performAction(
          {
            type: "subject-meta",
            action: "Изменено описание предмета",
            ref: A.subjectRef(subject),
          },
          function () {
            A.storeSubjectMeta(subject, { description: value });
          }
        );
      },
      onEmpty: function () {
        A.performAction(
          {
            type: "subject-meta",
            action: "Возвращено исходное описание предмета",
            ref: A.subjectRef(subject),
          },
          function () {
            A.storeSubjectMeta(subject, { description: "" });
          }
        );
      },
    });

    var reset = document.getElementById("subject-meta-reset");
    if (reset) {
      reset.addEventListener("click", function () {
        A.performAction(
          {
            type: "subject-meta",
            action: "Возвращены исходные заголовок и описание предмета",
            ref: A.subjectRef(subject),
          },
          function () {
            var edits = A.readStore(A.SUBJECT_META_KEY);
            delete edits[subject.dir];
            A.writeStore(A.SUBJECT_META_KEY, edits);
          }
        );
        A.render();
      });
    }
  }

  // --- exports ---
  A.attachConspectMetaEditing = attachConspectMetaEditing;
  A.attachSubjectMetaEditing = attachSubjectMetaEditing;
})(window);
