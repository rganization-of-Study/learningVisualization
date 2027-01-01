/*
 * GitHub URL-ы (поиск, все Issues, новая Issue) и контекст страницы
 * фрагмента. root нужен только для pageUrl по умолчанию.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(root, require("./constants.js"), require("./issues.js"));
  } else {
    var parts = root.LEARNING_COMMENTS_PARTS || (root.LEARNING_COMMENTS_PARTS = {});
    parts.urls = factory(root, parts.constants, parts.issues);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (root, constants, issues) {
  "use strict";

  var COMMENT_LABEL_DEFAULT = constants.COMMENT_LABEL_DEFAULT;
  var COMMENT_PLACEHOLDER = constants.COMMENT_PLACEHOLDER;
  var WEB_ORIGIN = constants.WEB_ORIGIN;
  var scenePageId = issues.scenePageId;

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

  return {
    labelSearchToken: labelSearchToken,
    buildSearchQuery: buildSearchQuery,
    allIssuesUrl: allIssuesUrl,
    buildNewIssueUrl: buildNewIssueUrl,
    createSceneContext: createSceneContext,
  };
});
