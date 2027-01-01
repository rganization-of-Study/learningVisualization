/*
 * Текстовые и временные помощники: даты, склонения, сравнение правок.
 * Не зависит от DOM и от GitHub API.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(require("./constants.js"));
  } else {
    var parts = root.LEARNING_COMMENTS_PARTS || (root.LEARNING_COMMENTS_PARTS = {});
    parts.text = factory(parts.constants);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (constants) {
  "use strict";

  var MONTHS = constants.MONTHS;
  var EDIT_THRESHOLD_MS = constants.EDIT_THRESHOLD_MS;

  function pad2(value) {
    return value < 10 ? "0" + value : String(value);
  }

  function normalizeNewlines(value) {
    return String(value == null ? "" : value).replace(/\r\n?/g, "\n");
  }

  function formatDateTime(value) {
    if (!value) {
      return "";
    }
    var date = value instanceof Date ? value : new Date(value);
    if (isNaN(date.getTime())) {
      return "";
    }
    return (
      date.getDate() + " " + MONTHS[date.getMonth()] + " " + date.getFullYear() +
      ", " + pad2(date.getHours()) + ":" + pad2(date.getMinutes())
    );
  }

  function retryText(retryAtMs) {
    if (!retryAtMs || !isFinite(retryAtMs)) {
      return "";
    }
    return formatDateTime(new Date(retryAtMs));
  }

  function pluralMinutes(count) {
    var mod10 = count % 10;
    var mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) {
      return "минуту";
    }
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) {
      return "минуты";
    }
    return "минут";
  }

  function isEdited(createdAt, updatedAt) {
    var created = Date.parse(createdAt);
    var updated = Date.parse(updatedAt);
    return isFinite(created) && isFinite(updated) && updated - created > EDIT_THRESHOLD_MS;
  }

  return {
    normalizeNewlines: normalizeNewlines,
    formatDateTime: formatDateTime,
    retryText: retryText,
    pluralMinutes: pluralMinutes,
    isEdited: isEdited,
  };
});
