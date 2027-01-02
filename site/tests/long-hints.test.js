"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { SITE, readSite, loadAppParts } = require("./helpers/app-source.js");

// Склеивает содержимое строковых литералов файла, чтобы разметка, собранная
// конкатенацией JS-строк, снова стала похожа на HTML. Выражения между
// строками заменяются пробелами — для поиска атрибутов этого достаточно.
function literalMarkup(source) {
  const literalRe = /'(?:\\[\s\S]|[^'\\])*'|"(?:\\[\s\S]|[^"\\])*"|`(?:\\[\s\S]|[^`\\])*`/g;
  let joined = "";
  let last = 0;
  let match;
  while ((match = literalRe.exec(source))) {
    joined += " " + source.slice(last, match.index).replace(/[^\s]/g, " ");
    joined += match[0]
      .slice(1, -1)
      .replace(/\\n/g, " ")
      .replace(/\\"/g, '"')
      .replace(/\\'/g, "'");
    last = match.index + match[0].length;
  }
  return joined;
}

function conflictingTags(markup) {
  const tags = markup.match(/<[a-zA-Z][^<>]*>/g) || [];
  return tags.filter(function (tag) {
    return /\bdata-longhint\s*=/.test(tag) && /\btitle\s*=/.test(tag);
  });
}

function fakeButton() {
  const attrs = {};
  const button = {
    attrs: attrs,
    classList: {
      toggle: function () {},
    },
    setAttribute: function (name, value) {
      attrs[name] = String(value);
    },
    getAttribute: function (name) {
      return Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null;
    },
    hasAttribute: function (name) {
      return Object.prototype.hasOwnProperty.call(attrs, name);
    },
    removeAttribute: function (name) {
      delete attrs[name];
    },
  };
  Object.defineProperty(button, "title", {
    get: function () {
      return attrs.title || "";
    },
    set: function () {
      throw new Error("элемент с data-longhint не должен получать нативный title");
    },
  });
  return button;
}

function fakeNode(tag, attrs, parent) {
  return {
    tag: tag,
    nodeType: 1,
    parentElement: parent || null,
    attrs: Object.assign({}, attrs || {}),
    getAttribute: function (name) {
      return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null;
    },
    hasAttribute: function (name) {
      return Object.prototype.hasOwnProperty.call(this.attrs, name);
    },
    removeAttribute: function (name) {
      delete this.attrs[name];
    },
  };
}

test("разметка с data-longhint не содержит нативного title", () => {
  const files = [];
  for (const dir of ["app", "comments"]) {
    for (const name of fs.readdirSync(path.join(SITE, dir))) {
      if (name.endsWith(".js")) {
        files.push(dir + "/" + name);
      }
    }
  }
  const found = [];
  for (const name of files) {
    for (const tag of conflictingTags(literalMarkup(readSite(name)))) {
      found.push(name + ": " + tag.slice(0, 160));
    }
  }
  for (const tag of conflictingTags(readSite("index.html"))) {
    found.push("index.html: " + tag.slice(0, 160));
  }
  assert.deepEqual(found, [], "у элемента с data-longhint не должно быть title");
});

test("синхронизация переключателей не ставит нативный title", () => {
  const A = loadAppParts().LEARNING_APP;

  const promptButton = fakeButton();
  A.syncPromptPanelToggle(promptButton, true);
  assert.equal(promptButton.attrs["aria-expanded"], "true");
  assert.equal(promptButton.attrs["aria-label"], A.PROMPT_PANEL_CLOSE_LABEL);
  assert.equal(promptButton.attrs["data-longhint"], A.PROMPT_PANEL_CLOSE_HINT);
  assert.equal(promptButton.hasAttribute("title"), false);
  A.syncPromptPanelToggle(promptButton, false);
  assert.equal(promptButton.attrs["aria-expanded"], "false");
  assert.equal(promptButton.attrs["aria-label"], A.PROMPT_PANEL_OPEN_LABEL);
  assert.equal(promptButton.attrs["data-longhint"], A.PROMPT_PANEL_OPEN_HINT);
  assert.equal(promptButton.hasAttribute("title"), false);

  const fullscreenButton = fakeButton();
  A.syncCodeFullscreenButton(fullscreenButton, true);
  assert.equal(fullscreenButton.attrs["aria-pressed"], "true");
  assert.equal(fullscreenButton.attrs["aria-label"], A.CODE_FULLSCREEN_EXIT_LABEL);
  assert.equal(fullscreenButton.attrs["data-longhint"], A.CODE_FULLSCREEN_EXIT_HINT);
  assert.equal(fullscreenButton.hasAttribute("title"), false);
  A.syncCodeFullscreenButton(fullscreenButton, false);
  assert.equal(fullscreenButton.attrs["aria-pressed"], "false");
  assert.equal(fullscreenButton.attrs["aria-label"], A.CODE_FULLSCREEN_LABEL);
  assert.equal(fullscreenButton.attrs["data-longhint"], A.CODE_FULLSCREEN_HINT);
  assert.equal(fullscreenButton.hasAttribute("title"), false);

  // Эти функции и статическую разметку кнопок коммита/промпта/кода правят
  // вместе: нативный title в них больше не появляется ни в одной ветке.
  for (const name of [
    "app/prompt-build.js",
    "app/prompt-panel.js",
    "app/code-render.js",
    "app/code-fullscreen.js",
    "app/commit-plan.js",
  ]) {
    assert.doesNotMatch(readSite(name), /\.title\s*=/, name);
    assert.doesNotMatch(readSite(name), /setAttribute\(\s*["']title["']/, name);
  }
});

test("longHintFrom: оба атрибута оставляют только кастомную подсказку", () => {
  const A = loadAppParts().LEARNING_APP;
  const element = fakeNode("button", {
    "data-longhint": "Кастомная подсказка",
    title: "Нативная подсказка",
  });
  assert.equal(A.longHintFrom(element), element);
  assert.equal(element.getAttribute("title"), null);
  assert.equal(element.getAttribute("data-longhint"), "Кастомная подсказка");
});

test("longHintFrom: подсказка предка уступает title вложенного контрола", () => {
  const A = loadAppParts().LEARNING_APP;
  const block = fakeNode("div", { "data-longhint": "Редактировать код" });
  const button = fakeNode("button", { title: "Скопировать код" }, block);
  const icon = fakeNode("svg", {}, button);
  const code = fakeNode("pre", {}, block);
  const bare = fakeNode("div", {});

  assert.equal(A.longHintFrom(icon), null);
  assert.equal(button.getAttribute("title"), "Скопировать код");
  assert.equal(A.longHintFrom(code), block);
  assert.equal(A.longHintFrom(bare), null);
  assert.equal(A.longHintFrom({ nodeType: 3 }), null);
});
