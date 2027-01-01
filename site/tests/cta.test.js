"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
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

const STYLE_PATH = path.join(__dirname, "..", "style.css");

function ctaMarkup() {
  const html = comments.viewHtml({ status: "loading" }, { context: CONTEXT, isScene: true });
  const start = html.indexOf('<div class="comments-cta">');
  assert.notEqual(start, -1, "CTA отсутствует на странице фрагмента");
  return html.slice(start);
}

function ruleBody(css, selector) {
  const match = new RegExp(selector + "\\s*\\{([^}]*)\\}").exec(css);
  return match ? match[1] : null;
}

function topMarginPx(rule) {
  const explicit = /(?:^|;)\s*margin-top:\s*([^;]+)/.exec(rule);
  const shorthand = /(?:^|;)\s*margin:\s*([^;]+)/.exec(rule);
  const value = explicit ? explicit[1].trim() : shorthand ? shorthand[1].trim().split(/\s+/)[0] : null;
  if (!value) return null;
  const match = /^(\d*\.?\d+)(rem|px)$/.exec(value);
  if (!match) return null;
  return parseFloat(match[1]) * (match[2] === "rem" ? 16 : 1);
}

test("CTA: «Все комментарии» идёт первой, «Оставить комментарий» — второй, подсказка — внизу", () => {
  const cta = ctaMarkup();
  const allIndex = cta.indexOf("Все комментарии в Issues");
  const newIssueIndex = cta.indexOf("Оставить комментарий в GitHub Issues");
  const hintIndex = cta.indexOf('class="comments-cta-hint"');

  assert.ok(allIndex >= 0, "нет ссылки «Все комментарии в Issues»");
  assert.ok(newIssueIndex >= 0, "нет ссылки «Оставить комментарий в GitHub Issues»");
  assert.ok(allIndex < newIssueIndex, "«Все комментарии» должна стоять первой");
  assert.ok(hintIndex > newIssueIndex, "подсказка должна идти после действий");

  // Порядок закреплён в разметке, а не только визуально: ссылка на все Issues
  // идёт сразу за открывающим тегом, кнопка новой Issue — после неё.
  assert.match(
    cta,
    /^<div class="comments-cta"><a class="comments-all-link" href="https:\/\/github\.com\/o\/r\/issues\?q=[^"]*" target="_blank" rel="noopener noreferrer">Все комментарии в Issues ↗<\/a><a class="button comments-new-issue" href="https:\/\/github\.com\/o\/r\/issues\/new\?[^"]*" target="_blank" rel="noopener noreferrer">Оставить комментарий в GitHub Issues<\/a><p class="comments-cta-hint">/
  );
});

test("CTA: flex-раскладка прижимает действия к правому краю, подсказка занимает свою строку", () => {
  const css = fs.readFileSync(STYLE_PATH, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

  const cta = ruleBody(css, "\\.comments-cta");
  assert.ok(cta, "нет правила .comments-cta");
  assert.match(cta, /display:\s*flex/);
  assert.match(cta, /justify-content:\s*flex-end/);

  const hint = ruleBody(css, "\\.comments-cta-hint");
  assert.ok(hint, "нет правила .comments-cta-hint");
  assert.match(hint, /flex:\s*1\s+1\s+100%/);

  // На узких экранах основная кнопка остаётся во всю ширину, а общий
  // flex-контейнер по-прежнему выравнивает оставшиеся действия справа.
  assert.match(css, /\.comments-cta \.button\s*\{[^}]*width:\s*100%/);
});

test("CTA: подсказка опущена отдельным верхним отступом, зазор действий не тронут", () => {
  const css = fs.readFileSync(STYLE_PATH, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const cta = ruleBody(css, "\\.comments-cta");
  const hint = ruleBody(css, "\\.comments-cta-hint");
  assert.ok(cta, "нет правила .comments-cta");
  assert.ok(hint, "нет правила .comments-cta-hint");

  // Между действиями остаётся прежний row-gap 0.5rem: трогаем только подсказку.
  assert.match(cta, /gap:\s*0\.5rem\s+1rem/);

  // Новый отступ задан свойством, а не измерением: он положительный и лежит
  // на 4-px сетке, поэтому подсказка становится ниже действий.
  const top = topMarginPx(hint);
  assert.ok(top !== null, "верхний отступ подсказки должен быть задан в rem или px");
  assert.ok(top > 0, "верхний отступ подсказки должен быть положительным");
  assert.equal(top % 4, 0, "верхний отступ подсказки должен держаться 4-px сетки");
});
