/*
 * Кеш страницы комментариев: память и внедряемый storage с TTL.
 * Ничего не знает о GitHub API и DOM.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory();
  } else {
    var parts = root.LEARNING_COMMENTS_PARTS || (root.LEARNING_COMMENTS_PARTS = {});
    parts.clientCache = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // Кеш результата страницы: память + storage с TTL. Ключ включает
  // префикс хранилища, репозиторий, метку, page_id и scene.file.
  function createSceneCache(options) {
    var source = options || {};
    var keyPrefix = String(source.keyPrefix || "");
    var storage = source.storage || null;
    var now = source.now;
    var cacheTtlMs = source.cacheTtlMs;
    var memory = {};
    var storedKeys = {};

    function cacheKey(context) {
      return (
        keyPrefix +
        ":" + String(context.pageId || "") + ":" + String(context.sceneFile || "")
      );
    }

    function isFresh(entry, current) {
      return Boolean(
        entry && typeof entry === "object" && isFinite(entry.storedAt) &&
        current - entry.storedAt >= 0 && current - entry.storedAt < cacheTtlMs &&
        entry.result && Array.isArray(entry.result.issues)
      );
    }

    function readCache(context) {
      var key = cacheKey(context);
      var current = now();
      var entry = memory[key];
      if (isFresh(entry, current)) {
        return entry.result;
      }
      if (entry) {
        delete memory[key];
      }
      if (storage) {
        try {
          var raw = storage.getItem(key);
          if (raw) {
            var parsed = JSON.parse(raw);
            if (isFresh(parsed, current)) {
              memory[key] = parsed;
              return parsed.result;
            }
            storage.removeItem(key);
          }
        } catch (error) {}
      }
      return null;
    }

    function writeCache(context, result) {
      var key = cacheKey(context);
      var entry = { storedAt: now(), result: result };
      memory[key] = entry;
      storedKeys[key] = true;
      if (storage) {
        try {
          storage.setItem(key, JSON.stringify(entry));
        } catch (error) {}
      }
    }

    function cacheHit(result) {
      var copy = {};
      Object.keys(result).forEach(function (key) {
        copy[key] = result[key];
      });
      copy.cached = true;
      return copy;
    }

    // Сбрасывает память и удаляет из storage только записанные этим кешем
    // ключи: индекс и чужие данные не трогаются.
    function clear() {
      memory = {};
      if (!storage) {
        return;
      }
      Object.keys(storedKeys).forEach(function (key) {
        try {
          storage.removeItem(key);
        } catch (error) {}
      });
      storedKeys = {};
    }

    return {
      cacheKey: cacheKey,
      readCache: readCache,
      writeCache: writeCache,
      cacheHit: cacheHit,
      clear: clear,
    };
  }

  return { createSceneCache: createSceneCache };
});
