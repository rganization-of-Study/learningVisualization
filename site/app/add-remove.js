(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function attachAddScene(subject, conspect) {
    var button = document.getElementById("add-scene");
    if (!button) {
      return;
    }
    button.addEventListener("click", function () {
      var scene = A.createLocalDraft(conspect);
      var meta = {
        type: "draft",
        action: "Добавлен черновик фрагмента",
        ref: A.makeActionRef(subject, conspect, null),
      };
      A.performAction(meta, function () {
        conspect.scenes.push(scene);
        A.storeLocalDraft(conspect, scene);
        // Новый черновик встаёт в конец и получает следующий префикс.
        A.appendSceneOrderFile(conspect, scene.file);
        A.applySceneOrder(conspect);
        meta.ref = A.sceneRef(subject, conspect, scene);
        A.setSceneHash(A.sceneHref(subject, conspect, scene));
        A.render();
        window.scrollTo(0, 0);
      });
    });
  }

  function attachAddConspect(subject) {
    var button = document.getElementById("add-conspect");
    if (!button) {
      return;
    }
    button.addEventListener("click", function () {
      var conspect = A.createLocalConspect(subject);
      A.performAction(
        {
          type: "conspect-create",
          action: "Добавлен черновик конспекта",
          object: A.effectiveConspectTitle(conspect),
          href: A.conspectHref(subject, conspect),
          ref: A.conspectRef(subject, conspect),
        },
        function () {
          subject.conspectuses.push(conspect);
          A.storeLocalConspect(subject, conspect);
          A.setSceneHash(A.conspectHref(subject, conspect));
          A.render();
          window.scrollTo(0, 0);
        }
      );
    });
  }

  function attachDeleteConspect(subject, conspect) {
    var button = document.getElementById("delete-conspect");
    if (!button) {
      return;
    }
    button.addEventListener("click", function () {
      var confirmed = window.confirm(
        "Удалить черновик конспекта «" +
          A.effectiveConspectTitle(conspect) +
          "»? Он хранится только в этом браузере и будет потерян вместе с черновиками фрагментов."
      );
      if (!confirmed) {
        return;
      }
      A.performAction(
        {
          type: "conspect-delete",
          action: "Удалён черновик конспекта",
          object: A.actionRefLabel(A.conspectRef(subject, conspect)),
          href: A.subjectHref(subject),
          ref: A.conspectRef(subject, conspect),
        },
        function () {
          A.deleteLocalConspect(subject, conspect);
        }
      );
    });
  }

  function attachRestoreRemovedScenes(subject, conspect) {
    var buttons = document.querySelectorAll("[data-restore-scene]");
    Array.prototype.forEach.call(buttons, function (button) {
      button.addEventListener("click", function () {
        var file = button.getAttribute("data-restore-scene");
        if (file) {
          var ref = A.makeActionRef(subject, conspect, null);
          ref.sceneFile = file;
          A.performAction(
            {
              type: "scene-visibility",
              action: "Фрагмент возвращён",
              ref: ref,
            },
            function () {
              A.restoreRemovedScene(conspect, file);
            }
          );
        }
      });
    });
  }

  function attachLocalDraftActions(subject, conspect, scene) {
    var button = document.getElementById("delete-draft");
    if (!button) {
      return;
    }
    button.addEventListener("click", function () {
      var confirmed = window.confirm(
        "Удалить черновик «" +
          A.sceneTitle(scene) +
          "»? Он хранится только в этом браузере и будет потерян."
      );
      if (!confirmed) {
        return;
      }
      A.performAction(
        {
          type: "draft",
          action: "Удалён черновик фрагмента",
          object: A.actionRefLabel(A.sceneRef(subject, conspect, scene)),
          href: A.conspectHref(subject, conspect),
          ref: A.sceneRef(subject, conspect, scene),
        },
        function () {
          A.deleteLocalDraft(subject, conspect, scene);
        }
      );
    });
  }

  function attachDeleteScene(subject, conspect, scene) {
    var button = document.getElementById("delete-scene");
    if (!button) {
      return;
    }
    button.addEventListener("click", function () {
      var confirmed = window.confirm(
        "Удалить фрагмент «" +
          A.sceneTitle(scene) +
          "»? Он будет скрыт только в этом браузере, файл в репозитории останется. " +
          "Вернуть можно на странице конспекта."
      );
      if (!confirmed) {
        return;
      }
      A.performAction(
        {
          type: "scene-visibility",
          action: "Фрагмент скрыт",
          object: A.actionRefLabel(A.sceneRef(subject, conspect, scene)),
          href: A.conspectHref(subject, conspect),
          ref: A.sceneRef(subject, conspect, scene),
        },
        function () {
          A.hideScene(subject, conspect, scene);
        }
      );
    });
  }

  function attachAddSubject() {
    var button = document.getElementById("add-subject");
    if (!button) {
      return;
    }
    button.addEventListener("click", function () {
      var subject = A.createLocalSubject("Новый предмет", "");
      A.performAction(
        {
          type: "subject-create",
          action: "Добавлен предмет «Новый предмет»",
          object: "Новый предмет",
          href: A.subjectHref(subject),
          ref: A.subjectRef(subject),
        },
        function () {
          A.data.subjects.push(subject);
          A.storeLocalSubject(subject);
          A.setSceneHash(A.subjectHref(subject));
          A.render();
          window.scrollTo(0, 0);
        }
      );
    });
  }

  function attachRestoreRemovedSubjects() {
    var buttons = document.querySelectorAll("[data-restore-subject]");
    Array.prototype.forEach.call(buttons, function (button) {
      button.addEventListener("click", function () {
        var dir = button.getAttribute("data-restore-subject");
        if (!dir) {
          return;
        }
        var subject = A.removedSubjectCache[dir];
        A.performAction(
          {
            type: "subject-visibility",
            action: "Предмет возвращён",
            object: subject ? A.effectiveSubjectTitle(subject) : "",
            href: subject ? A.subjectHref(subject) : "#/",
            ref: subject ? A.subjectRef(subject) : null,
          },
          function () {
            A.restoreRemovedSubject(dir);
          }
        );
      });
    });
  }

  function attachDeleteSubject(subject) {
    var button = document.getElementById("delete-subject");
    if (!button) {
      return;
    }
    button.addEventListener("click", function () {
      var message;
      if (subject.local) {
        message =
          "Удалить предмет «" +
          subject.title +
          "»? Он создан только в этом браузере и будет удалён из него. Файлы в репозитории не изменяются.";
      } else {
        message =
          "Скрыть предмет «" +
          subject.title +
          "» в этом браузере? Файлы в репозитории не изменяются; конспекты, фрагменты и локальные правки сохранятся. Вернуть предмет можно на главной.";
      }
      if (!window.confirm(message)) {
        return;
      }
      if (subject.local) {
        A.performAction(
          {
            type: "subject-delete",
            action: "Удалён локальный предмет",
            object: A.effectiveSubjectTitle(subject),
            href: "#/",
            ref: A.subjectRef(subject),
          },
          function () {
            A.deleteLocalSubject(subject);
          }
        );
      } else {
        A.performAction(
          {
            type: "subject-visibility",
            action: "Предмет скрыт",
            object: A.effectiveSubjectTitle(subject),
            href: "#/",
            ref: A.subjectRef(subject),
          },
          function () {
            A.hideSubject(subject);
          }
        );
      }
    });
  }

  // --- exports ---
  A.attachAddScene = attachAddScene;
  A.attachAddConspect = attachAddConspect;
  A.attachDeleteConspect = attachDeleteConspect;
  A.attachRestoreRemovedScenes = attachRestoreRemovedScenes;
  A.attachLocalDraftActions = attachLocalDraftActions;
  A.attachDeleteScene = attachDeleteScene;
  A.attachAddSubject = attachAddSubject;
  A.attachRestoreRemovedSubjects = attachRestoreRemovedSubjects;
  A.attachDeleteSubject = attachDeleteSubject;
})(window);
