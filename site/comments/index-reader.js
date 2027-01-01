/*
 * createCommentIndexReader: счётчики комментариев по общему индексу
 * репозитория для страниц предмета, конспекта и списков.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(require("./client.js"), require("./issues.js"));
  } else {
    var parts = root.LEARNING_COMMENTS_PARTS || (root.LEARNING_COMMENTS_PARTS = {});
    parts.indexReader = factory(parts.client, parts.issues);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (commentsClient, issues) {
  "use strict";

  var sharedClientForConfig = commentsClient.sharedClientForConfig;
  var commentable = commentsClient.commentable;
  var scenePageId = issues.scenePageId;
  var sumCounts = issues.sumCounts;

  // Счётчики комментариев по общему индексу репозитория. Возвращает объект:
  //   read()                          — запись индекса из кеша (без сети);
  //   load(options)                   — Promise<запись>, сеть по правилам TTL;
  //   count(subject, conspect, scene) — число или null (индекса нет/он неполный);
  //   total(subject, conspects)       — сумма по реальным фрагментам;
  //   totalAll(subjects)              — сумма по всем реальным фрагментам.
  // Полный индекс знает и нули, поэтому агрегат считается по всем реальным
  // фрагментам. Локальные черновики комментариев не имеют и в сумму не входят.
  function createCommentIndexReader(config, extra) {
    var client = null;
    try {
      client = sharedClientForConfig(config || {}, extra || null);
    } catch (error) {
      client = null;
    }

    function count(subject, conspect, scene) {
      if (!client || !commentable(subject, conspect, scene)) {
        return null;
      }
      return client.indexedCount(
        scenePageId(subject.id, conspect.id, scene.id),
        scene.file || ""
      );
    }

    function collect(scopes) {
      var values = [];
      (scopes || []).forEach(function (scope) {
        var subject = scope && scope.subject;
        var conspects = scope && Array.isArray(scope.conspects) ? scope.conspects : [];
        conspects.forEach(function (conspect) {
          var scenes = conspect && Array.isArray(conspect.scenes) ? conspect.scenes : [];
          scenes.forEach(function (scene) {
            if (!commentable(subject, conspect, scene)) {
              return;
            }
            values.push(count(subject, conspect, scene));
          });
        });
      });
      return sumCounts(values);
    }

    return {
      read: function () {
        return client ? client.readCommentIndex() : null;
      },
      load: function (options) {
        return client ? client.loadCommentIndex(options) : Promise.resolve(null);
      },
      count: count,
      total: function (subject, conspects) {
        return collect([{ subject: subject, conspects: conspects }]);
      },
      totalAll: function (subjects) {
        return collect((subjects || []).map(function (subject) {
          return { subject: subject, conspects: subject && subject.conspectuses };
        }));
      },
    };
  }


  return { createCommentIndexReader: createCommentIndexReader };
});
