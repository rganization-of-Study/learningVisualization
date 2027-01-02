/*
 * Общий индекс комментариев репозитория: один поисковый запрос по
 * метке, отдельный кеш с TTL, счётчики фрагментов по page_id/пути.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(
      require("./constants.js"),
      require("./issues.js"),
      require("./urls.js"),
      require("./github.js")
    );
  } else {
    var parts = root.LEARNING_COMMENTS_PARTS || (root.LEARNING_COMMENTS_PARTS = {});
    parts.clientIndex = factory(parts.constants, parts.issues, parts.urls, parts.github);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (constants, issues, urls, github) {
  "use strict";

  var COMMENT_LABEL_DEFAULT = constants.COMMENT_LABEL_DEFAULT;
  var API_ORIGIN = constants.API_ORIGIN;
  var hasCommentLabel = issues.hasCommentLabel;
  var parseIssueBody = issues.parseIssueBody;
  var issueNotificationId = issues.issueNotificationId;
  var labelSearchToken = urls.labelSearchToken;
  var linkNext = github.linkNext;

  function createCommentIndex(options) {
    var source = options || {};
    var owner = String(source.owner || "");
    var repo = String(source.repo || "");
    var commentsLabel = source.commentsLabel == null ? COMMENT_LABEL_DEFAULT : String(source.commentsLabel);
    var perPage = source.perPage;
    var indexPageLimit = source.indexPageLimit;
    var cacheTtlMs = source.cacheTtlMs;
    var storage = source.storage || null;
    var now = source.now;
    var requestJson = source.requestJson;
    var indexKey = String(source.indexKey || "");
    var indexMemory = null;
    var indexPending = null;
    var indexSequence = 0;

    function indexCacheKey() {
      return indexKey;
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
      var notificationItems = [];
      var total = 0;
      var seen = {};
      var pageCount = 0;
      var complete = true;
      while (url && pageCount < indexPageLimit) {
        var page = await requestJson(url, signal);
        var pageItems = page.json && Array.isArray(page.json.items) ? page.json.items : [];
        // Search API сообщает о неполном результате (таймаут поиска):
        // счётчики по такому ответу были бы заниженными.
        if (page.json && page.json.incomplete_results === true) {
          complete = false;
        }
        pageItems.forEach(function (issue) {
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
          var user = issue.user && typeof issue.user === "object" ? issue.user : {};
          notificationItems.push({
            id: issueNotificationId(number),
            kind: "issue",
            issueNumber: number,
            commentId: null,
            pageId: parsed.pageId,
            sceneFile: parsed.sceneFile,
            title: String(issue.title || ""),
            author: user.login != null ? String(user.login) : "",
            authorUrl: user.html_url != null ? String(user.html_url) : "",
            avatarUrl: user.avatar_url != null ? String(user.avatar_url) : "",
            createdAt: issue.created_at != null ? String(issue.created_at) : "",
            updatedAt: issue.updated_at != null ? String(issue.updated_at) : "",
            url: issue.html_url != null ? String(issue.html_url) : "",
            text: parsed.text,
          });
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
        items: notificationItems,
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


    // Сбрасывает и память, и сохранённый индекс; текущая загрузка
    // перестаёт быть актуальной (её результат не запишется).
    function clear() {
      indexMemory = null;
      indexPending = null;
      indexSequence += 1;
      if (!storage) {
        return;
      }
      try {
        storage.removeItem(indexCacheKey());
      } catch (error) {}
    }

    return {
      readCommentIndex: readCommentIndex,
      loadCommentIndex: loadCommentIndex,
      indexedCount: indexedCount,
      clear: clear,
    };
  }

  return { createCommentIndex: createCommentIndex };
});
