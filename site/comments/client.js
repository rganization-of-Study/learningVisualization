/*
 * createCommentsClient собирает клиент из независимых частей:
 * транспорт (github.js), кеш страницы (client-cache.js), индекс
 * (client-index.js) и загрузчик страницы (client-scene.js).
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(
      root,
      require("./constants.js"),
      require("./github.js"),
      require("./client-cache.js"),
      require("./client-index.js"),
      require("./client-scene.js"),
      require("./client-notifications.js")
    );
  } else {
    var parts = root.LEARNING_COMMENTS_PARTS || (root.LEARNING_COMMENTS_PARTS = {});
    parts.client = factory(
      root,
      parts.constants,
      parts.github,
      parts.clientCache,
      parts.clientIndex,
      parts.clientScene,
      parts.clientNotifications
    );
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (root, constants, github, clientCache, clientIndex, clientScene, clientNotifications) {
  "use strict";

  var COMMENT_LABEL_DEFAULT = constants.COMMENT_LABEL_DEFAULT;
  var DEFAULT_CACHE_TTL_MS = constants.DEFAULT_CACHE_TTL_MS;
  var DEFAULT_SEARCH_PAGE_LIMIT = constants.DEFAULT_SEARCH_PAGE_LIMIT;
  var DEFAULT_COMMENTS_PAGE_LIMIT = constants.DEFAULT_COMMENTS_PAGE_LIMIT;
  var DEFAULT_INDEX_PAGE_LIMIT = constants.DEFAULT_INDEX_PAGE_LIMIT;
  var DEFAULT_NOTIFICATIONS_PAGE_LIMIT = constants.DEFAULT_NOTIFICATIONS_PAGE_LIMIT;
  var DEFAULT_ISSUES_LIMIT = constants.DEFAULT_ISSUES_LIMIT;
  var DEFAULT_PER_PAGE = constants.DEFAULT_PER_PAGE;
  var asPositiveInt = github.asPositiveInt;
  var pickStorage = github.pickStorage;
  var clientOptionsFromConfig = github.clientOptionsFromConfig;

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
    var notificationsPageLimit = asPositiveInt(source.notificationsPageLimit, DEFAULT_NOTIFICATIONS_PAGE_LIMIT);
    var maxIssues = asPositiveInt(source.maxIssues, DEFAULT_ISSUES_LIMIT);
    var perPage = Math.min(100, asPositiveInt(source.perPage, DEFAULT_PER_PAGE));
    var now = typeof source.now === "function" ? source.now : Date.now;

    var sceneCache = clientCache.createSceneCache({
      keyPrefix: storageKey("comments.v1:" + owner + "/" + repo + ":" + commentsLabel),
      storage: storage,
      now: now,
      cacheTtlMs: cacheTtlMs,
    });
    var requester = github.createRequester(fetchImpl, now);
    var index = clientIndex.createCommentIndex({
      owner: owner,
      repo: repo,
      commentsLabel: commentsLabel,
      perPage: perPage,
      indexPageLimit: indexPageLimit,
      cacheTtlMs: cacheTtlMs,
      storage: storage,
      now: now,
      requestJson: requester.requestJson,
      indexKey: storageKey("comments.index.v1:" + owner + "/" + repo + ":" + commentsLabel),
    });
    var notificationFeed = clientNotifications.createNotificationFeed({
      owner: owner,
      repo: repo,
      commentsLabel: commentsLabel,
      perPage: perPage,
      notificationsPageLimit: notificationsPageLimit,
      cacheTtlMs: cacheTtlMs,
      storage: storage,
      now: now,
      requestJson: requester.requestJson,
      loadCommentIndex: index.loadCommentIndex,
      feedKey: storageKey("notifications.v1:" + owner + "/" + repo + ":" + commentsLabel),
    });
    var sceneLoader = clientScene.createSceneLoader({
      owner: owner,
      repo: repo,
      commentsLabel: commentsLabel,
      perPage: perPage,
      searchPageLimit: searchPageLimit,
      commentsPageLimit: commentsPageLimit,
      maxIssues: maxIssues,
      now: now,
      requestJson: requester.requestJson,
    });

    async function getSceneComments(context, requestOptions) {
      var optionsForRequest = requestOptions || {};
      if (!context || !context.pageId || !context.sceneFile) {
        throw new Error("comments: не передан контекст фрагмента");
      }
      if (!optionsForRequest.fresh) {
        var cached = sceneCache.readCache(context);
        if (cached) {
          return sceneCache.cacheHit(cached);
        }
      }
      var result = await sceneLoader.loadSceneComments(context, optionsForRequest);
      sceneCache.writeCache(context, result);
      return result;
    }

    function peekCache(context) {
      var cached = sceneCache.readCache(context);
      return cached ? sceneCache.cacheHit(cached) : null;
    }

    function clearCache() {
      sceneCache.clear();
      index.clear();
      notificationFeed.clear();
    }

    return {
      getSceneComments: getSceneComments,
      loadSceneComments: sceneLoader.loadSceneComments,
      peekCache: peekCache,
      loadCommentIndex: index.loadCommentIndex,
      readCommentIndex: index.readCommentIndex,
      indexedCount: index.indexedCount,
      loadNotificationFeed: notificationFeed.load,
      readNotificationFeed: notificationFeed.read,
      clearCache: clearCache,
      cacheKey: sceneCache.cacheKey,
      options: {
        owner: owner,
        repo: repo,
        commentsLabel: commentsLabel,
        cacheTtlMs: cacheTtlMs,
        searchPageLimit: searchPageLimit,
        commentsPageLimit: commentsPageLimit,
        indexPageLimit: indexPageLimit,
        notificationsPageLimit: notificationsPageLimit,
        maxIssues: maxIssues,
        perPage: perPage,
      },
    };
  }

  var sharedClients = {};

  function sharedClientForConfig(config, extra) {
    var options = clientOptionsFromConfig(config, extra);
    if (extra && (extra.fetchImpl || extra.storage || extra.now)) {
      return createCommentsClient(options);
    }
    var key = [
      options.storagePrefix, options.owner, options.repo, options.commentsLabel, options.cacheTtlMs,
      options.searchPageLimit, options.commentsPageLimit, options.indexPageLimit,
      options.maxIssues, options.perPage, options.notificationsPageLimit,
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

  return {
    createCommentsClient: createCommentsClient,
    sharedClientForConfig: sharedClientForConfig,
    commentable: commentable,
  };
});
