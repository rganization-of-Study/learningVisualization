"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const comments = require("../../comments.js");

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

module.exports = {
  BASE,
  SCENE_FILE,
  CONTEXT,
  makeStorage,
  jsonResponse,
  makeClient,
  makeGitHubFetch,
};
