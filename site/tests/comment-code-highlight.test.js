"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const comments = require("../comments.js");
const highlight = require("../python-highlight.js");
const { loadAppParts } = require("./helpers/app-source.js");

const PYTHON_SAMPLE = [
  "class Scene:",
  "    # комментарий",
  "    def construct(self):",
  "        label = 'a < b & c'",
  "        return 42",
].join("\n");

function fence(info, code) {
  return "```" + info + "\n" + code + "\n```";
}

function codeHtml(html) {
  const match = /<pre><code>([\s\S]*?)<\/code><\/pre>/.exec(html);
  assert.ok(match, "в выводе нет <pre><code>");
  return match[1];
}

// Текст узла code после снятия span'ов подсветки и HTML-сущностей. Проверяем
// именно то, что увидит mount: code.textContent при копировании.
function textContent(html) {
  return codeHtml(html)
    .replace(/<[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

test("Markdown: fenced Python (python/py, без языка) получает подсветку", () => {
  for (const info of ["python", "py", "PYTHON", "python3", "py3", ""]) {
    const html = comments.renderMarkdown(fence(info, PYTHON_SAMPLE));
    const inner = codeHtml(html);

    // Тот же результат, что у общего токенизатора: комментарии не копируют
    // regex и не добавляют собственных токенов.
    assert.equal(inner, highlight.highlightPython(PYTHON_SAMPLE), "info=" + JSON.stringify(info));
    for (const token of [
      "tok-keyword", "tok-comment", "tok-string", "tok-number", "tok-call", "tok-self",
    ]) {
      assert.ok(inner.includes('class="' + token + '"'), token + " для info=" + JSON.stringify(info));
    }
    assert.equal(textContent(html), PYTHON_SAMPLE);
  }
});

test("Markdown: другие явные языки fence остаются экранированным текстом", () => {
  const cases = [
    { info: "bash", code: "echo '<script>alert(1)</script>' && exit" },
    { info: "json", code: '{"key": "<b>&</b>", "n": 1}' },
    { info: "js", code: "const x = '<img src=x onerror=alert(1)>';" },
  ];
  for (const item of cases) {
    const html = comments.renderMarkdown(fence(item.info, item.code));
    assert.equal(codeHtml(html), comments.escapeHtml(item.code));
    assert.equal(codeHtml(html).includes("tok-"), false);
    assert.equal(textContent(html), item.code);
    assert.equal(/<script|<img|<b>/i.test(html), false);
  }
});

test("Markdown: подсветка не меняет textContent — пробелы, пустые строки, финальный перевод", () => {
  const code = [
    "def f():   ",
    "    # комментарий  ",
    "    value = 'a < b & c'  ",
    "",
    "    return value",
    "",
  ].join("\n");
  const html = comments.renderMarkdown(fence("python", code));

  assert.equal(textContent(html), code);
  assert.equal(textContent(html).endsWith("\n"), true);
  assert.ok(textContent(html).includes("def f():   "));
  assert.ok(textContent(html).includes("'a < b & c'  \n"));
  assert.equal(html.includes("\u200b"), false, "U+200B не должен попадать в комментарий");
});

test("Markdown: XSS-строки в Python-коде экранируются и не становятся разметкой", () => {
  const code = [
    "payload = '</code></pre><script>alert(1)</script>'",
    "html = \"<img src=x onerror=alert(2)> & 'quoted'\"",
    "# <svg onload=alert(3)>",
  ].join("\n");
  const html = comments.renderMarkdown(fence("python", code));
  const inner = codeHtml(html);

  assert.equal(textContent(html), code);
  assert.equal(inner.includes("<script"), false);
  assert.equal(inner.includes("<img"), false);
  assert.equal(inner.includes("<svg"), false);
  assert.equal(/<[^>]*\sonerror=/i.test(html), false);
  assert.equal((html.match(/<pre>/g) || []).length, 1);
  assert.equal((html.match(/<\/code><\/pre>/g) || []).length, 1);
  assert.match(inner, /<span class="tok-string">&#39;&lt;\/code&gt;&lt;\/pre&gt;&lt;script&gt;/);
  // Внутри code допустимы только сгенерированные tok-* классы.
  assert.equal(/class="(?!tok-)/.test(inner), false);
});

test("python-highlight.js — общий UMD: LEARNING_APP делегирует ему, маркер остаётся у редактора", () => {
  assert.equal(highlight.CODE_EOL_MARK, "\u200b");
  assert.equal(highlight.highlightPython("x = 1\n").includes("\u200b"), false);
  assert.equal(
    highlight.highlightedCodeHtml("x = 1\n"),
    highlight.highlightPython("x = 1\n") + "\u200b"
  );
  assert.equal(highlight.highlightedCodeHtml("x = 1"), highlight.highlightPython("x = 1"));
  assert.equal(highlight.PY_KEYWORDS.def, true);
  assert.ok(highlight.PY_TOKEN_RE instanceof RegExp);
  assert.ok(highlight.PY_CONST_RE instanceof RegExp);
  assert.equal(highlight.isPythonCall("f(", 1), true);

  const sandbox = loadAppParts();
  const A = sandbox.LEARNING_APP;
  const shared = sandbox.LEARNING_PYTHON_HIGHLIGHT;
  assert.equal(A.highlightPython(PYTHON_SAMPLE), highlight.highlightPython(PYTHON_SAMPLE));
  assert.equal(
    A.highlightPythonToken(PYTHON_SAMPLE, 0, "class"),
    highlight.highlightPythonToken(PYTHON_SAMPLE, 0, "class")
  );
  assert.equal(A.isPythonCall("f(", 1), true);
  // В VM-песочнице тот же UMD-модуль создаёт свой объект (другая realm):
  // accessor'ы LEARNING_APP должны указывать именно на него.
  assert.equal(A.PY_KEYWORDS, shared.PY_KEYWORDS);
  assert.equal(A.PY_TOKEN_RE, shared.PY_TOKEN_RE);
  assert.equal(A.PY_CONST_RE, shared.PY_CONST_RE);
  assert.equal(A.CODE_EOL_MARK, "\u200b");
  assert.equal(
    A.highlightedCodeHtml("x = 1\n"),
    highlight.highlightPython("x = 1\n") + "\u200b"
  );
  for (const name of ["PY_KEYWORDS", "PY_TOKEN_RE", "PY_CONST_RE", "CODE_EOL_MARK"]) {
    const descriptor = Object.getOwnPropertyDescriptor(A, name);
    assert.equal(typeof descriptor.get, "function", name + ": нет getter'а");
    assert.equal(typeof descriptor.set, "function", name + ": нет setter'а");
  }

  // Сеттеры LEARNING_APP по-прежнему меняют константы, которые видит
  // токенизатор (общий модуль), а не только локальную копию.
  const constRe = A.PY_CONST_RE;
  try {
    A.PY_CONST_RE = /^ЭТО_НЕ_СОВПАДЁТ$/;
    assert.equal(A.highlightPython("MAX_VALUE"), "MAX_VALUE");
  } finally {
    A.PY_CONST_RE = constRe;
  }
  assert.equal(A.highlightPython("MAX_VALUE"), '<span class="tok-const">MAX_VALUE</span>');
});
