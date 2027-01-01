/*
 * Порядок фрагментов конспекта: сравнение текущего порядка с исходным.
 *
 * Перестановка хранится в localStorage (`learningVisualization.sceneOrder`),
 * но метка «изменён» не должна зависеть от наличия этой записи: запись может
 * потеряться (очистка хранилища, в том числе из другой вкладки), а порядок
 * на странице останется изменённым. Исходный порядок восстанавливается по
 * `_baseOrder`, который `applySceneOrder()` фиксирует при загрузке данных.
 *
 * Модуль подключается отдельным <script> до app.js и отдаёт
 * window.LEARNING_SCENE_ORDER. Чистые функции можно require() в Node.
 */
(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory();
  } else {
    root.LEARNING_SCENE_ORDER = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function sceneFiles(scenes) {
    var list = Array.isArray(scenes) ? scenes : [];
    var files = [];
    for (var index = 0; index < list.length; index += 1) {
      var scene = list[index];
      files.push(scene && typeof scene.file === "string" ? scene.file : "");
    }
    return files;
  }

  // Исходный порядок из `data.js`. null означает, что порядок неизвестен
  // (у сцен нет `_baseOrder`): тогда локальную правку не показываем, чтобы
  // не выдать текущий порядок за исходный.
  function baseFiles(scenes) {
    var list = Array.isArray(scenes) ? scenes : [];
    var sorted = [];
    for (var index = 0; index < list.length; index += 1) {
      var scene = list[index];
      if (
        !scene ||
        typeof scene._baseOrder !== "number" ||
        isNaN(scene._baseOrder)
      ) {
        return null;
      }
      sorted.push(scene);
    }
    sorted.sort(function (left, right) {
      return left._baseOrder - right._baseOrder;
    });
    return sceneFiles(sorted);
  }

  // true, только если текущий порядок реально отличается от исходного.
  function orderChanged(scenes) {
    var base = baseFiles(scenes);
    return base !== null && sceneFiles(scenes).join("\n") !== base.join("\n");
  }

  return {
    baseFiles: baseFiles,
    orderChanged: orderChanged,
  };
});
