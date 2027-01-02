(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  /* ---------- Подсветка diff'а панели коммита ---------- */

  // Строки собираются в массив и склеиваются join(""): на большом diff'е
  // (site/data.js) строк тысячи, и конкатенация через "+=" дороже.
  // Переводы строк лежат в невидимых span'ах, чтобы textContent <pre>
  // оставался равным file.patch символ в символ.
  var COMMIT_META_RE = /^(?:diff --git |index |new file mode |deleted file mode |old mode |new mode |similarity index |dissimilarity index |rename from |rename to |copy from |copy to |Binary files |--- |\+\+\+ )/;
  var COMMIT_HUNK_RE = /^@@(?: |$)/;
  var COMMIT_NO_NEWLINE_RE = /^\\ /;
  var COMMIT_JS_KEYWORDS = {
    as: true,
    async: true,
    await: true,
    break: true,
    case: true,
    catch: true,
    class: true,
    const: true,
    continue: true,
    debugger: true,
    default: true,
    delete: true,
    do: true,
    else: true,
    export: true,
    extends: true,
    finally: true,
    for: true,
    from: true,
    function: true,
    get: true,
    if: true,
    import: true,
    in: true,
    instanceof: true,
    let: true,
    new: true,
    of: true,
    return: true,
    set: true,
    static: true,
    super: true,
    switch: true,
    this: true,
    throw: true,
    try: true,
    typeof: true,
    var: true,
    void: true,
    while: true,
    with: true,
    yield: true,
  };
  var COMMIT_JS_TOKEN_RE = /\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*|'(?:\\[\s\S]|[^'\\\n])*'?|"(?:\\[\s\S]|[^"\\\n])*"?|`(?:\\[\s\S]|[^`\\])*`?|0[xX][0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[A-Za-z_$][A-Za-z0-9_$]*|\s+|[^]/g;
  var COMMIT_JSON_TOKEN_RE = /"(?:\\[\s\S]|[^"\\])*"?|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[A-Za-z_]+|\s+|[^]/g;

  function commitDiffLang(path) {
    var name = String(path === null || path === undefined ? "" : path)
      .toLowerCase()
      .split("/")
      .pop();
    if (/\.py$/.test(name)) {
      return "python";
    }
    if (/\.json$/.test(name)) {
      return "json";
    }
    if (/\.js$/.test(name)) {
      return "js";
    }
    return "";
  }

  function highlightCommitJs(code) {
    var html = [];
    var match;
    COMMIT_JS_TOKEN_RE.lastIndex = 0;
    while ((match = COMMIT_JS_TOKEN_RE.exec(code)) !== null) {
      var token = match[0];
      if (!token) {
        COMMIT_JS_TOKEN_RE.lastIndex += 1;
        continue;
      }
      var first = token.charAt(0);
      var className = "";
      if (first === "/" && (token.charAt(1) === "/" || token.charAt(1) === "*")) {
        className = "tok-comment";
      } else if (first === "'" || first === '"' || first === "`") {
        className = "tok-string";
      } else if (/^-?[0-9]/.test(token)) {
        className = "tok-number";
      } else if (/^[A-Za-z_$]/.test(token)) {
        if (COMMIT_JS_KEYWORDS[token]) {
          className = "tok-keyword";
        } else if (
          token === "true" ||
          token === "false" ||
          token === "null" ||
          token === "undefined" ||
          token === "NaN" ||
          token === "Infinity"
        ) {
          className = "tok-const";
        }
      }
      html.push(
        className
          ? '<span class="' + className + '">' + A.esc(token) + "</span>"
          : A.esc(token)
      );
    }
    return html.join("");
  }

  // Ключ JSON — строка перед двоеточием; подсвечиваем её отдельно от значений.
  function commitJsonIsKey(code, position) {
    var index = position;
    while (index < code.length && /\s/.test(code.charAt(index))) {
      index += 1;
    }
    return code.charAt(index) === ":";
  }

  function highlightCommitJson(code) {
    var html = [];
    var match;
    COMMIT_JSON_TOKEN_RE.lastIndex = 0;
    while ((match = COMMIT_JSON_TOKEN_RE.exec(code)) !== null) {
      var token = match[0];
      if (!token) {
        COMMIT_JSON_TOKEN_RE.lastIndex += 1;
        continue;
      }
      var first = token.charAt(0);
      var className = "";
      if (first === '"') {
        className = commitJsonIsKey(code, match.index + token.length)
          ? "tok-decorator"
          : "tok-string";
      } else if (/^-?[0-9]/.test(token)) {
        className = "tok-number";
      } else if (
        token === "true" ||
        token === "false" ||
        token === "null"
      ) {
        className = "tok-keyword";
      }
      html.push(
        className
          ? '<span class="' + className + '">' + A.esc(token) + "</span>"
          : A.esc(token)
      );
    }
    return html.join("");
  }

  // Подсветка по расширению: Python переиспользует highlightPython, а \r
  // остаётся простым текстом — normalizeCode внутри неё съел бы символ
  // и textContent перестал бы совпадать с патчем.
  function commitDiffCodeHtml(code, lang) {
    if (!lang || code.indexOf("\r") !== -1) {
      return A.esc(code);
    }
    if (lang === "python") {
      return A.highlightPython(code);
    }
    if (lang === "json") {
      return highlightCommitJson(code);
    }
    return highlightCommitJs(code);
  }

  function commitDiffLineHtml(line, lang) {
    if (!line) {
      return '<span class="commit-diff-line is-ctx"></span>';
    }
    if (COMMIT_HUNK_RE.test(line)) {
      return '<span class="commit-diff-line is-hunk">' + A.esc(line) + "</span>";
    }
    if (COMMIT_NO_NEWLINE_RE.test(line) || COMMIT_META_RE.test(line)) {
      return '<span class="commit-diff-line is-meta">' + A.esc(line) + "</span>";
    }
    var marker = line.charAt(0);
    var kind = "is-ctx";
    var code = line;
    if (marker === "+") {
      kind = "is-add";
      code = line.slice(1);
    } else if (marker === "-") {
      kind = "is-del";
      code = line.slice(1);
    } else if (marker === " ") {
      code = line.slice(1);
    } else {
      // Строка без маркера (битый diff): не выдумываем знак.
      marker = "";
    }
    return (
      '<span class="commit-diff-line ' + kind + '">' +
      '<span class="commit-diff-mark">' + A.esc(marker) + "</span>" +
      '<span class="commit-diff-code">' +
      commitDiffCodeHtml(code, lang) +
      "</span></span>"
    );
  }

  function commitDiffHtml(patch, path) {
    var text = String(patch === null || patch === undefined ? "" : patch);
    var lang = commitDiffLang(path);
    var lines = text.split("\n");
    var last = lines.length - 1;
    var html = ['<pre class="commit-diff"><span class="commit-diff-body">'];
    for (var index = 0; index <= last; index += 1) {
      // Хвостовой перевод строки уже учтён предыдущей строкой.
      if (index === last && lines[index] === "") {
        break;
      }
      html.push(commitDiffLineHtml(lines[index], lang));
      if (index < last) {
        html.push('<span class="commit-diff-eol">\n</span>');
      }
    }
    html.push("</span></pre>");
    return html.join("");
  }

  // --- exports ---
  Object.defineProperty(A, "COMMIT_META_RE", {
    enumerable: true,
    get: function () { return COMMIT_META_RE; },
    set: function (value) { COMMIT_META_RE = value; },
  });
  Object.defineProperty(A, "COMMIT_HUNK_RE", {
    enumerable: true,
    get: function () { return COMMIT_HUNK_RE; },
    set: function (value) { COMMIT_HUNK_RE = value; },
  });
  Object.defineProperty(A, "COMMIT_NO_NEWLINE_RE", {
    enumerable: true,
    get: function () { return COMMIT_NO_NEWLINE_RE; },
    set: function (value) { COMMIT_NO_NEWLINE_RE = value; },
  });
  Object.defineProperty(A, "COMMIT_JS_KEYWORDS", {
    enumerable: true,
    get: function () { return COMMIT_JS_KEYWORDS; },
    set: function (value) { COMMIT_JS_KEYWORDS = value; },
  });
  Object.defineProperty(A, "COMMIT_JS_TOKEN_RE", {
    enumerable: true,
    get: function () { return COMMIT_JS_TOKEN_RE; },
    set: function (value) { COMMIT_JS_TOKEN_RE = value; },
  });
  Object.defineProperty(A, "COMMIT_JSON_TOKEN_RE", {
    enumerable: true,
    get: function () { return COMMIT_JSON_TOKEN_RE; },
    set: function (value) { COMMIT_JSON_TOKEN_RE = value; },
  });
  A.commitDiffLang = commitDiffLang;
  A.highlightCommitJs = highlightCommitJs;
  A.commitJsonIsKey = commitJsonIsKey;
  A.highlightCommitJson = highlightCommitJson;
  A.commitDiffCodeHtml = commitDiffCodeHtml;
  A.commitDiffLineHtml = commitDiffLineHtml;
  A.commitDiffHtml = commitDiffHtml;
})(window);
