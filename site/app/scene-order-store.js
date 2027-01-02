(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  // Порядок фрагментов, заданный перетаскиванием, хранится отдельно от
  // данных: конспект → список `scene.file`. Ключ конспекта удаляется, когда
  // порядок сброшен, а общий ключ — когда списков не осталось (как в
  // writeTagStore и writeLocalScenesStore).
  function readSceneOrders() {
    var store = A.readStore(A.SCENE_ORDER_KEY);
    return store && typeof store === "object" && !Array.isArray(store) ? store : {};
  }

  function writeSceneOrderStore(store) {
    var cleaned = {};
    Object.keys(store).forEach(function (dir) {
      var list = store[dir];
      if (!Array.isArray(list)) {
        return;
      }
      var files = list.filter(function (file) {
        return typeof file === "string" && file;
      });
      if (files.length) {
        cleaned[dir] = files;
      }
    });
    if (Object.keys(cleaned).length) {
      A.writeStore(A.SCENE_ORDER_KEY, cleaned);
      return;
    }
    A.removeStoreKey(A.SCENE_ORDER_KEY);
  }

  function savedSceneOrder(conspect) {
    var list = readSceneOrders()[conspect.dir];
    if (!Array.isArray(list)) {
      return null;
    }
    var files = list.filter(function (file) {
      return typeof file === "string" && file;
    });
    return files.length ? files : null;
  }

  function hasSceneOrder(conspect) {
    return savedSceneOrder(conspect) !== null;
  }

  // Локальная перестановка определяется по фактическому порядку, а не по
  // записи в localStorage: запись может потеряться (очистка хранилища,
  // другая вкладка), а порядок на странице останется изменённым. Исходный
  // порядок задаёт `_baseOrder`, см. site/scene-order.js.
  function sceneOrderChanged(conspect) {
    var orderLib = window.LEARNING_SCENE_ORDER;
    if (orderLib && typeof orderLib.orderChanged === "function") {
      return orderLib.orderChanged(conspect.scenes || []);
    }
    return hasSceneOrder(conspect);
  }

  function storeSceneOrder(conspect, files) {
    var store = readSceneOrders();
    if (Array.isArray(files) && files.length) {
      store[conspect.dir] = files.slice();
    } else {
      delete store[conspect.dir];
    }
    writeSceneOrderStore(store);
  }

  function appendSceneOrderFile(conspect, file) {
    var order = savedSceneOrder(conspect);
    if (!order || order.indexOf(file) !== -1) {
      return;
    }
    order.push(file);
    storeSceneOrder(conspect, order);
  }

  function removeSceneOrderFile(conspect, file) {
    var order = savedSceneOrder(conspect);
    if (!order) {
      return;
    }
    storeSceneOrder(
      conspect,
      order.filter(function (item) {
        return item !== file;
      })
    );
  }

  // --- exports ---
  A.readSceneOrders = readSceneOrders;
  A.writeSceneOrderStore = writeSceneOrderStore;
  A.savedSceneOrder = savedSceneOrder;
  A.hasSceneOrder = hasSceneOrder;
  A.sceneOrderChanged = sceneOrderChanged;
  A.storeSceneOrder = storeSceneOrder;
  A.appendSceneOrderFile = appendSceneOrderFile;
  A.removeSceneOrderFile = removeSceneOrderFile;
})(window);
