"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const comments = require("../comments.js");

test("Markdown: абзацы, переносы, bold, italic, code, del и ссылки", () => {
  const source = [
    "Первый абзац со **жирным**, *курсивом*, `кодом` и ~~старым~~.",
    "Вторая строка того же абзаца.",
    "",
    "Второй абзац: [GitHub](https://github.com/o/r) и [почта](mailto:a@b.example).",
  ].join("\n");
  const html = comments.renderMarkdown(source);

  assert.match(html, /<p>Первый абзац со <strong>жирным<\/strong>, <em>курсивом<\/em>, <code>кодом<\/code> и <del>старым<\/del>\.<br>\nВторая строка того же абзаца\.<\/p>/);
  assert.match(html, /<a href="https:\/\/github\.com\/o\/r" target="_blank" rel="noopener noreferrer">GitHub<\/a>/);
  assert.match(html, /<a href="mailto:a@b\.example" target="_blank" rel="noopener noreferrer">почта<\/a>/);
});

test("Markdown: fenced code, списки, цитаты и заголовки", () => {
  const source = [
    "# Заголовок",
    "",
    "- один",
    "- два",
    "",
    "1. первый",
    "2. второй",
    "",
    "> цитата с **выделением**",
    "",
    "```js",
    "const x = '<script>alert(1)</script>';",
    "```",
  ].join("\n");
  const html = comments.renderMarkdown(source);

  assert.match(html, /<h3>Заголовок<\/h3>/);
  assert.match(html, /<ul><li>один<\/li><li>два<\/li><\/ul>/);
  assert.match(html, /<ol><li>первый<\/li><li>второй<\/li><\/ol>/);
  assert.match(html, /<blockquote><p>цитата с <strong>выделением<\/strong><\/p><\/blockquote>/);
  assert.match(html, /<pre><code><span class="hljs-keyword">const<\/span> x = <span class="hljs-string">&#x27;&lt;script&gt;alert\(1\)&lt;\/script&gt;&#x27;<\/span>;<\/code><\/pre>/);
  assert.equal(html.includes("<script>"), false);
});

test("Markdown: raw HTML экранируется, картинка становится безопасной ссылкой", () => {
  const html = comments.renderMarkdown("<img src=x onerror=alert(1)> и <b>жирный HTML</b>");
  assert.equal(html.includes("<img"), false);
  assert.equal(html.includes("<b>"), false);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /&lt;b&gt;жирный HTML&lt;\/b&gt;/);

  const image = comments.renderMarkdown("![схема](https://example.com/schema.png)");
  assert.equal(image.includes("<img"), false);
  assert.match(image, /<a class="md-image" href="https:\/\/example\.com\/schema\.png" target="_blank" rel="noopener noreferrer">🖼 схема<\/a>/);

  const badImage = comments.renderMarkdown("![схема](javascript:alert(1))");
  assert.equal(badImage.includes("<img"), false);
  assert.equal(badImage.includes("javascript:"), false);
  assert.match(badImage, /схема/);
});

test("Markdown: опасные схемы ссылок отклоняются", () => {
  const bad = [
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "//evil.example/path",
    "/relative/path",
    " \tjavascript:alert(1)",
  ];
  for (const url of bad) {
    const html = comments.renderMarkdown(`[ссылка](${url})`);
    assert.equal(/\shref=/.test(html), false, `опасный href для ${JSON.stringify(url)}: ${html}`);
    assert.match(html, /ссылка/);
  }

  assert.equal(comments.sanitizeUrl("javascript:alert(1)"), "");
  assert.equal(comments.sanitizeUrl("data:text/html,<b>x</b>"), "");
  assert.equal(comments.sanitizeUrl("vbscript:msgbox(1)"), "");
  assert.equal(comments.sanitizeUrl("https://example.com/a b"), "");
});

test("Markdown: разрешены http(s), mailto и якорь; внешние ссылки безопасны", () => {
  const html = comments.renderMarkdown(
    "[внешняя](https://example.com/a?x=1&y=2) [якорь](#comments) [письмо](mailto:user@example.com)"
  );
  assert.match(html, /<a href="https:\/\/example\.com\/a\?x=1&amp;y=2" target="_blank" rel="noopener noreferrer">внешняя<\/a>/);
  assert.match(html, /<a href="#comments">якорь<\/a>/);
  assert.match(html, /<a href="mailto:user@example\.com" target="_blank" rel="noopener noreferrer">письмо<\/a>/);
  assert.equal(comments.sanitizeUrl("#comments"), "#comments");
});

test("Markdown: в подписи ссылки и в code span HTML не оживает", () => {
  const link = comments.renderMarkdown("[<img src=x onerror=alert(1)>](https://example.com)");
  assert.equal(link.includes("<img"), false);
  assert.match(link, /&lt;img src=x onerror=alert\(1\)&gt;/);

  const code = comments.renderMarkdown("`<script>alert(1)</script>`");
  assert.equal(code.includes("<script>"), false);
  assert.match(code, /<code>&lt;script&gt;alert\(1\)&lt;\/script&gt;<\/code>/);
});
