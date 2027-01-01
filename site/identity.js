/*
 * Имена сайта и пространство ключей браузера.
 *
 * Единственный источник значений — SITE_CONFIG (site/config.js): brand,
 * storagePrefix и список legacyStoragePrefixes. Модуль не знает конкретного
 * имени проекта и только применяет настройки:
 *   - brand(config) / storagePrefix(config) / storageKey(config, suffix);
 *   - pageTitle(config, text) — заголовок вкладки;
 *   - patchIdentity(config) — имя и e-mail автора, префикс имени патча;
 *   - applyBrand(document, config) — видимые подписи с data-site-brand;
 *   - migrateStorage(storage, config) — переносит ключи старых namespace'ов
 *     в текущий, не перезаписывая существующие новые ключи.
 *
 * Подключается в <head> после config.js и до inline-скрипта темы: миграция
 * должна завершиться до чтения темы, иначе первый кадр мигнёт. В браузере
 * модуль сам выполняет миграцию localStorage и sessionStorage; чистые
 * функции доступны в Node.
 */
(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(root);
  } else {
    root.LEARNING_IDENTITY = factory(root);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  function text(value) {
    return typeof value === "string" ? value.trim() : "";
  }

  function brand(config) {
    return text(config && config.brand);
  }

  function storagePrefix(config) {
    return text(config && config.storagePrefix).replace(/\.+$/, "");
  }

  // storageKey(config, "theme") → "<storagePrefix>.theme".
  function storageKey(config, suffix) {
    var prefix = storagePrefix(config);
    var tail = text(suffix).replace(/^\.+/, "");
    if (!prefix) {
      return tail;
    }
    return tail ? prefix + "." + tail : prefix;
  }

  function legacyPrefixes(config) {
    var list = config && config.legacyStoragePrefixes;
    if (!Array.isArray(list)) {
      return [];
    }
    var result = [];
    list.forEach(function (item) {
      var prefix = text(item).replace(/\.+$/, "");
      if (prefix && result.indexOf(prefix) === -1) {
        result.push(prefix);
      }
    });
    return result;
  }

  // Переводит ключ старого namespace в текущий. Остальные ключи не трогает.
  function remapStorageKey(config, key) {
    if (typeof key !== "string" || !key) {
      return key;
    }
    var current = storagePrefix(config);
    if (!current) {
      return key;
    }
    var prefixes = legacyPrefixes(config);
    for (var index = 0; index < prefixes.length; index += 1) {
      var prefix = prefixes[index];
      if (prefix !== current && key.indexOf(prefix + ".") === 0) {
        return current + "." + key.slice(prefix.length + 1);
      }
    }
    return key;
  }

  // В снимках истории `changes[].key` — это ключи localStorage. После смены
  // namespace их нужно перевести на новые имена, иначе отмена писала бы в
  // старые ключи. Нераспознанное значение возвращается как есть.
  function remapHistoryValue(config, value) {
    if (typeof value !== "string" || !value) {
      return value;
    }
    var list;
    try {
      list = JSON.parse(value);
    } catch (error) {
      return value;
    }
    if (!Array.isArray(list)) {
      return value;
    }
    var changed = false;
    list.forEach(function (record) {
      if (!record || typeof record !== "object" || !Array.isArray(record.changes)) {
        return;
      }
      record.changes.forEach(function (change) {
        if (!change || typeof change !== "object" || typeof change.key !== "string") {
          return;
        }
        var next = remapStorageKey(config, change.key);
        if (next !== change.key) {
          change.key = next;
          changed = true;
        }
      });
    });
    if (!changed) {
      return value;
    }
    return JSON.stringify(list);
  }

  var HISTORY_SUFFIXES = { actionHistory: true, actionRedo: true };

  // Возвращает { migrated: [{from,to}], skipped: [{from,to}], failed: [...] }.
  // Переносит только на свободное место: существующий новый ключ не
  // перезаписывается. Старый ключ удаляется лишь после того, как новое
  // значение записалось и прочиталось обратно. При ошибке записи старый
  // ключ остаётся нетронутым.
  function migrateStorage(storage, config) {
    var result = { migrated: [], skipped: [], failed: [] };
    if (
      !storage ||
      typeof storage.getItem !== "function" ||
      typeof storage.setItem !== "function" ||
      typeof storage.key !== "function"
    ) {
      return result;
    }
    var current = storagePrefix(config);
    if (!current) {
      return result;
    }
    var prefixes = legacyPrefixes(config).filter(function (prefix) {
      return prefix !== current;
    });
    if (!prefixes.length) {
      return result;
    }
    var snapshot = [];
    try {
      for (var index = 0; index < storage.length; index += 1) {
        snapshot.push(storage.key(index));
      }
    } catch (error) {
      return result;
    }
    snapshot.forEach(function (key) {
      if (typeof key !== "string") {
        return;
      }
      var legacy = "";
      for (var i = 0; i < prefixes.length; i += 1) {
        if (key.indexOf(prefixes[i] + ".") === 0) {
          legacy = prefixes[i];
          break;
        }
      }
      if (!legacy) {
        return;
      }
      var suffix = key.slice(legacy.length + 1);
      if (!suffix) {
        return;
      }
      var target = current + "." + suffix;
      var pair = { from: key, to: target };
      try {
        if (storage.getItem(target) !== null) {
          result.skipped.push(pair);
          return;
        }
        var raw = storage.getItem(key);
        if (raw === null) {
          return;
        }
        if (HISTORY_SUFFIXES[suffix]) {
          raw = remapHistoryValue(config, raw);
        }
        storage.setItem(target, raw);
        if (storage.getItem(target) !== raw) {
          result.failed.push(pair);
          return;
        }
        if (typeof storage.removeItem === "function") {
          storage.removeItem(key);
        }
        result.migrated.push(pair);
      } catch (error) {
        result.failed.push(pair);
      }
    });
    return result;
  }

  function migrateStorages(config, target) {
    var host = target || root || {};
    var result = { local: null, session: null };
    try {
      if (host.localStorage) {
        result.local = migrateStorage(host.localStorage, config);
      }
    } catch (error) {}
    try {
      if (host.sessionStorage) {
        result.session = migrateStorage(host.sessionStorage, config);
      }
    } catch (error) {}
    return result;
  }

  // Обновляет элементы с data-site-brand (шапка, подвал). Текст-заглушка в
  // HTML остаётся на случай, если JS не загрузился.
  function applyBrand(document, config) {
    var name = brand(config);
    if (!name || !document || typeof document.querySelectorAll !== "function") {
      return 0;
    }
    var nodes = document.querySelectorAll("[data-site-brand]");
    var count = 0;
    for (var index = 0; index < nodes.length; index += 1) {
      nodes[index].textContent = name;
      count += 1;
    }
    return count;
  }

  function pageTitle(config, label) {
    var name = brand(config);
    var textValue = text(label);
    if (!textValue) {
      return name;
    }
    return name ? textValue + " — " + name : textValue;
  }

  // Для e-mail и имени файла нужен безопасный slug: берём storagePrefix, а
  // если его нет — brand.
  function slugify(value) {
    return String(value == null ? "" : value)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function fileNamePrefix(config) {
    var name = brand(config) || storagePrefix(config);
    return String(name)
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-")
      .replace(/\s+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function patchIdentity(config) {
    var name = brand(config) || storagePrefix(config) || "site";
    var slug = slugify(storagePrefix(config) || brand(config)) || "site";
    return {
      name: name,
      email: "noreply@" + slug + ".local",
      fileNamePrefix: fileNamePrefix(config) || slug,
    };
  }

  // В браузере миграция идёт сразу при подключении: до inline-скрипта темы.
  if (root && root.SITE_CONFIG) {
    try {
      migrateStorages(root.SITE_CONFIG, root);
    } catch (error) {}
  }

  return {
    brand: brand,
    storagePrefix: storagePrefix,
    storageKey: storageKey,
    legacyPrefixes: legacyPrefixes,
    remapStorageKey: remapStorageKey,
    remapHistoryValue: remapHistoryValue,
    migrateStorage: migrateStorage,
    migrateStorages: migrateStorages,
    applyBrand: applyBrand,
    pageTitle: pageTitle,
    patchIdentity: patchIdentity,
  };
});
