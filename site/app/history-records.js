(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function readActionList(key, cacheName) {
    var cache = cacheName === "redo" ? A.actionRedoCache : A.actionHistoryCache;
    if (cache) {
      return cache.slice();
    }
    var list = [];
    try {
      var raw = window.localStorage.getItem(key);
      var parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        parsed.forEach(function (item) {
          var record = A.normalizeActionRecord(item);
          if (record) {
            list.push(record);
          }
        });
      }
    } catch (error) {
      list = [];
    }
    if (cacheName === "redo") {
      A.actionRedoCache = list;
    } else {
      A.actionHistoryCache = list;
    }
    return list.slice();
  }

  function readActionHistory() {
    return readActionList(A.HISTORY_KEY, "history");
  }

  function readRedoHistory() {
    return readActionList(A.REDO_KEY, "redo");
  }

  // Не больше `limit` записей и общего бюджета байт: старейшие (в конце
  // списка) отбрасываются первыми.
  function trimActionList(list, limit) {
    var trimmed = list.slice(0, limit);
    var sizes = trimmed.map(function (record) {
      try {
        return JSON.stringify(record).length;
      } catch (error) {
        return 0;
      }
    });
    var total = sizes.reduce(function (sum, size) {
      return sum + size;
    }, 0);
    while (trimmed.length > 1 && total > A.HISTORY_MAX_BYTES) {
      total -= sizes[trimmed.length - 1];
      trimmed.pop();
    }
    return trimmed;
  }

  // Запись может не поместиться в квоту localStorage: уменьшаем список
  // вдвое и пробуем снова, а не теряем молча всю историю.
  function writeActionList(key, list, limit, cacheName) {
    var trimmed = trimActionList(list, limit);
    while (trimmed.length) {
      try {
        window.localStorage.setItem(key, JSON.stringify(trimmed));
        if (cacheName === "redo") {
          A.actionRedoCache = trimmed;
        } else {
          A.actionHistoryCache = trimmed;
        }
        return trimmed;
      } catch (error) {
        if (trimmed.length === 1) {
          trimmed = [];
          break;
        }
        trimmed = trimmed.slice(0, Math.max(1, Math.floor(trimmed.length / 2)));
      } finally {
        A.invalidateStoreKey(key);
      }
    }
    // Пустая история не хранится отдельным ключом.
    A.removeStoreKey(key);
    if (cacheName === "redo") {
      A.actionRedoCache = [];
    } else {
      A.actionHistoryCache = [];
    }
    return [];
  }

  function writeActionHistory(list) {
    return writeActionList(A.HISTORY_KEY, list, A.HISTORY_LIMIT, "history");
  }

  function writeRedoHistory(list) {
    return writeActionList(A.REDO_KEY, list, A.REDO_LIMIT, "redo");
  }

  function clearRedoHistory() {
    A.actionRedoCache = [];
    A.removeStoreKey(A.REDO_KEY);
  }

  function clearActionHistory() {
    A.actionHistoryCache = [];
    clearRedoHistory();
    A.removeStoreKey(A.HISTORY_KEY);
  }

  // --- exports ---
  A.readActionList = readActionList;
  A.readActionHistory = readActionHistory;
  A.readRedoHistory = readRedoHistory;
  A.trimActionList = trimActionList;
  A.writeActionList = writeActionList;
  A.writeActionHistory = writeActionHistory;
  A.writeRedoHistory = writeRedoHistory;
  A.clearRedoHistory = clearRedoHistory;
  A.clearActionHistory = clearActionHistory;
})(window);
