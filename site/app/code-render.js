(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  // Кнопка полного экрана у редактора кода: видимой подписи нет, состояние
  // читается иконкой и aria-pressed. Разворачивание сделано CSS-классом, а не
  // Fullscreen API: API требует жеста, может быть отклонён политикой браузера
  // и не работает в headless Chrome, а CSS-режим даёт детерминированные
  // Escape, возврат фокуса и очистку при смене маршрута.
  var CODE_EXPAND_SVG =
    '<svg class="icon-button-icon icon-button-icon-main" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>';
  var CODE_COLLAPSE_SVG =
    '<svg class="icon-button-icon icon-button-icon-alt" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M16 21v-3a2 2 0 0 1 2-2h3"/></svg>';
  var CODE_FULLSCREEN_LABEL = "Развернуть редактор кода на весь экран";
  var CODE_FULLSCREEN_EXIT_LABEL = "Свернуть редактор кода";
  var CODE_FULLSCREEN_HINT =
    "Развернуть редактор кода на весь экран. Escape в полноэкранном режиме сворачивает редактор, а не отменяет правку.";
  var CODE_FULLSCREEN_EXIT_HINT =
    "Свернуть редактор кода. Escape в полноэкранном режиме сворачивает редактор, а не отменяет правку.";
  var COPY_ICON_SVG =
    '<svg class="icon-button-icon icon-button-icon-main" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  var COPY_DONE_SVG =
    '<svg class="icon-button-icon icon-button-icon-alt" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 6 9 17l-5-5"/></svg>';

  // Общая иконочная кнопка копирования: без видимой подписи, доступное имя
  // в aria-label/title, успех — галочка вместо иконки. Классы .icon-button и
  // .copy-button переиспользуемы, в том числе для будущих блоков кода.
  function renderCopyIconButton(id, label) {
    return (
      '<button type="button" class="icon-button copy-button code-copy" id="' +
      A.esc(id) +
      '" aria-label="' +
      A.esc(label) +
      '" title="' +
      A.esc(label) +
      '">' +
      COPY_ICON_SVG +
      COPY_DONE_SVG +
      "</button>"
    );
  }

  function renderCodeFullscreenButton() {
    return (
      '<button type="button" class="icon-button code-fullscreen" id="code-fullscreen" ' +
      'aria-label="' + A.esc(CODE_FULLSCREEN_LABEL) + '" ' +
      'title="' + A.esc(CODE_FULLSCREEN_LABEL) + '" ' +
      'aria-pressed="false" ' +
      'data-longhint="' + A.esc(CODE_FULLSCREEN_HINT) + '">' +
      CODE_EXPAND_SVG +
      CODE_COLLAPSE_SVG +
      "</button>"
    );
  }

  function renderSceneCode(scene) {
    var code = A.effectiveSceneCode(scene);
    var baseCode = A.normalizeCode(scene.code || "");
    var hasCode = !!code.trim();
    var editHint = hasCode
      ? "Двойной клик или Enter — редактировать код; клик вне или Ctrl+Enter — сохранить, Escape — отменить. Изменения сохранятся только в этом браузере."
      : "Двойной клик или Enter — добавить код; клик вне или Ctrl+Enter — сохранить, Escape — отменить. Изменения сохранятся только в этом браузере.";
    var lines = code.split("\n");
    var digits = String(lines.length).length;
    var html = '<div class="code-block' + (hasCode ? " has-copy" : " code-block-empty") +
      '" id="scene-code" data-scene-file="' + A.esc(scene.file) +
      '" tabindex="0" role="button"' +
      ' data-longhint="' + A.esc(editHint) + '"' +
      ' aria-label="Код фрагмента. Двойной клик или Enter — ' +
      (hasCode ? "редактировать." : "добавить код.") + '">';
    if (hasCode) {
      html += '<div class="code-actions">' +
        renderCopyIconButton("code-copy", "Скопировать код фрагмента") +
        '<span class="visually-hidden" id="code-copy-status" role="status"></span>' +
        renderCodeFullscreenButton() +
        "</div>";
    } else {
      html += '<div class="code-actions">' + renderCodeFullscreenButton() + "</div>";
    }
    if (!hasCode) {
      html += '<div class="code-empty" data-placeholder="Двойной клик, чтобы добавить код"></div>';
    }
    html += '<div class="code-scroll" id="code-scroll">';
    html += '<div class="code-lines" id="code-lines" aria-hidden="true" ' +
      'style="min-width: ' + (digits + 1) + 'ch">' +
      '<span class="code-marks" id="code-marks">' + A.codeMarksHtml(baseCode, code) + "</span>" +
      '<span class="code-numbers" id="code-numbers">' +
      A.esc(A.codeLineNumbers(lines.length)) + "</span></div>";
    html += '<div class="code-main" id="code-main"><pre class="code-view">' +
      '<code class="code-highlight" id="code-highlight">' + A.highlightedCodeHtml(code) +
      "</code></pre></div>";
    html += "</div>";
    html += "</div>";
    html += A.renderCodeStyleSwitch();
    html += A.renderCodeLocalNotice(scene);
    return html;
  }

  function codeLineStart(value, index) {
    if (index <= 0) {
      return 0;
    }
    return value.lastIndexOf("\n", index - 1) + 1;
  }

  function insertCodeNewline(textarea) {
    var value = textarea.value;
    var start = textarea.selectionStart;
    var end = textarea.selectionEnd;
    var lineStart = codeLineStart(value, start);
    var line = value.slice(lineStart, start);
    var indentMatch = /^[ \t]*/.exec(line);
    var indent = indentMatch ? indentMatch[0] : "";
    var trimmed = line.replace(/\s+$/, "");
    if (trimmed.charAt(trimmed.length - 1) === ":") {
      indent += "    ";
    }
    textarea.setRangeText("\n" + indent, start, end, "end");
    return true;
  }

  // --- exports ---
  Object.defineProperty(A, "CODE_EXPAND_SVG", {
    enumerable: true,
    get: function () { return CODE_EXPAND_SVG; },
    set: function (value) { CODE_EXPAND_SVG = value; },
  });
  Object.defineProperty(A, "CODE_COLLAPSE_SVG", {
    enumerable: true,
    get: function () { return CODE_COLLAPSE_SVG; },
    set: function (value) { CODE_COLLAPSE_SVG = value; },
  });
  Object.defineProperty(A, "CODE_FULLSCREEN_LABEL", {
    enumerable: true,
    get: function () { return CODE_FULLSCREEN_LABEL; },
    set: function (value) { CODE_FULLSCREEN_LABEL = value; },
  });
  Object.defineProperty(A, "CODE_FULLSCREEN_EXIT_LABEL", {
    enumerable: true,
    get: function () { return CODE_FULLSCREEN_EXIT_LABEL; },
    set: function (value) { CODE_FULLSCREEN_EXIT_LABEL = value; },
  });
  Object.defineProperty(A, "CODE_FULLSCREEN_HINT", {
    enumerable: true,
    get: function () { return CODE_FULLSCREEN_HINT; },
    set: function (value) { CODE_FULLSCREEN_HINT = value; },
  });
  Object.defineProperty(A, "CODE_FULLSCREEN_EXIT_HINT", {
    enumerable: true,
    get: function () { return CODE_FULLSCREEN_EXIT_HINT; },
    set: function (value) { CODE_FULLSCREEN_EXIT_HINT = value; },
  });
  Object.defineProperty(A, "COPY_ICON_SVG", {
    enumerable: true,
    get: function () { return COPY_ICON_SVG; },
    set: function (value) { COPY_ICON_SVG = value; },
  });
  Object.defineProperty(A, "COPY_DONE_SVG", {
    enumerable: true,
    get: function () { return COPY_DONE_SVG; },
    set: function (value) { COPY_DONE_SVG = value; },
  });
  A.renderCopyIconButton = renderCopyIconButton;
  A.renderCodeFullscreenButton = renderCodeFullscreenButton;
  A.renderSceneCode = renderSceneCode;
  A.codeLineStart = codeLineStart;
  A.insertCodeNewline = insertCodeNewline;
})(window);
