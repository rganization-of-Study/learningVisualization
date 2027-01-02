/*
 * HTML-представление комментариев: состояния загрузки/ошибки/готовности,
 * карточки Issue и ответов, теги, реакции, предупреждения об обрезке.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(
      require("./constants.js"),
      require("./text.js"),
      require("./markdown.js"),
      require("./markdown-blocks.js"),
      require("./issues.js"),
      require("./urls.js")
    );
  } else {
    var parts = root.LEARNING_COMMENTS_PARTS || (root.LEARNING_COMMENTS_PARTS = {});
    parts.html = factory(parts.constants, parts.text, parts.markdown, parts.markdownBlocks, parts.issues, parts.urls);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (constants, text, markdown, markdownBlocks, issues, urls) {
  "use strict";

  var COMMENT_LABEL_DEFAULT = constants.COMMENT_LABEL_DEFAULT;
  var REACTION_TYPES = constants.REACTION_TYPES;
  var REACTION_EMOJI = constants.REACTION_EMOJI;
  var REACTION_LABELS = constants.REACTION_LABELS;
  var escapeHtml = markdown.escapeHtml;
  var safeHttpUrl = markdown.safeHttpUrl;
  var renderMarkdown = markdownBlocks.renderMarkdown;
  var formatDateTime = text.formatDateTime;
  var isEdited = text.isEdited;
  var normalizeLabel = issues.normalizeLabel;
  var normalizeReactions = issues.normalizeReactions;
  var issueNotificationId = issues.issueNotificationId;
  var commentNotificationId = issues.commentNotificationId;
  var notificationAnchorId = issues.notificationAnchorId;
  var buildNewIssueUrl = urls.buildNewIssueUrl;
  var allIssuesUrl = urls.allIssuesUrl;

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
    var answerNotificationId = answer.id != null ? commentNotificationId(answer.id) : "";
    var html = '<li class="comment-answer"' +
      (answerNotificationId
        ? ' id="' + escapeHtml(notificationAnchorId(answerNotificationId)) +
          '" data-comment-id="' + escapeHtml(String(answer.id)) +
          '" data-notification-id="' + escapeHtml(answerNotificationId) + '"'
        : "") + ">";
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
    var issueNotification = issueNotificationId(issue.number || "");
    var html = '<li class="comment-issue" data-issue-number="' +
      escapeHtml(String(issue.number || "")) + '">';
    // Якорь уведомления — только сам верхний комментарий: ответы лежат
    // отдельно и не должны отмечать Issue прочитанным при своём показе.
    html += '<div class="comment-issue-body" id="' +
      escapeHtml(notificationAnchorId(issueNotification)) +
      '" data-notification-id="' + escapeHtml(issueNotification) + '">';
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
    html += '</div><div class="comment-answers">';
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

  return { viewHtml: viewHtml };
});
