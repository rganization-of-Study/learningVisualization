(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  /* ---------- Блок кода: подсветка, редактор, стили ---------- */

  // Токенизатор Python редактора — UMD-модуль site/python-highlight.js.
  // Комментарии его не используют: их fenced-блоки подсвечивает highlight.js
  // (comments/markdown-blocks.js). В index.html модуль подключён до
  // app-частей. Ссылку берём в момент вызова: части можно загрузить в VM без
  // соседних скриптов, а в браузере модуль всегда уже есть. Без него остаётся
  // только безопасный текст.
  function isPythonCall(text, index) {
    var helper = root.LEARNING_PYTHON_HIGHLIGHT;
    return helper ? helper.isPythonCall(text, index) : false;
  }

  function highlightPythonToken(text, index, token) {
    var helper = root.LEARNING_PYTHON_HIGHLIGHT;
    if (!helper) {
      return A.esc(token);
    }
    return helper.highlightPythonToken(text, index, token, A.esc);
  }

  function highlightPython(code) {
    var helper = root.LEARNING_PYTHON_HIGHLIGHT;
    if (!helper) {
      return A.esc(A.normalizeCode(code));
    }
    return helper.highlightPython(code, A.esc);
  }

  function highlightedCodeHtml(code) {
    var text = A.normalizeCode(code);
    var suffix = text.charAt(text.length - 1) === "\n" ? A.CODE_EOL_MARK : "";
    var helper = root.LEARNING_PYTHON_HIGHLIGHT;
    if (!helper) {
      return A.esc(text) + suffix;
    }
    return helper.highlightPython(text, A.esc) + suffix;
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
  // PY_* и CODE_EOL_MARK остаются accessor'ами LEARNING_APP, но читают и
  // меняют общий модуль: прежний API редактора сохранён, а подмена константы
  // продолжает влиять на подсветку.
  Object.defineProperty(A, "PY_KEYWORDS", {
    enumerable: true,
    get: function () {
      return root.LEARNING_PYTHON_HIGHLIGHT
        ? root.LEARNING_PYTHON_HIGHLIGHT.PY_KEYWORDS
        : undefined;
    },
    set: function (value) {
      if (root.LEARNING_PYTHON_HIGHLIGHT) {
        root.LEARNING_PYTHON_HIGHLIGHT.PY_KEYWORDS = value;
      }
    },
  });
  Object.defineProperty(A, "PY_TOKEN_RE", {
    enumerable: true,
    get: function () {
      return root.LEARNING_PYTHON_HIGHLIGHT
        ? root.LEARNING_PYTHON_HIGHLIGHT.PY_TOKEN_RE
        : undefined;
    },
    set: function (value) {
      if (root.LEARNING_PYTHON_HIGHLIGHT) {
        root.LEARNING_PYTHON_HIGHLIGHT.PY_TOKEN_RE = value;
      }
    },
  });
  Object.defineProperty(A, "PY_CONST_RE", {
    enumerable: true,
    get: function () {
      return root.LEARNING_PYTHON_HIGHLIGHT
        ? root.LEARNING_PYTHON_HIGHLIGHT.PY_CONST_RE
        : undefined;
    },
    set: function (value) {
      if (root.LEARNING_PYTHON_HIGHLIGHT) {
        root.LEARNING_PYTHON_HIGHLIGHT.PY_CONST_RE = value;
      }
    },
  });
  Object.defineProperty(A, "CODE_EOL_MARK", {
    enumerable: true,
    get: function () {
      return root.LEARNING_PYTHON_HIGHLIGHT
        ? root.LEARNING_PYTHON_HIGHLIGHT.CODE_EOL_MARK
        : undefined;
    },
    set: function (value) {
      if (root.LEARNING_PYTHON_HIGHLIGHT) {
        root.LEARNING_PYTHON_HIGHLIGHT.CODE_EOL_MARK = value;
      }
    },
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
