/*
 * Загрузка комментариев одного фрагмента: поиск, проверка кандидатов,
 * затем детали Issue и листание ответов. Кеша здесь нет.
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
    parts.clientScene = factory(parts.constants, parts.issues, parts.urls, parts.github);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (constants, issues, urls, github) {
  "use strict";

  var COMMENT_LABEL_DEFAULT = constants.COMMENT_LABEL_DEFAULT;
  var API_ORIGIN = constants.API_ORIGIN;
  var normalizeIssue = issues.normalizeIssue;
  var hasCommentLabel = issues.hasCommentLabel;
  var issueMatchesScene = issues.issueMatchesScene;
  var buildSearchQuery = urls.buildSearchQuery;
  var linkNext = github.linkNext;
  var makeCommentsError = github.makeCommentsError;

  function createSceneLoader(options) {
    var source = options || {};
    var owner = String(source.owner || "");
    var repo = String(source.repo || "");
    var commentsLabel = source.commentsLabel == null ? COMMENT_LABEL_DEFAULT : String(source.commentsLabel);
    var perPage = source.perPage;
    var searchPageLimit = source.searchPageLimit;
    var commentsPageLimit = source.commentsPageLimit;
    var maxIssues = source.maxIssues;
    var now = source.now;
    var requestJson = source.requestJson;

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


    return { loadSceneComments: loadSceneComments };
  }

  return { createSceneLoader: createSceneLoader };
});
