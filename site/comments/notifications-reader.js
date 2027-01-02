/*
 * createNotificationsReader: лента уведомлений о комментариях через один
 * общий клиент на конфиг (как createCommentIndexReader).
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(require("./client.js"));
  } else {
    var parts = root.LEARNING_COMMENTS_PARTS || (root.LEARNING_COMMENTS_PARTS = {});
    parts.notificationsReader = factory(parts.client);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (commentsClient) {
  "use strict";

  var sharedClientForConfig = commentsClient.sharedClientForConfig;

  // read() — запись ленты из кеша без сети (или null);
  // load(options) — Promise<запись>, сеть по правилам TTL/fresh.
  function createNotificationsReader(config, extra) {
    var client = null;
    try {
      client = sharedClientForConfig(config || {}, extra || null);
    } catch (error) {
      client = null;
    }

    return {
      read: function () {
        return client ? client.readNotificationFeed() : null;
      },
      load: function (options) {
        return client ? client.loadNotificationFeed(options) : Promise.resolve(null);
      },
    };
  }

  return { createNotificationsReader: createNotificationsReader };
});
