(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  // Перетаскивание фрагментов. Порядок задаётся мышью в двух местах: в дереве
  // навигации (активный конспект) и в списке карточек на странице конспекта.
  // Оба списка живут в DOM одновременно, поэтому обработчики висят на
  // document, а состояние перетаскивания общее: исходная карточка скрывается
  // сразу в обоих списках.
  var activeDragContext = null;
  var dragState = null;

  function dragItemFromEvent(event) {
    var target = event.target;
    return target && target.closest ? target.closest("[data-scene-file]") : null;
  }

  function dragListFromEvent(event) {
    var target = event.target;
    return target && target.closest ? target.closest("[data-scene-list]") : null;
  }

  function validDragItem(item) {
    return !!(
      item &&
      dragState &&
      item.getAttribute("data-conspect-id") === dragState.conspect.id &&
      item.getAttribute("data-subject-id") === dragState.subjectId
    );
  }

  function validDragList(list) {
    return !!(
      list &&
      dragState &&
      list.getAttribute("data-scene-list") === dragState.conspect.dir
    );
  }

  function clearDropIndicators() {
    Array.prototype.forEach.call(
      document.querySelectorAll(".drop-before, .drop-after, .drop-end"),
      function (element) {
        element.classList.remove("drop-before", "drop-after", "drop-end");
      }
    );
    if (dragState) {
      dragState.dropTarget = null;
    }
  }

  function cleanupSceneDrag() {
    Array.prototype.forEach.call(
      document.querySelectorAll(".is-dragging"),
      function (element) {
        element.classList.remove("is-dragging");
      }
    );
    document.body.classList.remove("scene-dragging");
    clearDropIndicators();
    dragState = null;
  }

  function markDropIndicator(element, place) {
    if (!dragState) {
      return;
    }
    if (
      dragState.dropTarget &&
      dragState.dropTarget.element === element &&
      dragState.dropTarget.place === place
    ) {
      return;
    }
    clearDropIndicators();
    element.classList.add(place === "before" ? "drop-before" : "drop-after");
    dragState.dropTarget = { element: element, place: place };
  }

  // Место вставки — по середине элемента под указателем; ниже последнего
  // элемента (или в пустом списке) линия уходит в конец. Перетаскиваемый
  // элемент схлопнут в ноль и исключается: иначе его нулевая высота
  // перехватывала бы дроп в начало списка и на место источника.
  function sceneDropPoint(list, clientY) {
    var items = Array.prototype.slice.call(
      list.querySelectorAll("[data-scene-file]")
    ).filter(function (element) {
      return (
        !dragState ||
        element.getAttribute("data-scene-file") !== dragState.file
      );
    });
    for (var index = 0; index < items.length; index += 1) {
      var rect = items[index].getBoundingClientRect();
      if (clientY < rect.top + rect.height / 2) {
        return { element: items[index], place: "before" };
      }
    }
    if (items.length) {
      return { element: items[items.length - 1], place: "after" };
    }
    return { element: list, place: "end" };
  }

  function moveSceneFile(conspect, file, targetFile, place) {
    var files = conspect.scenes.map(function (scene) {
      return scene.file;
    });
    var from = files.indexOf(file);
    if (from === -1) {
      return false;
    }
    var next = files.slice();
    next.splice(from, 1);
    var insertAt = next.length;
    if (place !== "end" && targetFile) {
      var targetIndex = next.indexOf(targetFile);
      if (targetIndex === -1) {
        return false;
      }
      insertAt = place === "before" ? targetIndex : targetIndex + 1;
    }
    next.splice(insertAt, 0, file);
    if (next.join("\n") === files.join("\n")) {
      return false;
    }
    // Возврат к исходному порядку из data.js не оставляет локальной правки.
    var orderLib = window.LEARNING_SCENE_ORDER;
    var base =
      orderLib && typeof orderLib.baseFiles === "function"
        ? orderLib.baseFiles(conspect.scenes)
        : null;
    A.storeSceneOrder(
      conspect,
      base && next.join("\n") === base.join("\n") ? [] : next
    );
    return true;
  }

  function commitSceneDrop(conspect, list, clientY) {
    var point = sceneDropPoint(list, clientY);
    var file = dragState.file;
    if (
      point.place !== "end" &&
      point.element.getAttribute("data-scene-file") === file
    ) {
      return false;
    }
    var targetFile =
      point.place === "end" ? null : point.element.getAttribute("data-scene-file");
    return moveSceneFile(conspect, file, targetFile, point.place);
  }

  // --- exports ---
  Object.defineProperty(A, "activeDragContext", {
    enumerable: true,
    get: function () { return activeDragContext; },
    set: function (value) { activeDragContext = value; },
  });
  Object.defineProperty(A, "dragState", {
    enumerable: true,
    get: function () { return dragState; },
    set: function (value) { dragState = value; },
  });
  A.dragItemFromEvent = dragItemFromEvent;
  A.dragListFromEvent = dragListFromEvent;
  A.validDragItem = validDragItem;
  A.validDragList = validDragList;
  A.clearDropIndicators = clearDropIndicators;
  A.cleanupSceneDrag = cleanupSceneDrag;
  A.markDropIndicator = markDropIndicator;
  A.sceneDropPoint = sceneDropPoint;
  A.moveSceneFile = moveSceneFile;
  A.commitSceneDrop = commitSceneDrop;
})(window);
