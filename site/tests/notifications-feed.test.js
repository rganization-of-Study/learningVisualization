"use strict";

// Лента уведомлений о комментариях: объединение верхних комментариев и
// ответов, TTL-кеш, дедупликация запросов, лимиты страниц и разметка якорей.

const test = require("node:test");
const assert = require("node:assert/strict");
const comments = require("../comments.js");
const notifications = require("../comments/client-notifications.js");
const {
  NOW,
  TTL,
  SCENE_A,
  PAGE_A,
  SCENE_B,
  PAGE_B,
  makeStorage,
  issueBody,
  topIssue,
  repositoryComment,
  makeHarness,
  makeClient,
  ids,
  VALID_ISSUE,
  ONE_COMMENT,
} = require("./helpers/notification-fixtures.js");

test("лента: верхние комментарии + ответы, фильтр чужих Issue, сортировка и поля", async () => {
  const issueNine = topIssue(
    9,
    issueBody(SCENE_B, PAGE_B, "Текст Issue nine."),
    ["comment"],
    "2026-01-02T10:00:00Z",
    { title: "Issue nine" }
  );
  const five = Object.assign({}, VALID_ISSUE, { title: "Issue five" });
  const commentPage = [
    repositoryComment(502, 5, "2026-01-05T10:00:00Z", "Ответ 502."),
    repositoryComment(501, 5, "2026-01-03T10:00:00Z", "Ответ 501.", {
      updated_at: "2026-01-03T11:00:00Z",
    }),
    repositoryComment(901, 9, "2026-01-03T10:00:00Z", "Ответ 901."),
    repositoryComment(777, 77, "2026-01-06T10:00:00Z", "Чужая Issue."),
    Object.assign(repositoryComment(888, 5, "2026-01-06T10:00:00Z", "Ссылка не та."), {
      issue_url: "https://api.github.com/repos/o/r/issues/5/comments",
    }),
    repositoryComment(1000, 10, "2026-01-06T10:00:00Z", "Комментарий PR."),
    { id: null, issue_url: "https://api.github.com/repos/o/r/issues/5", body: "Без id." },
  ];
  const harness = makeHarness({
    searchPages: [{ items: [five, issueNine] }],
    commentPages: [{ items: commentPage }],
  });
  const storage = makeStorage();
  const client = makeClient({ storage: storage, fetchImpl: harness.fetchImpl });
  const entry = await client.loadNotificationFeed();

  assert.deepEqual(ids(entry.items), [
    "comment:502",
    "comment:501",
    "comment:901",
    "issue:9",
    "issue:5",
  ]);
  assert.equal(entry.storedAt, NOW);
  assert.equal(entry.complete, true);
  assert.equal(entry.indexComplete, true);
  assert.equal(entry.commentsComplete, true);

  const reply = entry.items.find(function (item) { return item.id === "comment:501"; });
  assert.deepEqual(reply, {
    id: "comment:501",
    kind: "comment",
    issueNumber: 5,
    commentId: 501,
    pageId: PAGE_A,
    sceneFile: SCENE_A,
    title: "Issue five",
    author: "commenter501",
    authorUrl: "https://github.com/commenter501",
    avatarUrl: "https://avatars.githubusercontent.com/u/501?v=4",
    createdAt: "2026-01-03T10:00:00Z",
    updatedAt: "2026-01-03T11:00:00Z",
    url: "https://github.com/o/r/issues/5#issuecomment-501",
    text: "Ответ 501.",
  });
  const otherReply = entry.items.find(function (item) { return item.id === "comment:901"; });
  assert.equal(otherReply.pageId, PAGE_B);
  assert.equal(otherReply.sceneFile, SCENE_B);
  assert.equal(otherReply.title, "Issue nine");
  assert.equal(otherReply.issueNumber, 9);
  assert.equal(entry.items.some(function (item) {
    return ["comment:777", "comment:888", "comment:1000"].indexOf(item.id) !== -1;
  }), false);

  // Один запрос на repository-wide список комментариев, не по Issue.
  const commentCalls = harness.calls.filter(function (url) {
    return new URL(url).pathname === "/repos/o/r/issues/comments";
  });
  assert.equal(commentCalls.length, 1);
  const params = new URL(commentCalls[0]).searchParams;
  assert.equal(params.get("per_page"), "100");
  assert.equal(params.get("page"), "1");
  assert.equal(params.get("sort"), "created");
  assert.equal(params.get("direction"), "desc");
  assert.equal(harness.calls.some(function (url) {
    return /\/issues\/\d+\/comments$/.test(new URL(url).pathname);
  }), false);
  assert.equal(harness.calls.length, 2);
  assert.equal(client.readNotificationFeed().items.length, 5);
  assert.equal(JSON.parse(storage.getItem("notifications.v1:o/r:comment")).items.length, 5);
});

test("лента: TTL-кеш без сети, fresh, ошибка и AbortError не затирают кеш", async () => {
  let current = NOW;
  const storage = makeStorage();
  const harness = makeHarness({
    searchPages: [{ items: [VALID_ISSUE] }],
    commentPages: [{ items: [ONE_COMMENT] }],
  });
  const client = makeClient({
    storage: storage,
    storagePrefix: "demo",
    fetchImpl: harness.fetchImpl,
    now: function () {
      return current;
    },
  });
  const first = await client.loadNotificationFeed();
  assert.equal(harness.calls.length, 2);
  assert.ok(storage.getItem("demo.notifications.v1:o/r:comment"));
  assert.equal(client.readNotificationFeed().items.length, 2);

  // В пределах TTL новый клиент с тем же хранилищем не ходит в сеть.
  const cachedClient = comments.createCommentsClient({
    owner: "o",
    repo: "r",
    commentsLabel: "comment",
    storagePrefix: "demo",
    storage: storage,
    now: function () {
      return current;
    },
    fetchImpl: function () {
      throw new Error("сеть не должна понадобиться");
    },
  });
  assert.deepEqual(ids(cachedClient.readNotificationFeed().items), ids(first.items));
  const cached = await cachedClient.loadNotificationFeed();
  assert.equal(cached.items.length, 2);
  assert.equal(harness.calls.length, 2);

  // После TTL — новый запрос, fresh обходит кеш.
  current += TTL + 1;
  await client.loadNotificationFeed();
  assert.equal(harness.calls.length, 4);
  await client.loadNotificationFeed({ fresh: true });
  assert.equal(harness.calls.length, 6);

  // Ошибка сети не затирает прошлую запись.
  const kept = client.readNotificationFeed();
  current += TTL + 1;
  harness.state.fail = new TypeError("offline");
  await assert.rejects(client.loadNotificationFeed(), function (error) {
    assert.equal(error.kind, "network");
    return true;
  });
  assert.equal(client.readNotificationFeed(), kept);
  assert.equal(
    JSON.parse(storage.getItem("demo.notifications.v1:o/r:comment")).storedAt,
    kept.storedAt
  );

  // AbortError пробрасывается как есть и тоже не портит кеш.
  const aborted = new Error("aborted");
  aborted.name = "AbortError";
  harness.state.fail = aborted;
  await assert.rejects(client.loadNotificationFeed({ fresh: true }), function (error) {
    assert.equal(error, aborted);
    return true;
  });
  assert.equal(client.readNotificationFeed(), kept);

  // clearCache() чистит и ленту (память + storage), и прочие кеши клиента.
  client.clearCache();
  assert.equal(client.readNotificationFeed(), null);
  assert.equal(client.readCommentIndex(), null);
  assert.equal(storage.getItem("demo.notifications.v1:o/r:comment"), null);
});

test("лента: параллельные не-fresh вызовы делят один запрос", async () => {
  const storage = makeStorage();
  const harness = makeHarness({
    searchPages: [{ items: [VALID_ISSUE] }],
    commentPages: [{ items: [ONE_COMMENT] }],
  });
  let release;
  const gate = new Promise(function (resolve) {
    release = resolve;
  });
  let networkCalls = 0;
  async function slowFetch(url, init) {
    networkCalls += 1;
    await gate;
    return harness.fetchImpl(url, init);
  }
  const client = makeClient({ storage: storage, fetchImpl: slowFetch });
  const first = client.loadNotificationFeed();
  const second = client.loadNotificationFeed();
  release();
  const results = await Promise.all([first, second]);

  assert.equal(networkCalls, 2, "один поиск индекса + одна страница комментариев");
  assert.equal(results[0], results[1]);
  assert.equal(client.readNotificationFeed(), results[0]);
});

test("лента: лимит страниц комментариев даёт commentsComplete=false и complete=false", async () => {
  const pageOne = [repositoryComment(501, 5, "2026-01-03T10:00:00Z", "Первый.")];
  const pageTwo = [repositoryComment(502, 5, "2026-01-04T10:00:00Z", "Второй.")];

  const limited = makeHarness({
    searchPages: [{ items: [VALID_ISSUE] }],
    commentPages: [{ items: pageOne, next: true }, { items: pageTwo }],
  });
  const limitedClient = makeClient({
    storage: makeStorage(),
    fetchImpl: limited.fetchImpl,
    notificationsPageLimit: 1,
  });
  const partial = await limitedClient.loadNotificationFeed();

  assert.equal(partial.commentsComplete, false);
  assert.equal(partial.indexComplete, true);
  assert.equal(partial.complete, false);
  assert.deepEqual(ids(partial.items), ["comment:501", "issue:5"]);
  const limitedCalls = limited.calls.filter(function (url) {
    return new URL(url).pathname === "/repos/o/r/issues/comments";
  });
  assert.equal(limitedCalls.length, 1);
  const firstParams = new URL(limitedCalls[0]).searchParams;
  assert.equal(firstParams.get("per_page"), "100");
  assert.equal(firstParams.get("page"), "1");
  assert.equal(firstParams.get("sort"), "created");
  assert.equal(firstParams.get("direction"), "desc");

  // Две страницы без продолжения — комментарии полные.
  const full = makeHarness({
    searchPages: [{ items: [VALID_ISSUE] }],
    commentPages: [{ items: pageOne, next: true }, { items: pageTwo }],
  });
  const completeEntry = await makeClient({
    storage: makeStorage(),
    fetchImpl: full.fetchImpl,
    notificationsPageLimit: 2,
  }).loadNotificationFeed();

  assert.equal(completeEntry.commentsComplete, true);
  assert.equal(completeEntry.complete, true);
  assert.deepEqual(ids(completeEntry.items), ["comment:502", "comment:501", "issue:5"]);
  const fullCalls = full.calls.filter(function (url) {
    return new URL(url).pathname === "/repos/o/r/issues/comments";
  });
  assert.equal(fullCalls.length, 2);
  assert.equal(new URL(fullCalls[1]).searchParams.get("page"), "2");
});

test("лента: неполный индекс даёт indexComplete=false и complete=false", async () => {
  const harness = makeHarness({
    searchPages: [{ items: [VALID_ISSUE], next: true }],
    commentPages: [{ items: [ONE_COMMENT] }],
  });
  const client = makeClient({
    storage: makeStorage(),
    fetchImpl: harness.fetchImpl,
    indexPageLimit: 1,
  });
  const entry = await client.loadNotificationFeed();

  assert.equal(entry.indexComplete, false);
  assert.equal(entry.commentsComplete, true);
  assert.equal(entry.complete, false);
  assert.deepEqual(ids(entry.items), ["comment:501", "issue:5"]);
});

test("id уведомлений: точные имена, якоря и разбор issue_url", () => {
  assert.equal(comments.issueNotificationId(5), "issue:5");
  assert.equal(comments.commentNotificationId(501), "comment:501");
  assert.equal(comments.notificationAnchorId("issue:5"), "comment-issue-5");
  assert.equal(comments.notificationAnchorId("comment:501"), "comment-501");
  assert.equal(notifications.issueNumberFromCommentUrl("https://api.github.com/repos/o/r/issues/5"), 5);
  assert.equal(notifications.issueNumberFromCommentUrl("https://api.github.com/repos/o/r/issues/5/comments"), null);
  assert.equal(notifications.issueNumberFromCommentUrl("https://api.github.com/repos/o/r/issues/abc"), null);
  assert.equal(notifications.issueNumberFromCommentUrl("https://api.github.com/repos/o/r/issues/5?x=1"), null);
  assert.equal(notifications.issueNumberFromCommentUrl(null), null);
  const minimal = comments.createCommentsClient({
    owner: "o",
    repo: "r",
    fetchImpl: async function () {},
  });
  assert.equal(minimal.options.notificationsPageLimit, 3);
});

function viewIssue(overrides) {
  return Object.assign(
    {
      number: 5,
      title: "Issue title",
      url: "https://github.com/o/r/issues/5",
      author: "alice",
      authorUrl: "https://github.com/alice",
      avatarUrl: "https://avatars.githubusercontent.com/u/1?v=4",
      createdAt: "2026-12-20T10:00:00Z",
      updatedAt: "2026-12-20T10:00:00Z",
      state: "open",
      labels: [{ name: "comment", color: "ededed", description: "" }],
      tags: [],
      text: "Текст **важно**.",
      pageId: "",
      reactions: {},
      comments: [
        {
          id: 11,
          url: "https://github.com/o/r/issues/5#issuecomment-11",
          author: "bob",
          authorUrl: "https://github.com/bob",
          avatarUrl: "https://avatars.githubusercontent.com/u/2?v=4",
          createdAt: "2026-12-20T12:00:00Z",
          updatedAt: "2026-12-20T12:00:00Z",
          text: "Ответ.",
          reactions: {},
        },
      ],
      commentsTruncated: false,
    },
    overrides || {}
  );
}

test("viewHtml: id и data-notification-id у Issue и ответа, значения экранируются", () => {
  const html = comments.viewHtml(
    { status: "ready", data: { issues: [viewIssue()] } },
    { isScene: false }
  );
  assert.ok(html.includes('<li class="comment-issue" data-issue-number="5">'));
  assert.ok(html.includes(
    '<div class="comment-issue-body" id="comment-issue-5" data-notification-id="issue:5">'
  ));
  assert.ok(html.includes(
    '<li class="comment-answer" id="comment-11" data-comment-id="11" data-notification-id="comment:11">'
  ));

  // Ответ без id: ни якоря, ни data-notification-id у него нет.
  const withoutId = viewIssue({
    comments: [
      {
        id: null,
        url: "https://github.com/o/r/issues/5",
        author: "bob",
        authorUrl: "https://github.com/bob",
        avatarUrl: "",
        createdAt: "2026-12-20T12:00:00Z",
        updatedAt: "2026-12-20T12:00:00Z",
        text: "Ответ без id.",
        reactions: {},
      },
    ],
  });
  const noIdHtml = comments.viewHtml(
    { status: "ready", data: { issues: [withoutId] } },
    { isScene: false }
  );
  assert.match(noIdHtml, /<li class="comment-answer">/);
  assert.equal(noIdHtml.includes('data-notification-id="comment:'), false);

  // Опасные символы в number/id не выходят из атрибутов.
  const evilIssue = viewIssue({
    number: '5"><img src=x onerror=alert(1)>',
    comments: [
      {
        id: '11" onmouseover="alert(1)',
        url: "https://github.com/o/r/issues/5",
        author: "bob",
        authorUrl: "https://github.com/bob",
        avatarUrl: "",
        createdAt: "2026-12-20T12:00:00Z",
        updatedAt: "2026-12-20T12:00:00Z",
        text: "Ответ.",
        reactions: {},
      },
    ],
  });
  const evilHtml = comments.viewHtml(
    { status: "ready", data: { issues: [evilIssue] } },
    { isScene: false }
  );
  assert.ok(evilHtml.includes(
    'id="comment-issue-5&quot;&gt;&lt;img src=x onerror=alert(1)&gt;"'
  ));
  assert.ok(evilHtml.includes(
    'data-notification-id="issue:5&quot;&gt;&lt;img src=x onerror=alert(1)&gt;"'
  ));
  assert.ok(evilHtml.includes(
    'id="comment-11&quot; onmouseover=&quot;alert(1)"'
  ));
  assert.ok(evilHtml.includes(
    'data-notification-id="comment:11&quot; onmouseover=&quot;alert(1)"'
  ));
  assert.equal(evilHtml.includes("<img src=x"), false);
  assert.equal(evilHtml.includes('id="comment-11" onmouseover='), false);
});

test("viewHtml: якорь Issue охватывает только сам комментарий, а не ответы", () => {
  const html = comments.viewHtml(
    { status: "ready", data: { issues: [viewIssue()] } },
    { isScene: false }
  );
  const bodyStart = html.indexOf('<div class="comment-issue-body"');
  const answersStart = html.indexOf('<div class="comment-answers">');
  assert.ok(bodyStart !== -1 && answersStart > bodyStart,
    "верхний комментарий должен быть обёрнут отдельно от списка ответов");

  const issueBody = html.slice(bodyStart, answersStart);
  assert.match(issueBody, /Текст/);
  assert.match(issueBody, /data-notification-id="issue:5"/);
  assert.equal(issueBody.includes("comment-answer"), false);
  assert.equal(issueBody.includes('data-notification-id="comment:11"'), false,
    "ответ не входит в наблюдаемый якорь Issue");

  assert.match(html.slice(answersStart), /data-notification-id="comment:11"/,
    "у ответа остаётся собственный якорь");
  assert.equal(html.indexOf('data-notification-id="issue:5"') < answersStart, true);
  assert.equal(html.split('data-notification-id="issue:5"').length - 1, 1,
    "у Issue ровно один якорь уведомления");
});
