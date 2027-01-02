(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function attachSceneMetaEditing(subject, conspect, scene) {
    ["title", "summary"].forEach(function (kind) {
      A.attachInlineTextEditing({
        id: "scene-" + kind,
        save: function (value) {
          var patch = {};
          patch[kind] = value;
          A.performAction(
            {
              type: "scene-meta",
              action:
                kind === "title"
                  ? "Изменён заголовок фрагмента"
                  : "Изменено описание фрагмента",
              ref: A.sceneRef(subject, conspect, scene),
            },
            function () {
              A.storeSceneMeta(scene, patch);
            }
          );
        },
      });
    });

    var reset = document.getElementById("scene-meta-reset");
    if (reset) {
      reset.addEventListener("click", function () {
        A.performAction(
          {
            type: "scene-meta",
            action: "Возвращены исходные заголовок, описание и id фрагмента",
            ref: A.sceneRef(subject, conspect, scene),
          },
          function () {
            var edits = A.readStore(A.SCENE_META_KEY);
            delete edits[scene.file];
            A.writeStore(A.SCENE_META_KEY, edits);
          }
        );
        A.setSceneHash(A.sceneHref(subject, conspect, scene));
        A.render();
      });
    }
  }

  function attachSceneIdEditing(subject, conspect, scene) {
    var input = document.getElementById("scene-id");
    if (!input) {
      return;
    }
    var status = document.getElementById("scene-id-status");
    var prefix = A.effectiveScenePrefix(scene);
    var committing = false;

    function setStatus(message) {
      if (status) {
        status.textContent = message || "";
      }
    }

    function commit() {
      if (committing) {
        return;
      }
      committing = true;
      var slug = input.value.trim().toLowerCase();
      if (prefix && slug.indexOf(prefix) === 0) {
        slug = slug.slice(prefix.length);
      }
      if (!slug) {
        input.classList.add("is-invalid");
        setStatus("id не может быть пустым");
        committing = false;
        return;
      }
      if (!A.SCENE_ID_RE.test(slug)) {
        input.classList.add("is-invalid");
        setStatus("Только строчные латинские буквы, цифры и _");
        committing = false;
        return;
      }
      input.classList.remove("is-invalid");
      setStatus("");
      if (slug === A.effectiveSceneSlug(scene)) {
        input.value = slug;
        committing = false;
        return;
      }
      var previousSlug = A.effectiveSceneSlug(scene);
      A.performAction(
        {
          type: "scene-meta",
          action: "Изменён id фрагмента: «" + previousSlug + "» → «" + slug + "»",
          ref: A.sceneRef(subject, conspect, scene),
        },
        function () {
          A.storeSceneMeta(scene, { id: slug });
        }
      );
      A.setSceneHash(A.sceneHref(subject, conspect, scene));
      committing = false;
      A.render();
    }

    input.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        commit();
      } else if (event.key === "Escape") {
        event.preventDefault();
        input.value = A.effectiveSceneSlug(scene);
        input.classList.remove("is-invalid");
        setStatus("");
      }
    });
    input.addEventListener("blur", commit);
  }

  function attachCopyPath(conspect, scene) {
    var button = document.getElementById("copy-path");
    if (!button) {
      return;
    }
    button.addEventListener("click", function () {
      var path = A.scenePath(conspect, scene);
      var label = "Скопировать путь к файлу";

      function done() {
        button.classList.add("is-copied");
        button.setAttribute("aria-label", "Путь скопирован");
        button.title = "Путь скопирован";
        window.setTimeout(function () {
          button.classList.remove("is-copied");
          button.setAttribute("aria-label", label);
          button.title = label;
        }, 1500);
      }

      A.copyTextToClipboard(path, done, function () {
        window.prompt("Скопируйте путь к файлу:", path);
      });
    });
  }

  // --- exports ---
  A.attachSceneMetaEditing = attachSceneMetaEditing;
  A.attachSceneIdEditing = attachSceneIdEditing;
  A.attachCopyPath = attachCopyPath;
})(window);
