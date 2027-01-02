(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  // Комментарии читаются из GitHub Issues только для реальных фрагментов:
  // у локальных черновиков (предмета, конспекта или фрагмента) их нет.
  function commentsAllowed(subject, conspect, scene) {
    return !!(scene && !scene.local && !(conspect && conspect.local) && !(subject && subject.local));
  }

  function renderCommentsMount(subject, conspect, scene) {
    if (!commentsAllowed(subject, conspect, scene)) {
      return "";
    }
    return '<div class="comments-mount" id="comments-widget"></div>';
  }

  // Виджет сам читает GitHub и сам рисует свои состояния. app.js только
  // передаёт контекст страницы и уничтожает его при уходе с маршрута.
  function mountCommentsWidget(subject, conspect, scene) {
    var mountEl = document.getElementById("comments-widget");
    if (!mountEl || !commentsAllowed(subject, conspect, scene) || !window.LEARNING_COMMENTS) {
      return;
    }
    var context = window.LEARNING_COMMENTS.createSceneContext({
      config: A.config,
      subject: subject,
      conspect: conspect,
      scene: scene,
      subjectTitle: A.effectiveSubjectTitle(subject),
      conspectTitle: A.effectiveConspectTitle(conspect),
      sceneTitle: A.sceneTitle(scene),
      pageUrl: window.location.href,
    });
    A.commentsWidget = window.LEARNING_COMMENTS.mount(mountEl, {
      context: context,
      config: A.config,
      onUpdate: function (result, error, fresh) {
        handleCommentsUpdate(result, error, fresh);
      },
    });
  }

  function destroyCommentsWidget() {
    A.resetNotificationsObserver();
    if (!A.commentsWidget) {
      return;
    }
    try {
      A.commentsWidget.destroy();
    } catch (error) {}
    A.commentsWidget = null;
  }

  /* ---------- Счётчики комментариев по общему индексу репозитория -------- */

  // Числа берутся из одного индекса `comments.js`: он строится одним
  // поисковым запросом по метке (плюс страницы, если Issues больше пер-страницы)
  // и кешируется с общим TTL. Поэтому счётчики появляются на всех страницах
  // после одной загрузки индекса, а не только после открытия фрагмента.
  // Индекс запрашивается один раз за загрузку страницы со счётчиками;
  // повторно — по TTL или после «Обновить» на странице фрагмента.

  var commentsCountReader = null;
  var commentsIndexStarted = false;
  var commentCounterUpdaters = [];

  // Один reader на страницу: он держит общий клиент comments.js, поэтому
  // кеш в памяти работает как обычно. Без comments.js счётчиков нет.
  function commentsCounts() {
    if (commentsCountReader) {
      return commentsCountReader;
    }
    if (!window.LEARNING_COMMENTS || typeof window.LEARNING_COMMENTS.createCommentIndexReader !== "function") {
      return null;
    }
    commentsCountReader = window.LEARNING_COMMENTS.createCommentIndexReader(A.config);
    return commentsCountReader;
  }

  function cachedSceneComments(subject, conspect, scene) {
    var reader = commentsCounts();
    return reader ? reader.count(subject, conspect, scene) : null;
  }

  function cachedConspectComments(subject, conspect) {
    var reader = commentsCounts();
    return reader ? reader.total(subject, [conspect]) : null;
  }

  function cachedSubjectComments(subject) {
    var reader = commentsCounts();
    return reader ? reader.total(subject, subject.conspectuses) : null;
  }

  function cachedAllComments() {
    var reader = commentsCounts();
    return reader ? reader.totalAll(A.data.subjects) : null;
  }

  // Подпись счётчика: «5 комментариев» с правильным склонением.
  function commentsCountText(count) {
    return count + " " + A.plural(count, "комментарий", "комментария", "комментариев");
  }

  // Счётчик в строке метаданных карточки — у правого края той же строки.
  function renderMetaComments(count) {
    if (count == null) {
      return "";
    }
    return '<span class="meta-comments">' + A.esc(commentsCountText(count)) + "</span>";
  }

  // Счётчик в полосе статистики главной — тем же `.stat`, что у предметов,
  // конспектов и фрагментов, правее счётчика фрагментов.
  function renderCommentsStat() {
    var total = cachedAllComments();
    if (total == null) {
      return "";
    }
    return '<div class="stat stat-comments" id="stats-comments"><b>' + total + "</b><span>" +
      A.plural(total, "комментарий", "комментария", "комментариев") + "</span></div>";
  }

  // Маленькая плашка-счётчик сразу правее «фрагмент X из Y».
  function renderSceneCommentsBadge(count) {
    if (count == null) {
      return "";
    }
    return '<span class="badge badge-comments" id="scene-comments-badge">' +
      A.esc(commentsCountText(count)) + "</span>";
  }

  // Запись числа в уже отрисованную строку: подпись создаётся, если индекса
  // при отрисовке ещё не было, и убирается, если числа больше нет.
  function setMetaComments(row, count) {
    if (!row) {
      return;
    }
    var element = row.querySelector(".meta-comments");
    if (count == null) {
      if (element && element.parentNode) {
        element.parentNode.removeChild(element);
      }
      return;
    }
    if (!element) {
      element = document.createElement("span");
      element.className = "meta-comments";
      row.appendChild(element);
    }
    element.textContent = commentsCountText(count);
  }

  // Плашка обновляется и результатом виджета, и индексом. null (ошибка или
  // неполный индекс) не трогает прошлое число: ложный 0 хуже устаревшего.
  function setSceneCommentsBadge(count) {
    if (count == null) {
      return;
    }
    var badges = document.getElementById("scene-badges");
    if (!badges) {
      return;
    }
    var badge = document.getElementById("scene-comments-badge");
    if (!badge) {
      var position = badges.querySelector(".badge-position");
      if (!position) {
        return;
      }
      badge = document.createElement("span");
      badge.className = "badge badge-comments";
      badge.id = "scene-comments-badge";
      badges.insertBefore(badge, position.nextSibling);
    }
    badge.textContent = commentsCountText(count);
  }

  // Перезагрузка индекса по правилам TTL. Ошибка сети или лимита GitHub
  // оставляет прошлый кеш и уже показанные числа как есть.
  function reloadCommentsIndex(fresh) {
    var reader = commentsCounts();
    if (!reader) {
      return;
    }
    reader.load({ fresh: !!fresh }).then(function (entry) {
      if (entry) {
        refreshCommentCounters();
      }
    }, function () {});
  }

  // Одна попытка загрузки индекса на страницу: при отсутствии кеша страницы
  // со счётчиками ждут один запрос, дальше числа берутся из кеша.
  function ensureCommentsIndex() {
    if (commentsIndexStarted) {
      return;
    }
    commentsIndexStarted = true;
    reloadCommentsIndex(false);
  }

  // Виджет сообщил результат загрузки или «Обновить». Свежий ответ (и ручное
  // «Обновить») обновляет и общий индекс, чтобы агрегаты на других страницах
  // не отставали; ответ из кеша виджета индекс не трогает.
  function handleCommentsUpdate(result, error, fresh) {
    // Состояние уведомлений живёт отдельно от счётчиков: прокрутка к цели и
    // наблюдатель видимости нужны и при ошибке (тогда наблюдатель снимается).
    A.handleNotificationsAfterCommentsUpdate(result, error, fresh);
    if (!result || !window.LEARNING_COMMENTS || typeof window.LEARNING_COMMENTS.issueCount !== "function") {
      return;
    }
    setSceneCommentsBadge(window.LEARNING_COMMENTS.issueCount(result));
    if (fresh || !result.cached) {
      reloadCommentsIndex(!!fresh);
    }
  }

  // Счётчики отрисованы из кеша; после загрузки индекса их нужно обновить
  // без полной перерисовки маршрута: перерисовка сбросила бы фокус,
  // незаконченную правку на месте и заново смонтировала виджет.
  function resetCommentCounters() {
    commentCounterUpdaters = [];
  }

  function registerCommentCounter(update) {
    if (typeof update === "function") {
      commentCounterUpdaters.push(update);
    }
  }

  function refreshCommentCounters() {
    commentCounterUpdaters.forEach(function (update) {
      try {
        update();
      } catch (error) {}
    });
  }

  function registerCommentsStatCounter() {
    var stats = document.querySelector(".stats");
    if (!stats) {
      return;
    }
    registerCommentCounter(function () {
      var html = renderCommentsStat();
      var current = document.getElementById("stats-comments");
      if (current) {
        if (html) {
          current.outerHTML = html;
        } else if (current.parentNode) {
          current.parentNode.removeChild(current);
        }
        return;
      }
      if (html) {
        stats.insertAdjacentHTML("beforeend", html);
      }
    });
  }

  function registerSubjectCardCounters() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-comments-subject]"), function (card) {
      var subject = A.findSubject(card.getAttribute("data-comments-subject"));
      var meta = card.querySelector(".card-meta");
      registerCommentCounter(function () {
        setMetaComments(meta, subject ? cachedSubjectComments(subject) : null);
      });
    });
  }

  function registerConspectCardCounters(subject) {
    Array.prototype.forEach.call(document.querySelectorAll("[data-comments-conspect]"), function (card) {
      var conspect = A.findConspect(subject, card.getAttribute("data-comments-conspect"));
      var meta = card.querySelector(".card-meta");
      registerCommentCounter(function () {
        setMetaComments(meta, conspect ? cachedConspectComments(subject, conspect) : null);
      });
    });
  }

  function registerSceneRowCounters(subject, conspect) {
    Array.prototype.forEach.call(document.querySelectorAll(".scene-item[data-scene-file]"), function (item) {
      var scene = A.findSceneByFile(conspect, item.getAttribute("data-scene-file"));
      var meta = item.querySelector(".scene-meta");
      registerCommentCounter(function () {
        setMetaComments(meta, scene ? cachedSceneComments(subject, conspect, scene) : null);
      });
    });
  }

  function registerSceneBadgeCounter(subject, conspect, scene) {
    registerCommentCounter(function () {
      setSceneCommentsBadge(cachedSceneComments(subject, conspect, scene));
    });
  }

  // --- exports ---
  A.commentsAllowed = commentsAllowed;
  A.renderCommentsMount = renderCommentsMount;
  A.mountCommentsWidget = mountCommentsWidget;
  A.destroyCommentsWidget = destroyCommentsWidget;
  Object.defineProperty(A, "commentsCountReader", {
    enumerable: true,
    get: function () { return commentsCountReader; },
    set: function (value) { commentsCountReader = value; },
  });
  Object.defineProperty(A, "commentsIndexStarted", {
    enumerable: true,
    get: function () { return commentsIndexStarted; },
    set: function (value) { commentsIndexStarted = value; },
  });
  Object.defineProperty(A, "commentCounterUpdaters", {
    enumerable: true,
    get: function () { return commentCounterUpdaters; },
    set: function (value) { commentCounterUpdaters = value; },
  });
  A.commentsCounts = commentsCounts;
  A.cachedSceneComments = cachedSceneComments;
  A.cachedConspectComments = cachedConspectComments;
  A.cachedSubjectComments = cachedSubjectComments;
  A.cachedAllComments = cachedAllComments;
  A.commentsCountText = commentsCountText;
  A.renderMetaComments = renderMetaComments;
  A.renderCommentsStat = renderCommentsStat;
  A.renderSceneCommentsBadge = renderSceneCommentsBadge;
  A.setMetaComments = setMetaComments;
  A.setSceneCommentsBadge = setSceneCommentsBadge;
  A.reloadCommentsIndex = reloadCommentsIndex;
  A.ensureCommentsIndex = ensureCommentsIndex;
  A.handleCommentsUpdate = handleCommentsUpdate;
  A.resetCommentCounters = resetCommentCounters;
  A.registerCommentCounter = registerCommentCounter;
  A.refreshCommentCounters = refreshCommentCounters;
  A.registerCommentsStatCounter = registerCommentsStatCounter;
  A.registerSubjectCardCounters = registerSubjectCardCounters;
  A.registerConspectCardCounters = registerConspectCardCounters;
  A.registerSceneRowCounters = registerSceneRowCounters;
  A.registerSceneBadgeCounter = registerSceneBadgeCounter;
})(window);
