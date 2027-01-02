(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function padScenePrefix(index) {
    var value = String(index);
    while (value.length < 2) {
      value = "0" + value;
    }
    return value + "_";
  }

  // Исходный порядок из `data.js` запоминается один раз на фрагмент: он нужен,
  // чтобы сброс порядка вернул данные на место, а не оставил текущую
  // перестановку. Черновики, добавленные позже, получают место в конце.
  function captureBaseOrder(conspect) {
    var scenes = conspect.scenes || [];
    var max = -1;
    scenes.forEach(function (scene) {
      if (typeof scene._baseOrder === "number" && scene._baseOrder > max) {
        max = scene._baseOrder;
      }
    });
    scenes.forEach(function (scene) {
      if (typeof scene._baseOrder !== "number") {
        max += 1;
        scene._baseOrder = max;
      }
    });
  }

  function applySceneOrder(conspect) {
    if (!conspect || !Array.isArray(conspect.scenes)) {
      return;
    }
    captureBaseOrder(conspect);
    var order = A.savedSceneOrder(conspect);
    if (order) {
      var positions = {};
      order.forEach(function (file, index) {
        if (!Object.prototype.hasOwnProperty.call(positions, file)) {
          positions[file] = index;
        }
      });
      conspect.scenes.sort(function (left, right) {
        var leftIndex = Object.prototype.hasOwnProperty.call(positions, left.file)
          ? positions[left.file]
          : Infinity;
        var rightIndex = Object.prototype.hasOwnProperty.call(positions, right.file)
          ? positions[right.file]
          : Infinity;
        if (leftIndex !== rightIndex) {
          return leftIndex - rightIndex;
        }
        return left._baseOrder - right._baseOrder;
      });
      conspect.scenes.forEach(function (scene, index) {
        scene._orderPrefix = padScenePrefix(index);
      });
      return;
    }
    conspect.scenes.sort(function (left, right) {
      return left._baseOrder - right._baseOrder;
    });
    conspect.scenes.forEach(function (scene) {
      delete scene._orderPrefix;
    });
  }

  function applyAllSceneOrders() {
    A.data.subjects.forEach(function (subject) {
      (subject.conspectuses || []).forEach(applySceneOrder);
    });
  }

  // --- exports ---
  A.padScenePrefix = padScenePrefix;
  A.captureBaseOrder = captureBaseOrder;
  A.applySceneOrder = applySceneOrder;
  A.applyAllSceneOrders = applyAllSceneOrders;
})(window);
