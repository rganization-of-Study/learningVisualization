(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  // Действия, которые перерисовывают DOM внутри performAction, успевают
  // отрисовать сайдбар до записи в историю: счётчик поправляем точечно,
  // не пересобирая страницу.
  function refreshHistoryCount() {
    var link = document.querySelector(".nav-history");
    if (!link) {
      return;
    }
    var count = A.readActionHistory().length;
    var badge = link.querySelector(".nav-count");
    if (!count) {
      if (badge && badge.parentNode) {
        badge.parentNode.removeChild(badge);
      }
      return;
    }
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "nav-count";
      badge.setAttribute("aria-hidden", "true");
      link.appendChild(badge);
    }
    badge.textContent = String(count);
  }

  function recordAction(meta, changes) {
    var info = meta || {};
    var ref = info.ref || null;
    var list = A.readActionHistory();
    var record = {
      id: A.newActionId(),
      ts: Date.now(),
      type: info.type || "edit",
      action: info.action || A.describeHistoryChanges(changes),
      object: info.object || A.actionRefLabel(ref),
      href: info.href || A.actionRefHref(ref),
      route: window.location.hash || "#/",
      ref: ref,
      changes: changes,
    };
    list.unshift(record);
    A.writeActionHistory(list);
    // Любое новое действие обнуляет цепочку повторной отмены (redo).
    A.clearRedoHistory();
    refreshHistoryCount();
    return record;
  }

  // Одна пользовательская операция = одна запись истории. Обёртка снимает
  // сырые значения всех ключей правок до и после действия; нормализационные
  // перезаписи при загрузке сюда не попадают, потому что не обёрнуты.
  function performAction(meta, action) {
    var before = A.snapshotActionStores();
    var result = action();
    var changes = A.diffActionStores(before, A.snapshotActionStores());
    if (changes.length) {
      recordAction(meta, changes);
    }
    return result;
  }

  function applyActionChanges(record, side) {
    (record.changes || []).forEach(function (change) {
      try {
        if (typeof change[side] === "string") {
          window.localStorage.setItem(change.key, change[side]);
        } else {
          window.localStorage.removeItem(change.key);
        }
      } catch (error) {
        /* приватный режим: после перезагрузки значение не восстановится */
      } finally {
        A.invalidateStoreKey(change.key);
      }
    });
  }

  function hashFromParts(parts) {
    if (!parts || !parts.length) {
      return "#/";
    }
    return (
      "#/" +
      parts
        .map(function (part) {
          return encodeURIComponent(part);
        })
        .join("/")
    );
  }

  function routeIsValid(hash) {
    var parts = A.parseHashString(hash);
    if (!parts.length) {
      return true;
    }
    if (parts[0] === "history") {
      return true;
    }
    if (parts[0] !== "subject") {
      return false;
    }
    var subject = A.findSubject(parts[1]);
    if (!subject) {
      // Скрытый предмет живёт по тому же адресу: вместо страницы предмета
      // показывается «Предмет скрыт локально». Так отмена и повтор возврата
      // не уводят пользователя с этой страницы.
      return !parts[2] && !!A.findRemovedSubject(parts[1]);
    }
    if (!parts[2]) {
      return true;
    }
    var conspect = A.findConspect(subject, parts[2]);
    if (!conspect) {
      return false;
    }
    if (!parts[3]) {
      return true;
    }
    return !!(
      A.findScene(conspect, parts[3]) || A.findRemovedScene(conspect, parts[3])
    );
  }

  function sceneFileForHash(hash) {
    var parts = A.parseHashString(hash);
    if (parts.length < 4 || parts[0] !== "subject") {
      return "";
    }
    var subject = A.findSubject(parts[1]);
    var conspect = subject ? A.findConspect(subject, parts[2]) : null;
    var scene = conspect ? A.findScene(conspect, parts[3]) : null;
    return scene ? scene.file : "";
  }

  // Ссылка на тот же фрагмент после отмены: id мог измениться (правка id
  // или перенумерация порядка), поэтому ищем по `scene.file`.
  function sceneHashForRecord(record) {
    var ref = record && record.ref;
    if (!ref || !ref.subjectId || !ref.conspectDir || !ref.sceneFile) {
      return "";
    }
    var subject = A.findSubject(ref.subjectId);
    var conspect = subject ? A.findConspectByDir(ref.conspectDir) : null;
    if (!subject || !conspect) {
      return "";
    }
    var scene = A.sceneByFile(conspect, ref.sceneFile);
    return scene ? A.sceneHref(subject, conspect, scene) : "";
  }

  function nearestValidHash(hash) {
    var parts = A.parseHashString(hash);
    while (parts.length) {
      parts.pop();
      var candidate = hashFromParts(parts);
      if (routeIsValid(candidate)) {
        return candidate;
      }
    }
    return "#/";
  }

  // После отмены страница могла исчезнуть: скрытый фрагмент вернулся,
  // черновик удалён, id пересчитан. Держимся за тот же объект, а если его
  // больше нет — уходим на ближайший существующий маршрут.
  function resolveHistoryRoute(currentHash, record) {
    var sceneTarget = sceneHashForRecord(record);
    var parts = A.parseHashString(currentHash);
    var ref = record && record.ref;
    if (
      sceneTarget &&
      parts[0] === "subject" &&
      parts.length > 3 &&
      ref &&
      ref.sceneFile &&
      sceneFileForHash(currentHash) !== ref.sceneFile
    ) {
      if (routeIsValid(sceneTarget)) {
        return sceneTarget;
      }
    }
    if (routeIsValid(currentHash)) {
      return currentHash;
    }
    if (sceneTarget && routeIsValid(sceneTarget)) {
      return sceneTarget;
    }
    var route = record && typeof record.route === "string" ? record.route : "";
    if (route && routeIsValid(route)) {
      return route;
    }
    return nearestValidHash(currentHash);
  }

  // Пересборка производных данных из data.js и localStorage. Вызывается
  // при загрузке и после каждой отмены/повтора: локальные предметы →
  // черновики конспектов → черновики фрагментов → порядок → скрытые
  // фрагменты → скрытые предметы, затем render().
  function rehydrate(options) {
    var settings = options || {};
    var currentHash = window.location.hash || "";
    var scrollY = window.pageYOffset || window.scrollY || 0;
    A.removedSceneCache = {};
    A.removedSubjectCache = {};
    if (A.historyBaseData) {
      A.data.subjects = JSON.parse(A.historyBaseData);
    }
    A.mergeLocalSubjects();
    // Черновики конспектов добавляются до mergeLocalScenes: фрагменты
    // черновика ищут свой конспект по `dir`.
    A.mergeLocalConspects();
    A.mergeLocalScenes();
    A.applyAllSceneOrders();
    A.applyRemovedScenes();
    // Скрытые предметы убираются последними: их конспекты уже прошли слияние
    // черновиков, порядок и скрытие фрагментов.
    A.applyRemovedSubjects();
    if (settings.record) {
      var nextHash = resolveHistoryRoute(currentHash, settings.record);
      if (nextHash !== currentHash) {
        A.setSceneHash(nextHash);
        scrollY = 0;
      }
    }
    A.render();
    window.scrollTo(0, scrollY);
  }

  function undoLastAction() {
    var list = A.readActionHistory();
    if (!list.length) {
      return false;
    }
    var record = list.shift();
    applyActionChanges(record, "before");
    A.writeActionHistory(list);
    var redo = A.readRedoHistory();
    redo.unshift(record);
    A.writeRedoHistory(redo);
    rehydrate({ record: record });
    refreshHistoryCount();
    A.showToast("Действие отменено");
    return true;
  }

  function redoLastAction() {
    var redo = A.readRedoHistory();
    if (!redo.length) {
      return false;
    }
    var record = redo.shift();
    applyActionChanges(record, "after");
    A.writeRedoHistory(redo);
    var list = A.readActionHistory();
    list.unshift(record);
    A.writeActionHistory(list);
    rehydrate({ record: record });
    refreshHistoryCount();
    A.showToast("Действие повторено");
    return true;
  }

  // --- exports ---
  A.refreshHistoryCount = refreshHistoryCount;
  A.recordAction = recordAction;
  A.performAction = performAction;
  A.applyActionChanges = applyActionChanges;
  A.hashFromParts = hashFromParts;
  A.routeIsValid = routeIsValid;
  A.sceneFileForHash = sceneFileForHash;
  A.sceneHashForRecord = sceneHashForRecord;
  A.nearestValidHash = nearestValidHash;
  A.resolveHistoryRoute = resolveHistoryRoute;
  A.rehydrate = rehydrate;
  A.undoLastAction = undoLastAction;
  A.redoLastAction = redoLastAction;
})(window);
