(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function storedNumber(key) {
    try {
      var value = parseInt(window.localStorage.getItem(key), 10);
      return isNaN(value) ? null : value;
    } catch (error) {
      return null;
    }
  }

  // Кэш разобранных значений localStorage: один рендер главной читает те же
  // ключи десятки раз. Значение живёт в кэше до записи, удаления ключа или
  // изменения из другой вкладки. Отсутствующий ключ отмечается отдельным
  // маркером, чтобы не путать его с «ещё не читали».
  var STORE_MISSING = {};
  var storeCache = {};

  function invalidateStoreKey(key) {
    delete storeCache[key];
  }

  function clearStoreCache() {
    storeCache = {};
  }

  function readStore(key) {
    if (Object.prototype.hasOwnProperty.call(storeCache, key)) {
      return storeCache[key] === STORE_MISSING ? {} : storeCache[key];
    }
    try {
      var raw = window.localStorage.getItem(key);
      if (raw === null) {
        // Ключа нет: кэшируем маркер и возвращаем пустой объект, как раньше.
        storeCache[key] = STORE_MISSING;
        return {};
      }
      var parsed = raw ? JSON.parse(raw) : {};
      var value =
        parsed && typeof parsed === "object" && !Array.isArray(parsed)
          ? parsed
          : {};
      storeCache[key] = value;
      return value;
    } catch (error) {
      storeCache[key] = {};
      return {};
    }
  }

  function writeStore(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      /* приватный режим: значение применится, но не сохранится */
    } finally {
      invalidateStoreKey(key);
      A.scheduleCommitSync();
    }
  }

  // Удаление ключа в обход writeStore: пустой стор не остаётся в localStorage.
  function removeStoreKey(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (error) {
      /* приватный режим: значение применится, но не сохранится */
    } finally {
      invalidateStoreKey(key);
      A.scheduleCommitSync();
    }
  }

  // --- exports ---
  A.storedNumber = storedNumber;
  Object.defineProperty(A, "STORE_MISSING", {
    enumerable: true,
    get: function () { return STORE_MISSING; },
    set: function (value) { STORE_MISSING = value; },
  });
  Object.defineProperty(A, "storeCache", {
    enumerable: true,
    get: function () { return storeCache; },
    set: function (value) { storeCache = value; },
  });
  A.invalidateStoreKey = invalidateStoreKey;
  A.clearStoreCache = clearStoreCache;
  A.readStore = readStore;
  A.writeStore = writeStore;
  A.removeStoreKey = removeStoreKey;
})(window);
