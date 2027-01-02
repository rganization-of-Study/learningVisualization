/*
 * Лента уведомлений о комментариях: верхние комментарии из общего индекса
 * (Issue) и ответы repository-wide списком комментариев. Один запрос на
 * 100 комментариев, отдельный кеш с TTL.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(
      require("./constants.js"),
      require("./issues.js"),
      require("./github.js")
    );
  } else {
    var parts = root.LEARNING_COMMENTS_PARTS || (root.LEARNING_COMMENTS_PARTS = {});
    parts.clientNotifications = factory(parts.constants, parts.issues, parts.github);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (constants, issues, github) {
  "use strict";

  var API_ORIGIN = constants.API_ORIGIN;
  var DEFAULT_PER_PAGE = constants.DEFAULT_PER_PAGE;
  var DEFAULT_NOTIFICATIONS_PAGE_LIMIT = constants.DEFAULT_NOTIFICATIONS_PAGE_LIMIT;
  var commentNotificationId = issues.commentNotificationId;
  var linkNext = github.linkNext;

  // Номер Issue из поля issue_url комментария: годится только URL,
  // оканчивающийся на "/issues/<number>". Чужие ссылки и служебные URL
  // без номера дают null.
  function issueNumberFromCommentUrl(url) {
    var match = /\/issues\/(\d+)$/.exec(String(url == null ? "" : url));
    if (!match) {
      return null;
    }
    var number = Number(match[1]);
    return isFinite(number) && number > 0 ? number : null;
  }

  function compareNotificationItems(left, right) {
    var leftCreated = left && left.createdAt != null ? String(left.createdAt) : "";
    var rightCreated = right && right.createdAt != null ? String(right.createdAt) : "";
    if (leftCreated !== rightCreated) {
      return leftCreated < rightCreated ? 1 : -1;
    }
    var leftId = left && left.id != null ? String(left.id) : "";
    var rightId = right && right.id != null ? String(right.id) : "";
    if (leftId !== rightId) {
      return leftId < rightId ? -1 : 1;
    }
    return 0;
  }

  // Верхние комментарии (index.items, kind "issue") + ответы, у которых есть
  // id и issue_url указывает на Issue из индекса. Ответ наследует привязку
  // к фрагменту и заголовок родителя. Сортировка — новые первыми, при
  // равенстве createdAt — по id (детерминированно).
  function buildNotificationItems(indexItems, comments) {
    var parents = {};
    var items = [];
    (Array.isArray(indexItems) ? indexItems : []).forEach(function (item) {
      if (!item || typeof item !== "object") {
        return;
      }
      items.push(item);
      var itemNumber = Number(item.issueNumber);
      if (isFinite(itemNumber) && itemNumber > 0) {
        parents[itemNumber] = item;
      }
    });
    (Array.isArray(comments) ? comments : []).forEach(function (comment) {
      if (!comment || typeof comment !== "object" || comment.id == null) {
        return;
      }
      var number = issueNumberFromCommentUrl(comment.issue_url);
      if (!number || !parents[number]) {
        return;
      }
      var parent = parents[number];
      var user = comment.user && typeof comment.user === "object" ? comment.user : {};
      items.push({
        id: commentNotificationId(comment.id),
        kind: "comment",
        issueNumber: number,
        commentId: Number(comment.id),
        pageId: parent.pageId,
        sceneFile: parent.sceneFile,
        title: parent.title,
        author: user.login != null ? String(user.login) : "",
        authorUrl: user.html_url != null ? String(user.html_url) : "",
        avatarUrl: user.avatar_url != null ? String(user.avatar_url) : "",
        createdAt: comment.created_at != null ? String(comment.created_at) : "",
        updatedAt: comment.updated_at != null ? String(comment.updated_at) : "",
        url: comment.html_url != null ? String(comment.html_url) : "",
        text: comment.body != null ? String(comment.body) : "",
      });
    });
    items.sort(compareNotificationItems);
    return items;
  }

  function createNotificationFeed(options) {
    var source = options || {};
    var owner = String(source.owner || "");
    var repo = String(source.repo || "");
    var perPage = Math.floor(Number(source.perPage));
    if (!isFinite(perPage) || perPage < 1) {
      perPage = DEFAULT_PER_PAGE;
    }
    perPage = Math.min(100, perPage);
    var notificationsPageLimit = Math.floor(Number(source.notificationsPageLimit));
    if (!isFinite(notificationsPageLimit) || notificationsPageLimit < 1) {
      notificationsPageLimit = DEFAULT_NOTIFICATIONS_PAGE_LIMIT;
    }
    var cacheTtlMs = source.cacheTtlMs;
    var storage = source.storage || null;
    var now = source.now;
    var requestJson = source.requestJson;
    var loadCommentIndex = source.loadCommentIndex;
    var feedKey = String(source.feedKey || "");
    var feedMemory = null;
    var feedPending = null;
    var feedSequence = 0;

    function isFeedEntry(entry) {
      return Boolean(
        entry && typeof entry === "object" &&
        typeof entry.storedAt === "number" && isFinite(entry.storedAt) &&
        Array.isArray(entry.items)
      );
    }

    function readNotificationFeed() {
      if (isFeedEntry(feedMemory)) {
        return feedMemory;
      }
      if (!storage) {
        return null;
      }
      try {
        var raw = storage.getItem(feedKey);
        if (!raw) {
          return null;
        }
        var parsed = JSON.parse(raw);
        if (!isFeedEntry(parsed)) {
          return null;
        }
        feedMemory = parsed;
        return parsed;
      } catch (error) {
        return null;
      }
    }

    function writeNotificationFeed(entry) {
      feedMemory = entry;
      if (!storage) {
        return;
      }
      try {
        storage.setItem(feedKey, JSON.stringify(entry));
      } catch (error) {}
    }

    function feedIsFresh(entry, current) {
      return Boolean(
        isFeedEntry(entry) &&
        current - entry.storedAt >= 0 && current - entry.storedAt < cacheTtlMs
      );
    }

    async function fetchNotificationFeed(requestOptions) {
      var signal = requestOptions.signal;
      var index = await loadCommentIndex({ fresh: !!requestOptions.fresh, signal: signal });
      if (!index || !Array.isArray(index.items)) {
        // Старая запись индекса без items: без свежего перезапроса лента
        // осталась бы пустой (верхние комментарии взять неоткуда).
        index = await loadCommentIndex({ fresh: true, signal: signal });
      }
      var indexItems = index && Array.isArray(index.items) ? index.items : [];
      var indexComplete = !!(index && index.complete === true);
      var url = (
        API_ORIGIN + "/repos/" + owner + "/" + repo + "/issues/comments" +
        "?per_page=" + perPage + "&page=1&sort=created&direction=desc"
      );
      var comments = [];
      var pageCount = 0;
      var commentsComplete = true;
      while (url && pageCount < notificationsPageLimit) {
        var page = await requestJson(url, signal);
        var batch = page && page.json && Array.isArray(page.json) ? page.json : [];
        for (var indexOfComment = 0; indexOfComment < batch.length; indexOfComment += 1) {
          comments.push(batch[indexOfComment]);
        }
        pageCount += 1;
        url = linkNext(page && page.response, url);
        if (url && pageCount >= notificationsPageLimit) {
          commentsComplete = false;
        }
      }
      return {
        storedAt: now(),
        complete: indexComplete && commentsComplete,
        indexComplete: indexComplete,
        commentsComplete: commentsComplete,
        items: buildNotificationItems(indexItems, comments),
      };
    }

    // TTL и дедупликация — как у loadCommentIndex: свежий кеш отдаётся без
    // сети, параллельные не-fresh вызовы делят один запрос, fresh обходит
    // кеш, ошибка не затирает прошлый кеш, устаревший ответ не пишется.
    async function loadNotificationFeed(requestOptions) {
      var optionsForRequest = requestOptions || {};
      if (!optionsForRequest.fresh) {
        var cached = readNotificationFeed();
        if (feedIsFresh(cached, now())) {
          return cached;
        }
        if (feedPending) {
          return feedPending;
        }
      }
      var sequence = ++feedSequence;
      var pending = fetchNotificationFeed(optionsForRequest).then(function (entry) {
        if (sequence === feedSequence) {
          writeNotificationFeed(entry);
          feedPending = null;
        }
        return entry;
      }, function (error) {
        if (sequence === feedSequence) {
          feedPending = null;
        }
        throw error;
      });
      feedPending = pending;
      return pending;
    }

    // Сбрасывает память и сохранённую ленту; текущая загрузка перестаёт
    // быть актуальной (её результат не запишется).
    function clear() {
      feedMemory = null;
      feedPending = null;
      feedSequence += 1;
      if (!storage) {
        return;
      }
      try {
        storage.removeItem(feedKey);
      } catch (error) {}
    }

    return {
      read: readNotificationFeed,
      load: loadNotificationFeed,
      clear: clear,
      buildNotificationItems: buildNotificationItems,
      issueNumberFromCommentUrl: issueNumberFromCommentUrl,
    };
  }

  return {
    createNotificationFeed: createNotificationFeed,
    buildNotificationItems: buildNotificationItems,
    issueNumberFromCommentUrl: issueNumberFromCommentUrl,
  };
});
