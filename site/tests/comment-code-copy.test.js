"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const comments = require("../comments.js");

const SITE = path.resolve(__dirname, "..");

function readSite(name) {
  return fs.readFileSync(path.join(SITE, name), "utf8");
}

// Возвращает тело правила по точному селектору в начале строки. Селектор
// должен быть записан в style.css одной строкой, как остальные правила.
function cssRule(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp("(?:^|\\n)\\s*" + escaped + "\\s*\\{([^}]*)\\}").exec(css);
  return match ? match[1] : null;
}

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

function emptyResult() {
  return {
    issues: [],
    truncated: { search: false, issues: false, comments: false },
    fetchedAt: "2027-01-01T12:00:00Z",
    cached: false,
  };
}

function tick() {
  return new Promise(function (resolve) {
    setImmediate(resolve);
  });
}

function wait(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

function makeIssue(overrides) {
  return Object.assign(
    {
      number: 5,
      title: "Верхний комментарий",
      url: "https://github.com/o/r/issues/5",
      author: "alice",
      authorUrl: "https://github.com/alice",
      avatarUrl: "",
      createdAt: "2026-12-20T10:00:00Z",
      updatedAt: "2026-12-20T10:00:00Z",
      state: "open",
      labels: [{ name: "comment", color: "ededed", description: "" }],
      text: "",
      reactions: {},
      comments: [],
      commentsTruncated: false,
    },
    overrides || {}
  );
}

function makeContainer() {
  const listeners = {};
  return {
    innerHTML: "",
    listeners: listeners,
    addEventListener: function (type, listener) {
      listeners[type] = listener;
    },
    removeEventListener: function (type, listener) {
      if (listeners[type] === listener) {
        delete listeners[type];
      }
    },
  };
}

function fakeClassList(names) {
  const values = new Set(names || []);
  return {
    contains: function (name) {
      return values.has(name);
    },
    toggle: function (name, force) {
      const next = force === undefined ? !values.has(name) : !!force;
      if (next) {
        values.add(name);
      } else {
        values.delete(name);
      }
      return next;
    },
  };
}

// Минимальный фейковый DOM одного кодового блока: mount ищет обёртку по
// классу, код и live-region — через querySelector, а состояние меняет на
// самой кнопке. Этого достаточно, чтобы проверить обработчик без браузера.
function makeCodeBlock(text) {
  const attributes = {
    "data-comments-action": "copy-code",
    "aria-label": "Скопировать код",
    title: "Скопировать код",
  };
  const button = {
    parentNode: null,
    classList: fakeClassList(["icon-button", "copy-button", "comment-code-copy"]),
    getAttribute: function (name) {
      return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    },
    setAttribute: function (name, value) {
      attributes[name] = String(value);
    },
    attributes: attributes,
  };
  const code = { nodeName: "CODE", textContent: text, childNodes: [] };
  const status = {
    nodeName: "SPAN",
    textContent: "",
    childNodes: [],
    getAttribute: function (name) {
      return name === "data-comments-code-status" ? "" : null;
    },
  };
  const pre = { nodeName: "PRE", childNodes: [code] };
  const block = {
    nodeName: "DIV",
    className: "comment-code-block",
    childNodes: [button, status, pre],
    querySelector: function (selector) {
      if (selector === "code") {
        return code;
      }
      if (selector === "[data-comments-code-status]") {
        return status;
      }
      return null;
    },
  };
  button.parentNode = block;
  return { block: block, button: button, code: code, status: status };
}

function clickCode(container, dom) {
  let prevented = false;
  container.listeners.click({
    target: dom.button,
    preventDefault: function () {
      prevented = true;
    },
  });
  return prevented;
}

test("Markdown: fenced block получает обёртку и кнопку, inline code — нет", () => {
  const html = comments.renderMarkdown(
    ["```python", "print('<script>&')", "print(1)", "```", "", "`inline`"].join("\n")
  );

  assert.match(
    html,
    /<div class="comment-code-block"><button type="button" class="icon-button copy-button comment-code-copy" data-comments-action="copy-code" aria-label="Скопировать код" title="Скопировать код"><svg /
  );
  assert.match(
    html,
    /<pre><code>print\(&#39;&lt;script&gt;&amp;&#39;\)\nprint\(1\)<\/code><\/pre><\/div><p><code>inline<\/code><\/p>$/
  );
  assert.equal(html.includes("<script>"), false);
  assert.equal(/<button[^>]*\sid=/.test(html), false);
  assert.equal((html.match(/data-comments-action="copy-code"/g) || []).length, 1);
  assert.equal((html.match(/class="comment-code-block"/g) || []).length, 1);

  // Код не продублирован в атрибутах кнопки: текста хватит DOM.
  assert.equal(html.includes("data-code="), false);
  assert.equal(html.includes("data-copy"), false);

  // Inline <code> остаётся прежним и без кнопки.
  assert.match(html, /<p><code>inline<\/code><\/p>/);
  assert.equal((html.match(/role="status"/g) || []).length, 1);
});

test("Markdown: каждый fenced block получает свою кнопку, язык не выводится", () => {
  const html = comments.renderMarkdown(["```js", "one", "```", "", "~~~", "two", "~~~"].join("\n"));

  assert.equal((html.match(/class="comment-code-block"/g) || []).length, 2);
  assert.equal((html.match(/data-comments-action="copy-code"/g) || []).length, 2);
  assert.equal((html.match(/role="status"/g) || []).length, 2);
  assert.match(html, /<pre><code>one<\/code><\/pre>/);
  assert.match(html, /<pre><code>two<\/code><\/pre>/);
  assert.equal(html.includes(">js<"), false);

  // Inline code и raw HTML не стали блоками с кнопкой.
  const inline = comments.renderMarkdown("`x`");
  assert.equal(inline.includes("comment-code-block"), false);
  assert.equal(inline.includes("copy-code"), false);
});

test("viewHtml: кнопка есть и у верхнего комментария, и у ответа", () => {
  const answer = {
    id: 11,
    url: "https://github.com/o/r/issues/5#issuecomment-11",
    author: "bob",
    authorUrl: "https://github.com/bob",
    avatarUrl: "",
    createdAt: "2026-12-20T12:00:00Z",
    updatedAt: "2026-12-20T12:00:00Z",
    text: "Ответ:\n\n```py\nprint('answer')\n```",
    reactions: {},
  };
  const html = comments.viewHtml(
    {
      status: "ready",
      data: {
        issues: [
          makeIssue({
            text: "Верхний:\n\n```py\nprint('issue')\n```",
            comments: [answer],
          }),
        ],
        truncated: { search: false, issues: false, comments: false },
        fetchedAt: "2027-01-01T12:00:00Z",
        cached: false,
      },
    },
    { context: CONTEXT, isScene: true }
  );

  assert.equal((html.match(/data-comments-action="copy-code"/g) || []).length, 2);
  assert.match(html, /<pre><code>print\(&#39;issue&#39;\)<\/code><\/pre>/);
  assert.match(html, /<pre><code>print\(&#39;answer&#39;\)<\/code><\/pre>/);

  const answersTitle = html.indexOf('<h4 class="comment-answers-title">');
  const issueButton = html.indexOf('data-comments-action="copy-code"');
  const answerButton = html.indexOf('data-comments-action="copy-code"', issueButton + 1);
  assert.ok(issueButton !== -1, "кнопка в тексте Issue");
  assert.ok(answerButton !== -1, "кнопка в ответе");
  assert.ok(issueButton < answersTitle, "кнопка Issue до списка ответов");
  assert.ok(answerButton > answersTitle, "кнопка ответа после заголовка ответов");
});

test("copyTextToClipboard: clipboard получает исходный текст без HTML-сущностей", async () => {
  const writes = [];
  let done = 0;
  let failed = 0;
  const source = "a & b < c\n\tconst s = '<script>alert(1)</script>';";

  comments.copyTextToClipboard(
    source,
    {
      clipboard: {
        writeText: function (value) {
          writes.push(value);
          return Promise.resolve();
        },
      },
      legacyCopy: function () {
        throw new Error("legacy не должен вызываться");
      },
      promptCopy: function () {
        throw new Error("prompt не должен вызываться");
      },
    },
    function () {
      done += 1;
    },
    function () {
      failed += 1;
    }
  );
  await tick();

  assert.deepEqual(writes, [source]);
  assert.equal(done, 1);
  assert.equal(failed, 0);
});

test("copyTextToClipboard: отказ clipboard уходит в legacy, затем в prompt", async () => {
  const calls = [];
  let done = 0;
  let failed = 0;

  comments.copyTextToClipboard(
    "x < y",
    {
      clipboard: {
        writeText: function () {
          calls.push("clipboard");
          return Promise.reject(new Error("denied"));
        },
      },
      legacyCopy: function (text) {
        calls.push("legacy:" + text);
        return true;
      },
      promptCopy: function () {
        calls.push("prompt");
        return true;
      },
    },
    function () {
      done += 1;
    },
    function () {
      failed += 1;
    }
  );
  await tick();
  assert.deepEqual(calls, ["clipboard", "legacy:x < y"]);
  assert.equal(done, 1);
  assert.equal(failed, 0);

  calls.length = 0;
  done = 0;
  failed = 0;
  comments.copyTextToClipboard(
    "x < y",
    {
      clipboard: {
        writeText: function () {
          calls.push("clipboard");
          return Promise.reject(new Error("denied"));
        },
      },
      legacyCopy: function (text) {
        calls.push("legacy:" + text);
        return false;
      },
      promptCopy: function (text) {
        calls.push("prompt:" + text);
        return true;
      },
    },
    function () {
      done += 1;
    },
    function () {
      failed += 1;
    }
  );
  await tick();
  assert.deepEqual(calls, ["clipboard", "legacy:x < y", "prompt:x < y"]);
  assert.equal(done, 0);
  assert.equal(failed, 1);
});

test("copyTextToClipboard: синхронное исключение и отсутствие clipboard не ломают копирование", async () => {
  const calls = [];
  let done = 0;

  comments.copyTextToClipboard(
    "boom",
    {
      clipboard: {
        writeText: function () {
          throw new Error("sync");
        },
      },
      legacyCopy: function () {
        calls.push("legacy");
        return true;
      },
      promptCopy: function () {
        calls.push("prompt");
        return true;
      },
    },
    function () {
      done += 1;
    },
    function () {}
  );
  await tick();
  assert.deepEqual(calls, ["legacy"]);
  assert.equal(done, 1);

  const fallbackCalls = [];
  let failed = 0;
  comments.copyTextToClipboard(
    "нет clipboard",
    {
      clipboard: null,
      legacyCopy: function () {
        fallbackCalls.push("legacy");
        return false;
      },
      promptCopy: function (text) {
        fallbackCalls.push("prompt:" + text);
        return true;
      },
    },
    function () {},
    function () {
      failed += 1;
    }
  );
  assert.deepEqual(fallbackCalls, ["legacy", "prompt:нет clipboard"]);
  assert.equal(failed, 1);
});

test("mount: клик копирует текст блока, показывает успех и возвращает иконку", async () => {
  const container = makeContainer();
  const copied = [];
  const widget = comments.mount(container, {
    context: CONTEXT,
    client: { getSceneComments: function () { return Promise.resolve(emptyResult()); } },
    copyFeedbackMs: 40,
    copyText: function (value, done) {
      copied.push(value);
      done();
    },
  });
  await tick();

  const dom = makeCodeBlock("print('<script>&')\nprint(2)");
  assert.equal(clickCode(container, dom), true);
  await tick();

  assert.deepEqual(copied, ["print('<script>&')\nprint(2)"]);
  assert.equal(dom.button.classList.contains("is-copied"), true);
  assert.equal(dom.button.attributes["aria-label"], "Код скопирован");
  assert.equal(dom.button.attributes.title, "Код скопирован");
  assert.equal(dom.status.textContent, "Код скопирован");

  await wait(60);
  assert.equal(dom.button.classList.contains("is-copied"), false);
  assert.equal(dom.button.attributes["aria-label"], "Скопировать код");
  assert.equal(dom.button.attributes.title, "Скопировать код");
  assert.equal(dom.status.textContent, "");

  widget.destroy();
  assert.equal(container.innerHTML, "");
});

test("mount: повторный клик перезапускает таймер, ошибка не оставляет «успех»", async () => {
  const container = makeContainer();
  let copyCalls = 0;
  let fail = false;
  const widget = comments.mount(container, {
    context: CONTEXT,
    client: { getSceneComments: function () { return Promise.resolve(emptyResult()); } },
    copyFeedbackMs: 120,
    copyText: function (value, done, failCopy) {
      copyCalls += 1;
      if (fail) {
        failCopy();
        return;
      }
      done();
    },
  });
  await tick();

  const dom = makeCodeBlock("x = 1");
  clickCode(container, dom);
  await wait(70);
  assert.equal(dom.button.classList.contains("is-copied"), true);
  clickCode(container, dom);
  await wait(70);
  // Первый таймер снят вторым кликом: на 140 мс от первого клика успех жив.
  assert.equal(dom.button.classList.contains("is-copied"), true);
  await wait(90);
  assert.equal(dom.button.classList.contains("is-copied"), false);
  assert.equal(copyCalls, 2);

  fail = true;
  clickCode(container, dom);
  await tick();
  assert.equal(dom.button.classList.contains("is-copied"), false);
  assert.equal(dom.button.attributes["aria-label"], "Скопировать код");
  assert.equal(dom.status.textContent, "");

  widget.destroy();
});

test("mount: destroy снимает таймер возврата состояния", async () => {
  const container = makeContainer();
  const widget = comments.mount(container, {
    context: CONTEXT,
    client: { getSceneComments: function () { return Promise.resolve(emptyResult()); } },
    copyFeedbackMs: 40,
    copyText: function (value, done) {
      done();
    },
  });
  await tick();

  const dom = makeCodeBlock("x = 1");
  clickCode(container, dom);
  assert.equal(dom.button.classList.contains("is-copied"), true);
  widget.destroy();
  await wait(70);
  // Таймер снят при destroy: отвязанная кнопка больше не меняется.
  assert.equal(dom.button.classList.contains("is-copied"), true);
});

test("CSS комментария: код-блок растёт по содержимому, строки переносятся", () => {
  const css = readSite("style.css");
  const block = cssRule(css, ".comment-code-block > pre");
  assert.ok(block, "нет правила .comment-code-block > pre");
  // Глобальные pre { max-height: 560px; overflow: auto } и
  // .comment-md pre { overflow-x: auto } перекрыты: ни высоты, ни скролла.
  assert.match(block, /(?:^|[\s;])max-height:\s*none\s*;/);
  assert.match(block, /(?:^|[\s;])overflow:\s*visible\s*;/);
  assert.equal((block.match(/max-height:/g) || []).length, 1);
  assert.equal((block.match(/overflow(?:-[xy])?:/g) || []).length, 1);
  // Верхний отступ под кнопку копирования сохранён.
  assert.match(block, /padding-top:\s*2rem\s*;/);

  const code = cssRule(css, ".comment-code-block > pre code");
  assert.ok(code, "нет правила .comment-code-block > pre code");
  assert.match(code, /white-space:\s*pre-wrap\s*;/);
  assert.match(code, /overflow-wrap:\s*anywhere\s*;/);

  // Селекторы с равной специфичностью обязаны идти после общих правил,
  // иначе каскад вернёт старую прокрутку.
  assert.ok(css.indexOf("\n.comment-code-block > pre {") > css.indexOf("\npre {"));
  assert.ok(css.indexOf("\n.comment-code-block > pre {") > css.indexOf("\n.comment-md pre {"));
  assert.ok(css.indexOf("\n.comment-code-block > pre code {") > css.indexOf("\n.comment-md pre code {"));

  // Кнопка копирования осталась абсолютной в правом верхнем углу обёртки.
  const button = cssRule(css, ".comment-code-block .comment-code-copy");
  assert.ok(button);
  assert.match(button, /position:\s*absolute\s*;/);
  assert.match(button, /top:\s*0\.25rem\s*;/);
  assert.match(button, /right:\s*0\.5rem\s*;/);
});

test("CSS: обычные pre (предпросмотр промпта и код-оригинал) не затронуты", () => {
  const css = readSite("style.css");
  const base = cssRule(css, "pre");
  assert.ok(base, "нет глобального правила pre");
  assert.match(base, /max-height:\s*560px\s*;/);
  assert.match(base, /overflow:\s*auto\s*;/);

  const prompt = cssRule(css, ".prompt-preview pre");
  assert.ok(prompt, "предпросмотр промпта потерял ограничение высоты");
  assert.match(prompt, /max-height:\s*360px\s*;/);

  const original = cssRule(css, ".code-original pre");
  assert.ok(original, "код-оригинал потерял ограничение высоты");
  assert.match(original, /max-height:\s*360px\s*;/);

  // Новое ослабление ограничено обёрткой комментария, а не селектором pre.
  assert.equal(/^\s*pre\s*\{[^}]*max-height:\s*none/m.test(css), false);
  assert.equal(/^\s*pre\s*\{[^}]*overflow:\s*visible/m.test(css), false);
});
