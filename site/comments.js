/*
 * Комментарии к фрагментам — публичное чтение GitHub Issues.
 *
 * Один верхний комментарий = одна GitHub Issue с общей меткой `comment`,
 * ответы = комментарии этой Issue. Сайт только читает GitHub REST API
 * (без токена) и показывает ссылки на GitHub. Никаких запросов, меняющих
 * данные, здесь нет.
 *
 * Модуль подключается отдельным <script> до app.js и отдаёт
 * window.LEARNING_COMMENTS. Чистые функции и клиент можно require() в Node.
 */
(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(root);
  } else {
    root.LEARNING_COMMENTS = factory(root);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  var API_ORIGIN = "https://api.github.com";
  var WEB_ORIGIN = "https://github.com";
  var COMMENT_LABEL_DEFAULT = "comment";
  var DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;
  var DEFAULT_SEARCH_PAGE_LIMIT = 2;
  var DEFAULT_COMMENTS_PAGE_LIMIT = 2;
  var DEFAULT_INDEX_PAGE_LIMIT = 5;
  // 10 Issue × (детали + до двух страниц ответов) укладываются в анонимный
  // лимит core API (60 запросов/час) с запасом на другие вкладки.
  var DEFAULT_ISSUES_LIMIT = 10;
  var DEFAULT_PER_PAGE = 100;
  // Общий индекс комментариев репозитория: один поисковый запрос на
  // страницу по 100 Issues. Отдельный ключ кеша с общим TTL. Namespace
  // ключей кеша берётся из config.storagePrefix (см. createCommentsClient).
  var EDIT_THRESHOLD_MS = 60 * 1000;
  var COMMENT_PLACEHOLDER = "<!-- Опишите комментарий ниже этой строки -->";
  var PAGE_ID_MARKER_RE = /<!--\s*learning-comments:page_id=([^\s>]+)\s*-->/;
  var HEADER_RE = /^[ \t]*\*\*(?:Фрагмент|Конспект|Страница):\*\*/;
  var HTML_COMMENT_RE = /<!--[\s\S]*?-->/g;

  var REACTION_TYPES = ["+1", "-1", "laugh", "hooray", "confused", "heart", "rocket", "eyes"];
  var REACTION_EMOJI = {
    "+1": "👍",
    "-1": "👎",
    laugh: "😄",
    hooray: "🎉",
    confused: "😕",
    heart: "❤️",
    rocket: "🚀",
    eyes: "👀",
  };
  var REACTION_LABELS = {
    "+1": "нравится",
    "-1": "не нравится",
    laugh: "смешно",
    hooray: "ура",
    confused: "непонятно",
    heart: "сердце",
    rocket: "ракета",
    eyes: "глаза",
  };
  var MONTHS = [
    "января", "февраля", "марта", "апреля", "мая", "июня",
    "июля", "августа", "сентября", "октября", "ноября", "декабря",
  ];

  // Кнопка копирования в кодовом блоке комментария. Разметка статическая:
  // текст кода в HTML-атрибуты не попадает, кнопка берёт его из DOM
  // (code.textContent) в момент клика.
  var COPY_CODE_LABEL = "Скопировать код";
  var COPIED_CODE_LABEL = "Код скопирован";
  var COPY_PROMPT_HINT = "Скопируйте код:";
  // Сколько кнопка показывает успех, как у кнопки копирования кода фрагмента.
  var COPY_FEEDBACK_MS = 1500;
  var COPY_ICON_SVG =
    '<svg class="icon-button-icon icon-button-icon-main" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  var COPY_DONE_SVG =
    '<svg class="icon-button-icon icon-button-icon-alt" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 6 9 17l-5-5"/></svg>';

  /* ------------------------------------------------------------------ */
  /* Базовые помощники                                                    */
  /* ------------------------------------------------------------------ */

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function pad2(value) {
    return value < 10 ? "0" + value : String(value);
  }

  function normalizeNewlines(value) {
    return String(value == null ? "" : value).replace(/\r\n?/g, "\n");
  }

  // Fenced code block комментария/ответа: обёртка нужна для абсолютной
  // кнопки в правом верхнем углу, <pre><code> остаётся прежним. Язык после
  // ``` по-прежнему не используется — подписи и заголовка у блока нет.
  function renderCodeBlock(code) {
    return (
      '<div class="comment-code-block">' +
      '<button type="button" class="icon-button copy-button comment-code-copy" ' +
      'data-comments-action="copy-code" aria-label="' + escapeHtml(COPY_CODE_LABEL) +
      '" title="' + escapeHtml(COPY_CODE_LABEL) + '">' +
      COPY_ICON_SVG +
      COPY_DONE_SVG +
      "</button>" +
      '<span class="visually-hidden" role="status" data-comments-code-status></span>' +
      "<pre><code>" + escapeHtml(code) + "</code></pre>" +
      "</div>"
    );
  }

  /* ------------------------------------------------------------------ */
  /* Безопасные ссылки и Markdown                                         */
  /* ------------------------------------------------------------------ */

  // Возвращает безопасный href или пустую строку. Разрешены только http(s),
  // mailto и якоря этой же страницы; javascript:, data:, vbscript: и
  // относительные пути отклоняются.
  function sanitizeUrl(value) {
    var url = String(value == null ? "" : value).trim();
    if (!url) {
      return "";
    }
    if (url.charAt(0) === "<" && url.charAt(url.length - 1) === ">") {
      url = url.slice(1, -1).trim();
    }
    // Управляющие символы и пробелы в ссылке — это либо битая ссылка, либо
    // попытка спрятать схему; и то и другое безопаснее отклонить.
    if (/[\u0000-\u0020\u007f]/.test(url)) {
      return "";
    }
    if (url.charAt(0) === "#") {
      return url;
    }
    var lower = url.toLowerCase();
    if (lower.indexOf("http://") !== 0 && lower.indexOf("https://") !== 0 && lower.indexOf("mailto:") !== 0) {
      return "";
    }
    try {
      var parsed = new URL(url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:" && parsed.protocol !== "mailto:") {
        return "";
      }
    } catch (error) {
      return "";
    }
    return url;
  }

  function safeHttpUrl(value) {
    var url = sanitizeUrl(value);
    return /^https?:\/\//i.test(url) ? url : "";
  }

  function linkTargetAttributes(href) {
    return href.charAt(0) === "#" ? "" : ' target="_blank" rel="noopener noreferrer"';
  }

  function countRun(text, start, character) {
    var length = 0;
    while (text.charAt(start + length) === character) {
      length += 1;
    }
    return length;
  }

  function findCodeSpanEnd(text, from, runLength) {
    var cursor = from;
    while (cursor < text.length) {
      var index = text.indexOf("`", cursor);
      if (index === -1) {
        return -1;
      }
      var length = countRun(text, index, "`");
      if (length === runLength) {
        return index;
      }
      cursor = index + length;
    }
    return -1;
  }

  // Разбирает [подпись](адрес) (или картинку, если вызвать со скобкой).
  // Возвращает null, если это не ссылка. Сам адрес проверяется отдельно.
  function parseLinkAt(text, start) {
    if (text.charAt(start) !== "[") {
      return null;
    }
    var depth = 0;
    var cursor = start;
    for (; cursor < text.length; cursor += 1) {
      var character = text.charAt(cursor);
      if (character === "\\") {
        cursor += 1;
        continue;
      }
      if (character === "[") {
        depth += 1;
      } else if (character === "]") {
        depth -= 1;
        if (depth === 0) {
          break;
        }
      }
    }
    if (depth !== 0) {
      return null;
    }
    var label = text.slice(start + 1, cursor);
    if (text.charAt(cursor + 1) !== "(") {
      return null;
    }
    var position = cursor + 2;
    while (position < text.length && /\s/.test(text.charAt(position))) {
      position += 1;
    }
    var url = "";
    if (text.charAt(position) === "<") {
      var close = position + 1;
      while (close < text.length && text.charAt(close) !== ">") {
        if (text.charAt(close) === "\\") {
          close += 1;
        }
        close += 1;
      }
      if (close >= text.length) {
        return null;
      }
      url = text.slice(position + 1, close);
      position = close + 1;
    } else {
      var startUrl = position;
      var parentheses = 0;
      for (; position < text.length; position += 1) {
        var current = text.charAt(position);
        if (current === "\\") {
          position += 1;
          continue;
        }
        if (current === "(") {
          parentheses += 1;
        } else if (current === ")") {
          if (parentheses === 0) {
            break;
          }
          parentheses -= 1;
        } else if (/\s/.test(current)) {
          break;
        }
      }
      url = text.slice(startUrl, position);
    }
    var beforeTitle = position;
    while (position < text.length && /\s/.test(text.charAt(position))) {
      position += 1;
    }
    if (position > beforeTitle && position < text.length && /["'(]/.test(text.charAt(position))) {
      var quote = text.charAt(position);
      var closeQuote = quote === "(" ? ")" : quote;
      position += 1;
      while (position < text.length && text.charAt(position) !== closeQuote) {
        if (text.charAt(position) === "\\") {
          position += 1;
        }
        position += 1;
      }
      if (position >= text.length) {
        return null;
      }
      position += 1;
      while (position < text.length && /\s/.test(text.charAt(position))) {
        position += 1;
      }
    }
    if (text.charAt(position) !== ")") {
      return null;
    }
    url = url.replace(/\\([\\()<>])/g, "$1");
    return { label: label, url: url, end: position + 1 };
  }

  function findItalicEnd(text, from) {
    for (var cursor = from; cursor < text.length; cursor += 1) {
      if (text.charAt(cursor) !== "*") {
        continue;
      }
      if (text.charAt(cursor + 1) === "*") {
        cursor += 1;
        continue;
      }
      if (text.charAt(cursor - 1) === "\\") {
        continue;
      }
      if (/\s/.test(text.charAt(cursor - 1))) {
        continue;
      }
      return cursor;
    }
    return -1;
  }

  function renderInline(rawText, depth) {
    var text = String(rawText == null ? "" : rawText);
    var level = depth || 0;
    if (level > 20) {
      return escapeHtml(text);
    }
    var output = [];
    var cursor = 0;
    while (cursor < text.length) {
      var character = text.charAt(cursor);
      if (character === "\\" && cursor + 1 < text.length && /[\\`*_{}\[\]()#+\-.!~>]/.test(text.charAt(cursor + 1))) {
        output.push(escapeHtml(text.charAt(cursor + 1)));
        cursor += 2;
        continue;
      }
      if (character === "`") {
        var runLength = countRun(text, cursor, "`");
        var close = findCodeSpanEnd(text, cursor + runLength, runLength);
        if (close !== -1) {
          var code = text.slice(cursor + runLength, close);
          if (code.length > 1 && code.charAt(0) === " " && code.charAt(code.length - 1) === " " && /\S/.test(code)) {
            code = code.slice(1, -1);
          }
          output.push("<code>" + escapeHtml(code) + "</code>");
          cursor = close + runLength;
          continue;
        }
        output.push(escapeHtml(text.slice(cursor, cursor + runLength)));
        cursor += runLength;
        continue;
      }
      if (character === "!" && text.charAt(cursor + 1) === "[") {
        var image = parseLinkAt(text, cursor + 1);
        if (image) {
          var imageHref = sanitizeUrl(image.url);
          var imageLabel = image.label ? escapeHtml(image.label) : "изображение";
          // Картинки не загружаем: показываем их безопасной ссылкой.
          if (imageHref) {
            output.push(
              '<a class="md-image" href="' + escapeHtml(imageHref) + '"' +
                linkTargetAttributes(imageHref) + ">🖼 " + imageLabel + "</a>"
            );
          } else {
            output.push(imageLabel);
          }
          cursor = image.end;
          continue;
        }
      }
      if (character === "[") {
        var link = parseLinkAt(text, cursor);
        if (link) {
          var labelHtml = renderInline(link.label, level + 1);
          var href = sanitizeUrl(link.url);
          if (href) {
            output.push(
              '<a href="' + escapeHtml(href) + '"' + linkTargetAttributes(href) + ">" +
                (labelHtml || escapeHtml(href)) + "</a>"
            );
          } else {
            output.push(labelHtml || escapeHtml(link.url));
          }
          cursor = link.end;
          continue;
        }
      }
      if (character === "*" && text.charAt(cursor + 1) === "*") {
        var boldEnd = text.indexOf("**", cursor + 2);
        if (boldEnd > cursor + 2) {
          output.push("<strong>" + renderInline(text.slice(cursor + 2, boldEnd), level + 1) + "</strong>");
          cursor = boldEnd + 2;
          continue;
        }
      }
      if (character === "*" && text.charAt(cursor + 1) !== "*" && cursor + 1 < text.length && !/\s/.test(text.charAt(cursor + 1))) {
        var italicEnd = findItalicEnd(text, cursor + 1);
        if (italicEnd !== -1) {
          output.push("<em>" + renderInline(text.slice(cursor + 1, italicEnd), level + 1) + "</em>");
          cursor = italicEnd + 1;
          continue;
        }
      }
      if (character === "~" && text.charAt(cursor + 1) === "~") {
        var strikeEnd = text.indexOf("~~", cursor + 2);
        if (strikeEnd > cursor + 2) {
          output.push("<del>" + renderInline(text.slice(cursor + 2, strikeEnd), level + 1) + "</del>");
          cursor = strikeEnd + 2;
          continue;
        }
      }
      if (character === "\n") {
        output.push("<br>\n");
        cursor += 1;
        continue;
      }
      output.push(escapeHtml(character));
      cursor += 1;
    }
    return output.join("");
  }

  function isBlankLine(line) {
    return /^\s*$/.test(line);
  }

  function indentOf(line) {
    var match = /^ */.exec(line);
    return match ? match[0].length : 0;
  }

  function expandLeadingTabs(line) {
    var output = "";
    var width = 0;
    var index = 0;
    for (; index < line.length; index += 1) {
      var character = line.charAt(index);
      if (character === "\t") {
        var spaces = 4 - (width % 4);
        output += "    ".slice(0, spaces);
        width += spaces;
      } else if (character === " ") {
        output += " ";
        width += 1;
      } else {
        break;
      }
    }
    return output + line.slice(index);
  }

  function parseListMarker(line) {
    var match = /^( *)([-+*]|\d{1,9}[.)])([ \t]+)(.*)$/.exec(line);
    if (!match) {
      return null;
    }
    var marker = match[2];
    var ordered = /^\d/.test(marker);
    var contentIndent = match[1].length + marker.length + match[3].length;
    return {
      indent: match[1].length,
      ordered: ordered,
      start: ordered ? parseInt(marker, 10) : 1,
      content: match[4],
      contentIndent: contentIndent,
    };
  }

  function renderBlocks(lines, depth) {
    var level = depth || 0;
    if (level > 20) {
      return "<p>" + lines.map(function (line) {
        return renderInline(line, level);
      }).join("<br>\n") + "</p>";
    }
    var output = [];
    var paragraph = [];
    var cursor = 0;

    function flushParagraph() {
      if (!paragraph.length) {
        return;
      }
      output.push(
        "<p>" + paragraph.map(function (line) {
          return renderInline(line, level);
        }).join("<br>\n") + "</p>"
      );
      paragraph = [];
    }

    while (cursor < lines.length) {
      var line = lines[cursor];
      if (isBlankLine(line)) {
        flushParagraph();
        cursor += 1;
        continue;
      }

      var fence = /^ {0,3}(`{3,}|~{3,})[ \t]*(.*)$/.exec(line);
      if (fence) {
        flushParagraph();
        var fenceMarker = fence[1];
        var fenceCharacter = fenceMarker.charAt(0);
        var fenceLength = fenceMarker.length;
        var codeLines = [];
        cursor += 1;
        while (cursor < lines.length) {
          var closeMatch = fenceCharacter === "`"
            ? /^ {0,3}(`{3,})[ \t]*$/.exec(lines[cursor])
            : /^ {0,3}(~{3,})[ \t]*$/.exec(lines[cursor]);
          if (closeMatch && closeMatch[1].length >= fenceLength) {
            cursor += 1;
            break;
          }
          codeLines.push(lines[cursor]);
          cursor += 1;
        }
        output.push(renderCodeBlock(codeLines.join("\n")));
        continue;
      }

      var heading = /^ {0,3}(#{1,6})(?:[ \t]+(.*))?$/.exec(line);
      if (heading) {
        flushParagraph();
        var headingText = (heading[2] || "").replace(/[ \t]+$/, "");
        headingText = headingText.replace(/[ \t]+#+[ \t]*$/, "");
        // Внутри страницы фрагмента заголовки комментария начинаются с h3:
        // h1 и h2 уже заняты самой страницей.
        var headingLevel = Math.min(6, heading[1].length + 2);
        output.push("<h" + headingLevel + ">" + renderInline(headingText, level) + "</h" + headingLevel + ">");
        cursor += 1;
        continue;
      }

      if (/^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/.test(line)) {
        flushParagraph();
        output.push("<hr>");
        cursor += 1;
        continue;
      }

      var firstItem = parseListMarker(line);
      if (firstItem) {
        flushParagraph();
        var listIndent = firstItem.indent;
        var ordered = firstItem.ordered;
        var startNumber = firstItem.start;
        var items = [];
        while (cursor < lines.length) {
          var item = parseListMarker(lines[cursor]);
          if (!item || item.indent !== listIndent || item.ordered !== ordered) {
            break;
          }
          var contentIndent = item.contentIndent;
          var itemLines = [item.content];
          cursor += 1;
          while (cursor < lines.length) {
            var nextLine = lines[cursor];
            if (isBlankLine(nextLine)) {
              var lookahead = cursor + 1;
              while (lookahead < lines.length && isBlankLine(lines[lookahead])) {
                lookahead += 1;
              }
              if (lookahead < lines.length && indentOf(lines[lookahead]) > listIndent) {
                itemLines.push("");
                cursor += 1;
                continue;
              }
              break;
            }
            var nextIndent = indentOf(nextLine);
            var nextMarker = parseListMarker(nextLine);
            if (nextMarker && nextMarker.indent === listIndent) {
              break;
            }
            if (nextIndent <= listIndent) {
              break;
            }
            itemLines.push(nextLine.slice(Math.min(contentIndent, nextIndent)));
            cursor += 1;
          }
          var itemHtml = renderBlocks(itemLines, level + 1);
          var singleParagraph = /^<p>([\s\S]*)<\/p>$/.exec(itemHtml);
          if (singleParagraph && singleParagraph[1].indexOf("<p>") === -1) {
            itemHtml = singleParagraph[1];
          }
          items.push("<li>" + itemHtml + "</li>");
          if (cursor < lines.length && isBlankLine(lines[cursor])) {
            var afterBlank = cursor + 1;
            while (afterBlank < lines.length && isBlankLine(lines[afterBlank])) {
              afterBlank += 1;
            }
            var separator = afterBlank < lines.length ? parseListMarker(lines[afterBlank]) : null;
            if (separator && separator.indent === listIndent && separator.ordered === ordered) {
              cursor = afterBlank;
              continue;
            }
            break;
          }
        }
        if (ordered) {
          output.push(
            "<ol" + (startNumber !== 1 ? ' start="' + startNumber + '"' : "") + ">" +
              items.join("") + "</ol>"
          );
        } else {
          output.push("<ul>" + items.join("") + "</ul>");
        }
        continue;
      }

      if (/^ {0,3}>/.test(line)) {
        flushParagraph();
        var quoteLines = [];
        while (cursor < lines.length) {
          if (/^ {0,3}>/.test(lines[cursor])) {
            quoteLines.push(lines[cursor].replace(/^ {0,3}> ?/, ""));
            cursor += 1;
          } else if (isBlankLine(lines[cursor])) {
            var quoteLookahead = cursor + 1;
            while (quoteLookahead < lines.length && isBlankLine(lines[quoteLookahead])) {
              quoteLookahead += 1;
            }
            if (quoteLookahead < lines.length && /^ {0,3}>/.test(lines[quoteLookahead])) {
              quoteLines.push("");
              cursor += 1;
              continue;
            }
            break;
          } else {
            break;
          }
        }
        output.push("<blockquote>" + renderBlocks(quoteLines, level + 1) + "</blockquote>");
        continue;
      }

      paragraph.push(line.trim());
      cursor += 1;
    }
    flushParagraph();
    return output.join("");
  }

  function renderMarkdown(source) {
    var text = normalizeNewlines(source);
    if (!text.trim()) {
      return "";
    }
    return renderBlocks(text.split("\n").map(expandLeadingTabs), 0);
  }

  /* ------------------------------------------------------------------ */
  /* page_id, разбор Issue и метки                                        */
  /* ------------------------------------------------------------------ */

  function scenePageId(subjectId, conspectId, sceneId) {
    return "scene:" + subjectId + "/" + conspectId + "/" + sceneId;
  }

  // Стабильный id страницы фрагмента. Берём исходные id из data.js, а не
  // effectiveSceneId(): локальные перестановки и переименования его не меняют.
  function pageIdForScene(subject, conspect, scene) {
    return scenePageId(
      subject && subject.id,
      conspect && conspect.id,
      scene && scene.id
    );
  }

  function parseIssueBody(body) {
    var text = normalizeNewlines(body);
    var fragmentMatch = /^[ \t]*\*\*Фрагмент:\*\*[ \t]*(.+?)[ \t]*$/m.exec(text);
    var sceneFile = "";
    if (fragmentMatch) {
      var value = fragmentMatch[1].trim();
      var backticked = /^`([^`]+)`$/.exec(value);
      sceneFile = (backticked ? backticked[1] : value).trim();
    }
    var conspectMatch = /^[ \t]*\*\*Конспект:\*\*[ \t]*(.*?)[ \t]*$/m.exec(text);
    var pageMatch = /^[ \t]*\*\*Страница:\*\*[ \t]*(.*?)[ \t]*$/m.exec(text);
    var pageMarker = PAGE_ID_MARKER_RE.exec(text);
    var commentText;
    if (text.indexOf(COMMENT_PLACEHOLDER) !== -1) {
      commentText = text.slice(text.indexOf(COMMENT_PLACEHOLDER) + COMMENT_PLACEHOLDER.length);
    } else {
      // Запасной вариант старого парсера: убираем строки шапки, оставляем
      // всё, что идёт после первой из них, и вычищаем HTML-комментарии.
      var kept = [];
      var afterHeader = false;
      text.split("\n").forEach(function (line) {
        if (HEADER_RE.test(line)) {
          afterHeader = true;
          return;
        }
        if (afterHeader) {
          kept.push(line);
        }
      });
      commentText = afterHeader ? kept.join("\n") : text;
    }
    commentText = commentText.replace(HTML_COMMENT_RE, "").trim();
    return {
      sceneFile: sceneFile,
      conspect: conspectMatch ? conspectMatch[1].trim() : "",
      page: pageMatch ? pageMatch[1].trim() : "",
      pageId: pageMarker ? pageMarker[1] : "",
      text: commentText,
      hasFragmentHeader: !!fragmentMatch,
    };
  }

  function labelNames(issue) {
    var labels = issue && Array.isArray(issue.labels) ? issue.labels : [];
    return labels.map(function (label) {
      if (typeof label === "string") {
        return label;
      }
      return label && label.name != null ? String(label.name) : "";
    }).filter(Boolean);
  }

  function hasCommentLabel(issue, commentsLabel) {
    var label = commentsLabel == null ? COMMENT_LABEL_DEFAULT : String(commentsLabel);
    return labelNames(issue).indexOf(label) !== -1;
  }

  // Теги верхнего комментария — все метки Issue, кроме служебной `comment`.
  function issueTags(issue, commentsLabel) {
    var label = commentsLabel == null ? COMMENT_LABEL_DEFAULT : String(commentsLabel);
    return labelNames(issue).filter(function (name) {
      return name !== label;
    });
  }

  function issueMatchesScene(issue, context) {
    if (!issue || !hasCommentLabel(issue, context && context.commentsLabel)) {
      return false;
    }
    var parsed = parseIssueBody(issue.body);
    if (context.sceneFile && parsed.sceneFile === context.sceneFile) {
      return true;
    }
    if (context.pageId && parsed.pageId && parsed.pageId === context.pageId) {
      return true;
    }
    return false;
  }

  // Число верхних комментариев в сохранённом результате. Один верхний
  // комментарий — одна Issue, а `issue.comments` — ответы, поэтому считаем
  // только `issues.length`. null означает «результата нет» и не равен нулю:
  // пустой ответ — валидный 0, отсутствие ответа — нет.
  function issueCount(result) {
    return result && Array.isArray(result.issues) ? result.issues.length : null;
  }

  // Сумма сохранённых счётчиков. null в списке — результата для одного из
  // фрагментов нет, сумма неполная и показывать её нельзя. Пустой список —
  // тоже null: считать нечего.
  function sumCounts(values) {
    if (!Array.isArray(values) || !values.length) {
      return null;
    }
    var total = 0;
    for (var index = 0; index < values.length; index += 1) {
      var value = values[index];
      if (typeof value !== "number" || !isFinite(value) || value < 0) {
        return null;
      }
      total += value;
    }
    return total;
  }

  /* ------------------------------------------------------------------ */
  /* Реакции и нормализация данных GitHub                                 */
  /* ------------------------------------------------------------------ */

  function normalizeReactions(value) {
    var source = value && typeof value === "object" ? value : {};
    var result = {};
    var sum = 0;
    REACTION_TYPES.forEach(function (type) {
      var count = Math.floor(Number(source[type]));
      if (!isFinite(count) || count < 0) {
        count = 0;
      }
      result[type] = count;
      sum += count;
    });
    var declared = Math.floor(Number(source.total_count));
    result.total_count = isFinite(declared) && declared >= 0 ? declared : sum;
    return result;
  }

  function normalizeLabel(label) {
    if (typeof label === "string") {
      return { name: label, color: "", description: "" };
    }
    return {
      name: label && label.name != null ? String(label.name) : "",
      color: label && label.color != null ? String(label.color) : "",
      description: label && label.description != null ? String(label.description) : "",
    };
  }

  function normalizeAuthor(user) {
    var source = user && typeof user === "object" ? user : {};
    return {
      login: source.login != null ? String(source.login) : "",
      url: source.html_url != null ? String(source.html_url) : "",
      avatarUrl: source.avatar_url != null ? String(source.avatar_url) : "",
    };
  }

  function normalizeComment(comment) {
    var source = comment && typeof comment === "object" ? comment : {};
    var author = normalizeAuthor(source.user);
    return {
      id: source.id != null ? source.id : null,
      url: source.html_url != null ? String(source.html_url) : "",
      author: author.login,
      authorUrl: author.url,
      avatarUrl: author.avatarUrl,
      createdAt: source.created_at != null ? String(source.created_at) : "",
      updatedAt: source.updated_at != null ? String(source.updated_at) : "",
      text: source.body != null ? String(source.body) : "",
      reactions: normalizeReactions(source.reactions),
    };
  }

  function normalizeIssue(issue, comments, commentsLabel) {
    var source = issue && typeof issue === "object" ? issue : {};
    var author = normalizeAuthor(source.user);
    var parsed = parseIssueBody(source.body);
    var labels = (Array.isArray(source.labels) ? source.labels : []).map(normalizeLabel);
    var serviceLabel = commentsLabel == null ? COMMENT_LABEL_DEFAULT : String(commentsLabel);
    return {
      number: Number(source.number) || 0,
      title: source.title != null ? String(source.title) : "",
      url: source.html_url != null ? String(source.html_url) : "",
      author: author.login,
      authorUrl: author.url,
      avatarUrl: author.avatarUrl,
      createdAt: source.created_at != null ? String(source.created_at) : "",
      updatedAt: source.updated_at != null ? String(source.updated_at) : "",
      state: source.state === "closed" ? "closed" : "open",
      labels: labels,
      tags: labels.map(function (label) { return label.name; }).filter(function (name) {
        return name && name !== serviceLabel;
      }),
      text: parsed.text,
      pageId: parsed.pageId,
      reactions: normalizeReactions(source.reactions),
      comments: (Array.isArray(comments) ? comments : []).map(normalizeComment),
      commentsTruncated: false,
    };
  }

  /* ------------------------------------------------------------------ */
  /* URL-ы GitHub                                                         */
  /* ------------------------------------------------------------------ */

  function labelSearchToken(commentsLabel) {
    var label = String(commentsLabel == null ? COMMENT_LABEL_DEFAULT : commentsLabel);
    if (/\s/.test(label) || label.indexOf('"') !== -1) {
      return 'label:"' + label.replace(/"/g, "") + '"';
    }
    return "label:" + label;
  }

  function buildSearchQuery(context) {
    var label = context && context.commentsLabel != null ? context.commentsLabel : COMMENT_LABEL_DEFAULT;
    var sceneFile = String(context && context.sceneFile ? context.sceneFile : "").replace(/"/g, "");
    return (
      "repo:" + context.owner + "/" + context.repo +
      " is:issue " + labelSearchToken(label) +
      ' "' + sceneFile + '" in:body'
    );
  }

  function allIssuesUrl(context) {
    if (!context || !context.owner || !context.repo) {
      return "";
    }
    var label = context.commentsLabel == null ? COMMENT_LABEL_DEFAULT : context.commentsLabel;
    var query = "is:issue " + labelSearchToken(label);
    return (
      WEB_ORIGIN + "/" + encodeURIComponent(context.owner) + "/" + encodeURIComponent(context.repo) +
      "/issues?q=" + encodeURIComponent(query)
    );
  }

  // Ссылка на форму новой Issue. Никакой отправки с сайта нет: GitHub сам
  // покажет форму, а пользователь сам нажмёт «Submit new issue».
  function buildNewIssueUrl(context) {
    if (!context || !context.owner || !context.repo) {
      return "";
    }
    var sceneFile = String(context.sceneFile || "");
    var pageId = String(context.pageId || "");
    var title = String(context.conspectTitle || "") + " / " + String(context.sceneTitle || "");
    var body = [
      "**Фрагмент:** `" + sceneFile + "`",
      "**Конспект:** " + String(context.conspectTitle || "") + " (" + String(context.subjectTitle || "") + ")",
      "**Страница:** " + String(context.pageUrl || ""),
      "",
      COMMENT_PLACEHOLDER,
      "<!-- learning-comments:page_id=" + pageId + " -->",
      "",
    ].join("\n");
    var params = new URLSearchParams();
    params.set("title", title);
    params.set("body", body);
    if (context.commentsLabel) {
      params.set("labels", context.commentsLabel);
    }
    return (
      WEB_ORIGIN + "/" + encodeURIComponent(context.owner) + "/" + encodeURIComponent(context.repo) +
      "/issues/new?" + params.toString()
    );
  }

  function createSceneContext(input) {
    var options = input || {};
    var config = options.config || {};
    var subject = options.subject || {};
    var conspect = options.conspect || {};
    var scene = options.scene || {};
    var pageUrl = options.pageUrl;
    if (pageUrl == null) {
      pageUrl = root && root.location ? root.location.href : "";
    }
    return {
      isScene: true,
      local: !!(subject.local || conspect.local || scene.local),
      owner: config.owner || "",
      repo: config.repo || "",
      branch: config.branch || "",
      commentsLabel: config.commentsLabel == null ? COMMENT_LABEL_DEFAULT : config.commentsLabel,
      pageId: scenePageId(subject.id, conspect.id, scene.id),
      sceneFile: scene.file || "",
      sceneId: scene.id || "",
      subjectId: subject.id || "",
      conspectId: conspect.id || "",
      subjectTitle: options.subjectTitle || subject.title || "",
      conspectTitle: options.conspectTitle || conspect.title || "",
      sceneTitle: options.sceneTitle || scene.title || "",
      pageUrl: String(pageUrl || ""),
    };
  }

  /* ------------------------------------------------------------------ */
  /* Клиент GitHub REST API без токена                                    */
  /* ------------------------------------------------------------------ */

  function asPositiveInt(value, fallback) {
    var number = Math.floor(Number(value));
    return isFinite(number) && number > 0 ? number : fallback;
  }

  function headerValue(headers, name) {
    if (!headers) {
      return null;
    }
    if (typeof headers.get === "function") {
      var value = headers.get(name);
      return value == null ? null : String(value);
    }
    var wanted = String(name).toLowerCase();
    var keys = Object.keys(headers);
    for (var index = 0; index < keys.length; index += 1) {
      if (keys[index].toLowerCase() === wanted) {
        var found = headers[keys[index]];
        return found == null ? null : String(found);
      }
    }
    return null;
  }

  function linkNext(response, baseUrl) {
    var link = headerValue(response && response.headers, "link");
    if (!link) {
      return null;
    }
    var parts = String(link).split(/,\s*(?=<)/);
    for (var index = 0; index < parts.length; index += 1) {
      var match = /^\s*<([^>]+)>(.*)$/.exec(parts[index]);
      if (!match) {
        continue;
      }
      var rel = /;\s*rel="?([^";]+)"?/i.exec(match[2]);
      if (!rel) {
        continue;
      }
      var relations = rel[1].trim().split(/\s+/);
      if (relations.indexOf("next") !== -1) {
        try {
          var absolute = new URL(match[1], baseUrl);
          if (absolute.protocol === "https:" || absolute.protocol === "http:") {
            return absolute.toString();
          }
        } catch (error) {
          return null;
        }
      }
    }
    return null;
  }

  function isAbortError(error) {
    return !!error && (error.name === "AbortError" || error.code === 20);
  }

  function makeCommentsError(kind, message, extra) {
    var error = new Error(message);
    error.name = "CommentsError";
    error.kind = kind;
    if (extra) {
      Object.keys(extra).forEach(function (key) {
        if (extra[key] !== undefined) {
          error[key] = extra[key];
        }
      });
    }
    return error;
  }

  function formatDateTime(value) {
    if (!value) {
      return "";
    }
    var date = value instanceof Date ? value : new Date(value);
    if (isNaN(date.getTime())) {
      return "";
    }
    return (
      date.getDate() + " " + MONTHS[date.getMonth()] + " " + date.getFullYear() +
      ", " + pad2(date.getHours()) + ":" + pad2(date.getMinutes())
    );
  }

  function retryText(retryAtMs) {
    if (!retryAtMs || !isFinite(retryAtMs)) {
      return "";
    }
    return formatDateTime(new Date(retryAtMs));
  }

  function makeRateLimitError(retryAtMs, nowMs, status) {
    var message = "GitHub ограничил число запросов (анонимный лимит API).";
    if (retryAtMs && retryAtMs > nowMs) {
      var seconds = Math.ceil((retryAtMs - nowMs) / 1000);
      var minutes = Math.ceil(seconds / 60);
      message += " Повторите после " + retryText(retryAtMs) + " (примерно через " +
        minutes + " " + pluralMinutes(minutes) + ").";
    } else {
      message += " Повторите позже — GitHub не сообщил время сброса лимита.";
    }
    return makeCommentsError("rate_limit", message, {
      status: status,
      retryAt: retryAtMs ? new Date(retryAtMs).toISOString() : null,
      retryAtText: retryAtMs ? retryText(retryAtMs) : "",
    });
  }

  function pluralMinutes(count) {
    var mod10 = count % 10;
    var mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) {
      return "минуту";
    }
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) {
      return "минуты";
    }
    return "минут";
  }

  function rateLimitInfo(response, bodyText, nowMs) {
    if (!response) {
      return null;
    }
    var status = Number(response.status);
    if (status !== 403 && status !== 429) {
      return null;
    }
    var headers = response.headers;
    var remaining = headerValue(headers, "x-ratelimit-remaining");
    var retryAfter = headerValue(headers, "retry-after");
    var reset = headerValue(headers, "x-ratelimit-reset");
    var looksLikeRateLimit =
      status === 429 ||
      remaining === "0" ||
      retryAfter != null ||
      /rate limit/i.test(String(bodyText || ""));
    if (!looksLikeRateLimit) {
      return null;
    }
    var retryAtMs = null;
    if (retryAfter != null && retryAfter !== "") {
      var seconds = Number(retryAfter);
      if (isFinite(seconds) && seconds >= 0) {
        retryAtMs = nowMs + seconds * 1000;
      } else {
        var parsedDate = Date.parse(retryAfter);
        if (!isNaN(parsedDate)) {
          retryAtMs = parsedDate;
        }
      }
    }
    if (retryAtMs == null && reset != null && reset !== "") {
      var resetSeconds = Number(reset);
      if (isFinite(resetSeconds) && resetSeconds > 0) {
        retryAtMs = resetSeconds * 1000;
      }
    }
    return { retryAtMs: retryAtMs, status: status };
  }

  function pickStorage() {
    try {
      if (root && root.sessionStorage && typeof root.sessionStorage.getItem === "function") {
        return root.sessionStorage;
      }
    } catch (error) {}
    try {
      if (root && root.localStorage && typeof root.localStorage.getItem === "function") {
        return root.localStorage;
      }
    } catch (error) {}
    return null;
  }

  function clientOptionsFromConfig(config, extra) {
    var source = config || {};
    var comments = source.comments && typeof source.comments === "object" ? source.comments : {};
    var result = {
      owner: source.owner,
      repo: source.repo,
      commentsLabel: source.commentsLabel,
      storagePrefix: source.storagePrefix,
      cacheTtlMs: comments.cacheTtlMs,
      searchPageLimit: comments.searchPageLimit,
      commentsPageLimit: comments.commentsPageLimit,
      indexPageLimit: comments.indexPageLimit,
      maxIssues: comments.issuesLimit != null ? comments.issuesLimit : comments.maxIssues,
      perPage: comments.perPage,
    };
    if (extra) {
      ["fetchImpl", "storage", "now"].forEach(function (key) {
        if (Object.prototype.hasOwnProperty.call(extra, key)) {
          result[key] = extra[key];
        }
      });
    }
    return result;
  }

  function createCommentsClient(options) {
    var source = options || {};
    var owner = String(source.owner || "");
    var repo = String(source.repo || "");
    if (!owner || !repo) {
      throw new Error("comments: не заданы owner/repo");
    }
    var commentsLabel = source.commentsLabel == null ? COMMENT_LABEL_DEFAULT : String(source.commentsLabel);
    var storagePrefix =
      source.storagePrefix == null ? "" : String(source.storagePrefix).trim().replace(/\.+$/, "");
    function storageKey(suffix) {
      return storagePrefix ? storagePrefix + "." + suffix : suffix;
    }
    var fetchImpl = source.fetchImpl || (root && typeof root.fetch === "function" ? root.fetch.bind(root) : null);
    if (!fetchImpl) {
      throw new Error("comments: fetch недоступен");
    }
    var storage = source.storage === undefined ? pickStorage() : source.storage;
    var cacheTtlMs = asPositiveInt(source.cacheTtlMs, DEFAULT_CACHE_TTL_MS);
    var searchPageLimit = asPositiveInt(source.searchPageLimit, DEFAULT_SEARCH_PAGE_LIMIT);
    var commentsPageLimit = asPositiveInt(source.commentsPageLimit, DEFAULT_COMMENTS_PAGE_LIMIT);
    var indexPageLimit = asPositiveInt(source.indexPageLimit, DEFAULT_INDEX_PAGE_LIMIT);
    var maxIssues = asPositiveInt(source.maxIssues, DEFAULT_ISSUES_LIMIT);
    var perPage = Math.min(100, asPositiveInt(source.perPage, DEFAULT_PER_PAGE));
    var now = typeof source.now === "function" ? source.now : Date.now;
    var memory = {};
    var storedKeys = {};
    var indexMemory = null;
    var indexPending = null;
    var indexSequence = 0;

    function cacheKey(context) {
      return (
        storageKey("comments.v1:" + owner + "/" + repo + ":" + commentsLabel) +
        ":" + String(context.pageId || "") + ":" + String(context.sceneFile || "")
      );
    }

    function isFresh(entry, current) {
      return Boolean(
        entry && typeof entry === "object" && isFinite(entry.storedAt) &&
        current - entry.storedAt >= 0 && current - entry.storedAt < cacheTtlMs &&
        entry.result && Array.isArray(entry.result.issues)
      );
    }

    function readCache(context) {
      var key = cacheKey(context);
      var current = now();
      var entry = memory[key];
      if (isFresh(entry, current)) {
        return entry.result;
      }
      if (entry) {
        delete memory[key];
      }
      if (storage) {
        try {
          var raw = storage.getItem(key);
          if (raw) {
            var parsed = JSON.parse(raw);
            if (isFresh(parsed, current)) {
              memory[key] = parsed;
              return parsed.result;
            }
            storage.removeItem(key);
          }
        } catch (error) {}
      }
      return null;
    }

    function writeCache(context, result) {
      var key = cacheKey(context);
      var entry = { storedAt: now(), result: result };
      memory[key] = entry;
      storedKeys[key] = true;
      if (storage) {
        try {
          storage.setItem(key, JSON.stringify(entry));
        } catch (error) {}
      }
    }

    function cacheHit(result) {
      var copy = {};
      Object.keys(result).forEach(function (key) {
        copy[key] = result[key];
      });
      copy.cached = true;
      return copy;
    }

    /* --- Общий индекс комментариев репозитория ------------------------ */

    // Счётчикам нужны только «сколько Issues у фрагмента», поэтому индекс
    // строится одним поисковым запросом по метке: детали Issues и ответы
    // не запрашиваются. Кеш — отдельный ключ с тем же TTL; он один на весь
    // репозиторий и переживает переходы между страницами.
    function indexCacheKey() {
      return storageKey("comments.index.v1:" + owner + "/" + repo + ":" + commentsLabel);
    }

    function isIndexEntry(entry) {
      return Boolean(
        entry && typeof entry === "object" && isFinite(entry.storedAt) &&
        entry.pageIds && typeof entry.pageIds === "object" &&
        entry.files && typeof entry.files === "object" &&
        entry.pairs && typeof entry.pairs === "object"
      );
    }

    function readCommentIndex() {
      if (isIndexEntry(indexMemory)) {
        return indexMemory;
      }
      if (!storage) {
        return null;
      }
      try {
        var raw = storage.getItem(indexCacheKey());
        if (!raw) {
          return null;
        }
        var parsed = JSON.parse(raw);
        if (!isIndexEntry(parsed)) {
          return null;
        }
        indexMemory = parsed;
        return parsed;
      } catch (error) {
        return null;
      }
    }

    function writeCommentIndex(entry) {
      indexMemory = entry;
      if (!storage) {
        return;
      }
      try {
        storage.setItem(indexCacheKey(), JSON.stringify(entry));
      } catch (error) {}
    }

    function indexIsFresh(entry, current) {
      return Boolean(
        isIndexEntry(entry) &&
        current - entry.storedAt >= 0 && current - entry.storedAt < cacheTtlMs
      );
    }

    function addIndexCount(map, key) {
      if (!key) {
        return;
      }
      map[key] = (map[key] || 0) + 1;
    }

    function indexableIssue(issue) {
      return Boolean(
        issue && typeof issue === "object" && !issue.pull_request &&
        typeof issue.body === "string" && hasCommentLabel(issue, commentsLabel)
      );
    }

    async function fetchCommentIndex(signal) {
      var query = "repo:" + owner + "/" + repo + " is:issue " + labelSearchToken(commentsLabel);
      var url = (
        API_ORIGIN + "/search/issues?q=" + encodeURIComponent(query) +
        "&per_page=" + perPage + "&page=1&sort=created&order=asc"
      );
      var pageIds = {};
      var files = {};
      var pairs = {};
      var total = 0;
      var seen = {};
      var pageCount = 0;
      var complete = true;
      while (url && pageCount < indexPageLimit) {
        var page = await requestJson(url, signal);
        var items = page.json && Array.isArray(page.json.items) ? page.json.items : [];
        // Search API сообщает о неполном результате (таймаут поиска):
        // счётчики по такому ответу были бы заниженными.
        if (page.json && page.json.incomplete_results === true) {
          complete = false;
        }
        items.forEach(function (issue) {
          if (!indexableIssue(issue)) {
            return;
          }
          var number = Number(issue.number);
          if (number && seen[number]) {
            return;
          }
          var parsed = parseIssueBody(issue.body);
          if (!parsed.pageId && !parsed.sceneFile) {
            return;
          }
          if (number) {
            seen[number] = true;
          }
          total += 1;
          addIndexCount(pageIds, parsed.pageId);
          addIndexCount(files, parsed.sceneFile);
          if (parsed.pageId && parsed.sceneFile) {
            addIndexCount(pairs, parsed.pageId + "\n" + parsed.sceneFile);
          }
        });
        pageCount += 1;
        url = linkNext(page.response, url);
        if (url && pageCount >= indexPageLimit) {
          complete = false;
        }
      }
      return {
        storedAt: now(),
        complete: complete,
        total: total,
        pageIds: pageIds,
        files: files,
        pairs: pairs,
      };
    }

    // Загрузка индекса по правилам TTL: свежий кеш отдаётся сразу, иначе —
    // один запрос (плюс страницы, если Issues больше `perPage`). Параллельные
    // вызовы делят один запрос; ошибка не затирает прошлый кеш.
    async function loadCommentIndex(requestOptions) {
      var optionsForRequest = requestOptions || {};
      if (!optionsForRequest.fresh) {
        var cached = readCommentIndex();
        if (indexIsFresh(cached, now())) {
          return cached;
        }
        if (indexPending) {
          return indexPending;
        }
      }
      var sequence = ++indexSequence;
      var pending = fetchCommentIndex(optionsForRequest.signal).then(function (entry) {
        if (sequence === indexSequence) {
          writeCommentIndex(entry);
          indexPending = null;
        }
        return entry;
      }, function (error) {
        if (sequence === indexSequence) {
          indexPending = null;
        }
        throw error;
      });
      indexPending = pending;
      return pending;
    }

    // Счётчик фрагмента из индекса. Полный индекс знает и нули: фрагмент без
    // комментариев получает точный 0. Неполный индекс (обрезан по страницам)
    // и отсутствие индекса дают null — неполное число не показываем.
    function indexedCount(pageId, sceneFile) {
      var entry = readCommentIndex();
      if (!isIndexEntry(entry) || entry.complete !== true) {
        return null;
      }
      var pair = pageId && sceneFile ? entry.pairs[pageId + "\n" + sceneFile] || 0 : 0;
      return (entry.pageIds[pageId] || 0) + (entry.files[sceneFile] || 0) - pair;
    }

    async function readResponseBody(response) {
      try {
        if (response && typeof response.text === "function") {
          return await response.text();
        }
        if (response && typeof response.json === "function") {
          return JSON.stringify(await response.json());
        }
      } catch (error) {}
      return "";
    }

    async function requestJson(url, signal) {
      var init = {
        method: "GET",
        headers: { Accept: "application/vnd.github+json" },
      };
      if (signal) {
        init.signal = signal;
      }
      var response;
      try {
        response = await fetchImpl(url, init);
      } catch (error) {
        if (isAbortError(error)) {
          throw error;
        }
        throw makeCommentsError(
          "network",
          "Не удалось связаться с GitHub. Проверьте подключение к сети и нажмите «Повторить»."
        );
      }
      if (!response || typeof response.status !== "number") {
        throw makeCommentsError("http", "GitHub вернул некорректный ответ.");
      }
      var ok = typeof response.ok === "boolean"
        ? response.ok
        : response.status >= 200 && response.status < 300;
      if (!ok) {
        var bodyText = await readResponseBody(response);
        var limit = rateLimitInfo(response, bodyText, now());
        if (limit) {
          throw makeRateLimitError(limit.retryAtMs, now(), limit.status);
        }
        throw makeCommentsError(
          "http",
          "GitHub вернул ошибку " + response.status + ". Попробуйте повторить запрос позже.",
          { status: response.status }
        );
      }
      try {
        return { json: await response.json(), response: response, url: url };
      } catch (error) {
        if (isAbortError(error)) {
          throw error;
        }
        throw makeCommentsError("http", "GitHub вернул некорректный ответ.", {
          status: response.status,
        });
      }
    }

    async function fetchSearchPage(url, signal) {
      var page = await requestJson(url, signal);
      var items = page.json && Array.isArray(page.json.items) ? page.json.items : [];
      return { items: items, response: page.response, url: url };
    }

    async function fetchIssueComments(number, signal) {
      var comments = [];
      var truncated = false;
      var pageCount = 0;
      var url = (
        API_ORIGIN + "/repos/" + encodeURIComponent(owner) + "/" + encodeURIComponent(repo) +
        "/issues/" + encodeURIComponent(String(number)) + "/comments?per_page=" + perPage + "&page=1"
      );
      while (url && pageCount < commentsPageLimit) {
        var page = await requestJson(url, signal);
        if (Array.isArray(page.json)) {
          comments = comments.concat(page.json);
        }
        pageCount += 1;
        url = linkNext(page.response, url);
        if (url && pageCount >= commentsPageLimit) {
          truncated = true;
        }
      }
      return { comments: comments, truncated: truncated };
    }

    function candidateMatches(issue, context) {
      if (!issue || typeof issue !== "object" || issue.pull_request) {
        return false;
      }
      if (!hasCommentLabel(issue, commentsLabel)) {
        return false;
      }
      if (typeof issue.body !== "string") {
        return false;
      }
      return issueMatchesScene(issue, {
        commentsLabel: commentsLabel,
        sceneFile: context.sceneFile,
        pageId: context.pageId,
      });
    }

    async function loadSceneComments(context, requestOptions) {
      var optionsForRequest = requestOptions || {};
      var signal = optionsForRequest.signal;
      var query = buildSearchQuery({
        owner: owner,
        repo: repo,
        commentsLabel: commentsLabel,
        sceneFile: context.sceneFile,
      });
      var searchUrl = (
        API_ORIGIN + "/search/issues?q=" + encodeURIComponent(query) +
        "&per_page=" + perPage + "&page=1&sort=created&order=asc"
      );
      var searchItems = [];
      var searchPageCount = 0;
      var searchTruncated = false;
      while (searchUrl && searchPageCount < searchPageLimit) {
        var page = await fetchSearchPage(searchUrl, signal);
        searchItems = searchItems.concat(page.items);
        searchPageCount += 1;
        searchUrl = linkNext(page.response, searchUrl);
        if (searchUrl && searchPageCount >= searchPageLimit) {
          searchTruncated = true;
        }
      }

      var seen = {};
      var candidates = [];
      searchItems.forEach(function (item) {
        if (!candidateMatches(item, context)) {
          return;
        }
        var number = Number(item.number);
        if (!number || seen[number]) {
          return;
        }
        seen[number] = true;
        candidates.push(item);
      });
      candidates.sort(function (left, right) {
        var leftTime = Date.parse(left.created_at) || 0;
        var rightTime = Date.parse(right.created_at) || 0;
        if (leftTime !== rightTime) {
          return leftTime - rightTime;
        }
        return (Number(left.number) || 0) - (Number(right.number) || 0);
      });
      var issuesTruncated = candidates.length > maxIssues;
      if (issuesTruncated) {
        candidates = candidates.slice(0, maxIssues);
      }

      var issues = [];
      var commentsTruncated = false;
      for (var index = 0; index < candidates.length; index += 1) {
        var number = Number(candidates[index].number);
        var detailPage = await requestJson(
          API_ORIGIN + "/repos/" + encodeURIComponent(owner) + "/" + encodeURIComponent(repo) +
            "/issues/" + encodeURIComponent(String(number)),
          signal
        );
        var detail = detailPage.json;
        if (!detail || typeof detail !== "object") {
          throw makeCommentsError("http", "GitHub вернул некорректные данные Issue.");
        }
        // Повторная клиентская проверка: Issue может измениться между поиском
        // и запросом деталей, а чужие Issue запрашивать не нужно.
        if (!candidateMatches(detail, context)) {
          continue;
        }
        var comments = [];
        var commentsAreTruncated = false;
        var declaredComments = detail.comments;
        if (declaredComments == null || Number(declaredComments) > 0) {
          var commentsPage = await fetchIssueComments(number, signal);
          comments = commentsPage.comments;
          commentsAreTruncated = commentsPage.truncated;
        }
        var normalized = normalizeIssue(detail, comments, commentsLabel);
        normalized.commentsTruncated = commentsAreTruncated;
        if (commentsAreTruncated) {
          commentsTruncated = true;
        }
        issues.push(normalized);
      }

      return {
        repository: owner + "/" + repo,
        label: commentsLabel,
        pageId: context.pageId,
        sceneFile: context.sceneFile,
        fetchedAt: new Date(now()).toISOString(),
        issues: issues,
        truncated: {
          search: searchTruncated,
          issues: issuesTruncated,
          comments: commentsTruncated,
        },
      };
    }

    async function getSceneComments(context, requestOptions) {
      var optionsForRequest = requestOptions || {};
      if (!context || !context.pageId || !context.sceneFile) {
        throw new Error("comments: не передан контекст фрагмента");
      }
      if (!optionsForRequest.fresh) {
        var cached = readCache(context);
        if (cached) {
          return cacheHit(cached);
        }
      }
      var result = await loadSceneComments(context, optionsForRequest);
      writeCache(context, result);
      return result;
    }

    function peekCache(context) {
      var cached = readCache(context);
      return cached ? cacheHit(cached) : null;
    }

    function clearCache() {
      memory = {};
      indexMemory = null;
      indexPending = null;
      indexSequence += 1;
      if (!storage) {
        return;
      }
      try {
        storage.removeItem(indexCacheKey());
      } catch (error) {}
      Object.keys(storedKeys).forEach(function (key) {
        try {
          storage.removeItem(key);
        } catch (error) {}
      });
      storedKeys = {};
    }

    return {
      getSceneComments: getSceneComments,
      loadSceneComments: loadSceneComments,
      peekCache: peekCache,
      loadCommentIndex: loadCommentIndex,
      readCommentIndex: readCommentIndex,
      indexedCount: indexedCount,
      clearCache: clearCache,
      cacheKey: cacheKey,
      options: {
        owner: owner,
        repo: repo,
        commentsLabel: commentsLabel,
        cacheTtlMs: cacheTtlMs,
        searchPageLimit: searchPageLimit,
        commentsPageLimit: commentsPageLimit,
        indexPageLimit: indexPageLimit,
        maxIssues: maxIssues,
        perPage: perPage,
      },
    };
  }

  /* ------------------------------------------------------------------ */
  /* HTML-представление                                                   */
  /* ------------------------------------------------------------------ */

  function safeLabelObjects(issue) {
    if (Array.isArray(issue.labels) && issue.labels.length) {
      return issue.labels.map(normalizeLabel);
    }
    return (Array.isArray(issue.tags) ? issue.tags : []).map(function (tag) {
      return normalizeLabel(tag);
    });
  }

  function visibleIssueTags(issue, commentsLabel) {
    return safeLabelObjects(issue).filter(function (label) {
      return label.name && label.name !== commentsLabel;
    });
  }

  function tagHtml(label) {
    var dot = /^[0-9a-fA-F]{6}$/.test(label.color)
      ? '<span class="comment-tag-dot" style="background-color:#' + label.color + '" aria-hidden="true"></span>'
      : "";
    var title = label.description ? ' title="' + escapeHtml(label.description) + '"' : "";
    return '<span class="comment-tag"' + title + ">" + dot + escapeHtml(label.name) + "</span>";
  }

  function avatarHtml(avatarUrl) {
    var safe = safeHttpUrl(avatarUrl);
    if (safe) {
      return (
        '<img class="comment-avatar" src="' + escapeHtml(safe) + '" alt="" width="40" height="40" ' +
        'loading="lazy" decoding="async" referrerpolicy="no-referrer">'
      );
    }
    return '<span class="comment-avatar comment-avatar-empty" aria-hidden="true"></span>';
  }

  function authorHtml(author, authorUrl) {
    var login = String(author || "");
    if (!login) {
      return '<span class="comment-author">неизвестный автор</span>';
    }
    var safe = safeHttpUrl(authorUrl);
    var label = "@" + escapeHtml(login);
    if (safe) {
      return (
        '<a class="comment-author" href="' + escapeHtml(safe) +
        '" target="_blank" rel="noopener noreferrer">' + label + "</a>"
      );
    }
    return '<span class="comment-author">' + label + "</span>";
  }

  function timeHtml(iso) {
    var text = formatDateTime(iso);
    if (!text) {
      return "";
    }
    return '<time datetime="' + escapeHtml(String(iso)) + '">' + escapeHtml(text) + "</time>";
  }

  function isEdited(createdAt, updatedAt) {
    var created = Date.parse(createdAt);
    var updated = Date.parse(updatedAt);
    return isFinite(created) && isFinite(updated) && updated - created > EDIT_THRESHOLD_MS;
  }

  function reactionsHtml(reactions) {
    var normalized = normalizeReactions(reactions);
    var parts = REACTION_TYPES.filter(function (type) {
      return normalized[type] > 0;
    }).map(function (type) {
      return (
        '<span class="comment-reaction" title="' + escapeHtml(type) + '">' +
        '<span aria-hidden="true">' + REACTION_EMOJI[type] + "</span> " +
        '<span class="visually-hidden">' + escapeHtml(REACTION_LABELS[type]) + ": </span>" +
        normalized[type] + "</span>"
      );
    });
    if (!parts.length) {
      return "";
    }
    return (
      '<div class="comment-reactions" aria-label="Реакции, всего: ' + normalized.total_count + '">' +
      parts.join("") + "</div>"
    );
  }

  function answerHtml(answer) {
    var byline = authorHtml(answer.author, answer.authorUrl) + " " + timeHtml(answer.createdAt);
    if (isEdited(answer.createdAt, answer.updatedAt)) {
      byline += ' <span class="comment-edited">изменён</span>';
    }
    var html = '<li class="comment-answer"' +
      (answer.id != null ? ' data-comment-id="' + escapeHtml(String(answer.id)) + '"' : "") + ">";
    html += '<header class="comment-head">' + avatarHtml(answer.avatarUrl) +
      '<div class="comment-meta"><div class="comment-byline">' + byline + "</div></div></header>";
    html += '<div class="comment-md">' + (String(answer.text || "").trim()
      ? renderMarkdown(answer.text)
      : '<p class="muted">Без текста.</p>') + "</div>";
    html += reactionsHtml(answer.reactions);
    var answerUrl = safeHttpUrl(answer.url);
    if (answerUrl) {
      html += '<div class="comment-links"><a class="comment-answer-link" href="' + escapeHtml(answerUrl) +
        '" target="_blank" rel="noopener noreferrer">Комментарий в GitHub ↗</a></div>';
    }
    html += "</li>";
    return html;
  }

  function issueHtml(issue, commentsLabel) {
    var tags = visibleIssueTags(issue, commentsLabel);
    var tagsHtml = tags.length
      ? '<div class="comment-tags">' + tags.map(tagHtml).join("") + "</div>"
      : "";
    var byline = authorHtml(issue.author, issue.authorUrl) + " " + timeHtml(issue.createdAt);
    if (isEdited(issue.createdAt, issue.updatedAt)) {
      byline += ' <span class="comment-edited">изменён</span>';
    }
    if (issue.state === "closed") {
      byline += ' <span class="comment-state comment-state-closed">закрыт</span>';
    }
    var issueUrl = safeHttpUrl(issue.url);
    var title = String(issue.title || "");
    var html = '<li class="comment-issue" data-issue-number="' + escapeHtml(String(issue.number || "")) + '">';
    html += '<header class="comment-head">' + avatarHtml(issue.avatarUrl) +
      '<div class="comment-meta"><div class="comment-byline">' + byline + "</div>" + tagsHtml +
      "</div></header>";
    if (title) {
      html += '<h3 class="comment-title">' + (issueUrl
        ? '<a href="' + escapeHtml(issueUrl) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(title) + "</a>"
        : escapeHtml(title)) + "</h3>";
    }
    html += '<div class="comment-md">' + (String(issue.text || "").trim()
      ? renderMarkdown(issue.text)
      : '<p class="muted">Без текста.</p>') + "</div>";
    html += reactionsHtml(issue.reactions);
    if (issueUrl) {
      html += '<div class="comment-links"><a class="comment-issue-link" href="' + escapeHtml(issueUrl) +
        '" target="_blank" rel="noopener noreferrer">Открыть Issue ↗</a></div>';
    }
    html += '<div class="comment-answers">';
    var answers = Array.isArray(issue.comments) ? issue.comments : [];
    html += '<h4 class="comment-answers-title">Ответы (' + answers.length + ")</h4>";
    if (issue.commentsTruncated) {
      html += '<p class="comments-warning">У этой Issue показаны не все ответы: достигнут лимит страниц комментариев.</p>';
    }
    if (answers.length) {
      html += '<ol class="comment-answer-list">' + answers.map(answerHtml).join("") + "</ol>";
    } else {
      html += '<p class="comment-answers-empty muted">Ответов пока нет.</p>';
    }
    html += "</div></li>";
    return html;
  }

  function truncationWarning(truncated) {
    var data = truncated || {};
    var messages = [];
    if (data.search) {
      messages.push("показаны не все найденные Issues — достигнут лимит страниц поиска");
    }
    if (data.issues) {
      messages.push("часть найденных Issues не показана — достигнут лимит обрабатываемых Issues");
    }
    if (data.comments) {
      messages.push("не у всех Issues загружены все ответы — достигнут лимит страниц комментариев");
    }
    if (!messages.length) {
      return "";
    }
    return (
      '<p class="comments-warning" role="status">Неполные данные: ' +
      escapeHtml(messages.join("; ")) +
      ". Увеличьте лимиты в <code>site/config.js</code> или откройте GitHub Issues.</p>"
    );
  }

  function ctaHtml(isScene, context, newIssueUrl, allUrl) {
    if (!isScene) {
      return "";
    }
    var html = '<div class="comments-cta">';
    if (allUrl) {
      html += '<a class="comments-all-link" href="' + escapeHtml(allUrl) +
        '" target="_blank" rel="noopener noreferrer">Все комментарии в Issues ↗</a>';
    }
    if (newIssueUrl) {
      html += '<a class="button comments-new-issue" href="' + escapeHtml(newIssueUrl) +
        '" target="_blank" rel="noopener noreferrer">Оставить комментарий в GitHub Issues</a>';
    }
    html += '<p class="comments-cta-hint">Сайт только читает GitHub. Написать комментарий, ответить ' +
      "или поставить реакцию можно на GitHub.</p></div>";
    return html;
  }

  function skeletonHtml() {
    var cards = "";
    for (var index = 0; index < 2; index += 1) {
      cards +=
        '<div class="comments-skeleton-card">' +
        '<span class="comments-skeleton-avatar"></span>' +
        '<div class="comments-skeleton-lines">' +
        '<span class="comments-skeleton-line comments-skeleton-line-short"></span>' +
        '<span class="comments-skeleton-line"></span>' +
        '<span class="comments-skeleton-line comments-skeleton-line-medium"></span>' +
        "</div></div>";
    }
    return '<div class="comments-skeleton" aria-hidden="true">' + cards + "</div>";
  }

  // viewHtml(state, options) — чистая функция: state = {status, data, error},
  // options = {context, isScene, newIssueUrl, allIssuesUrl}. Кнопка перехода
  // в Issues бывает только на странице фрагмента (isScene).
  function viewHtml(state, options) {
    var current = state || {};
    var settings = options || {};
    var context = settings.context || null;
    var isScene = settings.isScene !== undefined
      ? !!settings.isScene
      : !!(context && context.isScene);
    var commentsLabel = settings.commentsLabel ||
      (context && context.commentsLabel) || COMMENT_LABEL_DEFAULT;
    var newIssueUrl = settings.newIssueUrl;
    if (newIssueUrl == null && context && isScene) {
      newIssueUrl = buildNewIssueUrl(context);
    }
    var allUrl = settings.allIssuesUrl;
    if (allUrl == null && context && isScene) {
      allUrl = allIssuesUrl(context);
    }
    newIssueUrl = safeHttpUrl(newIssueUrl || "");
    allUrl = safeHttpUrl(allUrl || "");

    var pageId = context && context.pageId ? String(context.pageId) : "";
    var html = '<section class="comments" id="comments" aria-labelledby="comments-title"' +
      (pageId ? ' data-page-id="' + escapeHtml(pageId) + '"' : "") + ">";
    if (current.status === "loading") {
      html += '<div class="comments-head"><h2 id="comments-title">Комментарии</h2></div>';
      html += skeletonHtml();
      html += '<p class="comments-loading" role="status">Загружаем комментарии…</p>';
      html += ctaHtml(isScene, context, newIssueUrl, allUrl);
      return html + "</section>";
    }

    if (current.status === "error") {
      var error = current.error || {};
      var message = error.message || "Не удалось загрузить комментарии.";
      html += '<div class="comments-head"><h2 id="comments-title">Комментарии</h2>' +
        '<button type="button" class="button button-ghost comments-refresh" data-comments-action="refresh">Обновить</button></div>';
      html += '<div class="comments-error" role="alert">' +
        '<p class="comments-error-title">Не удалось загрузить комментарии</p>' +
        '<p class="comments-error-message">' + escapeHtml(message) + "</p>" +
        '<button type="button" class="button comments-retry" data-comments-action="retry">Повторить</button>' +
        "</div>";
      html += ctaHtml(isScene, context, newIssueUrl, allUrl);
      return html + "</section>";
    }

    if (current.status !== "ready" && current.status !== "empty") {
      html += '<div class="comments-head"><h2 id="comments-title">Комментарии</h2></div>';
      html += '<p class="comments-empty">Комментариев пока нет.</p>';
      html += ctaHtml(isScene, context, newIssueUrl, allUrl);
      return html + "</section>";
    }

    var data = current.data || {};
    var issues = Array.isArray(data.issues) ? data.issues : [];
    var answerCount = 0;
    issues.forEach(function (issue) {
      answerCount += Array.isArray(issue.comments) ? issue.comments.length : 0;
    });
    var countText = "Issues: " + issues.length + " · ответов: " + answerCount;
    html += '<div class="comments-head"><h2 id="comments-title">Комментарии ' +
      '<span class="comments-count">' + escapeHtml(countText) + "</span></h2>" +
      '<button type="button" class="button button-ghost comments-refresh" data-comments-action="refresh">Обновить</button></div>';
    var fetchedText = formatDateTime(data.fetchedAt);
    if (fetchedText) {
      html += '<p class="comments-meta">Обновлено: <time datetime="' + escapeHtml(String(data.fetchedAt)) +
        '">' + escapeHtml(fetchedText) + "</time>" + (data.cached ? " · данные из кеша" : "") + "</p>";
    } else if (data.cached) {
      html += '<p class="comments-meta">Данные из кеша.</p>';
    }
    html += truncationWarning(data.truncated);
    if (issues.length) {
      html += '<ol class="comment-issues">' + issues.map(function (issue) {
        return issueHtml(issue, commentsLabel);
      }).join("") + "</ol>";
    } else {
      html += '<div class="comments-empty"><p>Комментариев пока нет. Оставьте первый комментарий ' +
        "в GitHub Issues — он появится здесь после обновления.</p></div>";
    }
    html += ctaHtml(isScene, context, newIssueUrl, allUrl);
    return html + "</section>";
  }

  /* ------------------------------------------------------------------ */
  /* Монтирование в DOM                                                   */
  /* ------------------------------------------------------------------ */

  var sharedClients = {};

  function sharedClientForConfig(config, extra) {
    var options = clientOptionsFromConfig(config, extra);
    if (extra && (extra.fetchImpl || extra.storage || extra.now)) {
      return createCommentsClient(options);
    }
    var key = [
      options.storagePrefix, options.owner, options.repo, options.commentsLabel, options.cacheTtlMs,
      options.searchPageLimit, options.commentsPageLimit, options.indexPageLimit,
      options.maxIssues, options.perPage,
    ].join("|");
    if (!sharedClients[key]) {
      sharedClients[key] = createCommentsClient(options);
    }
    return sharedClients[key];
  }

  // Комментарии есть только у реальных фрагментов: у локального черновика
  // предмета, конспекта или фрагмента их нет.
  function commentable(subject, conspect, scene) {
    return !!scene && !scene.local && !(conspect && conspect.local) && !(subject && subject.local);
  }

  // Счётчики комментариев по общему индексу репозитория. Возвращает объект:
  //   read()                          — запись индекса из кеша (без сети);
  //   load(options)                   — Promise<запись>, сеть по правилам TTL;
  //   count(subject, conspect, scene) — число или null (индекса нет/он неполный);
  //   total(subject, conspects)       — сумма по реальным фрагментам;
  //   totalAll(subjects)              — сумма по всем реальным фрагментам.
  // Полный индекс знает и нули, поэтому агрегат считается по всем реальным
  // фрагментам. Локальные черновики комментариев не имеют и в сумму не входят.
  function createCommentIndexReader(config, extra) {
    var client = null;
    try {
      client = sharedClientForConfig(config || {}, extra || null);
    } catch (error) {
      client = null;
    }

    function count(subject, conspect, scene) {
      if (!client || !commentable(subject, conspect, scene)) {
        return null;
      }
      return client.indexedCount(
        scenePageId(subject.id, conspect.id, scene.id),
        scene.file || ""
      );
    }

    function collect(scopes) {
      var values = [];
      (scopes || []).forEach(function (scope) {
        var subject = scope && scope.subject;
        var conspects = scope && Array.isArray(scope.conspects) ? scope.conspects : [];
        conspects.forEach(function (conspect) {
          var scenes = conspect && Array.isArray(conspect.scenes) ? conspect.scenes : [];
          scenes.forEach(function (scene) {
            if (!commentable(subject, conspect, scene)) {
              return;
            }
            values.push(count(subject, conspect, scene));
          });
        });
      });
      return sumCounts(values);
    }

    return {
      read: function () {
        return client ? client.readCommentIndex() : null;
      },
      load: function (options) {
        return client ? client.loadCommentIndex(options) : Promise.resolve(null);
      },
      count: count,
      total: function (subject, conspects) {
        return collect([{ subject: subject, conspects: conspects }]);
      },
      totalAll: function (subjects) {
        return collect((subjects || []).map(function (subject) {
          return { subject: subject, conspects: subject && subject.conspectuses };
        }));
      },
    };
  }

  /* ------------------------------------------------------------------ */
  /* Копирование кода комментария                                         */
  /* ------------------------------------------------------------------ */

  // Запасной путь для браузеров без navigator.clipboard (небезопасный
  // контекст, старые движки). Возвращает true, если копирование удалось.
  function legacyCopyText(text) {
    if (typeof document === "undefined" || !document || typeof document.createElement !== "function") {
      return false;
    }
    var area = document.createElement("textarea");
    if (!area || !area.style) {
      return false;
    }
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    if (!document.body || typeof document.body.appendChild !== "function") {
      return false;
    }
    document.body.appendChild(area);
    var copied = false;
    try {
      if (typeof area.select === "function") {
        area.select();
      }
      copied = typeof document.execCommand === "function" && !!document.execCommand("copy");
    } catch (error) {
      copied = false;
    }
    document.body.removeChild(area);
    return copied;
  }

  function promptCopyText(text) {
    if (!root || typeof root.prompt !== "function") {
      return false;
    }
    root.prompt(COPY_PROMPT_HINT, text);
    return true;
  }

  // Копирование кода без поломки виджета: navigator.clipboard (или явно
  // переданный clipboard), затем скрытая textarea + execCommand, затем
  // prompt. onFail срабатывает и после prompt: успех в этом случае неизвестен.
  // options.legacyCopy/options.promptCopy нужны тестам, чтобы не трогать
  // реальные document.body и window.prompt.
  function copyTextToClipboard(text, options, onDone, onFail) {
    var settings = options || {};
    var value = String(text == null ? "" : text);
    var done = typeof onDone === "function" ? onDone : function () {};
    var fail = typeof onFail === "function" ? onFail : function () {};

    function finish() {
      try {
        done();
      } catch (error) {}
    }

    function fallback() {
      var legacy = typeof settings.legacyCopy === "function" ? settings.legacyCopy : legacyCopyText;
      var prompt = typeof settings.promptCopy === "function" ? settings.promptCopy : promptCopyText;
      var copied = false;
      try {
        copied = !!legacy(value);
      } catch (error) {
        copied = false;
      }
      if (copied) {
        finish();
        return;
      }
      try {
        prompt(value);
      } catch (error) {}
      try {
        fail();
      } catch (error) {}
    }

    var clipboard = settings.clipboard;
    if (clipboard === undefined) {
      clipboard = typeof navigator !== "undefined" ? navigator.clipboard : null;
    }
    if (clipboard && typeof clipboard.writeText === "function") {
      try {
        Promise.resolve(clipboard.writeText(value)).then(finish, fallback);
        return;
      } catch (error) {
        // Синхронное исключение writeText — переходим к запасным путям.
      }
    }
    fallback();
  }

  function mount(container, options) {
    var settings = options || {};
    var context = settings.context || null;
    var noop = { destroy: function () {}, refresh: function () {}, getState: function () { return null; } };
    if (!container || typeof container.addEventListener !== "function" || !context || !context.isScene || context.local) {
      return noop;
    }
    var client = settings.client || sharedClientForConfig(settings.config || {}, settings.clientOptions || null);
    var state = { status: "loading" };
    var destroyed = false;
    var sequence = 0;
    var controller = null;
    var copyTimers = [];
    var copyFeedbackMs =
      typeof settings.copyFeedbackMs === "number" && isFinite(settings.copyFeedbackMs) && settings.copyFeedbackMs >= 0
        ? settings.copyFeedbackMs
        : COPY_FEEDBACK_MS;
    // copyText — точка внедрения для тестов; по умолчанию работает
    // navigator.clipboard с запасными путями. settings.clipboard позволяет
    // подменить только clipboard API, не трогая fallback.
    var copyText = typeof settings.copyText === "function"
      ? settings.copyText
      : function (textValue, done, fail) {
          copyTextToClipboard(textValue, { clipboard: settings.clipboard }, done, fail);
        };

    function clearCopyTimers() {
      for (var index = 0; index < copyTimers.length; index += 1) {
        root.clearTimeout(copyTimers[index].timer);
      }
      copyTimers = [];
    }

    function render() {
      if (destroyed) {
        return;
      }
      clearCopyTimers();
      container.innerHTML = viewHtml(state, {
        context: context,
        isScene: true,
      });
    }

    function hasClass(node, name) {
      if (!node) {
        return false;
      }
      if (node.classList && typeof node.classList.contains === "function") {
        return node.classList.contains(name);
      }
      var value = node.className;
      return typeof value === "string" && (" " + value + " ").indexOf(" " + name + " ") !== -1;
    }

    function closestClass(node, name) {
      var current = node;
      while (current && current !== container) {
        if (hasClass(current, name)) {
          return current;
        }
        current = current.parentNode;
      }
      return null;
    }

    function queryWithin(from, selector) {
      if (!from || typeof from.querySelector !== "function") {
        return null;
      }
      try {
        return from.querySelector(selector);
      } catch (error) {
        return null;
      }
    }

    function findCodeNode(block) {
      return queryWithin(block, "code");
    }

    function findStatusNode(block) {
      return queryWithin(block, "[data-comments-code-status]");
    }

    function setCopyState(button, status, copied) {
      if (button.classList && typeof button.classList.toggle === "function") {
        button.classList.toggle("is-copied", copied);
      }
      var label = copied ? COPIED_CODE_LABEL : COPY_CODE_LABEL;
      if (typeof button.setAttribute === "function") {
        button.setAttribute("aria-label", label);
        button.setAttribute("title", label);
      }
      if (status) {
        status.textContent = copied ? label : "";
      }
    }

    function scheduleCopyReset(button, status) {
      for (var index = copyTimers.length - 1; index >= 0; index -= 1) {
        if (copyTimers[index].button === button) {
          root.clearTimeout(copyTimers[index].timer);
          copyTimers.splice(index, 1);
        }
      }
      var entry = { button: button };
      entry.timer = root.setTimeout(function () {
        var position = copyTimers.indexOf(entry);
        if (position !== -1) {
          copyTimers.splice(position, 1);
        }
        if (!destroyed) {
          setCopyState(button, status, false);
        }
      }, copyFeedbackMs);
      copyTimers.push(entry);
    }

    // Текст берётся из DOM (code.textContent), а не из HTML-атрибута:
    // сущности уже раскодированы, сама кнопка в текст не попадает.
    function copyCode(button) {
      var block = closestClass(button, "comment-code-block");
      var code = findCodeNode(block);
      if (!block || !code) {
        return;
      }
      var status = findStatusNode(block);
      var value = code.textContent == null ? "" : String(code.textContent);
      copyText(value, function () {
        if (destroyed) {
          return;
        }
        setCopyState(button, status, true);
        scheduleCopyReset(button, status);
      }, function () {
        // Копирование не удалось: виджет продолжает работать, состояние
        // успеха не показываем (пользователю уже показан prompt).
      });
    }

    // Результат загрузки или обновления — наружу, чтобы страница могла
    // обновить свой счётчик комментариев. Третий аргумент — было ли это
    // ручное «Обновить» (fresh). Ошибка приходит как null: прошлое значение
    // трогать нельзя, ложный 0 хуже устаревшего числа.
    function notify(result, error, fresh) {
      if (typeof settings.onUpdate !== "function") {
        return;
      }
      try {
        settings.onUpdate(result || null, error || null, !!fresh);
      } catch (callbackError) {}
    }

    function load(fresh) {
      sequence += 1;
      var currentSequence = sequence;
      if (controller && typeof controller.abort === "function") {
        try {
          controller.abort();
        } catch (error) {}
      }
      controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      state = { status: "loading" };
      render();
      client.getSceneComments(context, {
        fresh: !!fresh,
        signal: controller ? controller.signal : undefined,
      }).then(function (result) {
        if (destroyed || currentSequence !== sequence) {
          return;
        }
        state = { status: "ready", data: result };
        render();
        notify(result, null, fresh);
      }, function (error) {
        if (destroyed || currentSequence !== sequence) {
          return;
        }
        if (isAbortError(error)) {
          return;
        }
        state = { status: "error", error: error };
        render();
        notify(null, error, fresh);
      });
    }

    function onClick(event) {
      var target = event.target;
      while (target && target !== container && !(target.getAttribute && target.getAttribute("data-comments-action"))) {
        target = target.parentNode;
      }
      if (!target || target === container) {
        return;
      }
      var action = target.getAttribute("data-comments-action");
      if (action === "refresh") {
        if (typeof event.preventDefault === "function") {
          event.preventDefault();
        }
        load(true);
      } else if (action === "retry") {
        if (typeof event.preventDefault === "function") {
          event.preventDefault();
        }
        load(false);
      } else if (action === "copy-code") {
        if (typeof event.preventDefault === "function") {
          event.preventDefault();
        }
        copyCode(target);
      }
    }

    container.addEventListener("click", onClick);
    load(false);

    return {
      destroy: function () {
        destroyed = true;
        sequence += 1;
        if (controller && typeof controller.abort === "function") {
          try {
            controller.abort();
          } catch (error) {}
        }
        controller = null;
        clearCopyTimers();
        container.removeEventListener("click", onClick);
        container.innerHTML = "";
      },
      refresh: function () {
        if (!destroyed) {
          load(true);
        }
      },
      getState: function () {
        return state;
      },
    };
  }

  return {
    version: "1.0.0",
    COMMENT_LABEL_DEFAULT: COMMENT_LABEL_DEFAULT,
    DEFAULT_CACHE_TTL_MS: DEFAULT_CACHE_TTL_MS,
    COMMENT_PLACEHOLDER: COMMENT_PLACEHOLDER,
    REACTION_TYPES: REACTION_TYPES,
    escapeHtml: escapeHtml,
    sanitizeUrl: sanitizeUrl,
    safeHttpUrl: safeHttpUrl,
    renderMarkdown: renderMarkdown,
    renderInline: renderInline,
    copyTextToClipboard: copyTextToClipboard,
    scenePageId: scenePageId,
    pageIdForScene: pageIdForScene,
    parseIssueBody: parseIssueBody,
    labelNames: labelNames,
    hasCommentLabel: hasCommentLabel,
    issueTags: issueTags,
    issueMatchesScene: issueMatchesScene,
    issueCount: issueCount,
    sumCounts: sumCounts,
    normalizeReactions: normalizeReactions,
    normalizeIssue: normalizeIssue,
    normalizeComment: normalizeComment,
    formatDateTime: formatDateTime,
    isEdited: isEdited,
    buildSearchQuery: buildSearchQuery,
    buildNewIssueUrl: buildNewIssueUrl,
    allIssuesUrl: allIssuesUrl,
    createSceneContext: createSceneContext,
    createCommentsClient: createCommentsClient,
    createCommentIndexReader: createCommentIndexReader,
    viewHtml: viewHtml,
    mount: mount,
  };
});
