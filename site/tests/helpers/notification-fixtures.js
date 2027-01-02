"use strict";

// Общие фикстуры тестов ленты уведомлений: фейковый GitHub (поиск индекса и
// repository-wide список комментариев), Issue, ответы и клиент.

const comments = require("../../comments.js");

const NOW = Date.UTC(2027, 0, 1, 12, 0, 0);
const TTL = 5 * 60 * 1000;
const SCENE_A = "data/s/c/scenes/00_a.py";
const PAGE_A = "scene:s/c/00_a";
const SCENE_B = "data/s/c/scenes/01_b.py";
const PAGE_B = "scene:s/c/01_b";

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

function response(data, headers) {
  return {
    status: 200,
    ok: true,
    headers: headers || {},
    json: async function () {
      return data;
    },
    text: async function () {
      return JSON.stringify(data);
    },
  };
}

function issueBody(sceneFile, pageId, text) {
  const lines = [];
  if (sceneFile) {
    lines.push("**Фрагмент:** `" + sceneFile + "`");
  }
  lines.push("**Конспект:** Конспект");
  lines.push("");
  lines.push(text || "Текст комментария.");
  if (pageId) {
    lines.push("<!-- learning-comments:page_id=" + pageId + " -->");
  }
  return lines.join("\n");
}

function topIssue(number, body, labels, createdAt, extra) {
  return Object.assign(
    {
      number: number,
      title: "[comment] Тема " + number,
      body: body,
      labels: (labels || ["comment"]).map(function (name) {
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
      reactions: {},
    },
    extra || {}
  );
}

function repositoryComment(id, issueNumber, createdAt, body, extra) {
  return Object.assign(
    {
      id: id,
      issue_url: "https://api.github.com/repos/o/r/issues/" + issueNumber,
      body: body,
      html_url:
        "https://github.com/o/r/issues/" + issueNumber + "#issuecomment-" + id,
      user: {
        login: "commenter" + id,
        html_url: "https://github.com/commenter" + id,
        avatar_url: "https://avatars.githubusercontent.com/u/" + id + "?v=4",
      },
      created_at: createdAt,
      updated_at: createdAt,
    },
    extra || {}
  );
}

// Фейковый GitHub: различает /search/issues и repository-wide
// /repos/o/r/issues/comments; next-страницы — через Link rel=next.
function makeHarness(settings) {
  const config = settings || {};
  const searchPages = config.searchPages || [];
  const commentPages = config.commentPages || [];
  const calls = [];
  const state = { fail: null };

  async function fetchImpl(url) {
    calls.push(String(url));
    if (state.fail) {
      throw state.fail;
    }
    const parsed = new URL(url);
    if (parsed.pathname === "/search/issues") {
      const page = Number(parsed.searchParams.get("page") || "1");
      const data = searchPages[page - 1];
      if (!data) {
        throw new Error("неожиданная страница поиска: " + url);
      }
      const headers = data.next
        ? {
            link:
              "<https://api.github.com/search/issues?q=" +
              encodeURIComponent(parsed.searchParams.get("q") || "") +
              "&per_page=100&page=" + (page + 1) + '>; rel="next"',
          }
        : {};
      return response(
        {
          total_count: data.total == null ? data.items.length : data.total,
          incomplete_results: !!data.incomplete_results,
          items: data.items,
        },
        headers
      );
    }
    if (parsed.pathname === "/repos/o/r/issues/comments") {
      const page = Number(parsed.searchParams.get("page") || "1");
      const data = commentPages[page - 1];
      if (!data) {
        throw new Error("неожиданная страница комментариев: " + url);
      }
      const headers = data.next
        ? {
            link:
              "<https://api.github.com/repos/o/r/issues/comments?per_page=100&page=" +
              (page + 1) + '&sort=created&direction=desc>; rel="next"',
          }
        : {};
      return response(data.items, headers);
    }
    throw new Error("неожиданный запрос: " + url);
  }

  return { fetchImpl: fetchImpl, calls: calls, state: state };
}

function makeClient(overrides) {
  const options = Object.assign(
    {
      owner: "o",
      repo: "r",
      commentsLabel: "comment",
      perPage: 100,
      notificationsPageLimit: 5,
      indexPageLimit: 5,
      cacheTtlMs: TTL,
      storage: makeStorage(),
      now: function () {
        return NOW;
      },
    },
    overrides || {}
  );
  return comments.createCommentsClient(options);
}

function ids(items) {
  return items.map(function (item) {
    return item.id;
  });
}

const VALID_ISSUE = topIssue(
  5,
  issueBody(SCENE_A, PAGE_A, "Текст Issue 5."),
  ["comment", "bug"],
  "2026-01-01T10:00:00Z",
  { updated_at: "2026-01-01T12:00:00Z" }
);
const ONE_COMMENT = repositoryComment(
  501,
  5,
  "2026-01-03T10:00:00Z",
  "Ответ 501."
);

module.exports = {
  NOW: NOW,
  TTL: TTL,
  SCENE_A: SCENE_A,
  PAGE_A: PAGE_A,
  SCENE_B: SCENE_B,
  PAGE_B: PAGE_B,
  makeStorage: makeStorage,
  response: response,
  issueBody: issueBody,
  topIssue: topIssue,
  repositoryComment: repositoryComment,
  makeHarness: makeHarness,
  makeClient: makeClient,
  ids: ids,
  VALID_ISSUE: VALID_ISSUE,
  ONE_COMMENT: ONE_COMMENT,
};
