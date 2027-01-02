(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};

  // Состояние панели живёт только в памяти страницы: лента — в кеше comments,
  // отметки read/dismissed — в notificationState (localStorage).
  var notificationsUi = null;
  var notificationsFeed = null;
  var notificationsStatus = "idle";
  var notificationsError = "";
  var notificationsOpen = false;
  // {id, href} — цель, к которой нужно прокрутить после отрисовки виджета.
  var notificationsPending = null;
  var notificationsObserver = null;
  var notificationsLoadSequence = 0;

  function updateNotificationsBadge() {
    var ui = notificationsUi;
    if (!ui) {
      return;
    }
    var state = A.readNotificationState();
    var items = notificationsFeed && Array.isArray(notificationsFeed.items) ? notificationsFeed.items : [];
    var count = A.notificationUnreadCount(state, items);
    if (ui.dot) {
      ui.dot.hidden = count === 0;
    }
    if (ui.toggle) {
      ui.toggle.setAttribute("aria-label", A.notificationToggleLabel(count));
      ui.toggle.setAttribute("data-longhint", A.notificationToggleHint(count));
      ui.toggle.setAttribute("aria-expanded", notificationsOpen ? "true" : "false");
    }
  }

  function notificationFocusSnapshot() {
    var ui = notificationsUi;
    var active = typeof document !== "undefined" ? document.activeElement : null;
    if (!ui || !ui.body || !active || !active.getAttribute) {
      return null;
    }
    if (typeof ui.body.contains !== "function" || !ui.body.contains(active)) {
      return null;
    }
    return {
      action: active.getAttribute("data-notification-action") || "",
      id: active.getAttribute("data-notification-id") || "",
    };
  }

  function restoreNotificationFocus(snapshot) {
    var ui = notificationsUi;
    if (!snapshot || !ui || !ui.body || typeof ui.body.querySelectorAll !== "function") {
      return false;
    }
    var nodes = ui.body.querySelectorAll("[data-notification-action]");
    for (var index = 0; index < nodes.length; index += 1) {
      var node = nodes[index];
      if ((node.getAttribute("data-notification-action") || "") !== snapshot.action) {
        continue;
      }
      if ((node.getAttribute("data-notification-id") || "") !== snapshot.id) {
        continue;
      }
      if (typeof node.focus === "function") {
        node.focus({ preventScroll: true });
        return true;
      }
    }
    return false;
  }

  // Перерисовывает только тело панели. Состояние read/dismissed читается
  // заново, поэтому бейдж и панель всегда согласованы без render() маршрута.
  function renderNotificationsPanel() {
    var ui = notificationsUi;
    if (!ui || !ui.body) {
      return;
    }
    var snapshot = notificationFocusSnapshot();
    var scrollTop = ui.body.scrollTop || 0;
    ui.body.innerHTML = A.renderNotificationsBody({
      status: notificationsStatus,
      error: notificationsError,
      feed: notificationsFeed,
      notificationState: A.readNotificationState(),
      resolveTarget: function (item) {
        return A.resolveNotificationTarget(item);
      },
    });
    if (snapshot) {
      if (!restoreNotificationFocus(snapshot) && notificationsOpen && ui.panel &&
          typeof ui.panel.focus === "function") {
        ui.panel.focus({ preventScroll: true });
      }
    }
    if (scrollTop) {
      ui.body.scrollTop = scrollTop;
    }
  }

  function syncNotificationsView() {
    updateNotificationsBadge();
    renderNotificationsPanel();
  }

  function onNotificationsKeydown(event) {
    if (!notificationsOpen || !event || event.key !== "Escape") {
      return;
    }
    if (typeof event.preventDefault === "function") {
      event.preventDefault();
    }
    closeNotificationsPanel({ focus: true });
  }

  function onNotificationsPointerDown(event) {
    var ui = notificationsUi;
    if (!notificationsOpen || !ui) {
      return;
    }
    var target = event && event.target;
    if (target && ui.panel && typeof ui.panel.contains === "function" && ui.panel.contains(target)) {
      return;
    }
    if (target && ui.toggle && typeof ui.toggle.contains === "function" && ui.toggle.contains(target)) {
      return;
    }
    closeNotificationsPanel({ focus: false });
  }

  function addNotificationsDocumentListeners() {
    document.addEventListener("keydown", onNotificationsKeydown, false);
    document.addEventListener("pointerdown", onNotificationsPointerDown, false);
  }

  function removeNotificationsDocumentListeners() {
    document.removeEventListener("keydown", onNotificationsKeydown, false);
    document.removeEventListener("pointerdown", onNotificationsPointerDown, false);
  }

  function onNotificationsToggleClick() {
    if (notificationsOpen) {
      closeNotificationsPanel({ focus: true });
    } else {
      openNotificationsPanel();
    }
  }

  function notificationActionTarget(event) {
    var node = event && event.target;
    while (node && node !== document) {
      if (node.getAttribute) {
        var action = node.getAttribute("data-notification-action");
        if (action) {
          return {
            action: action,
            id: node.getAttribute("data-notification-id") || "",
            node: node,
          };
        }
      }
      node = node.parentNode;
    }
    return null;
  }

  function notificationDismissNeighbor(id) {
    var ui = notificationsUi;
    if (!ui || !ui.body || typeof ui.body.querySelectorAll !== "function") {
      return "";
    }
    var nodes = ui.body.querySelectorAll('[data-notification-action="dismiss"]');
    var index = -1;
    for (var cursor = 0; cursor < nodes.length; cursor += 1) {
      if (String(nodes[cursor].getAttribute("data-notification-id") || "") === String(id)) {
        index = cursor;
        break;
      }
    }
    if (index === -1) {
      return "";
    }
    var neighbor = nodes[index + 1] || nodes[index - 1] || null;
    return neighbor ? String(neighbor.getAttribute("data-notification-id") || "") : "";
  }

  function focusNotificationDismiss(id) {
    var ui = notificationsUi;
    if (!id || !ui || !ui.body || typeof ui.body.querySelectorAll !== "function") {
      return false;
    }
    var nodes = ui.body.querySelectorAll('[data-notification-action="dismiss"]');
    for (var index = 0; index < nodes.length; index += 1) {
      if (String(nodes[index].getAttribute("data-notification-id") || "") === String(id)) {
        if (typeof nodes[index].focus === "function") {
          nodes[index].focus({ preventScroll: true });
          return true;
        }
      }
    }
    return false;
  }

  function dismissNotificationFromPanel(id) {
    var ui = notificationsUi;
    var neighbor = notificationDismissNeighbor(id);
    if (!A.dismissNotification(id)) {
      syncNotificationsView();
      return;
    }
    syncNotificationsView();
    if (neighbor && focusNotificationDismiss(neighbor)) {
      return;
    }
    if (notificationsOpen && ui && ui.panel && typeof ui.panel.focus === "function") {
      ui.panel.focus({ preventScroll: true });
    }
  }

  function onNotificationsPanelClick(event) {
    var actionTarget = notificationActionTarget(event);
    if (!actionTarget) {
      return;
    }
    var action = actionTarget.action;
    if (action === "dismiss") {
      if (typeof event.preventDefault === "function") {
        event.preventDefault();
      }
      dismissNotificationFromPanel(actionTarget.id);
      return;
    }
    if (action === "open") {
      // Модифицированный клик оставляем браузеру: ссылка откроется в новой
      // вкладке, а состояние этой страницы не изменится.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      if (typeof event.button === "number" && event.button !== 0) {
        return;
      }
      if (typeof event.preventDefault === "function") {
        event.preventDefault();
      }
      openNotification(actionTarget.id);
      return;
    }
    if (action === "retry" || action === "refresh") {
      if (typeof event.preventDefault === "function") {
        event.preventDefault();
      }
      loadNotifications({ fresh: true });
    }
  }

  function openNotificationsPanel() {
    var ui = notificationsUi;
    if (!ui || notificationsOpen) {
      return;
    }
    notificationsOpen = true;
    ui.panel.hidden = false;
    updateNotificationsBadge();
    renderNotificationsPanel();
    addNotificationsDocumentListeners();
    if (typeof ui.panel.focus === "function") {
      ui.panel.focus({ preventScroll: true });
    }
    loadNotifications({ fresh: false });
  }

  function closeNotificationsPanel(options) {
    if (!notificationsOpen) {
      return;
    }
    var ui = notificationsUi;
    notificationsOpen = false;
    removeNotificationsDocumentListeners();
    if (ui && ui.panel) {
      ui.panel.hidden = true;
    }
    updateNotificationsBadge();
    if (options && options.focus && ui && ui.toggle && typeof ui.toggle.focus === "function") {
      ui.toggle.focus({ preventScroll: true });
    }
  }

  // Вызывается из renderRoute: наблюдатель и панель не переживают переход,
  // но pending сохраняется, если мы уже на целевом маршруте.
  function resetNotificationsForRoute() {
    A.resetNotificationsObserver();
    A.clearNotificationHighlight();
    if (notificationsOpen) {
      closeNotificationsPanel({ focus: false });
    }
    if (notificationsPending && !A.notificationHashMatches(notificationsPending.href)) {
      notificationsPending = null;
    }
  }

  // Загрузка ленты по правилам TTL в comments.js. Прошлая лента остаётся
  // на экране при ошибке; состояние loading показывается только без данных.
  function loadNotifications(options) {
    var fresh = !!(options && options.fresh);
    var reader = A.notificationsReaderClient();
    if (!reader) {
      if (!notificationsFeed) {
        notificationsStatus = "error";
        notificationsError = "Не удалось подключить ленту уведомлений.";
        syncNotificationsView();
      }
      return Promise.resolve(null);
    }
    var sequence = ++notificationsLoadSequence;
    notificationsError = "";
    notificationsStatus = notificationsFeed ? "ready" : "loading";
    syncNotificationsView();

    var request;
    try {
      request = reader.load({ fresh: fresh });
    } catch (error) {
      notificationsStatus = "error";
      notificationsError = A.notificationErrorText(error);
      syncNotificationsView();
      return Promise.resolve(null);
    }
    return Promise.resolve(request).then(function (entry) {
      if (sequence !== notificationsLoadSequence) {
        return entry;
      }
      if (entry && Array.isArray(entry.items)) {
        notificationsFeed = entry;
        notificationsStatus = "ready";
        notificationsError = "";
      } else if (!notificationsFeed) {
        notificationsStatus = "error";
        notificationsError = "Лента уведомлений недоступна.";
      } else {
        notificationsStatus = "ready";
      }
      syncNotificationsView();
      return entry;
    }, function (error) {
      if (sequence !== notificationsLoadSequence) {
        return null;
      }
      notificationsStatus = "error";
      notificationsError = A.notificationErrorText(error);
      syncNotificationsView();
      return null;
    });
  }

  function openNotification(id) {
    var item = A.findNotificationItem(id);
    if (!item) {
      return false;
    }
    var target = A.resolveNotificationTarget(item);
    if (!target || !target.href) {
      return false;
    }
    closeNotificationsPanel({ focus: false });
    notificationsPending = { id: String(item.id), href: target.href };
    if (A.notificationHashMatches(target.href)) {
      A.scrollToPendingNotification();
    } else {
      window.location.hash = target.href;
    }
    return true;
  }

  function handleNotificationsAfterCommentsUpdate(result, error, fresh) {
    if (!result) {
      A.resetNotificationsObserver();
      return;
    }
    A.scrollToPendingNotification();
    A.observeCommentNotifications();
    if (fresh) {
      loadNotifications({ fresh: true });
    }
  }

  function attachNotifications() {
    var toggle = document.getElementById("notifications-toggle");
    var panel = document.getElementById("notifications-panel");
    var body = document.getElementById("notifications-body");
    var dot = document.getElementById("notifications-toggle-dot");
    if (!toggle || !panel || !body) {
      return;
    }
    notificationsUi = { toggle: toggle, panel: panel, body: body, dot: dot || null };
    notificationsOpen = false;
    A.resetNotificationsObserver();
    toggle.addEventListener("click", onNotificationsToggleClick);
    panel.addEventListener("click", onNotificationsPanelClick);
    var reader = A.notificationsReaderClient();
    if (reader) {
      try {
        var cached = reader.read();
        if (cached && Array.isArray(cached.items)) {
          notificationsFeed = cached;
          notificationsStatus = "ready";
          notificationsError = "";
        }
      } catch (error) {}
    }
    syncNotificationsView();
    loadNotifications({ fresh: false });
  }

  // --- exports ---
  Object.defineProperty(A, "notificationsUi", {
    enumerable: true,
    get: function () { return notificationsUi; },
    set: function (value) { notificationsUi = value; },
  });
  Object.defineProperty(A, "notificationsFeed", {
    enumerable: true,
    get: function () { return notificationsFeed; },
    set: function (value) { notificationsFeed = value; },
  });
  Object.defineProperty(A, "notificationsStatus", {
    enumerable: true,
    get: function () { return notificationsStatus; },
    set: function (value) { notificationsStatus = value; },
  });
  Object.defineProperty(A, "notificationsError", {
    enumerable: true,
    get: function () { return notificationsError; },
    set: function (value) { notificationsError = value; },
  });
  Object.defineProperty(A, "notificationsOpen", {
    enumerable: true,
    get: function () { return notificationsOpen; },
    set: function (value) { notificationsOpen = value; },
  });
  Object.defineProperty(A, "notificationsPending", {
    enumerable: true,
    get: function () { return notificationsPending; },
    set: function (value) { notificationsPending = value; },
  });
  Object.defineProperty(A, "notificationsObserver", {
    enumerable: true,
    get: function () { return notificationsObserver; },
    set: function (value) { notificationsObserver = value; },
  });
  Object.defineProperty(A, "notificationsLoadSequence", {
    enumerable: true,
    get: function () { return notificationsLoadSequence; },
    set: function (value) { notificationsLoadSequence = value; },
  });
  A.updateNotificationsBadge = updateNotificationsBadge;
  A.notificationFocusSnapshot = notificationFocusSnapshot;
  A.restoreNotificationFocus = restoreNotificationFocus;
  A.renderNotificationsPanel = renderNotificationsPanel;
  A.syncNotificationsView = syncNotificationsView;
  A.onNotificationsKeydown = onNotificationsKeydown;
  A.onNotificationsPointerDown = onNotificationsPointerDown;
  A.addNotificationsDocumentListeners = addNotificationsDocumentListeners;
  A.removeNotificationsDocumentListeners = removeNotificationsDocumentListeners;
  A.onNotificationsToggleClick = onNotificationsToggleClick;
  A.notificationActionTarget = notificationActionTarget;
  A.notificationDismissNeighbor = notificationDismissNeighbor;
  A.focusNotificationDismiss = focusNotificationDismiss;
  A.dismissNotificationFromPanel = dismissNotificationFromPanel;
  A.onNotificationsPanelClick = onNotificationsPanelClick;
  A.openNotificationsPanel = openNotificationsPanel;
  A.closeNotificationsPanel = closeNotificationsPanel;
  A.resetNotificationsForRoute = resetNotificationsForRoute;
  A.loadNotifications = loadNotifications;
  A.openNotification = openNotification;
  A.handleNotificationsAfterCommentsUpdate = handleNotificationsAfterCommentsUpdate;
  A.attachNotifications = attachNotifications;
})(window);
