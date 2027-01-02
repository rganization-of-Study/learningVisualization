(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  /* ---------- Блок кода: подсветка, редактор, стили ---------- */

  var PY_KEYWORDS = {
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
  };

  // Один проход по тексту: альтернативы идут от специфичных к общим.
  // Строки (тройные, f-строки, префиксы r/b/u) и комментарии забирают свой
  // текст целиком, поэтому кавычки и `#` внутри них не ломают разметку.
  var PY_TOKEN_RE = /(?:[rRbBuUfF]{1,2})?(?:'''[\s\S]*?(?:'''|$)|"""[\s\S]*?(?:"""|$)|'(?:\\[\s\S]|[^'\\\n])*'?|"(?:\\[\s\S]|[^"\\\n])*"?)|#[^\n]*|@[A-Za-z_][A-Za-z0-9_.]*|(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.[\d_]*)?(?:[eE][+-]?\d+)?[jJ]?)|[A-Za-z_][A-Za-z0-9_]*|\s+|[^]/g;
  var PY_CONST_RE = /^[A-Z][A-Z0-9_]+$/;
  // <pre> не рисует пустую строку после последнего перевода строки, а
  // textarea — рисует. Невидимый маркер выравнивает число строк подсветки,
  // нумерации и редактора.
  var CODE_EOL_MARK = "\u200b";

  function isPythonCall(text, index) {
    var position = index;
    while (position < text.length && /[ \t]/.test(text.charAt(position))) {
      position += 1;
    }
    return text.charAt(position) === "(";
  }

  function highlightPythonToken(text, index, token) {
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
      if (PY_KEYWORDS[token]) {
        className = "tok-keyword";
      } else if (token === "self" || token === "cls") {
        className = "tok-self";
      } else if (PY_CONST_RE.test(token)) {
        className = "tok-const";
      } else if (isPythonCall(text, index + token.length)) {
        className = "tok-call";
      }
    }
    if (!className) {
      return A.esc(token);
    }
    return '<span class="' + className + '">' + A.esc(token) + "</span>";
  }

  function highlightPython(code) {
    var text = A.normalizeCode(code);
    var html = "";
    var match;
    PY_TOKEN_RE.lastIndex = 0;
    while ((match = PY_TOKEN_RE.exec(text)) !== null) {
      if (!match[0]) {
        PY_TOKEN_RE.lastIndex += 1;
        continue;
      }
      html += highlightPythonToken(text, match.index, match[0]);
    }
    return html;
  }

  function highlightedCodeHtml(code) {
    var text = A.normalizeCode(code);
    var suffix = text.charAt(text.length - 1) === "\n" ? CODE_EOL_MARK : "";
    return highlightPython(text) + suffix;
  }

  function codeLineNumbers(count) {
    var numbers = [];
    for (var index = 1; index <= count; index += 1) {
      numbers.push(index);
    }
    return numbers.join("\n");
  }

  // Полосы изменённых строк в gutter. Высоты задаются через
  // --code-line-height: тот же множитель использует общая типографика кода,
  // поэтому полосы не разъезжаются с номерами и текстом.
  function codeMarksHtml(base, current) {
    var helper = window.LEARNING_CODE_DIFF;
    if (!helper || !helper.diffLines) {
      return "";
    }
    var diff = helper.diffLines(base, current);
    if (!diff.changed) {
      return "";
    }
    function offset(count) {
      return "calc(var(--code-line-height, 1.5) * 1em * " + count + ")";
    }
    var html = "";
    diff.runs.forEach(function (run) {
      html +=
        '<span class="code-mark is-' +
        run.kind +
        '" style="top:' +
        offset(run.start) +
        ";height:" +
        offset(run.count) +
        '"></span>';
    });
    diff.deletedAt.forEach(function (index) {
      html +=
        '<span class="code-mark is-deleted" style="top:' +
        offset(index) +
        '"></span>';
    });
    return html;
  }

  function normalizeCodeStyle(value) {
    return A.CODE_STYLES.indexOf(value) === -1 ? "classic" : value;
  }

  function effectiveCodeStyle() {
    return normalizeCodeStyle(
      document.documentElement.getAttribute("data-code-style")
    );
  }

  function readStoredCodeStyle() {
    try {
      var value = window.localStorage.getItem(A.CODE_STYLE_KEY);
      return A.CODE_STYLES.indexOf(value) === -1 ? null : value;
    } catch (error) {
      return null;
    }
  }

  // Стиль применяется атрибутом на <html>, поэтому переключение не требует
  // render() и не трогает остальную страницу.
  function applyCodeStyle(style, persist) {
    var value = normalizeCodeStyle(style);
    document.documentElement.setAttribute("data-code-style", value);
    var buttons = document.querySelectorAll(".code-style-option");
    for (var index = 0; index < buttons.length; index += 1) {
      var active = buttons[index].getAttribute("data-code-choice") === value;
      buttons[index].setAttribute("aria-pressed", active ? "true" : "false");
      if (active) {
        buttons[index].classList.add("is-active");
      } else {
        buttons[index].classList.remove("is-active");
      }
    }
    if (persist) {
      try {
        window.localStorage.setItem(A.CODE_STYLE_KEY, value);
      } catch (error) {
        /* приватный режим: стиль применится, но не сохранится */
      } finally {
        A.invalidateStoreKey(A.CODE_STYLE_KEY);
      }
    }
    return value;
  }

  function attachCodeStyleSwitch() {
    var container = document.getElementById("code-style");
    if (!container) {
      return;
    }
    var buttons = container.querySelectorAll(".code-style-option");
    for (var index = 0; index < buttons.length; index += 1) {
      (function (button) {
        // preventDefault на mousedown не даёт редактору потерять фокус:
        // иначе blur сохранил бы правку и render() съел бы клик.
        button.addEventListener("mousedown", function (event) {
          event.preventDefault();
        });
        button.addEventListener("click", function () {
          applyCodeStyle(button.getAttribute("data-code-choice"), true);
        });
      })(buttons[index]);
    }
  }

  function renderCodeStyleSwitch() {
    var current = effectiveCodeStyle();
    var html = '<p class="code-style" id="code-style">' +
      '<span class="code-style-label">Стиль:</span>';
    A.CODE_STYLES.forEach(function (style, index) {
      if (index) {
        html += '<span class="code-style-sep" aria-hidden="true">·</span>';
      }
      html += '<button type="button" class="button-link code-style-option' +
        (style === current ? " is-active" : "") +
        '" data-code-choice="' + A.esc(style) + '" aria-pressed="' +
        (style === current ? "true" : "false") + '">' +
        A.esc(A.CODE_STYLE_LABELS[style]) +
        "</button>";
    });
    html += "</p>";
    return html;
  }

  function renderCodeLocalNotice(scene) {
    if (A.isLocalScene(scene) || A.getCodeEdit(scene) === null) {
      return "";
    }
    var original = A.normalizeCode(scene.code || "");
    var html = '<div class="local-notice">' +
      '<p class="local-hint">Изменена — в репозитории остался исходный код.</p>' +
      '<button type="button" class="button-link" id="code-reset">Вернуть оригинал</button>' +
      "</div>";
    if (original.trim()) {
      html += '<details class="code-original"><summary>Оригинал из файла</summary>' +
        "<pre><code>" + A.esc(original) + "</code></pre></details>";
    }
    return html;
  }

  // --- exports ---
  Object.defineProperty(A, "PY_KEYWORDS", {
    enumerable: true,
    get: function () { return PY_KEYWORDS; },
    set: function (value) { PY_KEYWORDS = value; },
  });
  Object.defineProperty(A, "PY_TOKEN_RE", {
    enumerable: true,
    get: function () { return PY_TOKEN_RE; },
    set: function (value) { PY_TOKEN_RE = value; },
  });
  Object.defineProperty(A, "PY_CONST_RE", {
    enumerable: true,
    get: function () { return PY_CONST_RE; },
    set: function (value) { PY_CONST_RE = value; },
  });
  Object.defineProperty(A, "CODE_EOL_MARK", {
    enumerable: true,
    get: function () { return CODE_EOL_MARK; },
    set: function (value) { CODE_EOL_MARK = value; },
  });
  A.isPythonCall = isPythonCall;
  A.highlightPythonToken = highlightPythonToken;
  A.highlightPython = highlightPython;
  A.highlightedCodeHtml = highlightedCodeHtml;
  A.codeLineNumbers = codeLineNumbers;
  A.codeMarksHtml = codeMarksHtml;
  A.normalizeCodeStyle = normalizeCodeStyle;
  A.effectiveCodeStyle = effectiveCodeStyle;
  A.readStoredCodeStyle = readStoredCodeStyle;
  A.applyCodeStyle = applyCodeStyle;
  A.attachCodeStyleSwitch = attachCodeStyleSwitch;
  A.renderCodeStyleSwitch = renderCodeStyleSwitch;
  A.renderCodeLocalNotice = renderCodeLocalNotice;
})(window);
