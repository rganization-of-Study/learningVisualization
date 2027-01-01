"use strict";

// Сетевые запросы клиента комментариев: поиск, детали, ответы, ошибки,
// rate limit и лимиты пагинации. Кеш и TTL — в client-cache.test.js.

const test = require("node:test");
const assert = require("node:assert/strict");
const comments = require("../comments.js");
const {
  BASE,
  CONTEXT,
  SCENE_FILE,
  jsonResponse,
  makeClient,
  makeStorage,
} = require("./helpers/client-fixtures");

test("клиент: точечный поиск, Link rel=next, только подходящие Issues, ответы и реакции", async () => {
  const context = Object.assign({}, CONTEXT);
  const made = makeClient();
  const result = await made.client.getSceneComments(context);

  assert.deepEqual(result.issues.map(function (item) { return item.number; }), [5, 9]);
  assert.deepEqual(result.truncated, { search: false, issues: false, comments: false });

  // Поиск сделан два раза по Link rel=next; запрос — только Search API по странице.
  const searchCalls = made.calls.filter(function (call) {
    return new URL(call.url).pathname === "/search/issues";
  });
  assert.equal(searchCalls.length, 2);
  const query = new URL(searchCalls[0].url).searchParams.get("q");
  assert.equal(query, comments.buildSearchQuery(CONTEXT));
  assert.ok(query.includes("repo:o/r"));
  assert.ok(query.includes("is:issue"));
  assert.ok(query.includes("label:comment"));
  assert.ok(query.includes('"' + SCENE_FILE + '"'));
  assert.ok(query.includes("in:body"));
  assert.equal(new URL(searchCalls[1].url).searchParams.get("page"), "2");

  // Детали запрошены только для Issues 5 и 9; 7 (другой путь), 8 (нет метки)
  // и 10 (pull request) отфильтрованы ещё до запроса деталей.
  const detailNumbers = made.calls
    .map(function (call) {
      const match = /^\/repos\/o\/r\/issues\/(\d+)$/.exec(new URL(call.url).pathname);
      return match ? Number(match[1]) : null;
    })
    .filter(function (value) { return value !== null; });
  assert.deepEqual(detailNumbers, [5, 9]);
  const relevantPaths = made.calls.map(function (call) { return new URL(call.url).pathname; });
  assert.equal(relevantPaths.some(function (path) { return /\/issues\/(7|8|10)(\/|$)/.test(path); }), false);

  // Комментарии Issue 5 пролистаны во вторую страницу, Issue 9 — одна страница.
  const commentsCalls = relevantPaths.filter(function (path) { return /\/comments$/.test(path); });
  assert.equal(commentsCalls.length, 3);
  assert.equal(result.issues[0].comments.length, 2);
  assert.deepEqual(result.issues[0].comments.map(function (item) { return item.id; }), [51, 52]);
  assert.equal(result.issues[1].comments.length, 1);

  // Текст верхнего комментария очищен от шапки; метка comment — не тег.
  assert.equal(result.issues[0].text, "Пользовательский текст Issue 5.");
  assert.deepEqual(result.issues[0].tags, ["bug"]);
  assert.deepEqual(result.issues[1].tags, ["documentation"]);
  assert.equal(result.issues[0].state, "open");

  // Реакции — из summary-полей GitHub, все 8 типов + total_count.
  assert.equal(result.issues[0].reactions["+1"], 2);
  assert.equal(result.issues[0].reactions.heart, 1);
  assert.equal(result.issues[0].reactions.total_count, 3);
  assert.equal(result.issues[0].reactions.rocket, 0);
  assert.equal(result.issues[0].comments[0].reactions.rocket, 2);
  assert.equal(result.issues[0].comments[0].reactions.total_count, 2);

  // Только GET и никакого Authorization/токена.
  assert.equal(made.calls.length, 7);
  for (const call of made.calls) {
    assert.equal(call.init.method, "GET");
    assert.equal(Object.keys(call.init.headers).some(function (name) {
      return name.toLowerCase() === "authorization";
    }), false);
  }
  assert.equal(result.issues[0].commentsTruncated, false);
});

test("клиент: ошибки сети и HTTP — отдельные состояния; ошибки не кешируются", async () => {
  const networkClient = comments.createCommentsClient({
    owner: "o",
    repo: "r",
    commentsLabel: "comment",
    fetchImpl: async function () {
      throw new TypeError("offline");
    },
    storage: makeStorage(),
  });
  await assert.rejects(networkClient.getSceneComments(CONTEXT), function (error) {
    assert.equal(error.kind, "network");
    assert.match(error.message, /Не удалось связаться с GitHub/);
    return true;
  });

  const httpClient = comments.createCommentsClient({
    owner: "o",
    repo: "r",
    commentsLabel: "comment",
    fetchImpl: async function () {
      return jsonResponse({ message: "Server error" }, { status: 500 });
    },
    storage: makeStorage(),
  });
  await assert.rejects(httpClient.getSceneComments(CONTEXT), function (error) {
    assert.equal(error.kind, "http");
    assert.equal(error.status, 500);
    assert.match(error.message, /500/);
    return true;
  });

  // Неудачный запрос ничего не записал в кеш: следующий вызов снова идёт в сеть.
  let fail = true;
  let requests = 0;
  const recoveringClient = comments.createCommentsClient({
    owner: "o",
    repo: "r",
    commentsLabel: "comment",
    storage: makeStorage(),
    fetchImpl: async function () {
      requests += 1;
      if (fail) {
        fail = false;
        throw new TypeError("temporary offline");
      }
      return jsonResponse({ total_count: 0, incomplete_results: false, items: [] });
    },
  });
  await assert.rejects(recoveringClient.getSceneComments(CONTEXT), function (error) {
    return error.kind === "network";
  });
  const recovered = await recoveringClient.getSceneComments(CONTEXT);
  assert.equal(requests, 2);
  assert.equal(recovered.issues.length, 0);
});

test("клиент: 403 rate limit с x-ratelimit-reset и 429 с Retry-After показывают время повтора", async () => {
  const resetSeconds = Math.floor((BASE + 120000) / 1000);
  const resetClient = comments.createCommentsClient({
    owner: "o",
    repo: "r",
    commentsLabel: "comment",
    now: function () { return BASE; },
    storage: makeStorage(),
    fetchImpl: async function () {
      return jsonResponse(
        { message: "API rate limit exceeded" },
        {
          status: 403,
          headers: {
            "x-ratelimit-remaining": "0",
            "x-ratelimit-reset": String(resetSeconds),
          },
        }
      );
    },
  });
  await assert.rejects(resetClient.getSceneComments(CONTEXT), function (error) {
    assert.equal(error.kind, "rate_limit");
    assert.equal(error.retryAt, new Date(resetSeconds * 1000).toISOString());
    assert.equal(error.status, 403);
    const expectedTime = comments.formatDateTime(new Date(resetSeconds * 1000));
    assert.ok(error.message.includes(expectedTime), error.message + " не содержит " + expectedTime);
    assert.match(error.message, /Повторите после/);
    return true;
  });

  const retryAfterClient = comments.createCommentsClient({
    owner: "o",
    repo: "r",
    commentsLabel: "comment",
    now: function () { return BASE; },
    storage: makeStorage(),
    fetchImpl: async function () {
      return jsonResponse(
        { message: "You have exceeded a secondary rate limit" },
        { status: 429, headers: { "retry-after": "30" } }
      );
    },
  });
  await assert.rejects(retryAfterClient.getSceneComments(CONTEXT), function (error) {
    assert.equal(error.kind, "rate_limit");
    assert.equal(error.retryAt, new Date(BASE + 30000).toISOString());
    assert.equal(error.status, 429);
    assert.ok(error.message.includes(comments.formatDateTime(new Date(BASE + 30000))));
    return true;
  });
});

test("клиент: лимит страниц поиска/комментариев даёт честное предупреждение", async () => {
  const made = makeClient({ searchPageLimit: 1, commentsPageLimit: 1 });
  const result = await made.client.getSceneComments(CONTEXT);

  assert.equal(result.truncated.search, true);
  assert.equal(result.truncated.comments, true);
  assert.equal(result.truncated.issues, false);
  assert.deepEqual(result.issues.map(function (item) { return item.number; }), [5]);
  assert.equal(result.issues[0].commentsTruncated, true);
  assert.equal(result.issues[0].comments.length, 1);

  const paths = made.calls.map(function (call) { return new URL(call.url).pathname; });
  assert.equal(paths.filter(function (path) { return path === "/search/issues"; }).length, 1);
  assert.equal(paths.filter(function (path) { return /\/comments$/.test(path); }).length, 1);
  assert.equal(paths.some(function (path) { return path === "/repos/o/r/issues/9"; }), false);
});

test("клиент: лимит обрабатываемых Issues обрезает список и запросы", async () => {
  const made = makeClient({ maxIssues: 1 });
  const result = await made.client.getSceneComments(CONTEXT);

  assert.equal(result.truncated.issues, true);
  assert.deepEqual(result.issues.map(function (item) { return item.number; }), [5]);
  const detailNumbers = made.calls
    .map(function (call) {
      const match = /^\/repos\/o\/r\/issues\/(\d+)$/.exec(new URL(call.url).pathname);
      return match ? Number(match[1]) : null;
    })
    .filter(function (value) { return value !== null; });
  assert.deepEqual(detailNumbers, [5]);
});

test("клиент: запрос Comments использует Link rel=next, а не ручной перебор страниц", async () => {
  const made = makeClient({ commentsPageLimit: 5 });
  const result = await made.client.getSceneComments(CONTEXT);
  const commentCalls = made.calls.filter(function (call) {
    return /\/issues\/5\/comments$/.test(new URL(call.url).pathname);
  });
  assert.equal(commentCalls.length, 2);
  assert.equal(new URL(commentCalls[0].url).searchParams.get("page"), "1");
  assert.equal(new URL(commentCalls[1].url).searchParams.get("page"), "2");
  assert.equal(result.issues[0].comments.length, 2);
});
