(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  var config = window.SITE_CONFIG || {};
  var identity = window.LEARNING_IDENTITY || null;
  var data = window.LEARNING_DATA || { subjects: [] };
  // Корневые элементы страницы запрашиваются лениво: части app/ можно
  // загружать в Node/VM без DOM, а bootstrap запускает страницу после.
  var contentEl = null;
  var sidebarEl = null;
  var commentsWidget = null;
  var STORAGE_PREFIX = identity ? identity.storagePrefix(config) : "";
  var PATCH_IDENTITY = identity ? identity.patchIdentity(config) : null;

  function ensureDomRoots() {
    if (contentEl && sidebarEl) {
      return;
    }
    if (typeof document === "undefined" || !document.getElementById) {
      return;
    }
    contentEl = document.getElementById("content");
    sidebarEl = document.getElementById("sidebar");
  }

  function storageKey(suffix) {
    return identity ? identity.storageKey(config, suffix) : suffix;
  }

  function siteBrand() {
    return identity ? identity.brand(config) : String(config.brand || "");
  }

  // Снимки истории хранят ключи localStorage; после смены namespace их
  // нужно перевести на новые имена, иначе отмена писала бы в старые ключи.
  function currentStorageKey(key) {
    return identity ? identity.remapStorageKey(config, key) : key;
  }

  // --- exports ---
  Object.defineProperty(A, "config", {
    enumerable: true,
    get: function () { return config; },
    set: function (value) { config = value; },
  });
  Object.defineProperty(A, "identity", {
    enumerable: true,
    get: function () { return identity; },
    set: function (value) { identity = value; },
  });
  Object.defineProperty(A, "data", {
    enumerable: true,
    get: function () { return data; },
    set: function (value) { data = value; },
  });
  Object.defineProperty(A, "contentEl", {
    enumerable: true,
    get: function () {
      ensureDomRoots();
      return contentEl;
    },
  });
  Object.defineProperty(A, "sidebarEl", {
    enumerable: true,
    get: function () {
      ensureDomRoots();
      return sidebarEl;
    },
  });
  Object.defineProperty(A, "commentsWidget", {
    enumerable: true,
    get: function () { return commentsWidget; },
    set: function (value) { commentsWidget = value; },
  });
  Object.defineProperty(A, "STORAGE_PREFIX", {
    enumerable: true,
    get: function () { return STORAGE_PREFIX; },
    set: function (value) { STORAGE_PREFIX = value; },
  });
  Object.defineProperty(A, "PATCH_IDENTITY", {
    enumerable: true,
    get: function () { return PATCH_IDENTITY; },
    set: function (value) { PATCH_IDENTITY = value; },
  });
  A.storageKey = storageKey;
  A.siteBrand = siteBrand;
  A.currentStorageKey = currentStorageKey;
  A.ensureDomRoots = ensureDomRoots;
})(window);
