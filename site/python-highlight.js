/*
 * Общий токенизатор Python для сайта: редактор кода (app/code-highlight.js)
 * и fenced-блоки комментариев (comments/markdown-blocks.js).
 *
 * UMD: в браузере кладёт API в window.LEARNING_PYTHON_HIGHLIGHT, в Node —
 * module.exports. Подключается в index.html до частей comments/ и app/.
 * DOM не нужен; текст экранируется, классы токенов только фиксированные
 * tok-keyword/tok-string/tok-comment/tok-number/tok-decorator/tok-call/
 * tok-self/tok-const.
 *
 * Подсветка — regexp, не парсер: строки и комментарии забирают свой текст
 * целиком, UPPER_CASE и имя перед "(" выделяются эвристикой. В отличие от
 * редактора (highlightedCodeHtml), комментарии не используют CODE_EOL_MARK:
 * textContent кода должен остаться ровно исходным.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory();
  } else {
    root.LEARNING_PYTHON_HIGHLIGHT = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // Свойства api изменяемы: LEARNING_APP сохраняет доступ к PY_* через
  // accessor'ы, и подмена regex/словаря должна влиять на подсветку.
  var api = {
    PY_KEYWORDS: {
      False: true,
      None: true,
      True: true,
      and: true,
      as: true,
      assert: true,
      async: true,
      await: true,
      break: true,
      class: true,
      continue: true,
      def: true,
      del: true,
      elif: true,
      else: true,
      except: true,
      finally: true,
      for: true,
      from: true,
      global: true,
      if: true,
      import: true,
      in: true,
      is: true,
      lambda: true,
      nonlocal: true,
      not: true,
      or: true,
      pass: true,
      raise: true,
      return: true,
      try: true,
      while: true,
      with: true,
      yield: true,
    },
    // Один проход по тексту: альтернативы идут от специфичных к общим.
    // Строки (тройные, f-строки, префиксы r/b/u) и комментарии забирают свой
    // текст целиком, поэтому кавычки и `#` внутри них не ломают разметку.
    PY_TOKEN_RE: /(?:[rRbBuUfF]{1,2})?(?:'''[\s\S]*?(?:'''|$)|"""[\s\S]*?(?:"""|$)|'(?:\\[\s\S]|[^'\\\n])*'?|"(?:\\[\s\S]|[^"\\\n])*"?)|#[^\n]*|@[A-Za-z_][A-Za-z0-9_.]*|(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.[\d_]*)?(?:[eE][+-]?\d+)?[jJ]?)|[A-Za-z_][A-Za-z0-9_]*|\s+|[^]/g,
    PY_CONST_RE: /^[A-Z][A-Z0-9_]+$/,
    // Невидимый маркер нужен только редактору: <pre> не рисует пустую строку
    // после последнего перевода строки, а textarea рисует. В комментарии его
    // добавлять нельзя — он попал бы в textContent и в копирование.
    CODE_EOL_MARK: "\u200b",
  };

  function escapeHtml(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeCode(value) {
    return String(value === null || value === undefined ? "" : value).replace(
      /\r\n?/g,
      "\n"
    );
  }

  function isPythonCall(text, index) {
    var position = index;
    while (position < text.length && /[ \t]/.test(text.charAt(position))) {
      position += 1;
    }
    return text.charAt(position) === "(";
  }

  function highlightPythonToken(text, index, token, escape) {
    var esc = typeof escape === "function" ? escape : escapeHtml;
    var first = token.charAt(0);
    var className = "";
    if (first === "#") {
      className = "tok-comment";
    } else if (first === "'" || first === '"' || /^[rRbBuUfF]{1,2}['"]/.test(token)) {
      className = "tok-string";
    } else if (first === "@") {
      className = "tok-decorator";
    } else if (/^[0-9]/.test(token)) {
      className = "tok-number";
    } else if (/^[A-Za-z_]/.test(token)) {
      if (api.PY_KEYWORDS[token]) {
        className = "tok-keyword";
      } else if (token === "self" || token === "cls") {
        className = "tok-self";
      } else if (api.PY_CONST_RE.test(token)) {
        className = "tok-const";
      } else if (isPythonCall(text, index + token.length)) {
        className = "tok-call";
      }
    }
    if (!className) {
      return esc(token);
    }
    return '<span class="' + className + '">' + esc(token) + "</span>";
  }

  function highlightPython(code, escape) {
    var text = normalizeCode(code);
    var html = "";
    var match;
    var tokenRe = api.PY_TOKEN_RE;
    tokenRe.lastIndex = 0;
    while ((match = tokenRe.exec(text)) !== null) {
      if (!match[0]) {
        tokenRe.lastIndex += 1;
        continue;
      }
      html += highlightPythonToken(text, match.index, match[0], escape);
    }
    return html;
  }

  function highlightedCodeHtml(code, escape) {
    var text = normalizeCode(code);
    var suffix = text.charAt(text.length - 1) === "\n" ? api.CODE_EOL_MARK : "";
    return highlightPython(text, escape) + suffix;
  }

  api.escapeHtml = escapeHtml;
  api.normalizeCode = normalizeCode;
  api.isPythonCall = isPythonCall;
  api.highlightPythonToken = highlightPythonToken;
  api.highlightPython = highlightPython;
  api.highlightedCodeHtml = highlightedCodeHtml;
  return api;
});
