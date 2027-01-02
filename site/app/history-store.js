(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  /* ---------- История локальных действий и отмена ---------- */

  // Снимок «до/после» берётся по сырым строкам localStorage: так отмена
  // возвращает ровно то состояние, включая удалённые ключи и пустые объекты,
  // а сравнение отсекает записи, где значение не изменилось.
  function readRawStore(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  // Ключи правок собираются динамически: новое действие другого модуля
  // с префиксом storagePrefix попадёт в снимок без правки списка.
  function currentActionKeys() {
    var keys = A.HISTORY_DATA_KEYS.slice();
    try {
      for (var index = 0; index < window.localStorage.length; index += 1) {
        var key = window.localStorage.key(index);
        if (
          A.HISTORY_PREFIX &&
          key &&
          key.indexOf(A.HISTORY_PREFIX) === 0 &&
          A.HISTORY_IGNORED_KEYS.indexOf(key) === -1 &&
          keys.indexOf(key) === -1
        ) {
          keys.push(key);
        }
      }
    } catch (error) {
      /* приватный режим: снимок соберётся из известных ключей */
    }
    return keys;
  }

  function snapshotActionStores() {
    var snapshot = {};
    currentActionKeys().forEach(function (key) {
      snapshot[key] = readRawStore(key);
    });
    return snapshot;
  }

  function diffActionStores(before, after) {
    var keys = Object.keys(after);
    Object.keys(before).forEach(function (key) {
      if (keys.indexOf(key) === -1) {
        keys.push(key);
      }
    });
    var changes = [];
    keys.forEach(function (key) {
      var previous = Object.prototype.hasOwnProperty.call(before, key)
        ? before[key]
        : null;
      var next = Object.prototype.hasOwnProperty.call(after, key)
        ? after[key]
        : null;
      if (previous !== next) {
        changes.push({ key: key, before: previous, after: next });
      }
    });
    return changes;
  }

  function historyChangeLabel(key) {
    var label = A.HISTORY_KEY_LABELS[key];
    return label ? label.action : "локальные данные";
  }

  // Резервная подпись для записи без явного `meta.action`: по ключам правок.
  // Незнакомый ключ получает нейтральное «локальные данные», а не пустоту.
  function describeHistoryChanges(changes) {
    var labels = [];
    changes.forEach(function (change) {
      var label = historyChangeLabel(change.key);
      if (labels.indexOf(label) === -1) {
        labels.push(label);
      }
    });
    return labels.length ? "Изменены: " + labels.join(", ") : "Локальная правка";
  }

  function normalizeActionRef(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return null;
    }
    return {
      subjectId: typeof raw.subjectId === "string" ? raw.subjectId : "",
      conspectDir: typeof raw.conspectDir === "string" ? raw.conspectDir : "",
      sceneFile: typeof raw.sceneFile === "string" ? raw.sceneFile : "",
    };
  }

  function makeActionRef(subject, conspect, scene) {
    return {
      subjectId: subject ? subject.id : "",
      conspectDir: conspect ? conspect.dir : "",
      sceneFile: scene ? scene.file : "",
    };
  }

  function conspectRef(subject, conspect) {
    return makeActionRef(subject, conspect, null);
  }

  function subjectRef(subject) {
    return makeActionRef(subject, null, null);
  }

  function sceneRef(subject, conspect, scene) {
    return makeActionRef(subject, conspect, scene);
  }

  function sceneByFile(conspect, file) {
    if (!conspect || !file) {
      return null;
    }
    var scene = A.findSceneByFile(conspect, file);
    if (scene) {
      return scene;
    }
    var cache = A.removedSceneCache[conspect.dir] || {};
    return cache[file] || null;
  }

  function actionRefSubject(ref) {
    return ref && ref.subjectId ? A.findSubject(ref.subjectId) : null;
  }

  function actionRefConspect(ref) {
    return ref && ref.conspectDir ? A.findConspectByDir(ref.conspectDir) : null;
  }

  function actionRefLabel(ref) {
    var subject = actionRefSubject(ref);
    if (!subject) {
      return "";
    }
    if (!ref.conspectDir) {
      return subject.title;
    }
    var conspect = actionRefConspect(ref);
    if (!conspect) {
      return subject.title;
    }
    var label = subject.title + " / " + A.effectiveConspectTitle(conspect);
    if (!ref.sceneFile) {
      return label;
    }
    var scene = sceneByFile(conspect, ref.sceneFile);
    return scene ? label + " / «" + A.sceneTitle(scene) + "»" : label;
  }

  function actionRefHref(ref) {
    var subject = actionRefSubject(ref);
    if (!subject) {
      return "#/";
    }
    if (!ref.conspectDir) {
      return A.subjectHref(subject);
    }
    var conspect = actionRefConspect(ref);
    if (!conspect) {
      return A.subjectHref(subject);
    }
    var scene = ref.sceneFile ? sceneByFile(conspect, ref.sceneFile) : null;
    return scene
      ? A.sceneHref(subject, conspect, scene)
      : A.conspectHref(subject, conspect);
  }

  function formatActionTime(ts) {
    var date = new Date(ts);
    if (isNaN(date.getTime())) {
      return "";
    }
    try {
      return date.toLocaleString("ru-RU", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch (error) {
      return date.toLocaleString();
    }
  }

  function actionTimeIso(ts) {
    var date = new Date(ts);
    return isNaN(date.getTime()) ? "" : date.toISOString();
  }

  function newActionId() {
    A.actionSeq += 1;
    return (
      Date.now().toString(36) +
      "-" +
      A.actionSeq.toString(36) +
      "-" +
      Math.random().toString(36).slice(2, 6)
    );
  }

  function normalizeActionRecord(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return null;
    }
    if (!Array.isArray(raw.changes)) {
      return null;
    }
    var changes = [];
    raw.changes.forEach(function (change) {
      if (!change || typeof change.key !== "string" || !change.key) {
        return;
      }
      changes.push({
        key: A.currentStorageKey(change.key),
        before: typeof change.before === "string" ? change.before : null,
        after: typeof change.after === "string" ? change.after : null,
      });
    });
    if (!changes.length) {
      return null;
    }
    var ts = typeof raw.ts === "number" && isFinite(raw.ts) ? raw.ts : Date.now();
    return {
      id: typeof raw.id === "string" && raw.id ? raw.id : "action-" + ts,
      ts: ts,
      type: typeof raw.type === "string" && raw.type ? raw.type : "edit",
      action:
        typeof raw.action === "string" && raw.action
          ? raw.action
          : describeHistoryChanges(changes),
      object: typeof raw.object === "string" ? raw.object : "",
      href: typeof raw.href === "string" ? raw.href : "",
      route: typeof raw.route === "string" ? raw.route : "",
      ref: normalizeActionRef(raw.ref),
      changes: changes,
    };
  }

  // --- exports ---
  A.readRawStore = readRawStore;
  A.currentActionKeys = currentActionKeys;
  A.snapshotActionStores = snapshotActionStores;
  A.diffActionStores = diffActionStores;
  A.historyChangeLabel = historyChangeLabel;
  A.describeHistoryChanges = describeHistoryChanges;
  A.normalizeActionRef = normalizeActionRef;
  A.makeActionRef = makeActionRef;
  A.conspectRef = conspectRef;
  A.subjectRef = subjectRef;
  A.sceneRef = sceneRef;
  A.sceneByFile = sceneByFile;
  A.actionRefSubject = actionRefSubject;
  A.actionRefConspect = actionRefConspect;
  A.actionRefLabel = actionRefLabel;
  A.actionRefHref = actionRefHref;
  A.formatActionTime = formatActionTime;
  A.actionTimeIso = actionTimeIso;
  A.newActionId = newActionId;
  A.normalizeActionRecord = normalizeActionRecord;
})(window);
