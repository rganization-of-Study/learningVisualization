"use strict";

// Индекс для ленты уведомлений: items, старая запись без items и reader.

const test = require("node:test");
const assert = require("node:assert/strict");
const comments = require("../comments.js");
const {
  NOW,
  TTL,
  SCENE_A,
  PAGE_A,
  SCENE_B,
  makeStorage,
  issueBody,
  topIssue,
  makeHarness,
  makeClient,
  ids,
  VALID_ISSUE,
  ONE_COMMENT,
} = require("./helpers/notification-fixtures.js");

test("индекс: items — только валидные comment-Issue, поля корректны", async () => {
  const validNine = topIssue(
    9,
    issueBody(SCENE_B, "", "Текст Issue 9."),
    ["comment"],
    "2026-01-02T10:00:00Z"
  );
  const validThirteen = topIssue(
    13,
    issueBody("", PAGE_A, "Текст Issue 13."),
    ["comment"],
    "2026-01-03T10:00:00Z"
  );
  const noLabel = topIssue(
    8,
    issueBody(SCENE_A, PAGE_A),
    ["bug"],
    "2026-01-04T10:00:00Z"
  );
  const pullRequest = topIssue(
    10,
    issueBody(SCENE_A, PAGE_A),
    ["comment"],
    "2026-01-05T10:00:00Z",
    { pull_request: { url: "https://api.github.com/repos/o/r/pulls/10" } }
  );
  const noBinding = topIssue(
    11,
    "Просто комментарий без привязки к фрагменту.",
    ["comment"],
    "2026-01-06T10:00:00Z"
  );
  const harness = makeHarness({
    searchPages: [
      { next: true, items: [VALID_ISSUE, noLabel, pullRequest, noBinding, validNine] },
      { items: [validThirteen, Object.assign({}, VALID_ISSUE)] },
    ],
  });
  const storage = makeStorage();
  const client = makeClient({
    storage: storage,
    fetchImpl: harness.fetchImpl,
    now: function () {
      return NOW;
    },
  });
  const entry = await client.loadCommentIndex();

  assert.deepEqual(entry.items.map(function (item) { return item.issueNumber; }), [5, 9, 13]);
  assert.equal(entry.total, 3);
  assert.equal(entry.complete, true);
  assert.equal(entry.storedAt, NOW);
  // Поля счётчиков и прежние ключи записи не изменились.
  assert.equal(entry.pageIds[PAGE_A], 2);
  assert.equal(entry.files[SCENE_A], 1);
  assert.equal(entry.pairs[PAGE_A + "\n" + SCENE_A], 1);

  assert.deepEqual(entry.items[0], {
    id: "issue:5",
    kind: "issue",
    issueNumber: 5,
    commentId: null,
    pageId: PAGE_A,
    sceneFile: SCENE_A,
    title: "[comment] Тема 5",
    author: "user5",
    authorUrl: "https://github.com/user5",
    avatarUrl: "https://avatars.githubusercontent.com/u/5?v=4",
    createdAt: "2026-01-01T10:00:00Z",
    updatedAt: "2026-01-01T12:00:00Z",
    url: "https://github.com/o/r/issues/5",
    text: "Текст Issue 5.",
  });
  assert.equal(entry.items[1].pageId, "");
  assert.equal(entry.items[1].sceneFile, SCENE_B);
  assert.equal(entry.items[2].pageId, PAGE_A);
  assert.equal(entry.items[2].sceneFile, "");
  for (const item of entry.items) {
    assert.equal(item.kind, "issue");
    assert.equal(item.commentId, null);
  }
  assert.equal(entry.items.some(function (item) {
    return [8, 10, 11].indexOf(item.issueNumber) !== -1;
  }), false);

  // items попадают в sessionStorage-кеш индекса.
  const cached = comments.createCommentsClient({
    owner: "o",
    repo: "r",
    commentsLabel: "comment",
    storage: storage,
    fetchImpl: function () {
      throw new Error("сеть не должна понадобиться");
    },
    now: function () {
      return NOW;
    },
  }).readCommentIndex();
  assert.deepEqual(cached.items.map(function (item) { return item.issueNumber; }), [5, 9, 13]);
});

test("лента: старая запись индекса без items приводит к fresh-перезапросу", async () => {
  const storage = makeStorage();
  const oldEntry = {
    storedAt: NOW,
    complete: true,
    total: 1,
    pageIds: { [PAGE_A]: 1 },
    files: { [SCENE_A]: 1 },
    pairs: { [PAGE_A + "\n" + SCENE_A]: 1 },
  };
  storage.setItem("demo.comments.index.v1:o/r:comment", JSON.stringify(oldEntry));
  const harness = makeHarness({
    searchPages: [{ items: [VALID_ISSUE] }],
    commentPages: [{ items: [ONE_COMMENT] }],
  });
  const client = makeClient({
    storage: storage,
    storagePrefix: "demo",
    fetchImpl: harness.fetchImpl,
    now: function () {
      return NOW;
    },
  });

  // Старая запись всё ещё валидна для счётчиков и читается без сети...
  const old = await client.loadCommentIndex();
  assert.equal(harness.calls.length, 0);
  assert.equal(old.items, undefined);
  assert.equal(client.readCommentIndex().total, 1);
  assert.equal(client.indexedCount(PAGE_A, SCENE_A), 1);

  // ...но лента без items перезапрашивает индекс с fresh и получает элементы.
  const entry = await client.loadNotificationFeed();
  assert.equal(harness.calls.length, 2);
  assert.equal(new URL(harness.calls[0]).pathname, "/search/issues");
  assert.equal(new URL(harness.calls[1]).pathname, "/repos/o/r/issues/comments");
  assert.deepEqual(ids(entry.items), ["comment:501", "issue:5"]);
  assert.equal(entry.complete, true);
  assert.equal(client.readCommentIndex().items.length, 1);
  assert.equal(
    JSON.parse(storage.getItem("demo.notifications.v1:o/r:comment")).items.length,
    2
  );
});

test("reader: createNotificationsReader читает ленту и получает лимит из config", async () => {
  const storage = makeStorage();
  const harness = makeHarness({
    searchPages: [{ items: [VALID_ISSUE] }],
    commentPages: [{ items: [ONE_COMMENT], next: true }],
  });
  const none = comments.createNotificationsReader({}, {
    storage: storage,
    fetchImpl: harness.fetchImpl,
    now: function () {
      return NOW;
    },
  });
  assert.equal(none.read(), null);
  assert.equal(await none.load(), null);
  assert.equal(harness.calls.length, 0);

  const config = {
    owner: "o",
    repo: "r",
    storagePrefix: "demo",
    commentsLabel: "comment",
    cacheTtlMs: TTL,
    comments: {
      cacheTtlMs: TTL,
      notificationsPageLimit: 1,
      indexPageLimit: 5,
      perPage: 100,
    },
  };
  const reader = comments.createNotificationsReader(config, {
    storage: storage,
    fetchImpl: harness.fetchImpl,
    now: function () {
      return NOW;
    },
  });
  assert.equal(reader.read(), null);
  const entry = await reader.load();
  assert.equal(entry.commentsComplete, false, "config.comments.notificationsPageLimit=1");
  assert.deepEqual(ids(entry.items), ["comment:501", "issue:5"]);
  assert.equal(reader.read().items.length, 2);
  assert.equal(
    harness.calls.filter(function (url) {
      return new URL(url).pathname === "/repos/o/r/issues/comments";
    }).length,
    1
  );
});
