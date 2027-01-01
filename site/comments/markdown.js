/*
 * Безопасное подмножество Markdown: экранирование, ссылки и inline.
 * Блоки и fenced-код живут в markdown-blocks.js.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory();
  } else {
    var parts = root.LEARNING_COMMENTS_PARTS || (root.LEARNING_COMMENTS_PARTS = {});
    parts.markdown = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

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

  return {
    escapeHtml: escapeHtml,
    sanitizeUrl: sanitizeUrl,
    safeHttpUrl: safeHttpUrl,
    linkTargetAttributes: linkTargetAttributes,
    renderInline: renderInline,
  };
});
