/*
 * Разбор Issue и данных GitHub: page_id, шапка тела, метки, реакции,
 * нормализация верхних комментариев и ответов.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(require("./constants.js"), require("./text.js"));
  } else {
    var parts = root.LEARNING_COMMENTS_PARTS || (root.LEARNING_COMMENTS_PARTS = {});
    parts.issues = factory(parts.constants, parts.text);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (constants, text) {
  "use strict";

  var COMMENT_LABEL_DEFAULT = constants.COMMENT_LABEL_DEFAULT;
  var COMMENT_PLACEHOLDER = constants.COMMENT_PLACEHOLDER;
  var PAGE_ID_MARKER_RE = constants.PAGE_ID_MARKER_RE;
  var HEADER_RE = constants.HEADER_RE;
  var HTML_COMMENT_RE = constants.HTML_COMMENT_RE;
  var REACTION_TYPES = constants.REACTION_TYPES;
  var normalizeNewlines = text.normalizeNewlines;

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

  // Стабильные id уведомлений: "issue:<number>" — верхний комментарий
  // (Issue), "comment:<id>" — ответ. DOM-якорь: "comment-issue-<number>" /
  // "comment-<id>".
  function issueNotificationId(number) {
    return "issue:" + number;
  }

  function commentNotificationId(id) {
    return "comment:" + id;
  }

  function notificationAnchorId(notificationId) {
    var value = String(notificationId);
    if (value.indexOf("comment:") === 0) {
      return "comment-" + value.slice("comment:".length);
    }
    return "comment-" + value.replace(":", "-");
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

  return {
    scenePageId: scenePageId,
    pageIdForScene: pageIdForScene,
    issueNotificationId: issueNotificationId,
    commentNotificationId: commentNotificationId,
    notificationAnchorId: notificationAnchorId,
    parseIssueBody: parseIssueBody,
    labelNames: labelNames,
    hasCommentLabel: hasCommentLabel,
    issueTags: issueTags,
    issueMatchesScene: issueMatchesScene,
    issueCount: issueCount,
    sumCounts: sumCounts,
    normalizeReactions: normalizeReactions,
    normalizeLabel: normalizeLabel,
    normalizeComment: normalizeComment,
    normalizeIssue: normalizeIssue,
  };
});
