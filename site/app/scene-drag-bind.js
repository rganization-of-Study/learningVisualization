(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function attachSceneDragging() {
    document.addEventListener("dragstart", function (event) {
      if (!A.activeDragContext || !A.activeDragContext.conspect) {
        return;
      }
      var item = A.dragItemFromEvent(event);
      if (!item || !item.closest("[data-scene-list]")) {
        return;
      }
      var file = item.getAttribute("data-scene-file");
      if (
        !file ||
        item.getAttribute("data-conspect-id") !== A.activeDragContext.conspect.id ||
        item.getAttribute("data-subject-id") !== A.activeDragContext.subject.id
      ) {
        return;
      }
      A.dragState = {
        file: file,
        subjectId: A.activeDragContext.subject.id,
        conspect: A.activeDragContext.conspect,
        dropTarget: null,
      };
      if (event.dataTransfer) {
        try {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", file);
        } catch (error) {
          /* некоторые браузеры запрещают менять dataTransfer */
        }
      }
      Array.prototype.forEach.call(
        document.querySelectorAll("[data-scene-file]"),
        function (element) {
          if (element.getAttribute("data-scene-file") === file) {
            element.classList.add("is-dragging");
          }
        }
      );
      document.body.classList.add("scene-dragging");
    });

    document.addEventListener("dragover", function (event) {
      if (!A.dragState) {
        return;
      }
      var item = A.dragItemFromEvent(event);
      if (item && !A.validDragItem(item)) {
        A.clearDropIndicators();
        return;
      }
      var list = item ? item.closest("[data-scene-list]") : A.dragListFromEvent(event);
      if (!A.validDragList(list)) {
        A.clearDropIndicators();
        return;
      }
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = "move";
      }
      var point = A.sceneDropPoint(list, event.clientY);
      if (point.place === "end") {
        if (
          A.dragState.dropTarget &&
          A.dragState.dropTarget.element === list &&
          A.dragState.dropTarget.place === "end"
        ) {
          return;
        }
        A.clearDropIndicators();
        list.classList.add("drop-end");
        A.dragState.dropTarget = { element: list, place: "end" };
        return;
      }
      if (point.element.getAttribute("data-scene-file") === A.dragState.file) {
        // Над самим перетаскиваемым элементом линия не нужна.
        A.clearDropIndicators();
        return;
      }
      A.markDropIndicator(point.element, point.place);
    });

    document.addEventListener("drop", function (event) {
      if (!A.dragState) {
        return;
      }
      var item = A.dragItemFromEvent(event);
      var list = item ? item.closest("[data-scene-list]") : A.dragListFromEvent(event);
      if (!A.validDragList(list) || (item && !A.validDragItem(item))) {
        A.cleanupSceneDrag();
        return;
      }
      event.preventDefault();
      var context = A.activeDragContext;
      var conspect = A.dragState.conspect;
      if (!context || !context.subject || context.conspect !== conspect) {
        A.cleanupSceneDrag();
        return;
      }
      var parts = A.parseHash();
      var openScene = parts.length > 3 ? A.findScene(conspect, parts[3]) : null;
      var scrollY = window.pageYOffset || window.scrollY || 0;
      A.performAction(
        {
          type: "order",
          action: "Изменён порядок фрагментов",
          ref: A.makeActionRef(context.subject, conspect, openScene),
        },
        function () {
          var changed = A.commitSceneDrop(conspect, list, event.clientY);
          A.cleanupSceneDrag();
          if (!changed) {
            return;
          }
          A.applySceneOrder(conspect);
          if (openScene) {
            // Открытый фрагмент мог сменить префикс — hash ведёт на него же.
            A.setSceneHash(A.sceneHref(context.subject, conspect, openScene));
          }
          A.render();
          window.scrollTo(0, scrollY);
        }
      );
    });

    document.addEventListener("dragend", A.cleanupSceneDrag);
    document.addEventListener("dragleave", function (event) {
      if (!A.dragState) {
        return;
      }
      var over =
        typeof event.clientX === "number" && typeof event.clientY === "number"
          ? document.elementFromPoint(event.clientX, event.clientY)
          : null;
      var list = over && over.closest ? over.closest("[data-scene-list]") : null;
      if (!A.validDragList(list)) {
        A.clearDropIndicators();
      }
    });
  }

  function attachSceneOrderReset(subject, conspect) {
    // Два входа к одному действию: компактная кнопка рядом с меткой
    // «изменён» и прежняя ссылка в подсказке под списком.
    ["scene-order-reset", "scene-order-reset-badge"].forEach(function (id) {
      var button = document.getElementById(id);
      if (!button) {
        return;
      }
      button.addEventListener("click", function () {
        var scrollY = window.pageYOffset || window.scrollY || 0;
        var parts = A.parseHash();
        var openScene = parts.length > 3 ? A.findScene(conspect, parts[3]) : null;
        A.performAction(
          {
            type: "order",
            action: "Возвращён исходный порядок фрагментов",
            ref: A.makeActionRef(subject, conspect, openScene),
          },
          function () {
            A.storeSceneOrder(conspect, []);
            A.applySceneOrder(conspect);
            if (openScene) {
              A.setSceneHash(A.sceneHref(subject, conspect, openScene));
            }
            A.render();
            window.scrollTo(0, scrollY);
          }
        );
      });
    });
  }

  // --- exports ---
  A.attachSceneDragging = attachSceneDragging;
  A.attachSceneOrderReset = attachSceneOrderReset;
})(window);
