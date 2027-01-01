"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const comments = require("../comments.js");

const CONTEXT = {
  isScene: true,
  owner: "o",
  repo: "r",
  commentsLabel: "comment",
  pageId: "scene:s/c/00_x",
  sceneFile: "data/s/c/scenes/00_x.py",
  subjectTitle: "Предмет",
  conspectTitle: "Конспект",
  sceneTitle: "Фрагмент",
  pageUrl: "https://example.test/#/subject/s/c/00_x",
};

function makeIssue(overrides) {
  return Object.assign(
    {
      number: 5,
      title: "[comment] Конспект / Фрагмент",
      url: "https://github.com/o/r/issues/5",
      author: "alice",
      authorUrl: "https://github.com/alice",
      avatarUrl: "https://avatars.githubusercontent.com/u/1?v=4",
      createdAt: "2026-12-20T10:00:00Z",
      updatedAt: "2026-12-21T10:00:00Z",
      state: "closed",
      labels: [
        { name: "comment", color: "ededed", description: "" },
        { name: "bug", color: "d73a4a", description: "Ошибка" },
        { name: "enhancement", color: "a2eeef", description: "Улучшение" },
      ],
      tags: ["bug", "enhancement"],
      text: "Тут **важно** и <script>alert(1)</script>.",
      pageId: "",
      reactions: { "+1": 2, rocket: 1, total_count: 3 },
      comments: [
        {
          id: 11,
          url: "https://github.com/o/r/issues/5#issuecomment-11",
          author: "bob",
          authorUrl: "https://github.com/bob",
          avatarUrl: "https://avatars.githubusercontent.com/u/2?v=4",
          createdAt: "2026-12-20T12:00:00Z",
          updatedAt: "2026-12-20T12:00:00Z",
          text: "Ответ *курсивом*.",
          reactions: { heart: 1, total_count: 1 },
        },
      ],
      commentsTruncated: false,
    },
    overrides || {}
  );
}

function makeData(issues, truncated) {
  return {
    issues: issues,
    truncated: truncated || { search: false, issues: false, comments: false },
    fetchedAt: "2026-12-21T09:00:00Z",
    cached: true,
  };
}

function buttonActions(html) {
  const actions = [];
  const pattern = /data-comments-action="([^"]+)"/g;
  let match;
  while ((match = pattern.exec(html)) !== null) {
    actions.push(match[1]);
  }
  return actions;
}

test("viewHtml: список Issues с автором, датой, тегами, Markdown, реакциями и ответами", () => {
  const html = comments.viewHtml(
    { status: "ready", data: makeData([makeIssue()]) },
    { context: CONTEXT, isScene: true }
  );

  assert.match(html, /<h2 id="comments-title">Комментарии <span class="comments-count">Issues: 1 · ответов: 1<\/span><\/h2>/);
  assert.match(html, /<section class="comments" id="comments" aria-labelledby="comments-title" data-page-id="scene:s\/c\/00_x">/);
  assert.match(html, /данные из кеша/);

  // Автор, аватар, ссылка на профиль и время.
  assert.match(html, /<img class="comment-avatar" src="https:\/\/avatars\.githubusercontent\.com\/u\/1\?v=4"/);
  assert.match(html, /<a class="comment-author" href="https:\/\/github\.com\/alice" target="_blank" rel="noopener noreferrer">@alice<\/a>/);
  assert.match(html, /<time datetime="2026-12-20T10:00:00Z">/);
  assert.match(html, /class="comment-edited">изменён<\/span>/);
  assert.match(html, /class="comment-state comment-state-closed">закрыт<\/span>/);

  // Теги: только метки кроме служебной comment.
  assert.match(html, /<div class="comment-tags">.*>bug<\/span>.*>enhancement<\/span><\/div>/);
  assert.equal(html.includes(">comment</span>"), false);

  // Безопасный Markdown и экранирование.
  assert.match(html, /<strong>важно<\/strong>/);
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.equal(html.includes("<script>"), false);

  // Ссылка на Issue и реакции из summary.
  assert.match(html, /<a class="comment-issue-link" href="https:\/\/github\.com\/o\/r\/issues\/5"/);
  assert.ok(html.includes("Открыть Issue ↗"));
  assert.ok(html.includes("👍"));
  assert.ok(html.includes("🚀"));
  assert.ok(html.includes('aria-label="Реакции, всего: 3"'));

  // Ответы: список, автор, безопасный Markdown, реакции и ссылка.
  assert.match(html, /<h4 class="comment-answers-title">Ответы \(1\)<\/h4>/);
  assert.match(html, /<ol class="comment-answer-list">/);
  assert.match(html, /<em>курсивом<\/em>/);
  assert.match(html, /@bob/);
  assert.ok(html.includes("❤️"));
  assert.match(html, /<a class="comment-answer-link" href="https:\/\/github\.com\/o\/r\/issues\/5#issuecomment-11"/);

  // У ответа тегов нет.
  const answersPart = html.slice(html.indexOf('class="comment-answers"'));
  assert.equal(answersPart.includes("comment-tag"), false);

  // Нет форм и кнопок, меняющих данные; «Обновить» — только чтение с bypass кеша.
  assert.equal(/<(form|input|textarea|select)\b/i.test(html), false);
  assert.deepEqual(buttonActions(html), ["refresh"]);
  assert.match(html, /data-comments-action="refresh">Обновить<\/button>/);
});

test("viewHtml: загрузка показывает skeleton", () => {
  const html = comments.viewHtml({ status: "loading" }, { context: CONTEXT, isScene: true });
  assert.match(html, /<h2 id="comments-title">Комментарии<\/h2>/);
  assert.match(html, /class="comments-skeleton"/);
  assert.match(html, /aria-hidden="true"/);
  assert.match(html, /Загружаем комментарии…/);
  assert.equal(buttonActions(html).includes("refresh"), false);
});

test("viewHtml: пустое состояние призывает написать в Issues", () => {
  const html = comments.viewHtml(
    { status: "ready", data: makeData([]) },
    { context: CONTEXT, isScene: true }
  );
  assert.match(html, /Issues: 0 · ответов: 0/);
  assert.match(html, /Комментариев пока нет\. Оставьте первый комментарий/);
  assert.ok(html.includes("Оставить комментарий в GitHub Issues"));
  assert.equal(/<ol class="comment-issues">/.test(html), false);
  assert.deepEqual(buttonActions(html), ["refresh"]);
});

test("viewHtml: ошибка сети/HTTP — отдельное состояние с «Повторить»", () => {
  const message = "Не удалось связаться с GitHub. Проверьте подключение к сети и нажмите «Повторить».";
  const html = comments.viewHtml(
    { status: "error", error: { kind: "network", message: message } },
    { context: CONTEXT, isScene: true }
  );
  assert.match(html, /<div class="comments-error" role="alert">/);
  assert.match(html, /Не удалось загрузить комментарии/);
  assert.ok(html.includes(comments.escapeHtml(message)));
  assert.match(html, /data-comments-action="retry">Повторить<\/button>/);
  assert.deepEqual(buttonActions(html).sort(), ["refresh", "retry"]);
  assert.ok(html.includes("Оставить комментарий в GitHub Issues"));
});

test("viewHtml: ошибка rate limit показывает сообщение с временем повтора", () => {
  const html = comments.viewHtml(
    {
      status: "error",
      error: {
        kind: "rate_limit",
        message: "GitHub ограничил число запросов (анонимный лимит API). Повторите после 1 января 2027, 18:00 (примерно через 3 минуты).",
      },
    },
    { isScene: false }
  );
  assert.match(html, /GitHub ограничил число запросов/);
  assert.match(html, /Повторите после 1 января 2027, 18:00/);
  assert.match(html, /data-comments-action="retry">Повторить<\/button>/);
  assert.equal(html.includes("Оставить комментарий в GitHub Issues"), false);
});

test("viewHtml: предупреждение об усечении поиска, Issues и ответов", () => {
  const issue = makeIssue({ commentsTruncated: true });
  const html = comments.viewHtml(
    {
      status: "ready",
      data: makeData([issue], { search: true, issues: true, comments: true }),
    },
    { context: CONTEXT, isScene: true }
  );
  assert.match(html, /<p class="comments-warning" role="status">Неполные данные:/);
  assert.match(html, /лимит страниц поиска/);
  assert.match(html, /лимит обрабатываемых Issues/);
  assert.match(html, /лимит страниц комментариев/);
  assert.match(html, /У этой Issue показаны не все ответы/);
});

test("viewHtml: кнопка перехода в Issues только для страницы фрагмента", () => {
  const data = makeData([makeIssue()]);
  const sceneHtml = comments.viewHtml({ status: "ready", data: data }, { context: CONTEXT, isScene: true });
  assert.ok(sceneHtml.includes("Оставить комментарий в GitHub Issues"));
  assert.ok(sceneHtml.includes("Все комментарии в Issues"));
  assert.ok(sceneHtml.includes("https://github.com/o/r/issues/new?"));
  assert.ok(sceneHtml.includes("labels=comment"));
  assert.ok(sceneHtml.includes("https://github.com/o/r/issues?q="));

  const nonSceneHtml = comments.viewHtml({ status: "ready", data: data }, { isScene: false });
  assert.equal(nonSceneHtml.includes("Оставить комментарий в GitHub Issues"), false);
  assert.equal(nonSceneHtml.includes("Все комментарии в Issues"), false);
  assert.equal(nonSceneHtml.includes("/issues/new"), false);
  // Сама Issue и ссылка на неё на «не-фрагментной» странице всё ещё видны.
  assert.ok(nonSceneHtml.includes("Открыть Issue ↗"));
  assert.ok(nonSceneHtml.includes("Комментарии"));
});

test("viewHtml: поля GitHub экранируются, опасные URL не попадают в href/src", () => {
  const evil = makeIssue({
    number: 666,
    title: '<img src=x onerror=alert(1)>',
    url: "javascript:alert(1)",
    author: "<b>mallory</b>",
    authorUrl: "javascript:alert(1)",
    avatarUrl: "javascript:alert(1)",
    labels: [
      { name: '<img src=x onerror=alert(1)>', color: 'red" onmouseover="alert(1)', description: '"><svg onload=alert(1)>' },
      { name: "comment", color: "ededed", description: "" },
    ],
    tags: ['<img src=x onerror=alert(1)>'],
    text: "<iframe src=x onerror=alert(1)> [ссылка](javascript:alert(1))",
    comments: [
      {
        id: 667,
        url: "javascript:alert(1)",
        author: "<svg onload=alert(1)>",
        authorUrl: "data:text/html,<script>alert(1)</script>",
        avatarUrl: "javascript:alert(1)",
        createdAt: "2026-12-20T12:00:00Z",
        updatedAt: "2026-12-20T12:00:00Z",
        text: "<script>alert(1)</script>",
        reactions: {},
      },
    ],
  });
  const html = comments.viewHtml(
    { status: "ready", data: makeData([evil]) },
    { context: CONTEXT, isScene: true }
  );

  assert.equal(html.includes("<img src=x"), false);
  assert.equal(html.includes("<iframe"), false);
  assert.equal(html.includes("<svg"), false);
  assert.equal(html.includes("<script>"), false);
  assert.equal(html.includes("javascript:"), false);
  assert.equal(html.includes("data:text/html"), false);
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"));
  assert.ok(html.includes("&lt;iframe src=x onerror=alert(1)&gt;"));
  // Опасная ссылка Markdown не превращается в href: остаётся только подпись.
  assert.ok(html.includes("ссылка"));
  // У комментария нет валидной ссылки на GitHub и нет валидного аватара —
  // поэтому ни ссылки, ни <img> не появляется.
  assert.equal(html.includes('class="comment-issue-link"'), false);
  assert.equal(html.includes('class="comment-answer-link"'), false);
});
