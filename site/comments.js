/*
 * Комментарии к фрагментам — публичное чтение GitHub Issues.
 *
 * Один верхний комментарий = одна GitHub Issue с общей меткой `comment`,
 * ответы = комментарии этой Issue. Сайт только читает GitHub REST API
 * (без токена) и показывает ссылки на GitHub. Никаких запросов, меняющих
 * данные, здесь нет.
 *
 * Агрегатор: подключается последним из частей site/comments/ и отдаёт
 * window.LEARNING_COMMENTS. В Node части требуются через require(), поэтому
 * require("site/comments.js") возвращает прежний публичный объект.
 * Части не трогают DOM при загрузке; fetch, storage, часы и root
 * передаются параметрами.
 */
(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(root, {
      constants: require("./comments/constants.js"),
      text: require("./comments/text.js"),
      markdown: require("./comments/markdown.js"),
      markdownBlocks: require("./comments/markdown-blocks.js"),
      issues: require("./comments/issues.js"),
      urls: require("./comments/urls.js"),
      github: require("./comments/github.js"),
      clientCache: require("./comments/client-cache.js"),
      clientIndex: require("./comments/client-index.js"),
      clientScene: require("./comments/client-scene.js"),
      clientNotifications: require("./comments/client-notifications.js"),
      client: require("./comments/client.js"),
      html: require("./comments/html.js"),
      clipboard: require("./comments/clipboard.js"),
      indexReader: require("./comments/index-reader.js"),
      notificationsReader: require("./comments/notifications-reader.js"),
      mount: require("./comments/mount.js"),
    });
  } else {
    root.LEARNING_COMMENTS = factory(root, root.LEARNING_COMMENTS_PARTS || {});
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (root, parts) {
  "use strict";

  var REQUIRED = [
    "constants", "text", "markdown", "markdownBlocks", "issues", "urls", "github",
    "clientCache", "clientIndex", "clientScene", "clientNotifications", "client", "html", "clipboard",
    "indexReader", "notificationsReader", "mount"
  ];
  var missing = [];
  for (var index = 0; index < REQUIRED.length; index += 1) {
    if (!parts[REQUIRED[index]]) {
      missing.push(REQUIRED[index]);
    }
  }
  if (missing.length) {
    throw new Error(
      "comments: не загружены части (" + missing.join(", ") + "). " +
      "Подключите site/comments/*.js до comments.js в порядке из index.html."
    );
  }

  var constants = parts.constants;
  var text = parts.text;
  var markdown = parts.markdown;
  var markdownBlocks = parts.markdownBlocks;
  var issues = parts.issues;
  var urls = parts.urls;
  var client = parts.client;
  var html = parts.html;
  var clipboard = parts.clipboard;
  var indexReader = parts.indexReader;
  var notificationsReader = parts.notificationsReader;
  var mountPart = parts.mount;

  return {
    version: "1.1.1",
    COMMENT_LABEL_DEFAULT: constants.COMMENT_LABEL_DEFAULT,
    DEFAULT_CACHE_TTL_MS: constants.DEFAULT_CACHE_TTL_MS,
    COMMENT_PLACEHOLDER: constants.COMMENT_PLACEHOLDER,
    REACTION_TYPES: constants.REACTION_TYPES,
    escapeHtml: markdown.escapeHtml,
    sanitizeUrl: markdown.sanitizeUrl,
    safeHttpUrl: markdown.safeHttpUrl,
    renderMarkdown: markdownBlocks.renderMarkdown,
    renderInline: markdown.renderInline,
    copyTextToClipboard: clipboard.copyTextToClipboard,
    scenePageId: issues.scenePageId,
    pageIdForScene: issues.pageIdForScene,
    issueNotificationId: issues.issueNotificationId,
    commentNotificationId: issues.commentNotificationId,
    notificationAnchorId: issues.notificationAnchorId,
    parseIssueBody: issues.parseIssueBody,
    labelNames: issues.labelNames,
    hasCommentLabel: issues.hasCommentLabel,
    issueTags: issues.issueTags,
    issueMatchesScene: issues.issueMatchesScene,
    issueCount: issues.issueCount,
    sumCounts: issues.sumCounts,
    normalizeReactions: issues.normalizeReactions,
    normalizeIssue: issues.normalizeIssue,
    normalizeComment: issues.normalizeComment,
    formatDateTime: text.formatDateTime,
    isEdited: text.isEdited,
    buildSearchQuery: urls.buildSearchQuery,
    buildNewIssueUrl: urls.buildNewIssueUrl,
    allIssuesUrl: urls.allIssuesUrl,
    createSceneContext: urls.createSceneContext,
    createCommentsClient: client.createCommentsClient,
    createCommentIndexReader: indexReader.createCommentIndexReader,
    createNotificationsReader: notificationsReader.createNotificationsReader,
    viewHtml: html.viewHtml,
    mount: mountPart.mount,
  };
});
