/*
 * «Не войдут в патч»: локальные решения браузера, которые не являются
 * правкой файлов репозитория. Это не ошибки.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(require("./text.js"));
  } else {
    var parts = root.LEARNING_PATCH_PARTS || (root.LEARNING_PATCH_PARTS = {});
    parts.planExcluded = factory(parts.text);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (text) {
  "use strict";

  var isObject = text.isObject;

  // «Не войдут в патч»: локальные решения, которые не являются правкой
  // файлов репозитория. Это не ошибки.
  function collectExcluded(result, raw) {
    var excluded = isObject(raw) ? raw : {};

    var removedScenes = isObject(excluded.removedScenes) ? excluded.removedScenes : {};
    var removedSceneCount = 0;
    Object.keys(removedScenes).forEach(function (dir) {
      if (Array.isArray(removedScenes[dir])) {
        removedSceneCount += removedScenes[dir].length;
      }
    });
    if (removedSceneCount) {
      result.excluded.push({
        kind: "removed-scenes",
        title: "Скрытые фрагменты",
        detail:
          "Скрыто " + removedSceneCount + " фрагмент(ов). Скрытие живёт только " +
          "в браузере: файлы в репозитории остаются на месте.",
      });
    }

    var removedSubjects = isObject(excluded.removedSubjects)
      ? excluded.removedSubjects
      : {};
    var removedSubjectCount = Object.keys(removedSubjects).filter(function (dir) {
      return !!removedSubjects[dir];
    }).length;
    if (removedSubjectCount) {
      result.excluded.push({
        kind: "removed-subjects",
        title: "Скрытые предметы",
        detail:
          "Скрыто " + removedSubjectCount + " предмет(ов). Это локальное " +
          "скрытие, файлы репозитория не удаляются.",
      });
    }

    if (excluded.presentation) {
      result.excluded.push({
        kind: "presentation",
        title: "Оформление",
        detail:
          "Тема, ширина панелей, ширина страницы и стиль подсветки кода " +
          "остаются настройками браузера и в патч не входят.",
      });
    }
  }

  return {
    collectExcluded: collectExcluded,
  };

});
