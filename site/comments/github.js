/*
 * Транспорт GitHub REST API без токена: fetch-обёртка, ошибки,
 * Link rel=next, rate limit, выбор storage и разбор config.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(root, require("./text.js"));
  } else {
    var parts = root.LEARNING_COMMENTS_PARTS || (root.LEARNING_COMMENTS_PARTS = {});
    parts.github = factory(root, parts.text);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (root, text) {
  "use strict";

  var retryText = text.retryText;
  var pluralMinutes = text.pluralMinutes;

  function asPositiveInt(value, fallback) {
    var number = Math.floor(Number(value));
    return isFinite(number) && number > 0 ? number : fallback;
  }

  function headerValue(headers, name) {
    if (!headers) {
      return null;
    }
    if (typeof headers.get === "function") {
      var value = headers.get(name);
      return value == null ? null : String(value);
    }
    var wanted = String(name).toLowerCase();
    var keys = Object.keys(headers);
    for (var index = 0; index < keys.length; index += 1) {
      if (keys[index].toLowerCase() === wanted) {
        var found = headers[keys[index]];
        return found == null ? null : String(found);
      }
    }
    return null;
  }

  function linkNext(response, baseUrl) {
    var link = headerValue(response && response.headers, "link");
    if (!link) {
      return null;
    }
    var parts = String(link).split(/,\s*(?=<)/);
    for (var index = 0; index < parts.length; index += 1) {
      var match = /^\s*<([^>]+)>(.*)$/.exec(parts[index]);
      if (!match) {
        continue;
      }
      var rel = /;\s*rel="?([^";]+)"?/i.exec(match[2]);
      if (!rel) {
        continue;
      }
      var relations = rel[1].trim().split(/\s+/);
      if (relations.indexOf("next") !== -1) {
        try {
          var absolute = new URL(match[1], baseUrl);
          if (absolute.protocol === "https:" || absolute.protocol === "http:") {
            return absolute.toString();
          }
        } catch (error) {
          return null;
        }
      }
    }
    return null;
  }

  function isAbortError(error) {
    return !!error && (error.name === "AbortError" || error.code === 20);
  }

  function makeCommentsError(kind, message, extra) {
    var error = new Error(message);
    error.name = "CommentsError";
    error.kind = kind;
    if (extra) {
      Object.keys(extra).forEach(function (key) {
        if (extra[key] !== undefined) {
          error[key] = extra[key];
        }
      });
    }
    return error;
  }

  function makeRateLimitError(retryAtMs, nowMs, status) {
    var message = "GitHub ограничил число запросов (анонимный лимит API).";
    if (retryAtMs && retryAtMs > nowMs) {
      var seconds = Math.ceil((retryAtMs - nowMs) / 1000);
      var minutes = Math.ceil(seconds / 60);
      message += " Повторите после " + retryText(retryAtMs) + " (примерно через " +
        minutes + " " + pluralMinutes(minutes) + ").";
    } else {
      message += " Повторите позже — GitHub не сообщил время сброса лимита.";
    }
    return makeCommentsError("rate_limit", message, {
      status: status,
      retryAt: retryAtMs ? new Date(retryAtMs).toISOString() : null,
      retryAtText: retryAtMs ? retryText(retryAtMs) : "",
    });
  }

  function rateLimitInfo(response, bodyText, nowMs) {
    if (!response) {
      return null;
    }
    var status = Number(response.status);
    if (status !== 403 && status !== 429) {
      return null;
    }
    var headers = response.headers;
    var remaining = headerValue(headers, "x-ratelimit-remaining");
    var retryAfter = headerValue(headers, "retry-after");
    var reset = headerValue(headers, "x-ratelimit-reset");
    var looksLikeRateLimit =
      status === 429 ||
      remaining === "0" ||
      retryAfter != null ||
      /rate limit/i.test(String(bodyText || ""));
    if (!looksLikeRateLimit) {
      return null;
    }
    var retryAtMs = null;
    if (retryAfter != null && retryAfter !== "") {
      var seconds = Number(retryAfter);
      if (isFinite(seconds) && seconds >= 0) {
        retryAtMs = nowMs + seconds * 1000;
      } else {
        var parsedDate = Date.parse(retryAfter);
        if (!isNaN(parsedDate)) {
          retryAtMs = parsedDate;
        }
      }
    }
    if (retryAtMs == null && reset != null && reset !== "") {
      var resetSeconds = Number(reset);
      if (isFinite(resetSeconds) && resetSeconds > 0) {
        retryAtMs = resetSeconds * 1000;
      }
    }
    return { retryAtMs: retryAtMs, status: status };
  }

  function pickStorage() {
    try {
      if (root && root.sessionStorage && typeof root.sessionStorage.getItem === "function") {
        return root.sessionStorage;
      }
    } catch (error) {}
    try {
      if (root && root.localStorage && typeof root.localStorage.getItem === "function") {
        return root.localStorage;
      }
    } catch (error) {}
    return null;
  }

  function clientOptionsFromConfig(config, extra) {
    var source = config || {};
    var comments = source.comments && typeof source.comments === "object" ? source.comments : {};
    var result = {
      owner: source.owner,
      repo: source.repo,
      commentsLabel: source.commentsLabel,
      storagePrefix: source.storagePrefix,
      cacheTtlMs: comments.cacheTtlMs,
      searchPageLimit: comments.searchPageLimit,
      commentsPageLimit: comments.commentsPageLimit,
      notificationsPageLimit: comments.notificationsPageLimit,
      indexPageLimit: comments.indexPageLimit,
      maxIssues: comments.issuesLimit != null ? comments.issuesLimit : comments.maxIssues,
      perPage: comments.perPage,
    };
    if (extra) {
      ["fetchImpl", "storage", "now"].forEach(function (key) {
        if (Object.prototype.hasOwnProperty.call(extra, key)) {
          result[key] = extra[key];
        }
      });
    }
    return result;
  }

  async function readResponseBody(response) {
    try {
      if (response && typeof response.text === "function") {
        return await response.text();
      }
      if (response && typeof response.json === "function") {
        return JSON.stringify(await response.json());
      }
    } catch (error) {}
    return "";
  }

  // Создаёт requestJson с внедрёнными fetch и часами: все состояния
  // ошибок и rate limit считаются в одном месте.
  function createRequester(fetchImpl, now) {

    async function requestJson(url, signal) {
      var init = {
        method: "GET",
        headers: { Accept: "application/vnd.github+json" },
      };
      if (signal) {
        init.signal = signal;
      }
      var response;
      try {
        response = await fetchImpl(url, init);
      } catch (error) {
        if (isAbortError(error)) {
          throw error;
        }
        throw makeCommentsError(
          "network",
          "Не удалось связаться с GitHub. Проверьте подключение к сети и нажмите «Повторить»."
        );
      }
      if (!response || typeof response.status !== "number") {
        throw makeCommentsError("http", "GitHub вернул некорректный ответ.");
      }
      var ok = typeof response.ok === "boolean"
        ? response.ok
        : response.status >= 200 && response.status < 300;
      if (!ok) {
        var bodyText = await readResponseBody(response);
        var limit = rateLimitInfo(response, bodyText, now());
        if (limit) {
          throw makeRateLimitError(limit.retryAtMs, now(), limit.status);
        }
        throw makeCommentsError(
          "http",
          "GitHub вернул ошибку " + response.status + ". Попробуйте повторить запрос позже.",
          { status: response.status }
        );
      }
      try {
        return { json: await response.json(), response: response, url: url };
      } catch (error) {
        if (isAbortError(error)) {
          throw error;
        }
        throw makeCommentsError("http", "GitHub вернул некорректный ответ.", {
          status: response.status,
        });
      }
    }


    return { requestJson: requestJson };
  }

  return {
    asPositiveInt: asPositiveInt,
    headerValue: headerValue,
    linkNext: linkNext,
    isAbortError: isAbortError,
    makeCommentsError: makeCommentsError,
    makeRateLimitError: makeRateLimitError,
    rateLimitInfo: rateLimitInfo,
    pickStorage: pickStorage,
    clientOptionsFromConfig: clientOptionsFromConfig,
    createRequester: createRequester,
  };
});
