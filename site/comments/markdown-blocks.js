/*
 * Блочный Markdown комментариев: абзацы, списки, цитаты, заголовки,
 * fenced-код с кнопкой копирования. Опирается на markdown.js.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(
      require("./markdown.js"),
      require("./text.js"),
      require("./constants.js"),
      require("../vendor/highlight.min.js")
    );
  } else {
    var parts = root.LEARNING_COMMENTS_PARTS || (root.LEARNING_COMMENTS_PARTS = {});
    parts.markdownBlocks = factory(
      parts.markdown,
      parts.text,
      parts.constants,
      root.hljs
    );
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (markdown, text, constants, highlightjs) {
  "use strict";

  var escapeHtml = markdown.escapeHtml;
  var renderInline = markdown.renderInline;
  var normalizeNewlines = text.normalizeNewlines;
  var COPY_CODE_LABEL = constants.COPY_CODE_LABEL;
  var COPIED_CODE_LABEL = constants.COPIED_CODE_LABEL;
  var COPY_ICON_SVG = constants.COPY_ICON_SVG;
  var COPY_DONE_SVG = constants.COPY_DONE_SVG;

  // highlight.js 11.13.0 (полный набор, 194 языка) подключается в index.html
  // до частей comments/; в Node его require-ит UMD-обёртка выше. Для пустой
  // или неизвестной метки highlightAuto перебирает не все языки, а неболь-
  // шое подмножество: полный перебор заметно медленнее и чаще ошибается на
  // коротких блоках. Явная метка работает для любого зарегистрированного
  // highlight.js языка (включая алиасы вроде js, ts, sh, c++, c#).
  var AUTO_LANGUAGES = [
    "python", "javascript", "typescript", "json", "bash", "xml", "css",
    "sql", "java", "cpp", "csharp", "go", "rust", "php",
  ];
  var LANGUAGE_ALIASES = {
    python3: "python",
    py3: "python",
  };

  function fenceLanguage(info) {
    var match = /^[ \t]*([^\s`]+)/.exec(String(info == null ? "" : info));
    return match ? match[1].toLowerCase() : "";
  }

  // Язык из info string никогда не попадает в разметку: он используется
  // только как ключ для getLanguage. Текст экранирует highlight.js; при
  // сбое или отсутствии библиотеки остаётся безопасный escapeHtml.
  function highlightedCode(code, info) {
    if (!highlightjs || typeof highlightjs.highlight !== "function") {
      return escapeHtml(code);
    }
    var language = fenceLanguage(info);
    language = LANGUAGE_ALIASES[language] || language;
    try {
      if (language && highlightjs.getLanguage(language)) {
        return highlightjs.highlight(code, {
          language: language,
          ignoreIllegals: true,
        }).value;
      }
      if (typeof highlightjs.highlightAuto === "function") {
        var auto = highlightjs.highlightAuto(code, AUTO_LANGUAGES);
        if (auto && auto.language && auto.language !== "plaintext" &&
            typeof auto.value === "string") {
          return auto.value;
        }
      }
    } catch (error) {
      /* подсветка не должна ломать рендер комментария */
    }
    return escapeHtml(code);
  }

  // Fenced code block комментария/ответа: обёртка нужна для абсолютной
  // кнопки в правом верхнем углу, <pre><code> остаётся прежним.
  function renderCodeBlock(code, info) {
    return (
      '<div class="comment-code-block">' +
      '<button type="button" class="icon-button copy-button comment-code-copy" ' +
      'data-comments-action="copy-code" aria-label="' + escapeHtml(COPY_CODE_LABEL) +
      '" title="' + escapeHtml(COPY_CODE_LABEL) + '">' +
      COPY_ICON_SVG +
      COPY_DONE_SVG +
      "</button>" +
      '<span class="visually-hidden" role="status" data-comments-code-status></span>' +
      "<pre><code>" + highlightedCode(code, info) + "</code></pre>" +
      "</div>"
    );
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
        output.push(renderCodeBlock(codeLines.join("\n"), fence[2]));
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

  return {
    renderCodeBlock: renderCodeBlock,
    renderMarkdown: renderMarkdown,
  };
});
