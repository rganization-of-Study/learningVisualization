"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const comments = require("../comments.js");

const BASE = Date.UTC(2027, 0, 1, 12, 0, 0);
const SCENE_FILE = "data/s/c/scenes/00_x.py";
const PAGE_ID = "scene:s/c/00_x";
const CONTEXT = {
  pageId: PAGE_ID,
  sceneFile: SCENE_FILE,
  isScene: true,
  commentsLabel: "comment",
  owner: "o",
  repo: "r",
};

function makeStorage() {
  const values = new Map();
  return {
    getItem: function (key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem: function (key, value) {
      values.set(key, String(value));
    },
    removeItem: function (key) {
      values.delete(key);
    },
    keys: function () {
      return Array.from(values.keys());
    },
  };
}

function jsonResponse(data, options) {
  const settings = options || {};
  const status = settings.status == null ? 200 : settings.status;
  const text = JSON.stringify(data);
  return {
    status: status,
    ok: status >= 200 && status < 300,
    headers: settings.headers || {},
    json: async function () {
      return data;
    },
    text: async function () {
      return text;
    },
  };
}

function topIssue(number, body, labels, createdAt, extra) {
  return Object.assign(
    {
      number: number,
      title: "[comment] Тема " + number,
      body: body,
      labels: labels.map(function (name) {
        return { name: name, color: "ededed" };
      }),
      state: "open",
      html_url: "https://github.com/o/r/issues/" + number,
      user: {
        login: "user" + number,
        html_url: "https://github.com/user" + number,
        avatar_url: "https://avatars.githubusercontent.com/u/" + number + "?v=4",
      },
      created_at: createdAt,
      updated_at: createdAt,
      comments: 0,
      reactions: { "+1": 0, "-1": 0, laugh: 0, hooray: 0, confused: 0, heart: 0, rocket: 0, eyes: 0, total_count: 0 },
    },
    extra || {}
  );
}

function bodyFor(file, text) {
  return [
    "**Фрагмент:** `" + file + "`",
    "**Конспект:** Конспект",
    "**Страница:** https://example.test/#/subject/s/c/00_x",
    "",
    text,
  ].join("\n");
}

const ISSUE_5_SEARCH = topIssue(
  5,
  bodyFor(SCENE_FILE, "Пользовательский текст Issue 5."),
  ["comment", "bug"],
  "2026-01-01T10:00:00Z",
  {
    comments: 2,
    reactions: { "+1": 2, heart: 1, total_count: 3 },
  }
);
const ISSUE_9_SEARCH = topIssue(
  9,
  bodyFor(SCENE_FILE, "Текст Issue 9."),
  ["comment", "documentation"],
  "2026-01-02T10:00:00Z",
  { comments: 1 }
);
const ISSUE_7_OTHER_FILE = topIssue(
  7,
  bodyFor("data/s/c/scenes/01_other.py", "Чужой фрагмент."),
  ["comment"],
  "2026-01-03T10:00:00Z",
  { comments: 4 }
);
const ISSUE_8_NO_LABEL = topIssue(
  8,
  bodyFor(SCENE_FILE, "Без метки comment."),
  ["bug"],
  "2026-01-04T10:00:00Z",
  { comments: 4 }
);
const ISSUE_10_PULL_REQUEST = topIssue(
  10,
  bodyFor(SCENE_FILE, "Это pull request."),
  ["comment"],
  "2026-01-05T10:00:00Z",
  { pull_request: { url: "https://api.github.com/repos/o/r/pulls/10" }, comments: 4 }
);

const COMMENTS_5 = {
  1: [
    {
      id: 51,
      body: "Первый ответ.",
      html_url: "https://github.com/o/r/issues/5#issuecomment-51",
      user: { login: "bob", html_url: "https://github.com/bob", avatar_url: "https://avatars.githubusercontent.com/u/51?v=4" },
      created_at: "2026-01-01T11:00:00Z",
      updated_at: "2026-01-01T11:00:00Z",
      reactions: { rocket: 2, total_count: 2 },
    },
  ],
  2: [
    {
      id: 52,
      body: "Второй ответ.",
      html_url: "https://github.com/o/r/issues/5#issuecomment-52",
      user: { login: "carol", html_url: "https://github.com/carol", avatar_url: "https://avatars.githubusercontent.com/u/52?v=4" },
      created_at: "2026-01-01T12:00:00Z",
      updated_at: "2026-01-01T12:00:00Z",
      reactions: {},
    },
  ],
};

const COMMENTS_9 = [
  {
    id: 91,
    body: "Ответ к Issue 9.",
    html_url: "https://github.com/o/r/issues/9#issuecomment-91",
    user: { login: "dave", html_url: "https://github.com/dave", avatar_url: "https://avatars.githubusercontent.com/u/91?v=4" },
    created_at: "2026-01-02T11:00:00Z",
    updated_at: "2026-01-02T11:00:00Z",
    reactions: { heart: 1, total_count: 1 },
  },
];

function makeGitHubFetch() {
  const calls = [];
  async function fetchImpl(url, init) {
    calls.push({ url: url, init: init });
    const parsed = new URL(url);
    if (parsed.pathname === "/search/issues") {
      const page = Number(parsed.searchParams.get("page") || "1");
      if (page === 1) {
        const link = '<https://api.github.com/search/issues?q=' +
          encodeURIComponent(parsed.searchParams.get("q")) +
          '&per_page=100&page=2>; rel="next", ' +
          '<https://api.github.com/search/issues?q=' +
          encodeURIComponent(parsed.searchParams.get("q")) +
          '&per_page=100&page=2>; rel="last"';
        return jsonResponse(
          {
            total_count: 5,
            incomplete_results: false,
            items: [ISSUE_5_SEARCH, ISSUE_7_OTHER_FILE, ISSUE_8_NO_LABEL, ISSUE_10_PULL_REQUEST],
          },
          { headers: { link: link } }
        );
      }
      if (page === 2) {
        return jsonResponse({
          total_count: 5,
          incomplete_results: false,
          items: [ISSUE_9_SEARCH, ISSUE_5_SEARCH],
        });
      }
      throw new Error("Неожиданная страница поиска: " + url);
    }

    let match = /^\/repos\/o\/r\/issues\/(\d+)$/.exec(parsed.pathname);
    if (match) {
      const number = Number(match[1]);
      if (number === 5) {
        return jsonResponse(ISSUE_5_SEARCH);
      }
      if (number === 9) {
        return jsonResponse(ISSUE_9_SEARCH);
      }
      throw new Error("Запрошены детали неподходящей Issue: " + url);
    }

    match = /^\/repos\/o\/r\/issues\/(\d+)\/comments$/.exec(parsed.pathname);
    if (match) {
      const number = Number(match[1]);
      const page = Number(parsed.searchParams.get("page") || "1");
      if (number === 5) {
        if (page === 1) {
          return jsonResponse(COMMENTS_5[1], {
            headers: {
              link: '<https://api.github.com/repos/o/r/issues/5/comments?per_page=100&page=2>; rel="next"',
            },
          });
        }
        if (page === 2) {
          return jsonResponse(COMMENTS_5[2]);
        }
      }
      if (number === 9 && page === 1) {
        return jsonResponse(COMMENTS_9);
      }
      throw new Error("Запрошены неподходящие комментарии: " + url);
    }
    throw new Error("Неожиданный запрос: " + url);
  }
  return { fetchImpl: fetchImpl, calls: calls };
}

function makeClient(overrides) {
  const harness = makeGitHubFetch();
  const options = Object.assign(
    {
      owner: "o",
      repo: "r",
      commentsLabel: "comment",
      fetchImpl: harness.fetchImpl,
      storage: makeStorage(),
      now: function () {
        return BASE;
      },
    },
    overrides || {}
  );
  return {
    client: comments.createCommentsClient(options),
    calls: harness.calls,
    storage: options.storage,
  };
}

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

test("клиент: кеш в памяти и storage с TTL, fresh обходит кеш", async () => {
  let current = BASE;
  const storage = makeStorage();
  const first = makeClient({ storage: storage, now: function () { return current; } });

  const freshResult = await first.client.getSceneComments(CONTEXT);
  assert.equal(Boolean(freshResult.cached), false);
  assert.equal(first.calls.length, 7);

  const cachedResult = await first.client.getSceneComments(CONTEXT);
  assert.equal(cachedResult.cached, true);
  assert.equal(first.calls.length, 7);
  assert.deepEqual(cachedResult.issues.map(function (item) { return item.number; }), [5, 9]);

  const refreshed = await first.client.getSceneComments(CONTEXT, { fresh: true });
  assert.equal(Boolean(refreshed.cached), false);
  assert.equal(first.calls.length, 14);

  const cachedAgain = await first.client.getSceneComments(CONTEXT);
  assert.equal(cachedAgain.cached, true);
  assert.equal(first.calls.length, 14);

  // Второй клиент с тем же storage получает данные без сетевых запросов.
  const harness2 = makeGitHubFetch();
  const secondClient = comments.createCommentsClient({
    owner: "o",
    repo: "r",
    commentsLabel: "comment",
    fetchImpl: harness2.fetchImpl,
    storage: storage,
    now: function () { return current; },
  });
  const fromStorage = await secondClient.getSceneComments(CONTEXT);
  assert.equal(fromStorage.cached, true);
  assert.equal(harness2.calls.length, 0);

  // После TTL кеш не отдаётся и выполняется новый сетевой запрос.
  current += comments.DEFAULT_CACHE_TTL_MS + 1;
  const expired = await secondClient.getSceneComments(CONTEXT);
  assert.equal(Boolean(expired.cached), false);
  assert.equal(harness2.calls.length, 7);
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
