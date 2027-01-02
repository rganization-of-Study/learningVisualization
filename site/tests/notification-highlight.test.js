"use strict";

// Подсветка цели, открытой из уведомления: класс is-notification-target
// добавляется только после успешной прокрутки, снимается таймером и не
// является отметкой о прочтении.

const test = require("node:test");
const assert = require("node:assert/strict");

const { readSite } = require("./helpers/app-source.js");
const {
  makeSandbox,
  makeHighlightNode,
  makeFakeObserverClass,
  makeTimers,
  plain,
} = require("./helpers/notifications-fixtures.js");

const TARGET_HASH = "#/subject/math/limits/00_intro";

function installAnchorWidget(sandbox, nodes) {
  const widget = {
    contains(node) { return nodes.indexOf(node) !== -1; },
    querySelectorAll(selector) { return selector === "[data-notification-id]" ? nodes : []; },
  };
  sandbox.document = {
    getElementById(id) {
      if (id === "comments-widget") return widget;
      if (id === "comment-issue-5") return nodes[0];
      if (id === "comment-2") return nodes[1];
      return null;
    },
  };
  sandbox.location = { hash: TARGET_HASH };
  sandbox.LEARNING_COMMENTS = {
    notificationAnchorId(id) {
      return id === "issue:5" ? "comment-issue-5" : "comment-" + id.slice("comment:".length);
    },
  };
  return widget;
}

test("подсветка: таймер снимает класс, повторный выбор перезапускает анимацию", () => {
  const timers = makeTimers();
  const { sandbox, A } = makeSandbox({ timers });
  const first = makeHighlightNode("issue:5");
  const second = makeHighlightNode("comment:2");
  installAnchorWidget(sandbox, [first, second]);

  assert.equal(A.scrollToPendingNotification(), false, "без клика прокручивать нечего");
  assert.equal(first._classes.length, 0, "обычная загрузка не подсвечивает цель");
  assert.equal(timers.pending.length, 0);

  A.notificationsPending = { id: "issue:5", href: TARGET_HASH };
  assert.equal(A.scrollToPendingNotification(), true);
  assert.equal(first.classList.contains("is-notification-target"), true);
  assert.equal(timers.pending.length, 1);
  assert.equal(timers.pending[0].delay, A.NOTIFICATION_HIGHLIGHT_MS);
  const firstTimer = timers.pending[0].id;

  // Повторный клик по тому же уведомлению: класс остаётся на месте, старый
  // таймер очищается, ставится новый — анимация начинается заново.
  A.notificationsPending = { id: "issue:5", href: TARGET_HASH };
  assert.equal(A.scrollToPendingNotification(), true);
  assert.equal(first.classList.contains("is-notification-target"), true);
  assert.deepEqual(timers.cleared, [firstTimer]);
  assert.equal(timers.pending.length, 1);
  assert.notEqual(timers.pending[0].id, firstTimer);
  const secondTimer = timers.pending[0].id;

  // Другая цель: прошлый класс снимается сразу, подсвечивается только новый.
  A.notificationsPending = { id: "comment:2", href: TARGET_HASH };
  assert.equal(A.scrollToPendingNotification(), true);
  assert.equal(first.classList.contains("is-notification-target"), false);
  assert.equal(second.classList.contains("is-notification-target"), true);
  assert.deepEqual(timers.cleared, [firstTimer, secondTimer]);

  timers.runAll();
  assert.equal(second.classList.contains("is-notification-target"), false);
  assert.equal(A.notificationHighlightNode, null);
  assert.equal(A.notificationHighlightTimer, null);
});

test("подсветка: смена маршрута снимает класс и не оставляет таймер", () => {
  const timers = makeTimers();
  const { sandbox, A } = makeSandbox({ timers });
  const anchor = makeHighlightNode("issue:5");
  installAnchorWidget(sandbox, [anchor]);
  A.notificationsPending = { id: "issue:5", href: TARGET_HASH };
  assert.equal(A.scrollToPendingNotification(), true);
  assert.equal(anchor.classList.contains("is-notification-target"), true);
  assert.equal(timers.pending.length, 1);

  // renderRoute уводит на другой маршрут: pending уже снят, но подсветка и
  // её таймер не должны пережить переход.
  sandbox.location = { hash: "#/subject/math/limits" };
  A.resetNotificationsForRoute();
  assert.equal(anchor.classList.contains("is-notification-target"), false);
  assert.equal(A.notificationHighlightNode, null);
  assert.equal(timers.pending.length, 0);
  assert.deepEqual(plain(A.readNotificationState()), { read: {}, dismissed: {} },
    "подсветка не ставит отметку о прочтении");
});

test("подсветка: issue:N — вся карточка .comment-issue, comment:<id> — строка .comment-answer", () => {
  const timers = makeTimers();
  const { sandbox, A } = makeSandbox({ timers });
  const card = makeHighlightNode("issue:5", ["comment-issue"]);
  const body = makeHighlightNode("issue:5", ["comment-issue-body"]);
  const answer = makeHighlightNode("comment:2", ["comment-answer"]);
  body.closest = function (selector) {
    return selector === ".comment-issue" ? card : null;
  };
  installAnchorWidget(sandbox, [body, answer]);

  assert.equal(A.notificationHighlightTarget(body), card,
    "якорь верхнего комментария подсвечивает свою карточку");
  assert.equal(A.notificationHighlightTarget(answer), answer,
    "ответ подсвечивается сам");
  assert.equal(A.notificationHighlightTarget(null), null);
  const orphan = makeHighlightNode("issue:9", ["comment-issue-body"]);
  orphan.closest = function () { return null; };
  assert.equal(A.notificationHighlightTarget(orphan), orphan,
    "без ближайшей карточки безопасно остаётся сам якорь");

  // Read-логика не изменилась: якоря и наблюдатель работают по
  // [data-notification-id] на теле верхнего комментария и на ответе.
  assert.equal(A.findNotificationAnchor("issue:5"), body);
  const fake = makeFakeObserverClass();
  sandbox.IntersectionObserver = fake.FakeIntersectionObserver;
  A.observeCommentNotifications();
  assert.deepEqual(Array.from(fake.instances[0].observed), [body, answer],
    "наблюдатель видимости по-прежнему смотрит на якоря, а не на карточку");
  assert.equal(fake.instances[0].observed.indexOf(card), -1);

  A.notificationsPending = { id: "issue:5", href: TARGET_HASH };
  assert.equal(A.scrollToPendingNotification(), true);
  assert.deepEqual(plain(body._scrollCalls), [{ block: "center", behavior: "auto" }],
    "прокрутка остаётся к верхнему комментарию");
  assert.deepEqual(plain(card._scrollCalls), []);
  assert.equal(card.classList.contains("is-notification-target"), true,
    "класс попадает на всю карточку вместе с блоком ответов");
  assert.equal(body.classList.contains("is-notification-target"), false,
    "тело верхнего комментария отдельно не подсвечивается");
  assert.equal(answer.classList.contains("is-notification-target"), false);
  assert.equal(A.notificationHighlightNode, card);
  assert.deepEqual(plain(A.readNotificationState()), { read: {}, dismissed: {} },
    "подсветка карточки не ставит read");

  A.notificationsPending = { id: "comment:2", href: TARGET_HASH };
  assert.equal(A.scrollToPendingNotification(), true);
  assert.equal(answer.classList.contains("is-notification-target"), true,
    "уведомление об ответе подсвечивает свою строку .comment-answer");
  assert.equal(card.classList.contains("is-notification-target"), false);
  assert.equal(body.classList.contains("is-notification-target"), false);
  assert.equal(A.notificationHighlightNode, answer);
});

test("CSS подсветки: @keyframes, класс цели, длительность и reduced-motion", () => {
  const css = readSite("styles/notifications.css");
  const view = readSite("app/notifications-view.js");
  assert.match(css, /@keyframes notification-target-highlight \{/);
  assert.match(css, /@keyframes notification-target-highlight \{[\s\S]*?background-color:\s*var\(--accent-soft\)/);
  assert.match(css, /@keyframes notification-target-highlight \{[\s\S]*?box-shadow:\s*0 0 0 2px var\(--accent\)/);
  assert.match(css, /\.is-notification-target \{[\s\S]*?animation:\s*notification-target-highlight 1\.4s/);
  assert.match(css, /\.comment-issue\.is-notification-target \{[\s\S]*?--notification-target-base:\s*var\(--card-bg\)/);
  assert.match(css, /\.comment-issue\.is-notification-target \{[\s\S]*?border-radius:\s*var\(--radius\)/);
  assert.match(css, /\.comment-issue\.is-notification-target \.comment-answer \{[\s\S]*?background-color:\s*transparent/,
    "фон строк ответов не перекрывает заливку карточки");
  assert.match(css, /\.comment-answer\.is-notification-target \{[\s\S]*?--notification-target-base:\s*var\(--bg\)/);
  assert.match(css, /\.comment-answer\.is-notification-target \{[\s\S]*?border-radius:\s*8px/);
  assert.doesNotMatch(css, /\.comment-issue-body\.is-notification-target/,
    "старый контракт подсветки тела комментария удалён");
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.is-notification-target \{[\s\S]*?animation:\s*none/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?background-color:\s*var\(--accent-soft\)/);
  assert.match(view, /NOTIFICATION_HIGHLIGHT_MS = 1400;/);
});
