"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const comments = require("../comments.js");

const SCENE_FILE = "data/radio-materials/module-1-conductors-semiconductors/scenes/00_stages_and_classes.py";
const PAGE_ID = "scene:radio-materials/module-1-conductors-semiconductors/00_stages_and_classes";

// Тело в формате реальной Issue #5: служебные строки, пустая строка, текст.
const OLD_BODY = [
  "**Фрагмент:** `" + SCENE_FILE + "`",
  "**Конспект:** Проводники и полупроводники (Радиоматериалы)",
  "**Страница:** https://rganization-of-study.github.io/learningVisualization/#/subject/radio-materials/module-1-conductors-semiconductors/00_stages_and_classes",
  "",
  "Стоит добавить пример с **температурным коэффициентом** сопротивления.",
  "",
  "И ещё один абзац.",
].join("\n");

const CONTEXT = {
  owner: "rganization-of-Study",
  repo: "learningVisualization",
  commentsLabel: "comment",
  sceneFile: SCENE_FILE,
  pageId: PAGE_ID,
  subjectTitle: "Радиоматериалы",
  conspectTitle: "Проводники и полупроводники",
  sceneTitle: "Стадии и классы",
  pageUrl: "https://rganization-of-study.github.io/learningVisualization/#/subject/radio-materials/module-1-conductors-semiconductors/00_stages_and_classes",
  isScene: true,
};

function issue(body, labels, extra) {
  return Object.assign(
    {
      number: 5,
      title: "[comment] Проводники и полупроводники / Стадии и классы",
      body: body,
      labels: (labels || ["comment"]).map(function (name) {
        return { name: name, color: "ededed" };
      }),
    },
    extra || {}
  );
}

test("старый формат Issue #5: путь фрагмента и текст без служебных строк", () => {
  const parsed = comments.parseIssueBody(OLD_BODY);
  assert.equal(parsed.sceneFile, SCENE_FILE);
  assert.equal(parsed.conspect, "Проводники и полупроводники (Радиоматериалы)");
  assert.equal(parsed.pageId, "");
  assert.match(parsed.page, /^https:\/\/.*#\/subject\/radio-materials\/module-1-conductors-semiconductors\/00_stages_and_classes$/);
  assert.equal(
    parsed.text,
    "Стоит добавить пример с **температурным коэффициентом** сопротивления.\n\nИ ещё один абзац."
  );
  assert.equal(parsed.text.includes("**Фрагмент:**"), false);
  assert.equal(parsed.text.includes("**Конспект:**"), false);
  assert.equal(parsed.text.includes("**Страница:**"), false);
  assert.equal(parsed.hasFragmentHeader, true);
});

test("старый формат с HTML-маркером из прежней кнопки: маркер не попадает в текст", () => {
  const body = [
    "**Фрагмент:** `" + SCENE_FILE + "`",
    "**Конспект:** Проводники",
    "**Страница:** https://example.test/#/x",
    "",
    "<!-- Опишите комментарий ниже этой строки -->",
    "",
    "Текст после маркера.",
  ].join("\n");
  const parsed = comments.parseIssueBody(body);
  assert.equal(parsed.sceneFile, SCENE_FILE);
  assert.equal(parsed.text, "Текст после маркера.");
  assert.equal(parsed.text.includes("Опишите"), false);
});

test("привязка Issue: метка comment и путь фрагмента", () => {
  const oldIssue = issue(OLD_BODY, ["comment", "bug", "question"]);
  assert.equal(comments.hasCommentLabel(oldIssue, "comment"), true);
  assert.equal(comments.issueMatchesScene(oldIssue, CONTEXT), true);

  const otherScene = Object.assign({}, CONTEXT, {
    sceneFile: "data/radio-materials/module-1-conductors-semiconductors/scenes/01_band_theory.py",
    pageId: "scene:radio-materials/module-1-conductors-semiconductors/01_band_theory",
  });
  assert.equal(comments.issueMatchesScene(oldIssue, otherScene), false);

  assert.equal(comments.issueMatchesScene(issue(OLD_BODY, ["bug"]), CONTEXT), false);

  const otherBody = OLD_BODY.replace(SCENE_FILE, "data/radio-materials/module-1-conductors-semiconductors/scenes/01_band_theory.py");
  assert.equal(comments.issueMatchesScene(issue(otherBody, ["comment"]), CONTEXT), false);
});

test("привязка по скрытому page_id (новый формат) тоже работает", () => {
  const body = [
    "**Фрагмент:** `data/mathematics/limits-introduction/scenes/02_definition.py`",
    "**Конспект:** Другой",
    "**Страница:** https://example.test/#/other",
    "<!-- Опишите комментарий ниже этой строки -->",
    "<!-- learning-comments:page_id=" + PAGE_ID + " -->",
    "",
    "Текст.",
  ].join("\n");
  const marked = issue(body, ["comment"]);
  const parsed = comments.parseIssueBody(body);
  assert.equal(parsed.pageId, PAGE_ID);
  assert.equal(parsed.text, "Текст.");
  assert.equal(parsed.text.includes("learning-comments"), false);
  assert.equal(comments.issueMatchesScene(marked, CONTEXT), true);
});

test("теги верхнего комментария — все метки, кроме comment", () => {
  const withTags = issue(OLD_BODY, ["comment", "bug", "documentation", "enhancement", "question"]);
  assert.deepEqual(comments.issueTags(withTags, "comment"), [
    "bug",
    "documentation",
    "enhancement",
    "question",
  ]);
  assert.deepEqual(comments.issueTags(issue(OLD_BODY, ["comment"]), "comment"), []);
  assert.deepEqual(comments.issueTags(issue(OLD_BODY, ["comment"]), "comment"), []);
  assert.deepEqual(comments.issueTags(issue(OLD_BODY, ["bug"]), "comment"), ["bug"]);
  assert.deepEqual(comments.labelNames(issue(OLD_BODY, ["comment", "bug"])), ["comment", "bug"]);
});

test("buildSearchQuery — точечный поиск по репозиторию, метке и пути", () => {
  assert.equal(
    comments.buildSearchQuery(CONTEXT),
    'repo:rganization-of-Study/learningVisualization is:issue label:comment "' + SCENE_FILE + '" in:body'
  );
});

test("buildNewIssueUrl: заголовок без [comment], старый формат тела + скрытый page_id и метка", () => {
  const url = comments.buildNewIssueUrl(CONTEXT);
  const parsedUrl = new URL(url);
  assert.equal(parsedUrl.origin, "https://github.com");
  assert.equal(parsedUrl.pathname, "/rganization-of-Study/learningVisualization/issues/new");
  assert.equal(parsedUrl.searchParams.get("labels"), "comment");
  const title = parsedUrl.searchParams.get("title");
  assert.equal(title, "Проводники и полупроводники / Стадии и классы");
  assert.doesNotMatch(title, /^\[comment\] /);

  const body = parsedUrl.searchParams.get("body");
  assert.equal(body.split("\n")[0], "**Фрагмент:** `" + SCENE_FILE + "`");
  assert.match(body.split("\n")[1], /^\*\*Конспект:\*\* /);
  assert.match(body.split("\n")[2], /^\*\*Страница:\*\* https?:\/\//);
  assert.equal(body.split("\n")[3], "");
  assert.ok(body.includes("\n\n<!-- Опишите комментарий ниже этой строки -->\n"));
  assert.ok(body.includes("<!-- learning-comments:page_id=" + PAGE_ID + " -->"));
  assert.equal(parseOldFragmentLine(body), SCENE_FILE);

  const withUserText = body.replace(
    comments.COMMENT_PLACEHOLDER,
    comments.COMMENT_PLACEHOLDER + "\n\nМой комментарий про этот фрагмент.\n"
  );
  const parsed = comments.parseIssueBody(withUserText);
  assert.equal(parsed.sceneFile, SCENE_FILE);
  assert.equal(parsed.pageId, PAGE_ID);
  assert.equal(parsed.text, "Мой комментарий про этот фрагмент.");
});

function parseOldFragmentLine(body) {
  // То же правило, что у прежнего парсера: только строка шаблона в обратных кавычках.
  const match = /^\*\*Фрагмент:\*\*\s*`([^`]+)`\s*$/m.exec(body);
  return match ? match[1] : "";
}

test("normalizeReactions сохраняет все восемь типов и total_count", () => {
  const source = {
    "+1": 1,
    "-1": 2,
    laugh: 3,
    hooray: 4,
    confused: 5,
    heart: 6,
    rocket: 7,
    eyes: 8,
    total_count: 36,
  };
  assert.deepEqual(comments.normalizeReactions(source), source);
  assert.deepEqual(comments.normalizeReactions(null), {
    "+1": 0,
    "-1": 0,
    laugh: 0,
    hooray: 0,
    confused: 0,
    heart: 0,
    rocket: 0,
    eyes: 0,
    total_count: 0,
  });
});
