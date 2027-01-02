"use strict";

// Уведомления: состояние read/dismissed, разметка панели, поиск цели
// уведомления и отметка о прочтении только по реальной видимости в окне.

const test = require("node:test");
const assert = require("node:assert/strict");

const { readSite } = require("./helpers/app-source.js");
const {
  makeSandbox,
  makeData,
  makeNotification,
  makeObserverNode,
  makeHighlightNode,
  makeFakeObserverClass,
  installWidget,
  plain,
} = require("./helpers/notifications-fixtures.js");

test("состояние: read/dismiss/unread, скрытые не считаются, ключ не входит в историю", () => {
  const { A, storage } = makeSandbox();
  const items = [
    makeNotification("issue:1"),
    makeNotification("comment:2"),
    makeNotification("comment:3"),
  ];

  assert.equal(A.NOTIFICATION_STATE_KEY, A.storageKey("notificationState"));
  const ignored = Array.from(A.HISTORY_IGNORED_KEYS);
  assert.ok(ignored.indexOf(A.NOTIFICATION_STATE_KEY) !== -1, "ключ должен игнорироваться историей");
  assert.equal(Array.from(A.HISTORY_DATA_KEYS).indexOf(A.NOTIFICATION_STATE_KEY), -1);
  assert.equal(Object.prototype.hasOwnProperty.call(A.HISTORY_KEY_LABELS, A.NOTIFICATION_STATE_KEY), false);

  assert.equal(A.notificationUnreadCount(A.readNotificationState(), items), 3);
  assert.equal(A.markNotificationRead("issue:1"), true);
  assert.equal(A.markNotificationRead("issue:1"), false, "повторное чтение не пишет заново");
  let state = A.readNotificationState();
  assert.deepEqual(plain(state.read), { "issue:1": true });
  assert.equal(A.notificationUnreadCount(state, items), 2);

  assert.equal(A.dismissNotification("comment:2"), true);
  assert.equal(A.dismissNotification("comment:2"), false);
  state = A.readNotificationState();
  assert.deepEqual(plain(state.dismissed), { "comment:2": true });
  assert.equal(A.notificationUnreadCount(state, items), 1, "скрытое не считается непрочитанным");
  assert.deepEqual(
    Array.from(A.visibleNotificationItems(items, state)).map(function (item) { return item.id; }),
    ["issue:1", "comment:3"]
  );
  assert.equal(A.markNotificationRead("comment:2"), false, "скрытое не отмечается прочитанным");
  assert.equal(A.readNotificationState().read["comment:2"], undefined);

  assert.deepEqual(JSON.parse(storage.raw("notificationState")), {
    read: { "issue:1": true },
    dismissed: { "comment:2": true },
  });
});

test("состояние: битые значения нормализуются, кеш не мутируется", () => {
  const initial = JSON.stringify({
    read: { ok: true, text: "yes", no: false },
    dismissed: { hidden: true, array: [] },
    extra: "x",
  });
  const { A } = makeSandbox({ initialStorage: { notificationState: initial } });
  const state = A.readNotificationState();
  assert.deepEqual(plain(state.read), { ok: true });
  assert.deepEqual(plain(state.dismissed), { hidden: true });

  state.read.ok = false;
  assert.equal(A.readNotificationState().read.ok, true, "чтение отдаёт свежую нормализованную копию");
  assert.deepEqual(plain(A.normalizeNotificationState(null)), { read: {}, dismissed: {} });
  assert.deepEqual(plain(A.normalizeNotificationState([1, 2, 3])), { read: {}, dismissed: {} });

  const broken = makeSandbox({ initialStorage: { notificationState: "{not json" } });
  assert.deepEqual(plain(broken.A.readNotificationState()), { read: {}, dismissed: {} });
});

test("разметка уведомления: экранирование, точка только у непрочитанного, скрытие отдельной кнопкой", () => {
  const { sandbox, A } = makeSandbox();
  sandbox.LEARNING_COMMENTS = {
    formatDateTime(value) {
      return value ? "2 января 2027, 10:00" : "";
    },
  };
  const item = makeNotification('comment:2"><img src=x onerror=alert(1)>', {
    title: "<script>alert('title')</script>",
    author: '"><b>author</b>',
    text: '<img src=x onerror="alert(1)"> обычный текст',
    createdAt: "2027-01-02T10:00:00Z",
  });
  const href = "#/subject/math/limits/00_intro";
  const unread = A.notificationItemHtml(item, { unread: true, href });

  assert.doesNotMatch(unread, /<script|<img|<b>author<\/b>/i);
  assert.match(unread, /&lt;script&gt;alert\(&#39;title&#39;\)&lt;\/script&gt;/);
  assert.match(unread, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt; обычный текст/);
  assert.match(unread, /class="notification-dot" aria-hidden="true"/);
  assert.match(unread, /class="notification-item is-unread"/);
  assert.match(unread, /<time class="notification-time" datetime="2027-01-02T10:00:00Z">2 января 2027, 10:00<\/time>/);
  assert.match(unread, /aria-label="Скрыть уведомление"/);
  assert.match(unread, /data-notification-action="dismiss"/);

  const anchor = /<a\b[^>]*>[\s\S]*?<\/a>/.exec(unread);
  assert.ok(anchor, "должна быть ссылка открытия");
  assert.equal(/notification-dismiss|data-notification-action="dismiss"/.test(anchor[0]), false,
    "кнопка скрытия не вложена в ссылку");
  assert.ok(unread.indexOf("</a>") < unread.indexOf('data-notification-action="dismiss"'),
    "кнопка скрытия идёт после ссылки — это порядок табуляции для оверлея");
  assert.doesNotMatch(unread, /<li class="[^"]*is-unavailable/,
    "доступная строка не помечается недоступной");

  const read = A.notificationItemHtml(item, { unread: false, href });
  assert.doesNotMatch(read, /notification-dot/);
  assert.doesNotMatch(read, /is-unread/);
  assert.match(read, /aria-label="Скрыть уведомление"/, "прочитанное всё ещё можно скрыть");

  const unavailable = A.notificationItemHtml(item, { unread: false, href: "" });
  assert.match(unavailable, /<li class="notification-item is-unavailable"/,
    "класс на <li> отключает hover-плашку недоступной строки");
  assert.match(unavailable, /notification-open is-unavailable/);
  assert.doesNotMatch(unavailable, /data-notification-action="open"/);
  assert.match(unavailable, /data-notification-action="dismiss"/);
  assert.match(unavailable, /Фрагмент недоступен/);
});

test("разметка панели: загрузка, пустота, ошибка с «Повторить» и неполные данные", () => {
  const { sandbox, A } = makeSandbox();
  const state = { read: {}, dismissed: {} };
  const base = { notificationState: state };
  assert.match(
    A.renderNotificationsBody(Object.assign({ status: "loading", feed: null }, base)),
    /Загружаем уведомления/
  );
  assert.match(
    A.renderNotificationsBody(Object.assign({ status: "ready", feed: { complete: true, items: [] } }, base)),
    /Нет уведомлений/
  );
  const error = A.renderNotificationsBody(Object.assign(
    { status: "error", error: "Сбой <b>сети</b>", feed: null }, base
  ));
  assert.match(error, /Не удалось загрузить уведомления/);
  assert.match(error, /Сбой &lt;b&gt;сети&lt;\/b&gt;/);
  assert.match(error, /data-notification-action="retry"[\s\S]*?Повторить/);
  assert.doesNotMatch(error, /Нет уведомлений/);

  const item = makeNotification("issue:5");
  sandbox.LEARNING_COMMENTS = { formatDateTime() { return ""; } };
  const stale = A.renderNotificationsBody(Object.assign({
    status: "error",
    error: "Сеть недоступна",
    feed: { complete: true, items: [item] },
    resolveTarget() { return { href: "#/subject/math/limits/00_intro" }; },
  }, base));
  assert.match(stale, /Повторить/);
  assert.match(stale, /notification-item/, "прошлая лента не удаляется при ошибке");

  const incomplete = A.renderNotificationsBody(Object.assign({
    status: "ready",
    feed: { complete: false, items: [item] },
    resolveTarget() { return { href: "#/subject/math/limits/00_intro" }; },
  }, base));
  assert.match(incomplete, /не вся лента/);
  assert.doesNotMatch(incomplete, /Повторить/, "неполные данные — не ошибка");
  assert.match(incomplete, /notification-item/);

  const readState = { read: { "issue:5": true }, dismissed: {} };
  const readOnly = A.renderNotificationsBody({
    status: "ready",
    feed: { complete: true, items: [item] },
    notificationState: readState,
    resolveTarget() { return { href: "#/subject/math/limits/00_intro" }; },
  });
  assert.match(readOnly, /notification-item/);
  assert.doesNotMatch(readOnly, /notification-dot/);
});

test("цель уведомления: page_id переживает локальный порядок и переименование, legacy sceneFile тоже находится", () => {
  const data = makeData();
  const subject = data.subjects[0];
  const conspect = subject.conspectuses[0];
  const scene = conspect.scenes[0];
  scene._orderPrefix = "07_";
  const { A } = makeSandbox({
    initialStorage: {
      sceneMetaEdits: JSON.stringify({ [scene.file]: { id: "renamed" } }),
    },
  });
  A.data = data;

  assert.equal(A.effectiveSceneId(scene), "07_renamed");
  assert.ok(!A.findScene(conspect, "00_intro"), "по effective id исходный id уже не находится");

  const byPageId = A.resolveNotificationTarget({
    pageId: "scene:math/limits/00_intro",
    sceneFile: "",
  }, data);
  assert.ok(byPageId);
  assert.equal(byPageId.subject, subject);
  assert.equal(byPageId.conspect, conspect);
  assert.equal(byPageId.scene, scene);
  assert.equal(byPageId.href, "#/subject/math/limits/07_renamed");

  const byLegacyFile = A.resolveNotificationTarget({
    pageId: "",
    sceneFile: scene.file,
  });
  assert.ok(byLegacyFile);
  assert.equal(byLegacyFile.scene, scene);
  assert.equal(byLegacyFile.href, byPageId.href);

  const fallbackByFile = A.resolveNotificationTarget({
    pageId: "scene:math/limits/99_missing",
    sceneFile: scene.file,
  });
  assert.ok(fallbackByFile, "если page_id не найден, ищем по старому scene.file");

  assert.equal(
    A.resolveNotificationTarget({ pageId: "scene:math/limits/99_missing", sceneFile: "data/nope.py" }, data),
    null
  );
  assert.equal(A.resolveNotificationTarget({ pageId: "not-a-page-id", sceneFile: "" }, data), null);
  assert.equal(A.resolveNotificationTarget(null, data), null);
});

test("видимость: IntersectionObserver отмечает только пересекающиеся якоря и отключается при уходе", () => {
  const { sandbox, A } = makeSandbox();
  const { nodes } = installWidget(sandbox, ["issue:5", "comment:2"]);
  const fake = makeFakeObserverClass();
  sandbox.IntersectionObserver = fake.FakeIntersectionObserver;

  assert.deepEqual(plain(A.readNotificationState()), { read: {}, dismissed: {} });
  A.observeCommentNotifications();
  const observer = fake.instances[0];
  assert.ok(observer);
  assert.equal(observer.options.threshold, 0, "порог 0: виден даже край длинного комментария");
  assert.deepEqual(Array.from(observer.observed), nodes);
  assert.deepEqual(plain(A.readNotificationState()), { read: {}, dismissed: {} },
    "одна установка наблюдателя ничего не читает");

  observer.trigger([{ isIntersecting: false, target: nodes[0] }]);
  assert.deepEqual(plain(A.readNotificationState()), { read: {}, dismissed: {} });

  observer.trigger([{ isIntersecting: true, target: nodes[1] }]);
  assert.deepEqual(plain(A.readNotificationState().read), { "comment:2": true });
  assert.equal(A.notificationUnreadCount(A.readNotificationState(), [
    makeNotification("issue:5"), makeNotification("comment:2"),
  ]), 1);

  A.resetNotificationsObserver();
  assert.equal(observer.disconnected, true);
  assert.equal(A.notificationsObserver, null);
  observer.trigger([{ isIntersecting: true, target: nodes[0] }]);
  assert.equal(A.readNotificationState().read["issue:5"], undefined,
    "устаревший наблюдатель после отключения не читает");
});

test("видимость: без IntersectionObserver — запасная проверка getBoundingClientRect", () => {
  const { sandbox, A } = makeSandbox();
  const { nodes } = installWidget(sandbox, ["issue:5", "comment:2", "comment:3"]);
  nodes[0].getBoundingClientRect = function () {
    return { top: 10, bottom: 30, left: 10, right: 200, width: 190, height: 20 };
  };
  nodes[1].getBoundingClientRect = function () {
    return { top: 700, bottom: 720, left: 10, right: 200, width: 190, height: 20 };
  };
  nodes[2].getBoundingClientRect = function () {
    return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 };
  };
  assert.equal(typeof sandbox.IntersectionObserver, "undefined");
  A.observeCommentNotifications();
  assert.deepEqual(plain(A.readNotificationState().read), { "issue:5": true });
  assert.equal(A.notificationsObserver, null);
});

test("видимость: вне страницы фрагмента наблюдатель не создаётся", () => {
  const { sandbox, A } = makeSandbox();
  installWidget(sandbox, ["issue:5"]);
  sandbox.location.hash = "#/subject/math/limits";
  const fake = makeFakeObserverClass();
  sandbox.IntersectionObserver = fake.FakeIntersectionObserver;
  A.observeCommentNotifications();
  assert.equal(fake.instances.length, 0);
  assert.equal(A.notificationsObserver, null);
  assert.deepEqual(plain(A.readNotificationState()), { read: {}, dismissed: {} });
});

test("клик не ставит read, pending переживает целевой маршрут и сбрасывается на чужом", () => {
  const { sandbox, A } = makeSandbox();
  A.data = makeData();
  sandbox.location = { hash: "#/" };
  A.notificationsFeed = { complete: true, items: [makeNotification("issue:5")] };

  assert.equal(A.openNotification("issue:5"), true);
  assert.deepEqual(plain(A.notificationsPending), {
    id: "issue:5",
    href: "#/subject/math/limits/00_intro",
  });
  assert.equal(sandbox.location.hash, "#/subject/math/limits/00_intro");
  assert.deepEqual(plain(A.readNotificationState()), { read: {}, dismissed: {} },
    "переход по уведомлению сам по себе не отмечает прочитанным");

  // Целевой маршрут: pending сохраняется до готовности виджета.
  A.resetNotificationsForRoute();
  assert.deepEqual(plain(A.notificationsPending), {
    id: "issue:5",
    href: "#/subject/math/limits/00_intro",
  });
  // Чужой маршрут: устаревший pending очищается.
  sandbox.location.hash = "#/history";
  A.resetNotificationsForRoute();
  assert.equal(A.notificationsPending, null);
});

test("прокрутка к якорю: scrollIntoView({block:center, behavior:auto}), затем pending снят", () => {
  const { sandbox, A } = makeSandbox();
  const anchor = makeHighlightNode("issue:5");
  const widget = { contains(node) { return node === anchor; } };
  sandbox.document = {
    getElementById(id) {
      if (id === "comments-widget") return widget;
      if (id === "comment-issue-5") return anchor;
      return null;
    },
  };
  sandbox.location = { hash: "#/subject/math/limits/00_intro" };
  sandbox.LEARNING_COMMENTS = {
    notificationAnchorId(id) {
      return id === "issue:5" ? "comment-issue-5" : "comment-" + id;
    },
  };
  A.notificationsPending = { id: "issue:5", href: "#/subject/math/limits/00_intro" };
  assert.equal(A.scrollToPendingNotification(), true);
  assert.equal(A.notificationsPending, null);
  assert.deepEqual(plain(anchor._scrollCalls), [{ block: "center", behavior: "auto" }]);
  assert.equal(A.NOTIFICATION_HIGHLIGHT_CLASS, "is-notification-target");
  assert.equal(A.NOTIFICATION_HIGHLIGHT_MS, 1400);
  assert.equal(anchor.classList.contains("is-notification-target"), true,
    "выбранная цель подсвечивается сразу после прокрутки");
  assert.equal(A.notificationHighlightNode, anchor);
  assert.deepEqual(plain(A.readNotificationState()), { read: {}, dismissed: {} },
    "прокрутка не заменяет наблюдатель видимости");
});

test("интеграция: кнопка между коммитом и темой, панель не модальная", () => {
  const html = readSite("index.html");
  const commit = html.indexOf('id="commit-toggle"');
  const notifications = html.indexOf('id="notifications-toggle"');
  const theme = html.indexOf('id="theme-toggle"');
  assert.ok(commit !== -1 && notifications !== -1 && theme !== -1);
  assert.ok(commit < notifications && notifications < theme,
    "кнопка уведомлений — строго между коммитом и темой");

  const buttonStart = html.lastIndexOf("<button", notifications);
  const buttonEnd = html.indexOf("</button>", notifications);
  const button = html.slice(buttonStart, buttonEnd);
  assert.match(button, /aria-label="Уведомления"/);
  assert.match(button, /aria-haspopup="true"/);
  assert.match(button, /aria-expanded="false"/);
  assert.match(button, /aria-controls="notifications-panel"/);
  assert.match(button, /data-longhint="/);
  assert.doesNotMatch(button, /\btitle=/, "у data-longhint не должно быть нативного title");
  assert.match(button, /<svg[^>]*aria-hidden="true"/);
  assert.match(button, /id="notifications-toggle-dot"[^>]*hidden/);
  const visibleText = button
    .replace(/<svg[\s\S]*?<\/svg>/g, "")
    .replace(/<[^>]+>/g, "")
    .trim();
  assert.equal(visibleText, "", "у кнопки нет видимой подписи");

  const panelStart = html.indexOf('id="notifications-panel"');
  const panel = html.slice(html.lastIndexOf("<div", panelStart), html.indexOf(">", panelStart) + 1);
  assert.match(panel, /role="dialog"/);
  assert.match(panel, /aria-label="Уведомления"/);
  assert.match(panel, /\bhidden\b/);
  assert.doesNotMatch(panel, /aria-modal/);
  assert.match(panel, /tabindex="-1"/);

  assert.ok(html.indexOf('app/notifications-state.js') < html.indexOf('app/comments-integration.js'));
  assert.ok(html.indexOf('app/notifications-view.js') < html.indexOf('app/comments-integration.js'));
  assert.ok(html.indexOf('app/notifications.js') < html.indexOf('app/comments-integration.js'));
  assert.match(html, /<link rel="stylesheet" href="styles\/notifications.css">/);

  const css = readSite("styles/notifications.css");
  assert.match(css, /\.notifications-panel\[hidden\][\s\S]*?display:\s*none/);
  assert.match(css, /\.notifications-panel \{[\s\S]*?position:\s*absolute/);
  assert.match(css, /\.notifications-panel \{[\s\S]*?max-height:/);
  assert.match(css, /\.notifications-body \{[\s\S]*?overflow-y:\s*auto/);
});

test("интеграция: bootstrap, роутер и виджет комментариев подключают уведомления", () => {
  const app = readSite("app.js");
  const router = readSite("app/router.js");
  const comments = readSite("app/comments-integration.js");
  assert.match(app, /A\.attachNotifications\(\);/);
  assert.match(app, /A\.clearStoreCache\(\);[\s\S]*?A\.syncNotificationsView\(\);/);
  assert.match(router, /function renderRoute\(\) \{[\s\S]*?A\.resetNotificationsForRoute\(\);/);
  assert.match(comments, /function destroyCommentsWidget\(\) \{[\s\S]*?A\.resetNotificationsObserver\(\);/);
  assert.match(comments, /A\.handleNotificationsAfterCommentsUpdate\(result, error, fresh\);/);
});
