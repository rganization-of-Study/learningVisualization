(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  var notificationsReader = null;

  // Состояние уведомлений — только UI-состояние просмотра:
  // {read: {"<id>": true}, dismissed: {"<id>": true}}. Лента с комментариями
  // сюда не попадает: её держит и кеширует модуль comments.
  function normalizeNotificationIdMap(value) {
    var result = {};
    if (value && typeof value === "object" && !Array.isArray(value)) {
      Object.keys(value).forEach(function (id) {
        if (value[id] === true) {
          result[id] = true;
        }
      });
    }
    return result;
  }

  function normalizeNotificationState(value) {
    var source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
    return {
      read: normalizeNotificationIdMap(source.read),
      dismissed: normalizeNotificationIdMap(source.dismissed),
    };
  }

  function readNotificationState() {
    return normalizeNotificationState(A.readStore(A.NOTIFICATION_STATE_KEY));
  }

  function writeNotificationState(state) {
    var normalized = normalizeNotificationState(state);
    A.writeStore(A.NOTIFICATION_STATE_KEY, normalized);
    return normalized;
  }

  function notificationIsRead(state, id) {
    return !!(state && state.read && state.read[id]);
  }

  function notificationIsDismissed(state, id) {
    return !!(state && state.dismissed && state.dismissed[id]);
  }

  function notificationIsUnread(state, id) {
    return !!id && !notificationIsRead(state, id) && !notificationIsDismissed(state, id);
  }

  // В панели остаются и прочитанные уведомления: скрывает их только кнопка
  // скрытия. Непрочитанными считаются лишь те, что не скрыты и не прочитаны.
  function visibleNotificationItems(items, state) {
    if (!Array.isArray(items)) {
      return [];
    }
    return items.filter(function (item) {
      return item && item.id != null && !notificationIsDismissed(state, String(item.id));
    });
  }

  function notificationUnreadCount(state, items) {
    if (!Array.isArray(items)) {
      return 0;
    }
    var seen = {};
    var count = 0;
    items.forEach(function (item) {
      if (!item || item.id == null) {
        return;
      }
      var id = String(item.id);
      if (seen[id]) {
        return;
      }
      seen[id] = true;
      if (notificationIsUnread(state, id)) {
        count += 1;
      }
    });
    return count;
  }

  function markNotificationRead(id) {
    var key = String(id == null ? "" : id);
    if (!key) {
      return false;
    }
    var state = readNotificationState();
    if (state.read[key] || state.dismissed[key]) {
      return false;
    }
    state.read[key] = true;
    writeNotificationState(state);
    return true;
  }

  function dismissNotification(id) {
    var key = String(id == null ? "" : id);
    if (!key) {
      return false;
    }
    var state = readNotificationState();
    if (state.dismissed[key]) {
      return false;
    }
    state.dismissed[key] = true;
    writeNotificationState(state);
    return true;
  }

  // page_id — стабильный id исходного фрагмента:
  // scene:<subjectId>/<conspectId>/<sceneId>. Локальные перестановки и
  // переименования меняют effectiveSceneId, но не scene.id.
  function parseNotificationPageId(pageId) {
    var value = String(pageId == null ? "" : pageId);
    if (value.indexOf("scene:") !== 0) {
      return null;
    }
    var parts = value.slice("scene:".length).split("/");
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
      return null;
    }
    return { subjectId: parts[0], conspectId: parts[1], sceneId: parts[2] };
  }

  function findNotificationSubject(data, id) {
    var subjects = data && Array.isArray(data.subjects) ? data.subjects : [];
    for (var index = 0; index < subjects.length; index += 1) {
      if (subjects[index] && subjects[index].id === id) {
        return subjects[index];
      }
    }
    return null;
  }

  function findNotificationConspect(subject, id) {
    var conspects = subject && Array.isArray(subject.conspectuses) ? subject.conspectuses : [];
    for (var index = 0; index < conspects.length; index += 1) {
      if (conspects[index] && conspects[index].id === id) {
        return conspects[index];
      }
    }
    return null;
  }

  function findNotificationSceneByPageId(data, parsed) {
    if (!parsed) {
      return null;
    }
    var subject = findNotificationSubject(data, parsed.subjectId);
    var conspect = findNotificationConspect(subject, parsed.conspectId);
    var scenes = conspect && Array.isArray(conspect.scenes) ? conspect.scenes : [];
    for (var index = 0; index < scenes.length; index += 1) {
      var scene = scenes[index];
      if (scene && !scene.local && scene.id === parsed.sceneId) {
        return { subject: subject, conspect: conspect, scene: scene };
      }
    }
    return null;
  }

  // Старые Issues привязаны к scene.file, а не к page_id. Ищем по исходному
  // пути во всех предметах и конспектах: локальный порядок и переименование
  // id этот путь не меняют.
  function findNotificationSceneByFile(data, sceneFile) {
    if (!sceneFile) {
      return null;
    }
    var subjects = data && Array.isArray(data.subjects) ? data.subjects : [];
    for (var subjectIndex = 0; subjectIndex < subjects.length; subjectIndex += 1) {
      var subject = subjects[subjectIndex];
      var conspects = subject && Array.isArray(subject.conspectuses) ? subject.conspectuses : [];
      for (var conspectIndex = 0; conspectIndex < conspects.length; conspectIndex += 1) {
        var conspect = conspects[conspectIndex];
        var scenes = conspect && Array.isArray(conspect.scenes) ? conspect.scenes : [];
        for (var sceneIndex = 0; sceneIndex < scenes.length; sceneIndex += 1) {
          var scene = scenes[sceneIndex];
          if (scene && !scene.local && scene.file === sceneFile) {
            return { subject: subject, conspect: conspect, scene: scene };
          }
        }
      }
    }
    return null;
  }

  function resolveNotificationTarget(item, data) {
    if (!item || typeof item !== "object") {
      return null;
    }
    var source = data && Array.isArray(data.subjects) ? data : (A.data || { subjects: [] });
    var found = findNotificationSceneByPageId(source, parseNotificationPageId(item.pageId));
    if (!found) {
      found = findNotificationSceneByFile(source, item.sceneFile);
    }
    if (!found) {
      return null;
    }
    return {
      subject: found.subject,
      conspect: found.conspect,
      scene: found.scene,
      href: A.sceneHref(found.subject, found.conspect, found.scene),
    };
  }

  function notificationErrorText(error) {
    if (error && error.message) {
      return String(error.message);
    }
    return "Не удалось загрузить ленту уведомлений.";
  }

  // Один reader на страницу: он держит общий клиент comments.js и TTL-кеш
  // ленты. Возвращает null, если модуль комментариев не загружен.
  function notificationsReaderClient() {
    if (notificationsReader) {
      return notificationsReader;
    }
    var comments = window.LEARNING_COMMENTS;
    if (!comments || typeof comments.createNotificationsReader !== "function") {
      return null;
    }
    try {
      notificationsReader = comments.createNotificationsReader(A.config);
    } catch (error) {
      notificationsReader = null;
    }
    return notificationsReader;
  }

  function findNotificationItem(id) {
    var feed = A.notificationsFeed;
    var items = feed && Array.isArray(feed.items) ? feed.items : [];
    for (var index = 0; index < items.length; index += 1) {
      if (items[index] && String(items[index].id) === String(id)) {
        return items[index];
      }
    }
    return null;
  }

  // --- exports ---
  Object.defineProperty(A, "notificationsReader", {
    enumerable: true,
    get: function () { return notificationsReader; },
    set: function (value) { notificationsReader = value; },
  });
  A.normalizeNotificationIdMap = normalizeNotificationIdMap;
  A.normalizeNotificationState = normalizeNotificationState;
  A.readNotificationState = readNotificationState;
  A.writeNotificationState = writeNotificationState;
  A.notificationIsRead = notificationIsRead;
  A.notificationIsDismissed = notificationIsDismissed;
  A.notificationIsUnread = notificationIsUnread;
  A.visibleNotificationItems = visibleNotificationItems;
  A.notificationUnreadCount = notificationUnreadCount;
  A.markNotificationRead = markNotificationRead;
  A.dismissNotification = dismissNotification;
  A.parseNotificationPageId = parseNotificationPageId;
  A.findNotificationSubject = findNotificationSubject;
  A.findNotificationConspect = findNotificationConspect;
  A.findNotificationSceneByPageId = findNotificationSceneByPageId;
  A.findNotificationSceneByFile = findNotificationSceneByFile;
  A.resolveNotificationTarget = resolveNotificationTarget;
  A.notificationErrorText = notificationErrorText;
  A.notificationsReaderClient = notificationsReaderClient;
  A.findNotificationItem = findNotificationItem;
})(window);
