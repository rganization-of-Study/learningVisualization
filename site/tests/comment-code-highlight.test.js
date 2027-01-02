"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const comments = require("../comments.js");
const hljs = require("../vendor/highlight.min.js");
const highlight = require("../python-highlight.js");
const { loadAppParts } = require("./helpers/app-source.js");

const PYTHON_SAMPLE = [
  "class Scene:",
  "    # комментарий",
  "    def construct(self):",
  "        label = 'a < b & c'",
  "        return 42",
].join("\n");

// Фрагмент реального комментария к Issue #14 (study-commons/Scenebook):
// function, var, строки, свойства и вложенные вызовы без Python-токенов.
const JS_SAMPLE = [
  "function buildNewIssueUrl(context) {",
  "  if (!context || !context.owner) {",
  '    return "";',
  "  }",
  '  var title = "[comment] " + String(context.sceneTitle || "");',
  "  return title;",
  "}",
].join("\n");
const TS_SAMPLE = "interface Shape { width: number }\nconst box: Shape = { width: 3 };";
const JSON_SAMPLE = '{"a": 1, "b": [true, null]}';
const BASH_SAMPLE = 'for f in *.txt; do echo "$f"; done';
const CPP_SAMPLE = "int main() { return 0; }";
const SQL_SAMPLE = "SELECT id FROM users WHERE active = 1;";
const HTML_SAMPLE = '<div class="x"><span>hi</span></div>';
const CSS_SAMPLE = "body { color: red; }\n.a:hover { margin: 0; }";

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
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

function expected(code, language) {
  return hljs.highlight(code, { language: language, ignoreIllegals: true }).value;
}

test("Markdown: javascript из Issue #14 подсвечивается highlight.js", () => {
  const html = comments.renderMarkdown(fence("javascript", JS_SAMPLE));
  const inner = codeHtml(html);

  assert.equal(inner, expected(JS_SAMPLE, "javascript"));
  for (const token of [
    "hljs-keyword", "hljs-title", "hljs-string", "hljs-params", "hljs-property",
  ]) {
    assert.ok(inner.includes(token), token + " не найден");
  }
  assert.equal(textContent(html), JS_SAMPLE);
  assert.equal(inner.includes("tok-"), false, "старые Python-токены не используются");
  assert.equal(html.includes(">javascript<"), false, "метка языка не выводится");
});

test("Markdown: info string выбирает язык — python/py, js, ts, json, bash и другие", () => {
  const cases = [
    { info: "python", code: PYTHON_SAMPLE, language: "python",
      tokens: ["hljs-keyword", "hljs-comment", "hljs-string", "hljs-number",
        "hljs-title", "hljs-params"] },
    { info: "py", code: PYTHON_SAMPLE, language: "python",
      tokens: ["hljs-keyword", "hljs-comment", "hljs-string"] },
    { info: "PYTHON", code: PYTHON_SAMPLE, language: "python",
      tokens: ["hljs-keyword", "hljs-comment", "hljs-string"] },
    { info: "python3", code: PYTHON_SAMPLE, language: "python",
      tokens: ["hljs-keyword", "hljs-comment", "hljs-string"] },
    { info: "py3", code: PYTHON_SAMPLE, language: "python",
      tokens: ["hljs-keyword", "hljs-comment", "hljs-string"] },
    { info: "javascript", code: JS_SAMPLE, language: "javascript",
      tokens: ["hljs-keyword", "hljs-title", "hljs-string", "hljs-property"] },
    { info: "js", code: JS_SAMPLE, language: "javascript",
      tokens: ["hljs-keyword", "hljs-title", "hljs-string"] },
    { info: "TypeScript", code: TS_SAMPLE, language: "typescript",
      tokens: ["hljs-keyword", "hljs-attr", "hljs-built_in", "hljs-number"] },
    { info: "ts", code: TS_SAMPLE, language: "typescript",
      tokens: ["hljs-keyword", "hljs-attr", "hljs-built_in", "hljs-number"] },
    { info: "json", code: JSON_SAMPLE, language: "json",
      tokens: ["hljs-attr", "hljs-number", "hljs-keyword", "hljs-punctuation"] },
    { info: "bash", code: BASH_SAMPLE, language: "bash",
      tokens: ["hljs-keyword", "hljs-built_in", "hljs-string", "hljs-variable"] },
    { info: "cpp", code: CPP_SAMPLE, language: "cpp",
      tokens: ["hljs-keyword", "hljs-type", "hljs-number"] },
    { info: "c++", code: CPP_SAMPLE, language: "cpp",
      tokens: ["hljs-keyword", "hljs-type", "hljs-number"] },
    { info: "sql", code: SQL_SAMPLE, language: "sql",
      tokens: ["hljs-keyword", "hljs-number"] },
    { info: "html", code: HTML_SAMPLE, language: "xml", tokens: ["hljs-tag", "hljs-name"] },
    { info: "css", code: CSS_SAMPLE, language: "css", tokens: ["hljs-selector-tag"] },
  ];

  for (const item of cases) {
    const html = comments.renderMarkdown(fence(item.info, item.code));
    const inner = codeHtml(html);
    assert.equal(inner, expected(item.code, item.language), "info=" + JSON.stringify(item.info));
    for (const token of item.tokens) {
      assert.ok(inner.includes(token), token + " для info=" + JSON.stringify(item.info));
    }
    assert.equal(textContent(html), item.code);
    assert.equal(inner.includes('class="tok-'), false);
  }
});

test("Markdown: без языка и с неизвестной меткой — highlightAuto или безопасный откат", () => {
  const pythonExpected = expected(PYTHON_SAMPLE, "python");
  const jsExpected = expected(JS_SAMPLE, "javascript");

  assert.equal(codeHtml(comments.renderMarkdown(fence("", PYTHON_SAMPLE))), pythonExpected);
  assert.equal(codeHtml(comments.renderMarkdown(fence("", JS_SAMPLE))), jsExpected);
  assert.equal(
    codeHtml(comments.renderMarkdown(fence("definitely-not-a-language", PYTHON_SAMPLE))),
    pythonExpected
  );

  // Пустой код и неизвестная метка не должны бросать исключение.
  const empty = comments.renderMarkdown("```definitely-not-a-language\n\n```");
  assert.equal(textContent(empty), "");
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

  const jsCode = "const x = 1;  \n\n";
  assert.equal(textContent(comments.renderMarkdown(fence("javascript", jsCode))), jsCode);
  assert.equal(textContent(comments.renderMarkdown(fence("", jsCode))), jsCode);
});

test("Markdown: XSS-строки в коде и info string экранируются", () => {
  const code = [
    "const payload = '</code></pre><script>alert(1)</script>';",
    "const html = \"<img src=x onerror=alert(2)> & 'quoted'\";",
    "// <svg onload=alert(3)>",
  ].join("\n");
  const html = comments.renderMarkdown(fence("javascript", code));
  const inner = codeHtml(html);

  assert.equal(textContent(html), code);
  assert.equal(inner.includes("<script"), false);
  assert.equal(inner.includes("<img"), false);
  assert.equal(inner.includes("<svg"), false);
  assert.equal(/<[^>]*\sonerror=/i.test(html), false);
  assert.equal((html.match(/<pre>/g) || []).length, 1);
  assert.equal((html.match(/<\/code><\/pre>/g) || []).length, 1);
  assert.match(inner, /<span class="hljs-string">&#x27;&lt;\/code&gt;&lt;\/pre&gt;&lt;script&gt;/);
  // Внутри code допустимы только сгенерированные hljs-* классы.
  assert.equal(/class="(?!hljs-)/.test(inner), false);

  const hostileInfo = "<img src=x onerror=alert(1)>";
  const hostile = comments.renderMarkdown(fence(hostileInfo, "const x = 1;"));
  assert.equal(hostile.includes(hostileInfo), false);
  assert.equal(hostile.includes("<img"), false);
  assert.equal(/<[^>]*\sonerror=/i.test(hostile), false);
  assert.equal(textContent(hostile), "const x = 1;");
});

test("vendored highlight.js: CommonJS/UMD, полный набор языков, версия и лицензия", () => {
  assert.equal(hljs.versionString, "11.13.0");
  assert.equal(Object.keys(hljs.listLanguages()).length, 194);
  for (const language of [
    "javascript", "typescript", "python", "cpp", "bash", "json", "sql", "java",
    "rust", "go", "kotlin", "swift", "xml", "css", "yaml", "powershell",
  ]) {
    assert.ok(hljs.getLanguage(language), language + " не зарегистрирован");
  }
  assert.equal(hljs.getLanguage("js").name, "JavaScript");
  assert.equal(hljs.getLanguage("py").name, "Python");
  assert.equal(hljs.getLanguage("unknown-xyz"), undefined);
  assert.equal(typeof hljs.highlightAuto, "function");

  const vendorDir = path.join(__dirname, "..", "vendor");
  assert.match(
    fs.readFileSync(path.join(vendorDir, "highlight.min.js"), "utf8").slice(0, 300),
    /highlight\.js v11\.13\.0 \| BSD-3-Clause/
  );
  assert.match(
    fs.readFileSync(path.join(vendorDir, "highlight.js.LICENSE.txt"), "utf8"),
    /BSD 3-Clause License/
  );
  assert.match(
    fs.readFileSync(path.join(__dirname, "..", "..", "NOTICE"), "utf8"),
    /highlight\.js 11\.13\.0/
  );
});

test("python-highlight.js редактора: UMD, LEARNING_APP делегирует ему, маркер остаётся у редактора", () => {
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
