(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};

  // Длинный текст комментария не раздувает панель: в разметку попадает
  // сокращённый и уже экранированный фрагмент. Полный текст остаётся в ленте.
  var NOTIFICATION_PREVIEW_LIMIT = 280;

  function notificationPreviewText(value) {
    var text = String(value === null || value === undefined ? "" : value)
      .replace(/\s+/g, " ")
      .trim();
    if (text.length <= NOTIFICATION_PREVIEW_LIMIT) {
      return text;
    }
    var cut = text.slice(0, NOTIFICATION_PREVIEW_LIMIT);
    var last = cut.charCodeAt(cut.length - 1);
    if (last >= 0xD800 && last <= 0xDBFF) {
      cut = cut.slice(0, -1);
    }
    return cut.replace(/\s+$/, "") + "…";
  }

  function notificationDateTimeText(value) {
    var comments = window.LEARNING_COMMENTS;
    if (!value || !comments || typeof comments.formatDateTime !== "function") {
      return "";
    }
    try {
      return String(comments.formatDateTime(value) || "");
    } catch (error) {
      return "";
    }
  }

  function notificationToggleLabel(count) {
    if (!count) {
      return "Уведомления";
    }
    return (
      "Уведомления: " + count + " " +
      A.plural(count, "непрочитанное уведомление", "непрочитанных уведомления", "непрочитанных уведомлений")
    );
  }

  function notificationToggleHint(count) {
    var hint = "Уведомления о комментариях к фрагментам. Комментарий становится " +
      "прочитанным, когда он показан на странице фрагмента.";
    if (count) {
      hint += " Непрочитанных: " + count + ".";
    }
    return hint;
  }

  var NOTIFICATION_DISMISS_ICON =
    '<svg class="notification-dismiss-icon" viewBox="0 0 24 24" width="16" height="16" ' +
    'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
    'aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18"/></svg>';

  function notificationItemContentHtml(item, unread, href) {
    var title = String(item.title || "").trim();
    var preview = notificationPreviewText(item.text);
    var author = String(item.author || "").trim();
    var dateText = notificationDateTimeText(item.createdAt);
    var marker = unread
      ? '<span class="notification-dot" aria-hidden="true"></span>' +
        '<span class="visually-hidden">Непрочитанное: </span>'
      : "";
    var html = marker + '<span class="notification-main">';
    html += '<span class="notification-context">' + A.esc(title || "Комментарий") + "</span>";
    html += '<span class="notification-text">' + A.esc(preview || "Без текста") + "</span>";
    html += '<span class="notification-meta">';
    html += '<span class="notification-author">' + A.esc(author || "Аноним") + "</span>";
    if (dateText) {
      html += '<time class="notification-time" datetime="' + A.esc(item.createdAt) + '">' +
        A.esc(dateText) + "</time>";
    }
    if (!href) {
      html += '<span class="notification-unavailable">Фрагмент недоступен</span>';
    }
    html += "</span></span>";
    return html;
  }

  function notificationItemHtml(item, options) {
    var settings = options || {};
    var id = String(item && item.id != null ? item.id : "");
    var unread = !!settings.unread;
    var href = typeof settings.href === "string" ? settings.href : "";
    var content = notificationItemContentHtml(item || {}, unread, href);
    var opener;
    if (href) {
      opener = '<a class="notification-open" href="' + A.esc(href) + '"' +
        ' data-notification-action="open" data-notification-id="' + A.esc(id) + '">' +
        content + "</a>";
    } else {
      opener = '<span class="notification-open is-unavailable"' +
        ' data-notification-id="' + A.esc(id) + '">' + content + "</span>";
    }
    // Кнопка закрытия — оверлей внутри строки (CSS), поэтому в разметке она
    // идёт после ссылки и остаётся следующей в порядке табуляции. Класс на
    // <li> отключает hover-плашку у недоступного уведомления.
    var dismiss = '<button type="button" class="notification-dismiss"' +
      ' data-notification-action="dismiss" data-notification-id="' + A.esc(id) + '"' +
      ' aria-label="Скрыть уведомление">' + NOTIFICATION_DISMISS_ICON + "</button>";
    var itemClass = "notification-item" + (unread ? " is-unread" : "") +
      (href ? "" : " is-unavailable");
    return '<li class="' + itemClass + '"' +
      ' data-notification-item="' + A.esc(id) + '">' + opener + dismiss + "</li>";
  }

  function notificationErrorHtml(message) {
    return '<div class="notifications-error" role="alert">' +
      '<p class="notifications-error-title">Не удалось загрузить уведомления</p>' +
      (message ? '<p class="notifications-error-message">' + A.esc(message) + "</p>" : "") +
      '<button type="button" class="button notifications-retry" data-notification-action="retry">' +
      "Повторить</button></div>";
  }

  function notificationIncompleteHtml() {
    return '<p class="notifications-incomplete" role="status">Показана не вся лента: ' +
      "часть комментариев не загрузилась из-за ограничений GitHub. " +
      "Некоторые уведомления могут отсутствовать.</p>";
  }

  // Разметка тела панели. view:
  // {status, error, feed, notificationState, resolveTarget(item)}.
  // Чистая функция: DOM и глобальные элементы не трогает, ленту не загружает.
  function renderNotificationsBody(view) {
    var settings = view || {};
    var status = String(settings.status || "idle");
    var feed = settings.feed && typeof settings.feed === "object" ? settings.feed : null;
    var state = settings.notificationState || { read: {}, dismissed: {} };
    var resolveTarget = typeof settings.resolveTarget === "function"
      ? settings.resolveTarget
      : function (item) { return A.resolveNotificationTarget(item); };
    var html = "";

    if (!feed && (status === "loading" || status === "idle")) {
      return '<p class="notifications-loading" role="status">Загружаем уведомления…</p>';
    }
    if (status === "error") {
      html += notificationErrorHtml(settings.error ? String(settings.error) : "");
    }
    if (feed && feed.complete === false) {
      html += notificationIncompleteHtml();
    }
    if (feed && status === "loading") {
      html += '<p class="notifications-refreshing" role="status">Обновляем ленту…</p>';
    }

    var items = feed && Array.isArray(feed.items) ? feed.items : [];
    var visible = A.visibleNotificationItems(items, state);
    if (visible.length) {
      html += '<ul class="notifications-list">';
      visible.forEach(function (item) {
        var target = null;
        try {
          target = resolveTarget(item);
        } catch (error) {
          target = null;
        }
        html += notificationItemHtml(item, {
          unread: A.notificationIsUnread(state, String(item && item.id != null ? item.id : "")),
          href: target && target.href ? String(target.href) : "",
        });
      });
      html += "</ul>";
    } else if (feed) {
      html += '<p class="notifications-empty">Нет уведомлений</p>';
    } else if (status !== "error") {
      html += '<p class="notifications-empty">Нет уведомлений</p>';
    }
    return html;
  }

  function notificationHashMatches(href) {
    var target = String(href == null ? "" : href);
    var current = String(window.location && window.location.hash || "");
    if (current === target) {
      return true;
    }
    if (!current || !target) {
      return false;
    }
    try {
      return A.parseHashString(current).join("/") === A.parseHashString(target).join("/");
    } catch (error) {
      return false;
    }
  }

  function isNotificationFragmentRoute() {
    if (!window.location) {
      return false;
    }
    try {
      var parts = A.parseHash();
      return parts.length >= 4 && parts[0] === "subject";
    } catch (error) {
      return false;
    }
  }

  function findNotificationAnchor(id) {
    var widget = document.getElementById("comments-widget");
    if (!widget) {
      return null;
    }
    var comments = window.LEARNING_COMMENTS;
    var anchorId = comments && typeof comments.notificationAnchorId === "function"
      ? comments.notificationAnchorId(id)
      : "";
    if (anchorId) {
      var byId = document.getElementById(anchorId);
      if (byId && (!widget.contains || widget.contains(byId))) {
        return byId;
      }
    }
    var nodes = typeof widget.querySelectorAll === "function"
      ? widget.querySelectorAll("[data-notification-id]")
      : [];
    for (var index = 0; index < nodes.length; index += 1) {
      if (String(nodes[index].getAttribute("data-notification-id") || "") === String(id)) {
        return nodes[index];
      }
    }
    return null;
  }

  // Якорь видимости (`data-notification-id`) и визуальная цель подсветки — не
  // всегда один узел. У верхнего комментария якорь — .comment-issue-body, но
  // подсвечивать нужно всю карточку .comment-issue вместе с ответами; у
  // ответа цель совпадает с якорем. Без closest() (VM-песочница, старый DOM)
  // остаётся сам якорь — подсветка не теряется.
  function notificationHighlightTarget(node) {
    if (!node) {
      return null;
    }
    try {
      var classList = node.classList;
      if (classList && typeof classList.contains === "function" &&
          classList.contains("comment-issue-body") &&
          typeof node.closest === "function") {
        var card = node.closest(".comment-issue");
        if (card) {
          return card;
        }
      }
    } catch (error) {}
    return node;
  }

  // Подсветка ровно той цели, к которой привёл клик по уведомлению. Это не
  // отметка о прочтении: read по-прежнему ставит только наблюдатель
  // видимости. Класс живёт на одном узле и снимается таймером, поэтому он
  // не переживает повторный выбор, смену маршрута и перерисовку виджета.
  var NOTIFICATION_HIGHLIGHT_CLASS = "is-notification-target";
  var NOTIFICATION_HIGHLIGHT_MS = 1400;
  var notificationHighlightNode = null;
  var notificationHighlightTimer = null;

  function removeNotificationHighlightClass(node) {
    if (!node || !node.classList || typeof node.classList.remove !== "function") {
      return;
    }
    try {
      node.classList.remove(NOTIFICATION_HIGHLIGHT_CLASS);
    } catch (error) {}
  }

  function clearNotificationHighlight() {
    if (notificationHighlightTimer !== null) {
      if (typeof window.clearTimeout === "function") {
        window.clearTimeout(notificationHighlightTimer);
      }
      notificationHighlightTimer = null;
    }
    var node = notificationHighlightNode;
    notificationHighlightNode = null;
    removeNotificationHighlightClass(node);
  }

  // Перезапуск анимации на том же узле: без снятия и принудительного
  // пересчёта стилей браузер не начнёт @keyframes заново.
  function highlightNotificationTarget(node) {
    if (!node || !node.classList || typeof node.classList.add !== "function") {
      return false;
    }
    clearNotificationHighlight();
    try {
      node.classList.remove(NOTIFICATION_HIGHLIGHT_CLASS);
      void node.offsetWidth;
      node.classList.add(NOTIFICATION_HIGHLIGHT_CLASS);
    } catch (error) {
      return false;
    }
    notificationHighlightNode = node;
    if (typeof window.setTimeout === "function") {
      notificationHighlightTimer = window.setTimeout(function () {
        notificationHighlightTimer = null;
        var current = notificationHighlightNode;
        notificationHighlightNode = null;
        removeNotificationHighlightClass(current);
      }, NOTIFICATION_HIGHLIGHT_MS);
    }
    return true;
  }

  function scrollToPendingNotification() {
    var pending = A.notificationsPending;
    if (!pending) {
      return false;
    }
    if (!notificationHashMatches(pending.href)) {
      A.notificationsPending = null;
      return false;
    }
    if (!document.getElementById("comments-widget")) {
      return false;
    }
    var node = findNotificationAnchor(pending.id);
    if (!node) {
      return false;
    }
    A.notificationsPending = null;
    try {
      if (typeof node.scrollIntoView === "function") {
        node.scrollIntoView({ block: "center", behavior: "auto" });
      }
    } catch (error) {
      try {
        node.scrollIntoView();
      } catch (ignored) {}
    }
    highlightNotificationTarget(notificationHighlightTarget(node));
    return true;
  }

  function resetNotificationsObserver() {
    if (A.notificationsObserver && typeof A.notificationsObserver.disconnect === "function") {
      try {
        A.notificationsObserver.disconnect();
      } catch (error) {}
    }
    A.notificationsObserver = null;
  }

  function notificationsElementInViewport(node) {
    if (!node || typeof node.getBoundingClientRect !== "function") {
      return false;
    }
    var rect = node.getBoundingClientRect();
    if (!rect || !(rect.width > 0 || rect.height > 0)) {
      return false;
    }
    var width = window.innerWidth ||
      (document.documentElement && document.documentElement.clientWidth) || 0;
    var height = window.innerHeight ||
      (document.documentElement && document.documentElement.clientHeight) || 0;
    return rect.bottom > 0 && rect.right > 0 && rect.top < height && rect.left < width;
  }

  function markNotificationReadFromObserver(id) {
    if (!id) {
      return false;
    }
    var changed = A.markNotificationRead(String(id));
    if (changed) {
      A.syncNotificationsView();
    }
    return changed;
  }

  // После каждой готовой отрисовки виджета комментариев — заново: старые
  // узлы удалены. Порог 0: длинный комментарий может пересекать вьюпорт
  // лишь краем, но он уже реально виден и должен стать прочитанным.
  function observeCommentNotifications() {
    resetNotificationsObserver();
    if (!isNotificationFragmentRoute()) {
      return;
    }
    var widget = document.getElementById("comments-widget");
    if (!widget || typeof widget.querySelectorAll !== "function") {
      return;
    }
    var nodes = widget.querySelectorAll("[data-notification-id]");
    if (!nodes.length) {
      return;
    }
    var Observer = window.IntersectionObserver;
    if (typeof Observer !== "function") {
      Array.prototype.forEach.call(nodes, function (node) {
        if (notificationsElementInViewport(node)) {
          markNotificationReadFromObserver(node.getAttribute("data-notification-id") || "");
        }
      });
      return;
    }
    var observer = new Observer(function (entries) {
      if (A.notificationsObserver !== observer || !isNotificationFragmentRoute()) {
        return;
      }
      (entries || []).forEach(function (entry) {
        if (!entry || !entry.isIntersecting || !entry.target || !entry.target.getAttribute) {
          return;
        }
        markNotificationReadFromObserver(entry.target.getAttribute("data-notification-id") || "");
      });
    }, { root: null, rootMargin: "0px", threshold: 0 });
    A.notificationsObserver = observer;
    Array.prototype.forEach.call(nodes, function (node) {
      observer.observe(node);
    });
  }

  // --- exports ---
  Object.defineProperty(A, "NOTIFICATION_PREVIEW_LIMIT", {
    enumerable: true,
    get: function () { return NOTIFICATION_PREVIEW_LIMIT; },
    set: function (value) { NOTIFICATION_PREVIEW_LIMIT = value; },
  });
  Object.defineProperty(A, "NOTIFICATION_DISMISS_ICON", {
    enumerable: true,
    get: function () { return NOTIFICATION_DISMISS_ICON; },
    set: function (value) { NOTIFICATION_DISMISS_ICON = value; },
  });
  A.notificationPreviewText = notificationPreviewText;
  A.notificationDateTimeText = notificationDateTimeText;
  A.notificationToggleLabel = notificationToggleLabel;
  A.notificationToggleHint = notificationToggleHint;
  A.notificationItemContentHtml = notificationItemContentHtml;
  A.notificationItemHtml = notificationItemHtml;
  A.notificationErrorHtml = notificationErrorHtml;
  A.notificationIncompleteHtml = notificationIncompleteHtml;
  A.renderNotificationsBody = renderNotificationsBody;
  A.notificationHashMatches = notificationHashMatches;
  A.isNotificationFragmentRoute = isNotificationFragmentRoute;
  A.findNotificationAnchor = findNotificationAnchor;
  A.notificationHighlightTarget = notificationHighlightTarget;
  A.removeNotificationHighlightClass = removeNotificationHighlightClass;
  A.clearNotificationHighlight = clearNotificationHighlight;
  A.highlightNotificationTarget = highlightNotificationTarget;
  A.scrollToPendingNotification = scrollToPendingNotification;
  A.resetNotificationsObserver = resetNotificationsObserver;
  A.notificationsElementInViewport = notificationsElementInViewport;
  A.markNotificationReadFromObserver = markNotificationReadFromObserver;
  A.observeCommentNotifications = observeCommentNotifications;
  Object.defineProperty(A, "NOTIFICATION_HIGHLIGHT_CLASS", {
    enumerable: true,
    get: function () { return NOTIFICATION_HIGHLIGHT_CLASS; },
    set: function (value) { NOTIFICATION_HIGHLIGHT_CLASS = value; },
  });
  Object.defineProperty(A, "NOTIFICATION_HIGHLIGHT_MS", {
    enumerable: true,
    get: function () { return NOTIFICATION_HIGHLIGHT_MS; },
    set: function (value) { NOTIFICATION_HIGHLIGHT_MS = value; },
  });
  Object.defineProperty(A, "notificationHighlightNode", {
    enumerable: true,
    get: function () { return notificationHighlightNode; },
    set: function (value) { notificationHighlightNode = value; },
  });
  Object.defineProperty(A, "notificationHighlightTimer", {
    enumerable: true,
    get: function () { return notificationHighlightTimer; },
    set: function (value) { notificationHighlightTimer = value; },
  });
})(window);
