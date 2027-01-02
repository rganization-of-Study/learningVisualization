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

test("CSS подсветки: @keyframes, класс цели, длительность и reduced-motion", () => {
  const css = readSite("styles/notifications.css");
  const view = readSite("app/notifications-view.js");
  assert.match(css, /@keyframes notification-target-highlight \{/);
  assert.match(css, /@keyframes notification-target-highlight \{[\s\S]*?background-color:\s*var\(--accent-soft\)/);
  assert.match(css, /@keyframes notification-target-highlight \{[\s\S]*?box-shadow:\s*0 0 0 2px var\(--accent\)/);
  assert.match(css, /\.is-notification-target \{[\s\S]*?animation:\s*notification-target-highlight 1\.4s/);
  assert.match(css, /\.comment-issue-body\.is-notification-target \{[\s\S]*?--notification-target-base/);
  assert.match(css, /\.comment-answer\.is-notification-target \{[\s\S]*?--notification-target-base/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.is-notification-target \{[\s\S]*?animation:\s*none/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?background-color:\s*var\(--accent-soft\)/);
  assert.match(view, /NOTIFICATION_HIGHLIGHT_MS = 1400;/);
});
