(function () {
  "use strict";

  var config = window.SITE_CONFIG || {};
  var identity = window.LEARNING_IDENTITY || null;
  var data = window.LEARNING_DATA || { subjects: [] };
  var contentEl = document.getElementById("content");
  var sidebarEl = document.getElementById("sidebar");
  var commentsWidget = null;
  var STORAGE_PREFIX = identity ? identity.storagePrefix(config) : "";
  var PATCH_IDENTITY = identity ? identity.patchIdentity(config) : null;

  function storageKey(suffix) {
    return identity ? identity.storageKey(config, suffix) : suffix;
  }

  function siteBrand() {
    return identity ? identity.brand(config) : String(config.brand || "");
  }

  // Снимки истории хранят ключи localStorage; после смены namespace их
  // нужно перевести на новые имена, иначе отмена писала бы в старые ключи.
  function currentStorageKey(key) {
    return identity ? identity.remapStorageKey(config, key) : key;
  }

  var STATUS_LABELS = {
    draft: "черновик",
    review: "на проверке",
    published: "опубликован",
    archived: "в архиве",
  };

  var THEME_KEY = storageKey("theme");
  var themeTransitionActive = false;
  var SIDEBAR_KEY = storageKey("sidebarWidth");
  var SIDEBAR_MIN = 180;
  var SIDEBAR_MAX = 480;
  var SIDEBAR_DEFAULT = 280;
  var sidebarWidth = SIDEBAR_DEFAULT;
  var LAYOUT_KEY = storageKey("layoutWidth");
  var LAYOUT_MIN = 720;
  var LAYOUT_MAX = 1800;
  var LAYOUT_DEFAULT = 1200;
  // Совпадает с media query в styles/responsive.css: там же скрыты маркеры.
  var LAYOUT_NARROW = 860;
  var layoutWidth = LAYOUT_DEFAULT;
  var COMMIT_PANEL_SIZE_KEY = storageKey("commitPanelSize");
  var COMMIT_PANEL_WIDTH = 780;
  var COMMIT_PANEL_HEIGHT = 720;
  var COMMIT_PANEL_MIN_WIDTH = 420;
  var COMMIT_PANEL_MIN_HEIGHT = 320;
  // Совпадает с padding: 1rem у .commit-backdrop (html { font-size: 16px }).
  var COMMIT_PANEL_INSET = 32;
  // Совпадает с media query в styles/commit-footer.css: на ≤560px панель занимает весь экран.
  var COMMIT_PANEL_MOBILE = 560;
  var STATUS_KEY = storageKey("statusOverrides");
  var NARRATION_KEY = storageKey("narrationEdits");
  var SCENE_META_KEY = storageKey("sceneMetaEdits");
  var CONSPECT_META_KEY = storageKey("conspectMetaEdits");
  var SUBJECT_META_KEY = storageKey("subjectMetaEdits");
  var CONSPECT_TAGS_KEY = storageKey("conspectTagEdits");
  var LOCAL_SCENES_KEY = storageKey("localScenes");
  var SCENE_ORDER_KEY = storageKey("sceneOrder");
  var REMOVED_SCENES_KEY = storageKey("removedScenes");
  var LOCAL_SUBJECTS_KEY = storageKey("localSubjects");
  var LOCAL_CONSPECTS_KEY = storageKey("localConspects");
  var REMOVED_SUBJECTS_KEY = storageKey("removedSubjects");
  // Скрытые фрагменты живут в localStorage как список файлов, а сами объекты
  // сцен остаются в рантайм-кэше: так их можно вернуть без перезагрузки и
  // сохранить `_orderPrefix`, `_baseOrder` и локальные правки.
  var removedSceneCache = {};
  // Скрытые предметы устроены так же: в localStorage — `dir: true`, а сами
  // объекты предметов с конспектами и фрагментами живут в рантайм-кэше.
  var removedSubjectCache = {};
  var CODE_KEY = storageKey("codeEdits");
  var CODE_STYLE_KEY = storageKey("codeStyle");
  var CODE_STYLES = ["classic", "soft", "contrast"];
  var CODE_STYLE_LABELS = {
    classic: "классический",
    soft: "спокойный",
    contrast: "контрастный",
  };
  // История локальных действий. Одна запись = одно действие пользователя;
  // снимки «до/после» хранятся сырыми строками localStorage, чтобы отмена
  // возвращала и удалённые ключи, и пустые объекты без искажений.
  var HISTORY_KEY = storageKey("actionHistory");
  var REDO_KEY = storageKey("actionRedo");
  var HISTORY_PREFIX = STORAGE_PREFIX ? STORAGE_PREFIX + "." : "";
  var HISTORY_LIMIT = 100;
  var REDO_LIMIT = 50;
  var HISTORY_MAX_BYTES = 400 * 1024;
  // Оформление и служебные ключи историей не отменяются: тема, ширины
  // и стиль подсветки — настройки просмотра, а не правки данных.
  var HISTORY_IGNORED_KEYS = [
    THEME_KEY,
    SIDEBAR_KEY,
    LAYOUT_KEY,
    COMMIT_PANEL_SIZE_KEY,
    CODE_STYLE_KEY,
    HISTORY_KEY,
    REDO_KEY,
  ];
  // Известные ключи правок. Незнакомые ключи с тем же префиксом попадают
  // в снимок автоматически; здесь — только стабильные подписи для них.
  var HISTORY_DATA_KEYS = [
    STATUS_KEY,
    NARRATION_KEY,
    SCENE_META_KEY,
    CODE_KEY,
    CONSPECT_META_KEY,
    CONSPECT_TAGS_KEY,
    LOCAL_SCENES_KEY,
    SCENE_ORDER_KEY,
    REMOVED_SCENES_KEY,
    SUBJECT_META_KEY,
    LOCAL_SUBJECTS_KEY,
    LOCAL_CONSPECTS_KEY,
    REMOVED_SUBJECTS_KEY,
  ];
  var HISTORY_KEY_LABELS = {};
  HISTORY_KEY_LABELS[STATUS_KEY] = { action: "изменён статус", noun: "статус" };
  HISTORY_KEY_LABELS[NARRATION_KEY] = {
    action: "изменена озвучка",
    noun: "озвучка",
  };
  HISTORY_KEY_LABELS[SCENE_META_KEY] = {
    action: "изменены метаданные фрагмента",
    noun: "фрагмент",
  };
  HISTORY_KEY_LABELS[CODE_KEY] = { action: "изменён код", noun: "код" };
  HISTORY_KEY_LABELS[CONSPECT_META_KEY] = {
    action: "изменены заголовок или описание конспекта",
    noun: "конспект",
  };
  HISTORY_KEY_LABELS[CONSPECT_TAGS_KEY] = {
    action: "изменены теги",
    noun: "теги",
  };
  HISTORY_KEY_LABELS[LOCAL_SCENES_KEY] = {
    action: "изменены черновики",
    noun: "черновик",
  };
  HISTORY_KEY_LABELS[SCENE_ORDER_KEY] = {
    action: "изменён порядок",
    noun: "порядок",
  };
  HISTORY_KEY_LABELS[REMOVED_SCENES_KEY] = {
    action: "изменены скрытые фрагменты",
    noun: "скрытые фрагменты",
  };
  HISTORY_KEY_LABELS[SUBJECT_META_KEY] = {
    action: "изменены название или описание предмета",
    noun: "предмет",
  };
  HISTORY_KEY_LABELS[LOCAL_SUBJECTS_KEY] = {
    action: "изменены локальные предметы",
    noun: "предмет",
  };
  HISTORY_KEY_LABELS[LOCAL_CONSPECTS_KEY] = {
    action: "изменены черновики конспектов",
    noun: "конспект",
  };
  HISTORY_KEY_LABELS[REMOVED_SUBJECTS_KEY] = {
    action: "изменены скрытые предметы",
    noun: "скрытые предметы",
  };
  var historyBaseData = null;
  var actionSeq = 0;
  var actionHistoryCache = null;
  var actionRedoCache = null;
  var SCENE_ID_RE = /^[a-z0-9]+(?:_[a-z0-9]+)*$/;
  // id конспекта и предмета: строчная латиница, цифры и дефисы.
  var LOCAL_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  var EDIT_MARK_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';

  function applyTheme(theme) {
    var root = document.documentElement;
    if (theme === "dark" || theme === "light") {
      root.setAttribute("data-theme", theme);
    }
    var button = document.getElementById("theme-toggle");
    var icon = document.getElementById("theme-icon");
    if (button) {
      var dark = root.getAttribute("data-theme") === "dark";
      if (icon) {
        icon.src = dark ? "assets/icons/sun.svg" : "assets/icons/moon.svg";
      }
      button.title = dark ? "Светлая тема" : "Тёмная тема";
      button.setAttribute(
        "aria-label",
        dark ? "Включить светлую тему" : "Включить тёмную тему"
      );
    }
  }

  function attachThemeToggle() {
    var button = document.getElementById("theme-toggle");
    if (!button) {
      return;
    }
    button.addEventListener("click", function (event) {
      if (themeTransitionActive) {
        return;
      }
      var root = document.documentElement;
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      try {
        window.localStorage.setItem(THEME_KEY, next);
      } catch (error) {
        /* приватный режим: тема применится, но не сохранится */
      } finally {
        invalidateStoreKey(THEME_KEY);
      }

      var reduceMotion =
        window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!document.startViewTransition || reduceMotion) {
        applyTheme(next);
        return;
      }

      // Круг раскрывается от точки нажатия (от центра кнопки, если
      // координат события нет, например при нажатии с клавиатуры).
      var rect = button.getBoundingClientRect();
      var x =
        typeof event.clientX === "number" && event.clientX !== 0
          ? event.clientX
          : rect.left + rect.width / 2;
      var y =
        typeof event.clientY === "number" && event.clientY !== 0
          ? event.clientY
          : rect.top + rect.height / 2;
      var radius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      root.style.setProperty("--theme-x", x + "px");
      root.style.setProperty("--theme-y", y + "px");
      root.style.setProperty("--theme-r", radius + "px");

      themeTransitionActive = true;
      var applied = false;
      function applyOnce() {
        if (!applied) {
          applied = true;
          applyTheme(next);
        }
      }
      var transition = document.startViewTransition(applyOnce);
      // Страховка: в редких окружениях колбэк перехода не вызывается.
      var fallback = window.setTimeout(applyOnce, 300);
      // Защита снимается, даже если finished не поддерживается.
      var unlock = function () {
        window.clearTimeout(fallback);
        themeTransitionActive = false;
      };
      if (transition && transition.finished && transition.finished.then) {
        transition.finished.then(unlock, unlock);
      }
      // Страховка, если finished не разрешится (например, переход отменён).
      window.setTimeout(unlock, 1200);
    });
  }

  function updateVersionFooter() {
    var el = document.getElementById("site-version");
    if (!el) {
      return;
    }
    var version = config.version ? esc(String(config.version)) : "";
    if (!version) {
      el.textContent = "неизвестна";
      return;
    }
    var label = "v" + version;
    if (config.owner && config.repo && config.branch) {
      el.innerHTML =
        '<a href="' +
        esc(repoUrl("site/CHANGELOG.md")) +
        '" target="_blank" rel="noopener">' +
        label +
        "</a>";
    } else {
      el.textContent = label;
    }
  }

  // Видимое имя проекта в шапке и подвале. HTML содержит запасной текст на
  // случай, если JS не загрузился; при загрузке значение берётся из config.
  function applySiteBrand() {
    if (identity && typeof identity.applyBrand === "function") {
      identity.applyBrand(document, config);
    }
  }

  function storedNumber(key) {
    try {
      var value = parseInt(window.localStorage.getItem(key), 10);
      return isNaN(value) ? null : value;
    } catch (error) {
      return null;
    }
  }

  // Кэш разобранных значений localStorage: один рендер главной читает те же
  // ключи десятки раз. Значение живёт в кэше до записи, удаления ключа или
  // изменения из другой вкладки. Отсутствующий ключ отмечается отдельным
  // маркером, чтобы не путать его с «ещё не читали».
  var STORE_MISSING = {};
  var storeCache = {};

  function invalidateStoreKey(key) {
    delete storeCache[key];
  }

  function clearStoreCache() {
    storeCache = {};
  }

  function readStore(key) {
    if (Object.prototype.hasOwnProperty.call(storeCache, key)) {
      return storeCache[key] === STORE_MISSING ? {} : storeCache[key];
    }
    try {
      var raw = window.localStorage.getItem(key);
      if (raw === null) {
        // Ключа нет: кэшируем маркер и возвращаем пустой объект, как раньше.
        storeCache[key] = STORE_MISSING;
        return {};
      }
      var parsed = raw ? JSON.parse(raw) : {};
      var value =
        parsed && typeof parsed === "object" && !Array.isArray(parsed)
          ? parsed
          : {};
      storeCache[key] = value;
      return value;
    } catch (error) {
      storeCache[key] = {};
      return {};
    }
  }

  function writeStore(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      /* приватный режим: значение применится, но не сохранится */
    } finally {
      invalidateStoreKey(key);
      scheduleCommitSync();
    }
  }

  // Удаление ключа в обход writeStore: пустой стор не остаётся в localStorage.
  function removeStoreKey(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (error) {
      /* приватный режим: значение применится, но не сохранится */
    } finally {
      invalidateStoreKey(key);
      scheduleCommitSync();
    }
  }

  function effectiveStatus(conspect) {
    var override = readStore(STATUS_KEY)[conspect.dir];
    return override && STATUS_LABELS[override]
      ? override
      : conspect.status || "draft";
  }

  function renderStatusControl(conspect) {
    var current = effectiveStatus(conspect);
    var html = '<div class="status-control"><label for="status-select">Статус конспекта:</label> ';
    html += '<select id="status-select" class="status-select">';
    Object.keys(STATUS_LABELS).forEach(function (key) {
      html +=
        '<option value="' + esc(key) + '"' + (key === current ? " selected" : "") + ">" +
        esc(STATUS_LABELS[key]) +
        "</option>";
    });
    html += "</select>";
    if (current !== (conspect.status || "draft")) {
      html += ' <button type="button" class="button-link" id="status-reset">Сбросить</button>';
    }
    html += "</div>";
    html += '<p class="hint">Статус меняется только в этом браузере. Чтобы изменить его для всех, обновите <code>conspect.json</code> конспекта через pull request.</p>';
    return html;
  }

  function attachStatusControl(subject, conspect) {
    var select = document.getElementById("status-select");
    if (!select) {
      return;
    }
    var baseStatus = conspect.status || "draft";
    select.addEventListener("change", function () {
      var next = select.value;
      performAction(
        {
          type: "status",
          action:
            next === baseStatus
              ? "Сброшен статус конспекта"
              : "Статус конспекта изменён: «" +
                (STATUS_LABELS[next] || next) +
                "»",
          ref: conspectRef(subject, conspect),
        },
        function () {
          var overrides = readStore(STATUS_KEY);
          if (next === baseStatus) {
            delete overrides[conspect.dir];
          } else {
            overrides[conspect.dir] = next;
          }
          writeStore(STATUS_KEY, overrides);
        }
      );
      render();
    });
    var reset = document.getElementById("status-reset");
    if (reset) {
      reset.addEventListener("click", function () {
        performAction(
          {
            type: "status",
            action: "Сброшен статус конспекта",
            ref: conspectRef(subject, conspect),
          },
          function () {
            var overrides = readStore(STATUS_KEY);
            delete overrides[conspect.dir];
            writeStore(STATUS_KEY, overrides);
          }
        );
        render();
      });
    }
  }

  function getConspectMetaEdit(conspect) {
    var edit = readStore(CONSPECT_META_KEY)[conspect.dir];
    return edit && typeof edit === "object" && !Array.isArray(edit) ? edit : {};
  }

  function effectiveConspectTitle(conspect) {
    var edit = getConspectMetaEdit(conspect);
    return typeof edit.title === "string" && edit.title.trim()
      ? edit.title
      : conspect.title;
  }

  function effectiveConspectDescription(conspect) {
    var edit = getConspectMetaEdit(conspect);
    return typeof edit.description === "string" && edit.description.trim()
      ? edit.description
      : conspect.description;
  }

  function hasConspectMetaEdit(conspect) {
    var edit = getConspectMetaEdit(conspect);
    return Object.keys(edit).some(function (key) {
      return typeof edit[key] === "string" && edit[key].trim();
    });
  }

  function storeConspectMeta(conspect, patch) {
    var edits = readStore(CONSPECT_META_KEY);
    var current =
      edits[conspect.dir] && typeof edits[conspect.dir] === "object"
        ? edits[conspect.dir]
        : {};
    Object.keys(patch).forEach(function (key) {
      var value = patch[key];
      if (typeof value !== "string" || !value.trim()) {
        delete current[key];
      } else {
        current[key] = value.trim();
      }
    });
    if (current.title === (conspect.title || "").trim()) {
      delete current.title;
    }
    if (current.description === (conspect.description || "").trim()) {
      delete current.description;
    }
    if (Object.keys(current).length) {
      edits[conspect.dir] = current;
    } else {
      delete edits[conspect.dir];
    }
    writeStore(CONSPECT_META_KEY, edits);
  }

  function getSubjectMetaEdit(subject) {
    var edit = readStore(SUBJECT_META_KEY)[subject.dir];
    return edit && typeof edit === "object" && !Array.isArray(edit) ? edit : {};
  }

  function effectiveSubjectTitle(subject) {
    var edit = getSubjectMetaEdit(subject);
    return typeof edit.title === "string" && edit.title.trim()
      ? edit.title
      : subject.title;
  }

  function effectiveSubjectDescription(subject) {
    var edit = getSubjectMetaEdit(subject);
    return typeof edit.description === "string" && edit.description.trim()
      ? edit.description
      : subject.description;
  }

  function hasSubjectMetaEdit(subject) {
    var edit = getSubjectMetaEdit(subject);
    return Object.keys(edit).some(function (key) {
      return typeof edit[key] === "string" && edit[key].trim();
    });
  }

  function storeSubjectMeta(subject, patch) {
    var edits = readStore(SUBJECT_META_KEY);
    var current =
      edits[subject.dir] && typeof edits[subject.dir] === "object"
        ? edits[subject.dir]
        : {};
    Object.keys(patch).forEach(function (key) {
      var value = patch[key];
      if (typeof value !== "string" || !value.trim()) {
        delete current[key];
      } else {
        current[key] = value.trim();
      }
    });
    if (current.title === (subject.title || "").trim()) {
      delete current.title;
    }
    if (current.description === (subject.description || "").trim()) {
      delete current.description;
    }
    if (Object.keys(current).length) {
      edits[subject.dir] = current;
    } else {
      delete edits[subject.dir];
    }
    writeStore(SUBJECT_META_KEY, edits);
  }

  function normalizeTag(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeTagList(tags) {
    var result = [];
    if (!Array.isArray(tags)) {
      return result;
    }
    tags.forEach(function (tag) {
      var value = normalizeTag(tag);
      if (value) {
        result.push(value);
      }
    });
    return result;
  }

  function sameTagList(left, right) {
    if (left.length !== right.length) {
      return false;
    }
    for (var index = 0; index < left.length; index += 1) {
      if (left[index] !== right[index]) {
        return false;
      }
    }
    return true;
  }

  function storedConspectTags(conspect) {
    var stored = readStore(CONSPECT_TAGS_KEY)[conspect.dir];
    return Array.isArray(stored) ? normalizeTagList(stored) : null;
  }

  function effectiveConspectTags(conspect) {
    var local = storedConspectTags(conspect);
    return local ? local : normalizeTagList(conspect.tags);
  }

  function hasConspectTagEdit(conspect) {
    return storedConspectTags(conspect) !== null;
  }

  function writeTagStore(edits) {
    if (Object.keys(edits).length) {
      writeStore(CONSPECT_TAGS_KEY, edits);
      return;
    }
    // Пустой список конспектов не оставляет ключ в localStorage вовсе.
    removeStoreKey(CONSPECT_TAGS_KEY);
  }

  function storeConspectTags(conspect, tags) {
    var edits = readStore(CONSPECT_TAGS_KEY);
    var next = normalizeTagList(tags);
    if (sameTagList(next, normalizeTagList(conspect.tags))) {
      delete edits[conspect.dir];
    } else {
      edits[conspect.dir] = next;
    }
    writeTagStore(edits);
  }

  function getNarrationEdit(scene) {
    var text = readStore(NARRATION_KEY)[scene.file];
    return typeof text === "string" && text.trim() ? text : null;
  }

  function normalizeCode(value) {
    return String(value === null || value === undefined ? "" : value).replace(
      /\r\n?/g,
      "\n"
    );
  }

  // Сравнение правки с исходником идёт без хвостовых пробелов и переводов
  // строк: иначе один добавленный Enter считался бы правкой.
  function trimCodeEnd(value) {
    return normalizeCode(value).replace(/\s+$/, "");
  }

  function getCodeEdit(scene) {
    var text = readStore(CODE_KEY)[scene.file];
    return typeof text === "string" ? normalizeCode(text) : null;
  }

  function effectiveSceneCode(scene) {
    if (!isLocalScene(scene)) {
      var edit = getCodeEdit(scene);
      if (edit !== null) {
        return edit;
      }
    }
    return normalizeCode(scene.code || "");
  }

  // У черновика оригинала нет: правка живёт прямо в записи localScenes.
  function storeLocalSceneCode(conspect, scene, value) {
    var store = readLocalScenes();
    var list = Array.isArray(store[conspect.dir]) ? store[conspect.dir] : [];
    var found = false;
    for (var index = 0; index < list.length; index += 1) {
      if (list[index] && list[index].id === scene.id) {
        list[index].code = value;
        found = true;
      }
    }
    scene.code = value;
    if (found) {
      writeLocalScenesStore(store);
    }
  }

  function storeSceneCode(conspect, scene, value) {
    var code = normalizeCode(value);
    if (isLocalScene(scene)) {
      storeLocalSceneCode(conspect, scene, code);
      return;
    }
    var edits = readStore(CODE_KEY);
    if (trimCodeEnd(code) === trimCodeEnd(scene.code || "")) {
      delete edits[scene.file];
    } else {
      edits[scene.file] = code;
    }
    writeStore(CODE_KEY, edits);
  }

  function getSceneMetaEdit(scene) {
    var edit = readStore(SCENE_META_KEY)[scene.file];
    return edit && typeof edit === "object" && !Array.isArray(edit) ? edit : {};
  }

  function sceneTitle(scene) {
    var edit = getSceneMetaEdit(scene);
    return typeof edit.title === "string" && edit.title.trim()
      ? edit.title
      : scene.title;
  }

  function sceneSummary(scene) {
    var edit = getSceneMetaEdit(scene);
    return typeof edit.summary === "string" && edit.summary.trim()
      ? edit.summary
      : scene.summary;
  }

  function sceneIdParts(scene) {
    var match = /^(\d{2})_(.+)$/.exec(scene.id || "");
    if (match) {
      return { prefix: match[1] + "_", slug: match[2] };
    }
    return { prefix: "", slug: scene.id || "" };
  }

  function effectiveSceneSlug(scene) {
    var edit = getSceneMetaEdit(scene);
    return typeof edit.id === "string" && SCENE_ID_RE.test(edit.id)
      ? edit.id
      : sceneIdParts(scene).slug;
  }

  // Локальный порядок задаёт префикс поверх исходного из `scene.id`; сам id
  // в данных и имя файла в репозитории при этом не меняются.
  function effectiveScenePrefix(scene) {
    return typeof scene._orderPrefix === "string" && scene._orderPrefix
      ? scene._orderPrefix
      : sceneIdParts(scene).prefix;
  }

  function effectiveSceneId(scene) {
    return effectiveScenePrefix(scene) + effectiveSceneSlug(scene);
  }

  function scenePath(conspect, scene) {
    return conspect.dir + "/scenes/" + effectiveSceneId(scene) + ".py";
  }

  // Порядок фрагментов, заданный перетаскиванием, хранится отдельно от
  // данных: конспект → список `scene.file`. Ключ конспекта удаляется, когда
  // порядок сброшен, а общий ключ — когда списков не осталось (как в
  // writeTagStore и writeLocalScenesStore).
  function readSceneOrders() {
    var store = readStore(SCENE_ORDER_KEY);
    return store && typeof store === "object" && !Array.isArray(store) ? store : {};
  }

  function writeSceneOrderStore(store) {
    var cleaned = {};
    Object.keys(store).forEach(function (dir) {
      var list = store[dir];
      if (!Array.isArray(list)) {
        return;
      }
      var files = list.filter(function (file) {
        return typeof file === "string" && file;
      });
      if (files.length) {
        cleaned[dir] = files;
      }
    });
    if (Object.keys(cleaned).length) {
      writeStore(SCENE_ORDER_KEY, cleaned);
      return;
    }
    removeStoreKey(SCENE_ORDER_KEY);
  }

  function savedSceneOrder(conspect) {
    var list = readSceneOrders()[conspect.dir];
    if (!Array.isArray(list)) {
      return null;
    }
    var files = list.filter(function (file) {
      return typeof file === "string" && file;
    });
    return files.length ? files : null;
  }

  function hasSceneOrder(conspect) {
    return savedSceneOrder(conspect) !== null;
  }

  // Локальная перестановка определяется по фактическому порядку, а не по
  // записи в localStorage: запись может потеряться (очистка хранилища,
  // другая вкладка), а порядок на странице останется изменённым. Исходный
  // порядок задаёт `_baseOrder`, см. site/scene-order.js.
  function sceneOrderChanged(conspect) {
    var orderLib = window.LEARNING_SCENE_ORDER;
    if (orderLib && typeof orderLib.orderChanged === "function") {
      return orderLib.orderChanged(conspect.scenes || []);
    }
    return hasSceneOrder(conspect);
  }

  function storeSceneOrder(conspect, files) {
    var store = readSceneOrders();
    if (Array.isArray(files) && files.length) {
      store[conspect.dir] = files.slice();
    } else {
      delete store[conspect.dir];
    }
    writeSceneOrderStore(store);
  }

  function appendSceneOrderFile(conspect, file) {
    var order = savedSceneOrder(conspect);
    if (!order || order.indexOf(file) !== -1) {
      return;
    }
    order.push(file);
    storeSceneOrder(conspect, order);
  }

  function removeSceneOrderFile(conspect, file) {
    var order = savedSceneOrder(conspect);
    if (!order) {
      return;
    }
    storeSceneOrder(
      conspect,
      order.filter(function (item) {
        return item !== file;
      })
    );
  }

  // Скрытые фрагменты: конспект → список `scene.file`. Ключ конспекта
  // удаляется, когда список опустел, а общий ключ — когда не осталось
  // ни одного списка (как в writeLocalScenesStore и writeSceneOrderStore).
  function readRemovedScenes() {
    var store = readStore(REMOVED_SCENES_KEY);
    return store && typeof store === "object" && !Array.isArray(store) ? store : {};
  }

  function writeRemovedScenesStore(store) {
    var cleaned = {};
    Object.keys(store).forEach(function (dir) {
      var list = store[dir];
      if (!Array.isArray(list)) {
        return;
      }
      var files = list.filter(function (file) {
        return typeof file === "string" && file;
      });
      if (files.length) {
        cleaned[dir] = files;
      }
    });
    if (Object.keys(cleaned).length) {
      writeStore(REMOVED_SCENES_KEY, cleaned);
      return;
    }
    removeStoreKey(REMOVED_SCENES_KEY);
  }

  function removedScenesForConspect(conspect) {
    var store = readRemovedScenes();
    var files = Array.isArray(store[conspect.dir]) ? store[conspect.dir] : [];
    var cache = removedSceneCache[conspect.dir] || {};
    var scenes = [];
    files.forEach(function (file) {
      if (cache[file]) {
        scenes.push(cache[file]);
      }
    });
    return scenes;
  }

  function findRemovedScene(conspect, id) {
    var scenes = removedScenesForConspect(conspect);
    for (var index = 0; index < scenes.length; index += 1) {
      if (effectiveSceneId(scenes[index]) === id) {
        return scenes[index];
      }
    }
    return null;
  }

  // Вызывается после слияния черновиков и применения порядка, но до первого
  // render(): иначе скрытые фрагменты попадут в счётчики, навигацию и ссылки.
  // Список порядка не трогаем, а префиксы оставшихся не пересчитываем —
  // id и пути видимых фрагментов не должны меняться.
  function applyRemovedScenes() {
    var store = readRemovedScenes();
    var dirs = Object.keys(store);
    if (!dirs.length) {
      return;
    }
    dirs.forEach(function (dir) {
      var list = Array.isArray(store[dir]) ? store[dir] : [];
      var conspect = findConspectByDir(dir);
      if (!conspect || !Array.isArray(conspect.scenes)) {
        delete store[dir];
        return;
      }
      var kept = [];
      list.forEach(function (file) {
        if (typeof file !== "string" || !file) {
          return;
        }
        var index = -1;
        for (var i = 0; i < conspect.scenes.length; i += 1) {
          if (conspect.scenes[i].file === file) {
            index = i;
            break;
          }
        }
        // Файла больше нет в data.js — запись устарела, возвращать нечего.
        if (index === -1) {
          return;
        }
        if (!removedSceneCache[dir]) {
          removedSceneCache[dir] = {};
        }
        removedSceneCache[dir][file] = conspect.scenes[index];
        conspect.scenes.splice(index, 1);
        kept.push(file);
      });
      if (kept.length) {
        store[dir] = kept;
      } else {
        delete store[dir];
      }
    });
    writeRemovedScenesStore(store);
  }

  // Скрытые предметы: в localStorage лежит объект `dir: true`
  // (например, `{"data/mathematics": true}`), а сами объекты предметов
  // остаются в рантайм-кэше — так их можно вернуть без перезагрузки вместе
  // с конспектами, фрагментами и локальными правками.
  function readRemovedSubjects() {
    var store = readStore(REMOVED_SUBJECTS_KEY);
    return store && typeof store === "object" && !Array.isArray(store) ? store : {};
  }

  // Пустой стор удаляет ключ, как writeRemovedScenesStore.
  function writeRemovedSubjectsStore(store) {
    var cleaned = {};
    Object.keys(store).forEach(function (dir) {
      if (store[dir] === true) {
        cleaned[dir] = true;
      }
    });
    if (Object.keys(cleaned).length) {
      writeStore(REMOVED_SUBJECTS_KEY, cleaned);
      return;
    }
    removeStoreKey(REMOVED_SUBJECTS_KEY);
  }

  function findSubjectByDir(dir) {
    return (
      data.subjects.find(function (subject) {
        return subject.dir === dir;
      }) || null
    );
  }

  function findRemovedSubject(id) {
    var dirs = Object.keys(removedSubjectCache);
    for (var i = 0; i < dirs.length; i += 1) {
      var subject = removedSubjectCache[dirs[i]];
      if (subject && subject.id === id) {
        return subject;
      }
    }
    return null;
  }

  // Список для секции «Скрытые предметы»: по названию, как предметы в data.js.
  function removedSubjectEntries() {
    return Object.keys(removedSubjectCache)
      .map(function (dir) {
        return { dir: dir, subject: removedSubjectCache[dir] };
      })
      .filter(function (entry) {
        return !!entry.subject;
      })
      .sort(function (a, b) {
        var left = a.subject.title.toLowerCase();
        var right = b.subject.title.toLowerCase();
        if (left < right) {
          return -1;
        }
        if (left > right) {
          return 1;
        }
        return 0;
      });
  }

  // Вызывается до первого render() после слияния локальных данных и
  // скрытия фрагментов: скрытые предметы не должны попасть в счётчики и
  // навигацию. Конспекты и их локальные правки не трогаем.
  function applyRemovedSubjects() {
    var store = readRemovedSubjects();
    var dirs = Object.keys(store);
    if (!dirs.length) {
      return;
    }
    dirs.forEach(function (dir) {
      if (store[dir] !== true) {
        delete store[dir];
        return;
      }
      var subject = findSubjectByDir(dir);
      // Локальный предмет скрыть нельзя: он удаляется из localSubjects.
      if (!subject || subject.local) {
        delete store[dir];
        return;
      }
      removedSubjectCache[dir] = subject;
      var index = data.subjects.indexOf(subject);
      if (index !== -1) {
        data.subjects.splice(index, 1);
      }
    });
    writeRemovedSubjectsStore(store);
  }

  function hideSubject(subject) {
    var store = readRemovedSubjects();
    store[subject.dir] = true;
    writeRemovedSubjectsStore(store);
    removedSubjectCache[subject.dir] = subject;
    var index = data.subjects.indexOf(subject);
    if (index !== -1) {
      data.subjects.splice(index, 1);
    }
    setSceneHash("#/");
    render();
    window.scrollTo(0, 0);
  }

  function deleteLocalSubject(subject) {
    // Локальный предмет — владелец своих конспектов и фрагментов: вместе
    // с ним чистятся все локальные данные внутри его `dir`.
    cleanLocalSubjectData(subject);
    var store = readLocalSubjects();
    delete store[subject.id];
    writeLocalSubjectsStore(store);
    var index = data.subjects.indexOf(subject);
    if (index !== -1) {
      data.subjects.splice(index, 1);
    }
    setSceneHash("#/");
    render();
    window.scrollTo(0, 0);
  }

  function restoreRemovedSubject(dir) {
    var subject = removedSubjectCache[dir];
    if (!subject) {
      return;
    }
    var store = readRemovedSubjects();
    delete store[dir];
    writeRemovedSubjectsStore(store);
    delete removedSubjectCache[dir];
    // Возвращаем предмет на место по названию: data.js сортирует предметы по
    // заголовку, а локальные всегда идут в конце.
    var index = data.subjects.length;
    var title = subject.title.toLowerCase();
    for (var i = 0; i < data.subjects.length; i += 1) {
      var current = data.subjects[i];
      if (current.local) {
        index = i;
        break;
      }
      if (current.title.toLowerCase() > title) {
        index = i;
        break;
      }
    }
    data.subjects.splice(index, 0, subject);
    render();
  }

  function hideScene(subject, conspect, scene) {
    var store = readRemovedScenes();
    var list = Array.isArray(store[conspect.dir]) ? store[conspect.dir] : [];
    if (list.indexOf(scene.file) === -1) {
      list.push(scene.file);
    }
    store[conspect.dir] = list;
    writeRemovedScenesStore(store);
    if (!removedSceneCache[conspect.dir]) {
      removedSceneCache[conspect.dir] = {};
    }
    removedSceneCache[conspect.dir][scene.file] = scene;
    var index = conspect.scenes.indexOf(scene);
    if (index !== -1) {
      conspect.scenes.splice(index, 1);
    }
    // Порядок и префиксы остальных не пересчитываются: applySceneOrder здесь
    // не вызывается, иначе у видимых фрагментов сменились бы id и пути.
    setSceneHash(conspectHref(subject, conspect));
    render();
  }

  function restoreRemovedScene(conspect, file) {
    var cache = removedSceneCache[conspect.dir] || {};
    var scene = cache[file];
    if (!scene) {
      return;
    }
    var store = readRemovedScenes();
    var list = Array.isArray(store[conspect.dir]) ? store[conspect.dir] : [];
    list = list.filter(function (item) {
      return item !== file;
    });
    if (list.length) {
      store[conspect.dir] = list;
    } else {
      delete store[conspect.dir];
    }
    writeRemovedScenesStore(store);
    delete cache[file];
    if (!Object.keys(cache).length) {
      delete removedSceneCache[conspect.dir];
    }
    conspect.scenes.push(scene);
    // Если порядок задан и файла в нём почему-то нет, вставляем на место,
    // которое фрагмент занимал по `_orderPrefix`, иначе — в конец.
    var order = savedSceneOrder(conspect);
    if (order && order.indexOf(file) === -1) {
      var position = parseInt(scene._orderPrefix, 10);
      if (isNaN(position) || position < 0 || position > order.length) {
        position = order.length;
      }
      order.splice(position, 0, file);
      storeSceneOrder(conspect, order);
    }
    applySceneOrder(conspect);
    render();
  }

  function padScenePrefix(index) {
    var value = String(index);
    while (value.length < 2) {
      value = "0" + value;
    }
    return value + "_";
  }

  // Исходный порядок из `data.js` запоминается один раз на фрагмент: он нужен,
  // чтобы сброс порядка вернул данные на место, а не оставил текущую
  // перестановку. Черновики, добавленные позже, получают место в конце.
  function captureBaseOrder(conspect) {
    var scenes = conspect.scenes || [];
    var max = -1;
    scenes.forEach(function (scene) {
      if (typeof scene._baseOrder === "number" && scene._baseOrder > max) {
        max = scene._baseOrder;
      }
    });
    scenes.forEach(function (scene) {
      if (typeof scene._baseOrder !== "number") {
        max += 1;
        scene._baseOrder = max;
      }
    });
  }

  function applySceneOrder(conspect) {
    if (!conspect || !Array.isArray(conspect.scenes)) {
      return;
    }
    captureBaseOrder(conspect);
    var order = savedSceneOrder(conspect);
    if (order) {
      var positions = {};
      order.forEach(function (file, index) {
        if (!Object.prototype.hasOwnProperty.call(positions, file)) {
          positions[file] = index;
        }
      });
      conspect.scenes.sort(function (left, right) {
        var leftIndex = Object.prototype.hasOwnProperty.call(positions, left.file)
          ? positions[left.file]
          : Infinity;
        var rightIndex = Object.prototype.hasOwnProperty.call(positions, right.file)
          ? positions[right.file]
          : Infinity;
        if (leftIndex !== rightIndex) {
          return leftIndex - rightIndex;
        }
        return left._baseOrder - right._baseOrder;
      });
      conspect.scenes.forEach(function (scene, index) {
        scene._orderPrefix = padScenePrefix(index);
      });
      return;
    }
    conspect.scenes.sort(function (left, right) {
      return left._baseOrder - right._baseOrder;
    });
    conspect.scenes.forEach(function (scene) {
      delete scene._orderPrefix;
    });
  }

  function applyAllSceneOrders() {
    data.subjects.forEach(function (subject) {
      (subject.conspectuses || []).forEach(applySceneOrder);
    });
  }

  function hasSceneMetaEdit(scene) {
    var edit = getSceneMetaEdit(scene);
    return Object.keys(edit).some(function (key) {
      return typeof edit[key] === "string" && edit[key].trim();
    });
  }

  function storeSceneMeta(scene, patch) {
    var edits = readStore(SCENE_META_KEY);
    var current =
      edits[scene.file] && typeof edits[scene.file] === "object"
        ? edits[scene.file]
        : {};
    Object.keys(patch).forEach(function (key) {
      var value = patch[key];
      if (typeof value !== "string" || !value.trim()) {
        delete current[key];
      } else {
        current[key] = value.trim();
      }
    });
    if (current.title === (scene.title || "").trim()) {
      delete current.title;
    }
    if (current.summary === (scene.summary || "").trim()) {
      delete current.summary;
    }
    if (current.id === sceneIdParts(scene).slug) {
      delete current.id;
    }
    if (Object.keys(current).length) {
      edits[scene.file] = current;
    } else {
      delete edits[scene.file];
    }
    writeStore(SCENE_META_KEY, edits);
  }

  function legacyCopyText(text) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (error) {
      ok = false;
    }
    document.body.removeChild(area);
    return ok;
  }

  function copyTextToClipboard(text, onDone, onFail) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(onDone, function () {
        if (legacyCopyText(text)) {
          onDone();
        } else if (onFail) {
          onFail();
        }
      });
    } else if (legacyCopyText(text)) {
      onDone();
    } else if (onFail) {
      onFail();
    }
  }

  function fencedCode(text) {
    var fence = "```";
    while (text.indexOf(fence) !== -1) {
      fence += "`";
    }
    return fence + "\n" + String(text).replace(/\s+$/, "") + "\n" + fence;
  }

  function buildScenePrompt(subject, conspect, scene, wish) {
    var narration = getNarrationEdit(scene) || scene.narration || "";
    var local = isLocalScene(scene);
    var source = effectiveSceneCode(scene);
    var defaultTask = local
      ? "Составь фрагмент с нуля: одна сцена Manim, словарь `SCENE_META` с `title`, `summary` и `narration`, без побочных эффектов на уровне модуля."
      : "Допишите здесь пожелание к правке. Если пожелания нет — предложи улучшения фрагмента и объясни их.";
    var task = wish && wish.trim() ? wish.trim() : defaultTask;

    var locationLines = [
      "- Репозиторий: " + repoHomeUrl(),
      "- Предмет: " + effectiveSubjectTitle(subject) + " (`" + subject.dir + "`)",
      "- Конспект: " + effectiveConspectTitle(conspect) + " (`" + conspect.dir + "`)",
      "- Фрагмент: " + sceneTitle(scene) + " — `" + scenePath(conspect, scene) + "`",
      "- Класс сцены: `" + (scene.class || "Scene") + "`",
      "- Краткое описание: " + (sceneSummary(scene) || "не задано"),
      "- Текст озвучки: " + (narration || "не задан"),
    ];
    if (local) {
      locationLines.push(
        "- Статус: локальный черновик в браузере, файла в репозитории ещё нет"
      );
    }

    var lines = [
      "# Контекст для работы с фрагментом видео-конспекта",
      "",
      "Ты — ИИ-ассистент проекта **" + siteBrand() + "**: открытая база учебных",
      "видео-конспектов на Manim. Один конспект разбит на независимые фрагменты,",
      "каждый фрагмент — отдельный Python-файл с одной сценой Manim.",
      "",
      "## Где находится фрагмент",
      "",
    ]
      .concat(locationLines)
      .concat([
        "",
        "## Текущий исходник фрагмента",
        "",
        local && !source.trim()
          ? "Исходника ещё нет: файл не создан в репозитории, фрагмент нужно составить с нуля."
          : fencedCode(source),
        "",
        "## Правила правки",
        "",
        "1. Меняй только этот файл — остальные фрагменты независимы.",
        "2. Сохрани ровно один класс-наследник `Scene` и словарь `SCENE_META`",
        "   с литеральными строками (`title`, `summary`, `narration`).",
        "3. Если меняется смысл фрагмента — обнови `summary` и `narration`.",
        "4. Кириллица выводится через `Text`/`Markdown`, формулы — `MathTex`.",
        "5. Никаких побочных эффектов на уровне модуля, сетевых запросов и",
        "   абсолютных путей: сцена должна оставаться самодостаточной.",
        "6. Не переименовывай файл и id фрагмента, не меняй порядок сцен.",
        "7. Стиль: UTF-8, LF, 4 пробела, осмысленные имена объектов.",
        "8. Не утверждай, что видео отрендерено, если рендер не запускался.",
        "",
        "## Проверки после правки",
        "",
        fencedCode("python tools/check_data.py\npython tools/build_site.py"),
        "",
        "## Задача",
        "",
        task,
        "",
        "## Формат ответа",
        "",
        "1. Кратко: что и почему изменено.",
        "2. Полный код файла после правки.",
        "3. Какие проверки запущены и с каким результатом.",
        "",
      ]);
    return lines.join("\n");
  }

  // Панель промпта — модальный диалог по центру экрана. Подложка
  // .prompt-backdrop занимает весь вьюпорт и центрирует .prompt-panel по
  // обеим осям; по умолчанию подложка и панель скрыты атрибутом hidden.
  // Кнопка в строке заголовка — единственный видимый вход в неё, поэтому
  // весь прежний блок .prompt-tools (пожелание, статус, копирование и
  // предпросмотр) переехал сюда целиком, без изменения id и логики.
  var PROMPT_PANEL_OPEN_LABEL = "Открыть панель промпта для нейросети";
  var PROMPT_PANEL_CLOSE_LABEL = "Закрыть панель промпта для нейросети";
  var PROMPT_PANEL_OPEN_HINT =
    "Открыть панель с промптом для нейросети. Escape закрывает панель и возвращает фокус на кнопку.";
  var PROMPT_PANEL_CLOSE_HINT =
    "Закрыть панель промпта для нейросети. Escape тоже закрывает её.";
  var PROMPT_PANEL_ICON_SVG =
    '<svg class="icon-button-icon icon-button-icon-main" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M10 3.5l1.6 4.4 4.4 1.6-4.4 1.6L10 15.5l-1.6-4.4L4 9.5l4.4-1.6z"/><path d="M18.5 14v5"/><path d="M16 16.5h5"/><path d="M5.5 17v3"/><path d="M4 18.5h3"/></svg>';
  var PROMPT_PANEL_CLOSE_ICON_SVG =
    '<svg class="icon-button-icon icon-button-icon-alt" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
  var PROMPT_PANEL_X_SVG =
    '<svg class="icon-button-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

  function renderPromptToggle() {
    return (
      '<button type="button" class="icon-button scene-ai-toggle" id="scene-ai-toggle" ' +
      'aria-controls="prompt-panel" aria-expanded="false" ' +
      'aria-label="' + esc(PROMPT_PANEL_OPEN_LABEL) + '" ' +
      'title="' + esc(PROMPT_PANEL_OPEN_LABEL) + '" ' +
      'data-longhint="' + esc(PROMPT_PANEL_OPEN_HINT) + '">' +
      PROMPT_PANEL_ICON_SVG +
      PROMPT_PANEL_CLOSE_ICON_SVG +
      "</button>"
    );
  }

  function renderPromptTools(subject, conspect, scene) {
    var hint = isLocalScene(scene)
      ? "Копирует контекст черновика: проект, путь, метаданные, озвучку и правила. Без пожелания в блоке «Задача» будет просьба составить фрагмент с нуля."
      : "Копирует контекст фрагмента: проект, путь, метаданные, озвучку и текущий код; внизу промпта — блок «Задача» с вашим пожеланием.";
    return (
      '<div class="prompt-backdrop" id="prompt-backdrop" hidden>' +
      '<aside class="prompt-panel" id="prompt-panel" role="dialog" aria-modal="true" ' +
      'aria-labelledby="prompt-panel-title" hidden>' +
      '<div class="prompt-panel-head">' +
      '<h2 id="prompt-panel-title">Промпт для нейросети</h2>' +
      '<button type="button" class="icon-button prompt-panel-close" id="prompt-panel-close" ' +
      'aria-label="' + esc(PROMPT_PANEL_CLOSE_LABEL) + '" title="Закрыть">' +
      PROMPT_PANEL_X_SVG +
      "</button>" +
      "</div>" +
      '<div class="prompt-panel-body">' +
      '<div class="prompt-wish-field">' +
      '<label class="prompt-wish-label" for="prompt-wish">Пожелание к правке (необязательно)</label>' +
      '<textarea id="prompt-wish" class="prompt-wish" rows="2" placeholder="Например: сделай подписи крупнее и добавь пример с расходящейся последовательностью"></textarea>' +
      "</div>" +
      '<p class="narration-actions">' +
      '<span id="prompt-status" class="hint" role="status"></span>' +
      '<button type="button" class="button" id="copy-prompt" data-longhint="' + esc(hint) +
      '">Скопировать промпт для нейросети</button>' +
      "</p>" +
      '<details class="prompt-preview"><summary>Показать текст промпта</summary><pre><code id="prompt-preview"></code></pre></details>' +
      "</div>" +
      "</aside>" +
      "</div>"
    );
  }

  function attachPromptTools(subject, conspect, scene) {
    attachPromptPanel();
    var copyButton = document.getElementById("copy-prompt");
    var wishInput = document.getElementById("prompt-wish");
    var preview = document.getElementById("prompt-preview");
    var status = document.getElementById("prompt-status");
    if (!copyButton || !wishInput || !preview) {
      return;
    }

    function refreshPreview() {
      preview.textContent = buildScenePrompt(subject, conspect, scene, wishInput.value);
    }

    refreshPreview();
    wishInput.addEventListener("input", refreshPreview);
    wishInput.addEventListener("input", function () {
      fitPromptWishHeight(wishInput);
    });

    copyButton.addEventListener("click", function () {
      var prompt = buildScenePrompt(subject, conspect, scene, wishInput.value);
      copyTextToClipboard(
        prompt,
        function () {
          if (status) {
            status.textContent = "Промпт скопирован — вставьте его в нейросеть.";
          }
          var original = copyButton.textContent;
          copyButton.textContent = "Скопировано";
          window.setTimeout(function () {
            copyButton.textContent = original;
          }, 1500);
        },
        function () {
          if (status) {
            status.textContent = "Браузер не дал доступ к буферу — текст открыт ниже, скопируйте вручную.";
          }
          var details = document.querySelector(".prompt-preview");
          if (details) {
            details.open = true;
          }
        }
      );
    });
  }

  // Состояние открытой панели живёт, пока не перерисован маршрут: закрытие
  // и повторное открытие не пересоздают разметку, поэтому текст в textarea
  // и раскрытый предпросмотр сохраняются. Глобальные слушатели ставятся
  // только на время открытия и снимаются в closePromptPanel/resetPromptPanel.
  var promptPanelState = null;

  function syncPromptPanelToggle(button, active) {
    if (!button) {
      return;
    }
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-expanded", active ? "true" : "false");
    button.setAttribute(
      "aria-label",
      active ? PROMPT_PANEL_CLOSE_LABEL : PROMPT_PANEL_OPEN_LABEL
    );
    button.title = active ? PROMPT_PANEL_CLOSE_LABEL : PROMPT_PANEL_OPEN_LABEL;
    button.setAttribute(
      "data-longhint",
      active ? PROMPT_PANEL_CLOSE_HINT : PROMPT_PANEL_OPEN_HINT
    );
  }

  function promptPanelFocusable() {
    var panel = promptPanelState && promptPanelState.panel;
    if (!panel) {
      return [];
    }
    var nodes = panel.querySelectorAll(
      'button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])'
    );
    var list = [];
    Array.prototype.forEach.call(nodes, function (node) {
      if (node.disabled || node.hidden) {
        return;
      }
      var rects = node.getClientRects ? node.getClientRects() : [];
      if (!rects.length) {
        return;
      }
      list.push(node);
    });
    return list;
  }

  function onPromptPanelKeydown(event) {
    if (!promptPanelState || !promptPanelState.open || event.defaultPrevented) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      closePromptPanel({ focus: true });
      return;
    }
    if (event.key !== "Tab") {
      return;
    }
    // Модальный диалог: Tab и Shift+Tab не выходят за пределы панели.
    var list = promptPanelFocusable();
    if (!list.length) {
      event.preventDefault();
      return;
    }
    var first = list[0];
    var last = list[list.length - 1];
    var active = document.activeElement;
    var inside = list.indexOf(active) !== -1;
    if (event.shiftKey) {
      if (!inside || active === first) {
        event.preventDefault();
        last.focus();
      }
      return;
    }
    if (!inside || active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  // Закрытие по подложке: учитываем именно pointerdown, начавшийся на ней.
  // Клик, порождённый выделением текста из панели с отпусканием на подложке,
  // имеет target === backdrop, но закрывать панель не должен.
  function onPromptPanelPointerDown(event) {
    if (!promptPanelState || !promptPanelState.open) {
      return;
    }
    promptPanelState.backdropPressed = event.target === promptPanelState.backdrop;
  }

  function onPromptPanelClick(event) {
    var state = promptPanelState;
    if (!state || !state.open) {
      return;
    }
    var pressedOnBackdrop = state.backdropPressed;
    state.backdropPressed = false;
    if (event.target !== state.backdrop) {
      return;
    }
    // detail === 0 — программный/клавиатурный click без pointerdown.
    if (event.detail !== 0 && !pressedOnBackdrop) {
      return;
    }
    closePromptPanel({ focus: true });
  }

  // Ширина классического скроллбара: после overflow: hidden у body полоса
  // исчезает, поэтому её ширину измеряют заранее и компенсируют отступом.
  function promptPanelScrollbarWidth() {
    return Math.max(0, window.innerWidth - document.documentElement.clientWidth);
  }

  function promptPanelLockPageScroll() {
    document.documentElement.style.setProperty(
      "--prompt-scrollbar-w",
      promptPanelScrollbarWidth() + "px"
    );
    document.body.classList.add("prompt-panel-open");
  }

  function promptPanelUnlockPageScroll() {
    document.body.classList.remove("prompt-panel-open");
    document.documentElement.style.removeProperty("--prompt-scrollbar-w");
  }

  function addPromptPanelDocumentListeners() {
    document.addEventListener("keydown", onPromptPanelKeydown, false);
    document.addEventListener("pointerdown", onPromptPanelPointerDown, false);
    document.addEventListener("click", onPromptPanelClick, false);
    window.addEventListener("resize", onPromptPanelResize, false);
  }

  function removePromptPanelDocumentListeners() {
    document.removeEventListener("keydown", onPromptPanelKeydown, false);
    document.removeEventListener("pointerdown", onPromptPanelPointerDown, false);
    document.removeEventListener("click", onPromptPanelClick, false);
    window.removeEventListener("resize", onPromptPanelResize, false);
  }

  // Textarea пожелания растёт по строкам до max-height из CSS: обычно у поля
  // нет собственного скроллбара, а высота панели следует за содержимым.
  // Скрытая панель имеет display: none (offsetHeight и scrollHeight — нули),
  // поэтому до изменения высоты проверяем, что поле реально отрисовано.
  function fitPromptWishHeight(input) {
    if (!input || !input.getClientRects().length) {
      return;
    }
    input.style.height = "auto";
    // При border-box scrollHeight не включает рамку: без её прибавки поле
    // оказывалось бы на 2px ниже содержимого и показывало лишний скроллбар.
    var border = input.offsetHeight - input.clientHeight;
    input.style.height = input.scrollHeight + border + "px";
  }

  // При изменении ширины окна строки textarea переносятся заново. Без
  // пересчёта прежняя инлайн-высота оставила бы полю собственный скроллбар
  // вместо прокрутки тела панели. Позиционирование панели от resize не зависит.
  function onPromptPanelResize() {
    fitPromptWishHeight(document.getElementById("prompt-wish"));
  }

  function openPromptPanel() {
    var state = promptPanelState;
    if (!state || state.open) {
      return;
    }
    state.open = true;
    state.backdropPressed = false;
    promptPanelLockPageScroll();
    state.backdrop.hidden = false;
    state.panel.hidden = false;
    syncPromptPanelToggle(state.toggle, true);
    addPromptPanelDocumentListeners();
    // Фокус сразу в textarea: продолжать ввод пожелания можно без лишнего Tab.
    var wishInput = document.getElementById("prompt-wish");
    if (wishInput) {
      wishInput.focus({ preventScroll: true });
      fitPromptWishHeight(wishInput);
    }
  }

  function closePromptPanel(options) {
    var state = promptPanelState;
    if (!state || !state.open) {
      return;
    }
    state.open = false;
    state.backdropPressed = false;
    state.backdrop.hidden = true;
    state.panel.hidden = true;
    syncPromptPanelToggle(state.toggle, false);
    removePromptPanelDocumentListeners();
    promptPanelUnlockPageScroll();
    if (options && options.focus && state.toggle && state.toggle.isConnected) {
      state.toggle.focus({ preventScroll: true });
    }
  }

  // Вызывается из renderRoute до замены DOM: снимает открытое состояние,
  // слушатели и не возвращает фокус на исчезающую кнопку.
  function resetPromptPanel() {
    if (!promptPanelState) {
      return;
    }
    removePromptPanelDocumentListeners();
    promptPanelState.open = false;
    promptPanelState.backdropPressed = false;
    promptPanelState.backdrop.hidden = true;
    promptPanelState.panel.hidden = true;
    syncPromptPanelToggle(promptPanelState.toggle, false);
    promptPanelUnlockPageScroll();
    promptPanelState = null;
  }

  function attachPromptPanel() {
    var backdrop = document.getElementById("prompt-backdrop");
    var panel = document.getElementById("prompt-panel");
    var toggle = document.getElementById("scene-ai-toggle");
    if (!backdrop || !panel || !toggle) {
      return;
    }
    promptPanelState = {
      backdrop: backdrop,
      panel: panel,
      toggle: toggle,
      open: false,
      backdropPressed: false,
    };
    syncPromptPanelToggle(toggle, false);
    toggle.addEventListener("click", function () {
      if (promptPanelState && promptPanelState.open) {
        closePromptPanel({ focus: true });
      } else {
        openPromptPanel();
      }
    });
    var closeButton = document.getElementById("prompt-panel-close");
    if (closeButton) {
      closeButton.addEventListener("click", function () {
        closePromptPanel({ focus: true });
      });
    }
  }

  function renderNarration(scene) {
    var localText = getNarrationEdit(scene);
    var original = scene.narration || "";
    var text = localText || original;
    var editHint = text
      ? "Двойной клик — редактировать; клик вне или Ctrl+Enter — сохранить, Escape — отменить. Правка останется только в этом браузере."
      : "Двойной клик — добавить текст; клик вне или Ctrl+Enter — сохранить, Escape — отменить. Правка останется только в этом браузере.";
    var html = '<section id="narration-section"><h2>Текст озвучки</h2>';

    html += '<div class="narration-block">';
    if (text) {
      html += '<button type="button" class="button-link narration-copy" id="narration-copy" title="Скопировать текст озвучки">Копировать</button>';
    }
    html += '<blockquote class="narration' + (text ? "" : " narration-empty") + '" id="narration-text" tabindex="0" ' +
      'data-longhint="' + esc(editHint) + '" ' +
      'aria-label="Текст озвучки. Двойной клик — редактировать."' +
      (text ? "" : ' data-placeholder="Двойной клик, чтобы добавить текст озвучки"') +
      ">" + esc(text) + "</blockquote>";
    html += "</div>";

    if (localText) {
      html += '<div class="local-notice">' +
        '<p class="local-hint">Изменена — в репозитории остался исходный текст.</p>' +
        '<button type="button" class="button-link" id="narration-reset">Вернуть оригинал</button>' +
        "</div>";
      if (original) {
        html += '<details class="narration-original"><summary>Оригинал из файла</summary>' +
          '<blockquote class="narration">' + esc(original) + "</blockquote></details>";
      }
    }

    html += "</section>";
    return html;
  }

  function setNarrationText(element, text) {
    if (text) {
      element.innerText = text;
    } else {
      element.textContent = "";
    }
  }

  function attachNarrationEditing(subject, conspect, quote, scene) {
    function begin() {
      if (quote.isContentEditable) {
        return;
      }
      var original = (quote.innerText || "").replace(/\r\n/g, "\n").trim();
      var cancelled = false;
      var finished = false;

      quote.setAttribute("contenteditable", "plaintext-only");
      quote.classList.add("is-editing");
      quote.focus({ preventScroll: true });

      function onKey(event) {
        if (event.key === "Escape") {
          event.preventDefault();
          cancelled = true;
          quote.blur();
        } else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          quote.blur();
        }
      }

      function finish() {
        if (finished) {
          return;
        }
        finished = true;
        var value = (quote.innerText || "").replace(/\r\n/g, "\n").trim();
        quote.removeEventListener("keydown", onKey);
        quote.removeAttribute("contenteditable");
        quote.classList.remove("is-editing");
        if (cancelled || !value) {
          setNarrationText(quote, original);
          return;
        }
        var baseText = (scene.narration || "").trim();
        performAction(
          {
            type: "narration",
            action:
              value === baseText
                ? "Возвращён исходный текст озвучки"
                : baseText
                ? "Изменён текст озвучки"
                : "Добавлен текст озвучки",
            ref: sceneRef(subject, conspect, scene),
          },
          function () {
            var edits = readStore(NARRATION_KEY);
            if (value !== baseText) {
              edits[scene.file] = value;
            } else {
              delete edits[scene.file];
            }
            writeStore(NARRATION_KEY, edits);
          }
        );
        setNarrationText(quote, value);
        window.setTimeout(render, 60);
      }

      quote.addEventListener("keydown", onKey);
      quote.addEventListener("blur", finish, { once: true });
    }

    quote.addEventListener("dblclick", function (event) {
      event.preventDefault();
      begin();
    });
    quote.addEventListener("keydown", function (event) {
      if (
        !quote.isContentEditable &&
        (event.key === "Enter" || event.key === "F2")
      ) {
        event.preventDefault();
        begin();
      }
    });
  }

  function attachNarrationTools(subject, conspect, scene) {
    var section = document.getElementById("narration-section");
    if (!section) {
      return;
    }

    function flash(button, message) {
      var original = button.textContent;
      button.textContent = message;
      window.setTimeout(function () {
        button.textContent = original;
      }, 1500);
    }

    var copyButton = document.getElementById("narration-copy");
    if (copyButton) {
      copyButton.addEventListener("click", function () {
        var text = getNarrationEdit(scene) || scene.narration || "";
        copyTextToClipboard(
          text,
          function () {
            flash(copyButton, "Скопировано");
          },
          function () {
            window.prompt("Скопируйте текст озвучки:", text);
          }
        );
      });
    }

    var resetButton = document.getElementById("narration-reset");
    if (resetButton) {
      resetButton.addEventListener("click", function () {
        performAction(
          {
            type: "narration",
            action: "Возвращён исходный текст озвучки",
            ref: sceneRef(subject, conspect, scene),
          },
          function () {
            var edits = readStore(NARRATION_KEY);
            delete edits[scene.file];
            writeStore(NARRATION_KEY, edits);
          }
        );
        render();
      });
    }

    var quote = document.getElementById("narration-text");
    if (quote) {
      attachNarrationEditing(subject, conspect, quote, scene);
    }
  }

  function applySidebarWidth(px, persist) {
    var root = document.documentElement;
    sidebarWidth = Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(px)));
    root.style.setProperty("--sidebar-w", sidebarWidth + "px");
    var resizer = document.getElementById("sidebar-resizer");
    if (resizer) {
      resizer.setAttribute("aria-valuenow", String(sidebarWidth));
    }
    if (persist) {
      try {
        window.localStorage.setItem(SIDEBAR_KEY, String(sidebarWidth));
      } catch (error) {
        /* приватный режим: ширина применится, но не сохранится */
      } finally {
        invalidateStoreKey(SIDEBAR_KEY);
      }
    }
    return sidebarWidth;
  }

  function attachSidebarResize() {
    var resizer = document.getElementById("sidebar-resizer");
    var layout = document.querySelector(".layout");
    if (!resizer || !layout) {
      return;
    }
    var saved = storedNumber(SIDEBAR_KEY);
    if (saved) {
      applySidebarWidth(saved, false);
    }

    var active = false;
    var baseLeft = 0;

    resizer.addEventListener("pointerdown", function (event) {
      active = true;
      baseLeft = layout.getBoundingClientRect().left;
      try {
        resizer.setPointerCapture(event.pointerId);
      } catch (error) {
        /* захват указателя может не поддерживаться */
      }
      resizer.classList.add("dragging");
      document.body.classList.add("sidebar-resizing");
      event.preventDefault();
    });

    resizer.addEventListener("pointermove", function (event) {
      if (!active) {
        return;
      }
      applySidebarWidth(event.clientX - baseLeft, false);
    });

    function stopDrag(event) {
      if (!active) {
        return;
      }
      active = false;
      resizer.classList.remove("dragging");
      document.body.classList.remove("sidebar-resizing");
      try {
        resizer.releasePointerCapture(event.pointerId);
      } catch (error) {
        /* указатель уже отпущен */
      }
      applySidebarWidth(sidebarWidth, true);
    }

    resizer.addEventListener("pointerup", stopDrag);
    resizer.addEventListener("pointercancel", stopDrag);
    resizer.addEventListener("dblclick", function () {
      applySidebarWidth(SIDEBAR_DEFAULT, true);
    });

    resizer.addEventListener("keydown", function (event) {
      var next = null;
      if (event.key === "ArrowLeft") {
        next = sidebarWidth - 16;
      } else if (event.key === "ArrowRight") {
        next = sidebarWidth + 16;
      } else if (event.key === "Home") {
        next = SIDEBAR_DEFAULT;
      }
      if (next === null) {
        return;
      }
      event.preventDefault();
      applySidebarWidth(next, true);
    });
  }

  // Максимум ширины зависит от окна: на узком экране контейнер не должен
  // упираться в края, но сохранённое значение при этом не переписывается.
  function layoutMaxWidth() {
    return Math.min(LAYOUT_MAX, Math.max(LAYOUT_MIN, window.innerWidth - 48));
  }

  function displayedLayoutWidth() {
    return Math.min(layoutWidth, layoutMaxWidth());
  }

  // Видимая линия маркеров — `position: fixed`, поэтому её X нельзя брать
  // из ширины родителя: считаем координаты границ `.layout` во вьюпорте
  // и передаём их в CSS-переменную каждого маркера.
  function updateLayoutLineX() {
    var layout = document.querySelector(".layout");
    var leftHandle = document.getElementById("layout-resizer-left");
    var rightHandle = document.getElementById("layout-resizer-right");
    if (!layout || !leftHandle || !rightHandle) {
      return;
    }
    if (window.innerWidth <= LAYOUT_NARROW) {
      leftHandle.style.removeProperty("--layout-line-x");
      rightHandle.style.removeProperty("--layout-line-x");
      return;
    }
    var rect = layout.getBoundingClientRect();
    leftHandle.style.setProperty("--layout-line-x", rect.left + "px");
    rightHandle.style.setProperty("--layout-line-x", rect.right + "px");
  }

  function renderLayoutWidth() {
    var root = document.documentElement;
    if (window.innerWidth <= LAYOUT_NARROW) {
      // Маркеры скрыты: контейнер занимает всю ширину, как до появления
      // настройки. Сохранённое значение не трогаем — на широком экране
      // оно вернётся.
      root.style.removeProperty("--layout-max");
      updateLayoutLineX();
      return Math.min(layoutWidth, window.innerWidth);
    }
    var applied = displayedLayoutWidth();
    root.style.setProperty("--layout-max", applied + "px");
    var value = applied + " пикселей";
    var max = String(layoutMaxWidth());
    ["layout-resizer-left", "layout-resizer-right"].forEach(function (id) {
      var handle = document.getElementById(id);
      if (!handle) {
        return;
      }
      handle.setAttribute("aria-valuenow", String(applied));
      handle.setAttribute("aria-valuemin", String(LAYOUT_MIN));
      handle.setAttribute("aria-valuemax", max);
      handle.setAttribute("aria-valuetext", value);
    });
    updateLayoutLineX();
    return applied;
  }

  function applyLayoutWidth(px, persist) {
    layoutWidth = Math.round(
      Math.min(layoutMaxWidth(), Math.max(LAYOUT_MIN, px))
    );
    renderLayoutWidth();
    if (persist) {
      try {
        window.localStorage.setItem(LAYOUT_KEY, String(layoutWidth));
      } catch (error) {
        /* приватный режим: ширина применится, но не сохранится */
      } finally {
        invalidateStoreKey(LAYOUT_KEY);
      }
    }
    return layoutWidth;
  }

  function attachLayoutResize() {
    var layout = document.querySelector(".layout");
    var leftHandle = document.getElementById("layout-resizer-left");
    var rightHandle = document.getElementById("layout-resizer-right");
    if (!layout || !leftHandle || !rightHandle) {
      return;
    }

    var saved = storedNumber(LAYOUT_KEY);
    layoutWidth = Math.min(
      LAYOUT_MAX,
      Math.max(LAYOUT_MIN, saved === null ? LAYOUT_DEFAULT : saved)
    );
    renderLayoutWidth();

    function attachHandle(handle, side) {
      var active = false;
      var startX = 0;
      var startWidth = 0;

      handle.addEventListener("pointerdown", function (event) {
        active = true;
        startX = event.clientX;
        startWidth = displayedLayoutWidth();
        try {
          handle.setPointerCapture(event.pointerId);
        } catch (error) {
          /* захват указателя может не поддерживаться */
        }
        handle.classList.add("dragging");
        document.body.classList.add("layout-resizing");
        event.preventDefault();
      });

      handle.addEventListener("pointermove", function (event) {
        if (!active) {
          return;
        }
        var dx = event.clientX - startX;
        // Ширина меняется вдвое быстрее сдвига маркера: так граница
        // двигается ровно за указателем, а центр остаётся на месте.
        applyLayoutWidth(
          side === "right" ? startWidth + 2 * dx : startWidth - 2 * dx,
          false
        );
      });

      function stopDrag(event) {
        if (!active) {
          return;
        }
        active = false;
        handle.classList.remove("dragging");
        document.body.classList.remove("layout-resizing");
        try {
          handle.releasePointerCapture(event.pointerId);
        } catch (error) {
          /* указатель уже отпущен */
        }
        applyLayoutWidth(layoutWidth, true);
      }

      handle.addEventListener("pointerup", stopDrag);
      handle.addEventListener("pointercancel", stopDrag);
      handle.addEventListener("dblclick", function () {
        applyLayoutWidth(LAYOUT_DEFAULT, true);
      });

      handle.addEventListener("keydown", function (event) {
        var next = null;
        if (event.key === "ArrowLeft") {
          next = displayedLayoutWidth() - 32;
        } else if (event.key === "ArrowRight") {
          next = displayedLayoutWidth() + 32;
        } else if (event.key === "Home") {
          next = LAYOUT_DEFAULT;
        }
        if (next === null) {
          return;
        }
        event.preventDefault();
        applyLayoutWidth(next, true);
      });
    }

    attachHandle(leftHandle, "left");
    attachHandle(rightHandle, "right");

    window.addEventListener("resize", function () {
      renderLayoutWidth();
    });

    // Появление/исчезновение вертикальной прокрутки меняет ширину `.layout`,
    // а `window.resize` при этом не срабатывает.
    if (typeof ResizeObserver === "function") {
      new ResizeObserver(updateLayoutLineX).observe(layout);
    }
  }

  function esc(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function plural(count, one, few, many) {
    var remainder = Math.abs(count) % 100;
    if (remainder >= 11 && remainder <= 19) {
      return many;
    }
    remainder %= 10;
    if (remainder === 1) {
      return one;
    }
    if (remainder >= 2 && remainder <= 4) {
      return few;
    }
    return many;
  }

  function encodePath(path) {
    return String(path)
      .split("/")
      .map(function (part) {
        return encodeURIComponent(part);
      })
      .join("/");
  }

  function repoUrl(path) {
    return (
      "https://github.com/" +
      config.owner +
      "/" +
      config.repo +
      "/blob/" +
      config.branch +
      "/" +
      encodePath(path)
    );
  }

  function repoTreeUrl(path) {
    return (
      "https://github.com/" +
      config.owner +
      "/" +
      config.repo +
      "/tree/" +
      config.branch +
      "/" +
      encodePath(path)
    );
  }

  function repoNewFileUrl(path, fileName) {
    return (
      "https://github.com/" +
      config.owner +
      "/" +
      config.repo +
      "/new/" +
      config.branch +
      "/" +
      encodePath(path) +
      "?filename=" +
      encodeURIComponent(fileName)
    );
  }

  function repoHomeUrl() {
    return "https://github.com/" + config.owner + "/" + config.repo;
  }

  function safeDecode(value) {
    try {
      return decodeURIComponent(value);
    } catch (error) {
      return value;
    }
  }

  function parseHashString(hash) {
    return (hash || "")
      .replace(/^#\/?/, "")
      .split("/")
      .filter(Boolean)
      .map(safeDecode);
  }

  function parseHash() {
    return parseHashString(window.location.hash || "");
  }

  function setTitle(text) {
    if (identity) {
      document.title = identity.pageTitle(config, text);
      return;
    }
    var name = siteBrand();
    document.title = text ? (name ? text + " — " + name : text) : name;
  }

  function findSubject(id) {
    return data.subjects.find(function (subject) {
      return subject.id === id;
    });
  }

  function findConspect(subject, id) {
    if (!subject) {
      return null;
    }
    return subject.conspectuses.find(function (conspect) {
      return conspect.id === id;
    });
  }

  function findScene(conspect, id) {
    if (!conspect) {
      return null;
    }
    return conspect.scenes.find(function (scene) {
      return effectiveSceneId(scene) === id;
    });
  }

  // Файл фрагмента стабилен, пока фрагмент не переименован вручную:
  // по нему история находит объект после отмены правки id или порядка.
  function findSceneByFile(conspect, file) {
    if (!conspect || !Array.isArray(conspect.scenes) || !file) {
      return null;
    }
    for (var index = 0; index < conspect.scenes.length; index += 1) {
      if (conspect.scenes[index].file === file) {
        return conspect.scenes[index];
      }
    }
    return null;
  }

  function subjectHref(subject) {
    return "#/subject/" + encodeURIComponent(subject.id);
  }

  function conspectHref(subject, conspect) {
    return (
      "#/subject/" +
      encodeURIComponent(subject.id) +
      "/" +
      encodeURIComponent(conspect.id)
    );
  }

  function sceneHref(subject, conspect, scene) {
    return (
      conspectHref(subject, conspect) +
      "/" +
      encodeURIComponent(effectiveSceneId(scene))
    );
  }

  // Следующий свободный числовой префикс фрагмента: максимум по существующим
  // id плюс один, минимум две цифры. Для пустого конспекта — `00_`.
  function nextScenePrefix(conspect) {
    var max = -1;
    (conspect.scenes || []).forEach(function (scene) {
      var prefix = parseInt(effectiveScenePrefix(scene), 10);
      if (!isNaN(prefix) && prefix > max) {
        max = prefix;
      }
    });
    var next = String(max + 1);
    while (next.length < 2) {
      next = "0" + next;
    }
    return next + "_";
  }

  function isLocalScene(scene) {
    return !!(scene && scene.local);
  }

  // Локальные правки элемента для метки «изменён» в списках. Правка кода
  // проверяется через `!== null`: пустой код — такая же правка, как и любой
  // другой текст.
  function hasSceneLocalEdits(scene) {
    if (isLocalScene(scene) || hasSceneMetaEdit(scene)) {
      return true;
    }
    if (getNarrationEdit(scene) !== null) {
      return true;
    }
    return getCodeEdit(scene) !== null;
  }

  function hasConspectLocalEdits(conspect) {
    // У черновика конспекта главная метка одна — «черновик в браузере»:
    // «изменён» остаётся конспектам из репозитория с локальными правками.
    if (conspect.local) {
      return false;
    }
    if (
      hasConspectMetaEdit(conspect) ||
      hasConspectTagEdit(conspect) ||
      sceneOrderChanged(conspect) ||
      removedScenesForConspect(conspect).length
    ) {
      return true;
    }
    if (effectiveStatus(conspect) !== (conspect.status || "draft")) {
      return true;
    }
    return (conspect.scenes || []).some(function (scene) {
      return hasSceneLocalEdits(scene);
    });
  }

  function hasSubjectLocalEdits(subject) {
    if (hasSubjectMetaEdit(subject)) {
      return true;
    }
    return (subject.conspectuses || []).some(function (conspect) {
      // Черновик конспекта — тоже локальная правка предмета, хотя сам
      // конспект помечается только как «черновик в браузере».
      return !!conspect.local || hasConspectLocalEdits(conspect);
    });
  }

  function readLocalScenes() {
    var store = readStore(LOCAL_SCENES_KEY);
    return store && typeof store === "object" && !Array.isArray(store) ? store : {};
  }

  // Пустой список конспекта не остаётся в localStorage: ключ конспекта
  // удаляется, а когда черновиков не осталось — и общий ключ, как в
  // writeTagStore.
  function writeLocalScenesStore(store) {
    var cleaned = {};
    Object.keys(store).forEach(function (dir) {
      if (Array.isArray(store[dir]) && store[dir].length) {
        cleaned[dir] = store[dir];
      }
    });
    if (Object.keys(cleaned).length) {
      writeStore(LOCAL_SCENES_KEY, cleaned);
      return;
    }
    removeStoreKey(LOCAL_SCENES_KEY);
  }

  function findConspectByDir(dir) {
    for (var s = 0; s < data.subjects.length; s += 1) {
      var conspectuses = data.subjects[s].conspectuses || [];
      for (var c = 0; c < conspectuses.length; c += 1) {
        if (conspectuses[c].dir === dir) {
          return conspectuses[c];
        }
      }
    }
    return null;
  }

  function sceneIdTaken(conspect, id) {
    return (conspect.scenes || []).some(function (scene) {
      return scene.id === id || effectiveSceneId(scene) === id;
    });
  }

  // Черновик получает следующий свободный числовой префикс и slug `draft`.
  // Если id уже занят (в том числе правкой id реального фрагмента), к slug
  // добавляется числовой суффикс.
  function draftIdFor(conspect) {
    var prefix = nextScenePrefix(conspect);
    var slug = "draft";
    var suffix = 2;
    while (sceneIdTaken(conspect, prefix + slug)) {
      slug = "draft" + suffix;
      suffix += 1;
    }
    return prefix + slug;
  }

  function localSceneFile(conspect, id) {
    return conspect.dir + "/scenes/" + id + ".py";
  }

  function textField(value, fallback) {
    return typeof value === "string" ? value : fallback;
  }

  // Битые записи из localStorage не должны попадать в данные: поля
  // проверяются, путь пересчитывается от conspect.dir, `local` всегда true.
  function normalizeDraftScene(raw, conspect) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return null;
    }
    var id = typeof raw.id === "string" ? raw.id.trim() : "";
    var match = /^(\d{2,})_(.+)$/.exec(id);
    if (!match || !SCENE_ID_RE.test(match[2])) {
      return null;
    }
    return {
      id: id,
      file: localSceneFile(conspect, id),
      "class": textField(raw["class"], "Scene").trim() || "Scene",
      title: textField(raw.title, "").trim() || "Новый фрагмент",
      summary:
        textField(raw.summary, "").trim() ||
        "Черновик фрагмента: заполните заголовок и описание.",
      narration: textField(raw.narration, ""),
      code: textField(raw.code, ""),
      local: true,
    };
  }

  function createLocalDraft(conspect) {
    var id = draftIdFor(conspect);
    return {
      id: id,
      file: localSceneFile(conspect, id),
      "class": "Scene",
      title: "Новый фрагмент",
      summary: "Черновик фрагмента: заполните заголовок и описание.",
      narration: "",
      code: "",
      local: true,
    };
  }

  function storeLocalDraft(conspect, scene) {
    var store = readLocalScenes();
    var list = Array.isArray(store[conspect.dir]) ? store[conspect.dir] : [];
    list.push(scene);
    store[conspect.dir] = list;
    writeLocalScenesStore(store);
  }

  // Вливает черновики в данные до первого render(): существующие фрагменты
  // конспекта остаются на месте, черновики добавляются в конец. Конфликт id
  // с реальным фрагментом переводит черновик на следующий свободный id,
  // и это сразу сохраняется в localStorage.
  function mergeLocalScenes() {
    var store = readLocalScenes();
    var dirs = Object.keys(store);
    if (!dirs.length) {
      return;
    }
    dirs.forEach(function (dir) {
      var conspect = findConspectByDir(dir);
      if (!conspect || !Array.isArray(store[dir])) {
        delete store[dir];
        return;
      }
      var merged = [];
      store[dir].forEach(function (raw) {
        var scene = normalizeDraftScene(raw, conspect);
        if (!scene) {
          return;
        }
        if (sceneIdTaken(conspect, scene.id)) {
          scene.id = draftIdFor(conspect);
          scene.file = localSceneFile(conspect, scene.id);
        }
        conspect.scenes.push(scene);
        merged.push(scene);
      });
      if (merged.length) {
        store[dir] = merged;
      } else {
        delete store[dir];
      }
    });
    writeLocalScenesStore(store);
  }

  function readLocalSubjects() {
    var store = readStore(LOCAL_SUBJECTS_KEY);
    return store && typeof store === "object" && !Array.isArray(store) ? store : {};
  }

  // Пустой стор удаляет ключ, как writeLocalScenesStore.
  function writeLocalSubjectsStore(store) {
    var cleaned = {};
    Object.keys(store).forEach(function (id) {
      if (store[id] && typeof store[id] === "object" && !Array.isArray(store[id])) {
        cleaned[id] = store[id];
      }
    });
    if (Object.keys(cleaned).length) {
      writeStore(LOCAL_SUBJECTS_KEY, cleaned);
      return;
    }
    removeStoreKey(LOCAL_SUBJECTS_KEY);
  }

  // Пользовательский заголовок и описание: trim и схлопывание пробелов.
  function normalizeSubjectField(value) {
    return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  }

  // Запись из localStorage проверяется как черновик сцены: id — только
  // `local-N`, заголовок обязателен, описание приводится к строке.
  function normalizeLocalSubject(raw, id) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return null;
    }
    if (!/^local-\d+$/.test(id || "")) {
      return null;
    }
    var title = normalizeSubjectField(raw.title);
    if (!title) {
      return null;
    }
    return {
      id: id,
      title: title,
      description: normalizeSubjectField(raw.description),
    };
  }

  function localSubjectIdTaken(id) {
    if (findSubject(id)) {
      return true;
    }
    return Object.keys(removedSubjectCache).some(function (dir) {
      var subject = removedSubjectCache[dir];
      return !!subject && subject.id === id;
    });
  }

  function nextLocalSubjectId() {
    var number = 1;
    while (localSubjectIdTaken("local-" + number)) {
      number += 1;
    }
    return "local-" + number;
  }

  function createLocalSubject(title, description) {
    var id = nextLocalSubjectId();
    return {
      id: id,
      dir: "data/" + id,
      title: title,
      description: description,
      conspectuses: [],
      local: true,
    };
  }

  function storeLocalSubject(subject) {
    var store = readLocalSubjects();
    store[subject.id] = {
      id: subject.id,
      title: subject.title,
      description: subject.description,
    };
    writeLocalSubjectsStore(store);
  }

  // Вливает локальные предметы в данные до первого render(): они встают в
  // конец списка. Если id совпал с существующим (например, с предметом из
  // data.js), запись получает следующий свободный `local-N` — это сразу
  // сохраняется в localStorage, как у черновиков фрагментов.
  function mergeLocalSubjects() {
    var store = readLocalSubjects();
    var ids = Object.keys(store);
    if (!ids.length) {
      return;
    }
    var merged = {};
    ids.forEach(function (key) {
      var record = normalizeLocalSubject(store[key], key);
      if (!record) {
        return;
      }
      if (findSubject(record.id)) {
        record.id = nextLocalSubjectId();
      }
      merged[record.id] = record;
      data.subjects.push({
        id: record.id,
        dir: "data/" + record.id,
        title: record.title,
        description: record.description,
        conspectuses: [],
        local: true,
      });
    });
    writeLocalSubjectsStore(merged);
  }

  function readLocalConspects() {
    var store = readStore(LOCAL_CONSPECTS_KEY);
    return store && typeof store === "object" && !Array.isArray(store) ? store : {};
  }

  // Пустой стор удаляет ключ, как writeLocalSubjectsStore.
  function writeLocalConspectsStore(store) {
    var cleaned = {};
    Object.keys(store).forEach(function (dir) {
      var record = store[dir];
      if (record && typeof record === "object" && !Array.isArray(record)) {
        cleaned[dir] = record;
      }
    });
    if (Object.keys(cleaned).length) {
      writeStore(LOCAL_CONSPECTS_KEY, cleaned);
      return;
    }
    removeStoreKey(LOCAL_CONSPECTS_KEY);
  }

  // Запись из localStorage проверяется как черновик конспекта: id и subjectId —
  // строчная латиница, цифры и дефисы, заголовок обязателен, а ключ совпадает
  // с `dir` из `subjectId` и `id`. Лишние поля отбрасываются.
  function normalizeLocalConspect(raw, dir) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return null;
    }
    var subjectId = typeof raw.subjectId === "string" ? raw.subjectId.trim() : "";
    var id = typeof raw.id === "string" ? raw.id.trim() : "";
    if (!LOCAL_ID_RE.test(subjectId) || !LOCAL_ID_RE.test(id)) {
      return null;
    }
    if (dir !== "data/" + subjectId + "/" + id) {
      return null;
    }
    var title = normalizeSubjectField(raw.title);
    if (!title) {
      return null;
    }
    return {
      dir: dir,
      subjectId: subjectId,
      id: id,
      title: title,
      description: normalizeSubjectField(raw.description),
    };
  }

  function localConspectIdTaken(subject, id) {
    return (subject.conspectuses || []).some(function (conspect) {
      return conspect.id === id;
    });
  }

  function nextLocalConspectId(subject) {
    var number = 1;
    while (localConspectIdTaken(subject, "local-" + number)) {
      number += 1;
    }
    return "local-" + number;
  }

  function createLocalConspect(subject) {
    var id = nextLocalConspectId(subject);
    return {
      id: id,
      dir: subject.dir + "/" + id,
      title: "Новый конспект",
      description: "",
      status: "draft",
      tags: [],
      scenes: [],
      local: true,
    };
  }

  function storeLocalConspect(subject, conspect) {
    var store = readLocalConspects();
    store[conspect.dir] = {
      subjectId: subject.id,
      id: conspect.id,
      title: conspect.title,
      description: conspect.description,
    };
    writeLocalConspectsStore(store);
  }

  // Вливает черновики конспектов в данные до первого render(): они встают
  // в конец списка предмета, найденного по subjectId. Если предмета нет,
  // запись отбрасывается и чистится. Коллизия id с существующим конспектом
  // переводит черновик на следующий свободный `local-N`, как у предметов.
  // Вызывается после mergeLocalSubjects и до mergeLocalScenes: фрагменты
  // черновика ищут свой конспект по `dir`.
  function mergeLocalConspects() {
    var store = readLocalConspects();
    var dirs = Object.keys(store);
    if (!dirs.length) {
      return;
    }
    var merged = {};
    dirs.forEach(function (dir) {
      var record = normalizeLocalConspect(store[dir], dir);
      if (!record) {
        return;
      }
      var subject = findSubject(record.subjectId);
      if (!subject) {
        return;
      }
      if (localConspectIdTaken(subject, record.id)) {
        record.id = nextLocalConspectId(subject);
        record.dir = subject.dir + "/" + record.id;
      }
      merged[record.dir] = {
        subjectId: subject.id,
        id: record.id,
        title: record.title,
        description: record.description,
      };
      subject.conspectuses.push({
        id: record.id,
        dir: record.dir,
        title: record.title,
        description: record.description,
        status: "draft",
        tags: [],
        scenes: [],
        local: true,
      });
    });
    writeLocalConspectsStore(merged);
  }

  // Правки фрагментов конспекта лежат под ключами `dir/scenes/...`:
  // удаление черновика конспекта не должно оставлять их в localStorage.
  // Пустой стор удаляется ключом, а не остаётся как `{}`.
  function writeOrRemoveStore(key, store) {
    if (Object.keys(store).length) {
      writeStore(key, store);
      return;
    }
    removeStoreKey(key);
  }

  function removeStorePathEntries(key, prefix) {
    var store = readStore(key);
    var removed = false;
    Object.keys(store).forEach(function (path) {
      if (path.indexOf(prefix) === 0) {
        delete store[path];
        removed = true;
      }
    });
    if (removed) {
      writeOrRemoveStore(key, store);
    }
    return removed;
  }

  // Черновик конспекта уносит с собой все локальные данные, привязанные
  // к его `dir`: фрагменты, порядок, скрытые фрагменты, метаданные, теги,
  // статус, озвучку, код и правки файлов. Отмена возвращает их снимком
  // истории, поэтому очистка вызывается только внутри performAction.
  function cleanConspectLocalData(dir) {
    var localScenes = readLocalScenes();
    if (Object.prototype.hasOwnProperty.call(localScenes, dir)) {
      delete localScenes[dir];
      writeLocalScenesStore(localScenes);
    }

    var order = readSceneOrders();
    if (Object.prototype.hasOwnProperty.call(order, dir)) {
      delete order[dir];
      writeSceneOrderStore(order);
    }

    var removed = readRemovedScenes();
    if (Object.prototype.hasOwnProperty.call(removed, dir)) {
      delete removed[dir];
      writeRemovedScenesStore(removed);
    }
    delete removedSceneCache[dir];

    var meta = readStore(CONSPECT_META_KEY);
    if (Object.prototype.hasOwnProperty.call(meta, dir)) {
      delete meta[dir];
      writeOrRemoveStore(CONSPECT_META_KEY, meta);
    }

    var tags = readStore(CONSPECT_TAGS_KEY);
    if (Object.prototype.hasOwnProperty.call(tags, dir)) {
      delete tags[dir];
      writeTagStore(tags);
    }

    var status = readStore(STATUS_KEY);
    if (Object.prototype.hasOwnProperty.call(status, dir)) {
      delete status[dir];
      writeOrRemoveStore(STATUS_KEY, status);
    }

    removeStorePathEntries(NARRATION_KEY, dir + "/");
    removeStorePathEntries(CODE_KEY, dir + "/");
    removeStorePathEntries(SCENE_META_KEY, dir + "/");
  }

  // Удаляет из стора все ключи с префиксом пути. Возвращает true, если
  // что-то изменилось: лишнюю запись в localStorage не делаем.
  function removeMatchingKeys(store, prefix) {
    var removed = false;
    Object.keys(store).forEach(function (key) {
      if (key.indexOf(prefix) === 0) {
        delete store[key];
        removed = true;
      }
    });
    return removed;
  }

  // Локальный предмет уносит с собой все свои черновики конспектов и
  // фрагментов, порядок, скрытые фрагменты и правки по их `dir`/файлам.
  // Вызывается внутри performAction, поэтому отмена возвращает всё снимком.
  function cleanLocalSubjectData(subject) {
    var prefix = subject.dir + "/";

    var conspects = readLocalConspects();
    var conspectDirs = [];
    Object.keys(conspects).forEach(function (dir) {
      var record = conspects[dir];
      if (dir.indexOf(prefix) === 0 || (record && record.subjectId === subject.id)) {
        conspectDirs.push(dir);
        delete conspects[dir];
      }
    });
    writeLocalConspectsStore(conspects);
    (subject.conspectuses || []).forEach(function (conspect) {
      if (conspect && conspect.dir && conspectDirs.indexOf(conspect.dir) === -1) {
        conspectDirs.push(conspect.dir);
      }
    });
    conspectDirs.forEach(cleanConspectLocalData);

    // Осиротевшие записи внутри предмета: их конспекта уже нет в данных.
    var localScenes = readLocalScenes();
    if (removeMatchingKeys(localScenes, prefix)) {
      writeLocalScenesStore(localScenes);
    }
    var order = readSceneOrders();
    if (removeMatchingKeys(order, prefix)) {
      writeSceneOrderStore(order);
    }
    var removedScenes = readRemovedScenes();
    if (removeMatchingKeys(removedScenes, prefix)) {
      writeRemovedScenesStore(removedScenes);
    }
    Object.keys(removedSceneCache).forEach(function (dir) {
      if (dir.indexOf(prefix) === 0) {
        delete removedSceneCache[dir];
      }
    });

    var conspectMeta = readStore(CONSPECT_META_KEY);
    if (removeMatchingKeys(conspectMeta, prefix)) {
      writeOrRemoveStore(CONSPECT_META_KEY, conspectMeta);
    }
    var tags = readStore(CONSPECT_TAGS_KEY);
    if (removeMatchingKeys(tags, prefix)) {
      writeTagStore(tags);
    }
    var status = readStore(STATUS_KEY);
    if (removeMatchingKeys(status, prefix)) {
      writeOrRemoveStore(STATUS_KEY, status);
    }

    var subjectMeta = readStore(SUBJECT_META_KEY);
    if (Object.prototype.hasOwnProperty.call(subjectMeta, subject.dir)) {
      delete subjectMeta[subject.dir];
      writeOrRemoveStore(SUBJECT_META_KEY, subjectMeta);
    }

    removeStorePathEntries(NARRATION_KEY, prefix);
    removeStorePathEntries(CODE_KEY, prefix);
    removeStorePathEntries(SCENE_META_KEY, prefix);
  }

  function deleteLocalConspect(subject, conspect) {
    var store = readLocalConspects();
    delete store[conspect.dir];
    writeLocalConspectsStore(store);
    cleanConspectLocalData(conspect.dir);
    var index = subject.conspectuses.indexOf(conspect);
    if (index !== -1) {
      subject.conspectuses.splice(index, 1);
    }
    setSceneHash(subjectHref(subject));
    render();
    window.scrollTo(0, 0);
  }

  function deleteLocalDraft(subject, conspect, scene) {
    var index = conspect.scenes.indexOf(scene);
    if (index !== -1) {
      conspect.scenes.splice(index, 1);
    }
    var store = readLocalScenes();
    var list = Array.isArray(store[conspect.dir]) ? store[conspect.dir] : [];
    store[conspect.dir] = list.filter(function (item) {
      return item && item.id !== scene.id;
    });
    writeLocalScenesStore(store);
    // Порядок ссылается на файлы: удалённый черновик не должен оставлять
    // «дыру» в сохранённом списке.
    removeSceneOrderFile(conspect, scene.file);
    applySceneOrder(conspect);

    // Правки метаданных и озвучки привязаны к scene.file, а не к id:
    // после правки id ключ остаётся прежним.
    var metaEdits = readStore(SCENE_META_KEY);
    delete metaEdits[scene.file];
    writeStore(SCENE_META_KEY, metaEdits);

    var narrationEdits = readStore(NARRATION_KEY);
    delete narrationEdits[scene.file];
    writeStore(NARRATION_KEY, narrationEdits);

    var codeEdits = readStore(CODE_KEY);
    delete codeEdits[scene.file];
    writeStore(CODE_KEY, codeEdits);

    setSceneHash(conspectHref(subject, conspect));
    render();
  }

  function attachAddScene(subject, conspect) {
    var button = document.getElementById("add-scene");
    if (!button) {
      return;
    }
    button.addEventListener("click", function () {
      var scene = createLocalDraft(conspect);
      var meta = {
        type: "draft",
        action: "Добавлен черновик фрагмента",
        ref: makeActionRef(subject, conspect, null),
      };
      performAction(meta, function () {
        conspect.scenes.push(scene);
        storeLocalDraft(conspect, scene);
        // Новый черновик встаёт в конец и получает следующий префикс.
        appendSceneOrderFile(conspect, scene.file);
        applySceneOrder(conspect);
        meta.ref = sceneRef(subject, conspect, scene);
        setSceneHash(sceneHref(subject, conspect, scene));
        render();
        window.scrollTo(0, 0);
      });
    });
  }

  function attachAddConspect(subject) {
    var button = document.getElementById("add-conspect");
    if (!button) {
      return;
    }
    button.addEventListener("click", function () {
      var conspect = createLocalConspect(subject);
      performAction(
        {
          type: "conspect-create",
          action: "Добавлен черновик конспекта",
          object: effectiveConspectTitle(conspect),
          href: conspectHref(subject, conspect),
          ref: conspectRef(subject, conspect),
        },
        function () {
          subject.conspectuses.push(conspect);
          storeLocalConspect(subject, conspect);
          setSceneHash(conspectHref(subject, conspect));
          render();
          window.scrollTo(0, 0);
        }
      );
    });
  }

  function attachDeleteConspect(subject, conspect) {
    var button = document.getElementById("delete-conspect");
    if (!button) {
      return;
    }
    button.addEventListener("click", function () {
      var confirmed = window.confirm(
        "Удалить черновик конспекта «" +
          effectiveConspectTitle(conspect) +
          "»? Он хранится только в этом браузере и будет потерян вместе с черновиками фрагментов."
      );
      if (!confirmed) {
        return;
      }
      performAction(
        {
          type: "conspect-delete",
          action: "Удалён черновик конспекта",
          object: actionRefLabel(conspectRef(subject, conspect)),
          href: subjectHref(subject),
          ref: conspectRef(subject, conspect),
        },
        function () {
          deleteLocalConspect(subject, conspect);
        }
      );
    });
  }

  function attachRestoreRemovedScenes(subject, conspect) {
    var buttons = document.querySelectorAll("[data-restore-scene]");
    Array.prototype.forEach.call(buttons, function (button) {
      button.addEventListener("click", function () {
        var file = button.getAttribute("data-restore-scene");
        if (file) {
          var ref = makeActionRef(subject, conspect, null);
          ref.sceneFile = file;
          performAction(
            {
              type: "scene-visibility",
              action: "Фрагмент возвращён",
              ref: ref,
            },
            function () {
              restoreRemovedScene(conspect, file);
            }
          );
        }
      });
    });
  }

  function attachLocalDraftActions(subject, conspect, scene) {
    var button = document.getElementById("delete-draft");
    if (!button) {
      return;
    }
    button.addEventListener("click", function () {
      var confirmed = window.confirm(
        "Удалить черновик «" +
          sceneTitle(scene) +
          "»? Он хранится только в этом браузере и будет потерян."
      );
      if (!confirmed) {
        return;
      }
      performAction(
        {
          type: "draft",
          action: "Удалён черновик фрагмента",
          object: actionRefLabel(sceneRef(subject, conspect, scene)),
          href: conspectHref(subject, conspect),
          ref: sceneRef(subject, conspect, scene),
        },
        function () {
          deleteLocalDraft(subject, conspect, scene);
        }
      );
    });
  }

  function attachDeleteScene(subject, conspect, scene) {
    var button = document.getElementById("delete-scene");
    if (!button) {
      return;
    }
    button.addEventListener("click", function () {
      var confirmed = window.confirm(
        "Удалить фрагмент «" +
          sceneTitle(scene) +
          "»? Он будет скрыт только в этом браузере, файл в репозитории останется. " +
          "Вернуть можно на странице конспекта."
      );
      if (!confirmed) {
        return;
      }
      performAction(
        {
          type: "scene-visibility",
          action: "Фрагмент скрыт",
          object: actionRefLabel(sceneRef(subject, conspect, scene)),
          href: conspectHref(subject, conspect),
          ref: sceneRef(subject, conspect, scene),
        },
        function () {
          hideScene(subject, conspect, scene);
        }
      );
    });
  }

  function attachAddSubject() {
    var button = document.getElementById("add-subject");
    if (!button) {
      return;
    }
    button.addEventListener("click", function () {
      var subject = createLocalSubject("Новый предмет", "");
      performAction(
        {
          type: "subject-create",
          action: "Добавлен предмет «Новый предмет»",
          object: "Новый предмет",
          href: subjectHref(subject),
          ref: subjectRef(subject),
        },
        function () {
          data.subjects.push(subject);
          storeLocalSubject(subject);
          setSceneHash(subjectHref(subject));
          render();
          window.scrollTo(0, 0);
        }
      );
    });
  }

  function attachRestoreRemovedSubjects() {
    var buttons = document.querySelectorAll("[data-restore-subject]");
    Array.prototype.forEach.call(buttons, function (button) {
      button.addEventListener("click", function () {
        var dir = button.getAttribute("data-restore-subject");
        if (!dir) {
          return;
        }
        var subject = removedSubjectCache[dir];
        performAction(
          {
            type: "subject-visibility",
            action: "Предмет возвращён",
            object: subject ? effectiveSubjectTitle(subject) : "",
            href: subject ? subjectHref(subject) : "#/",
            ref: subject ? subjectRef(subject) : null,
          },
          function () {
            restoreRemovedSubject(dir);
          }
        );
      });
    });
  }

  function attachDeleteSubject(subject) {
    var button = document.getElementById("delete-subject");
    if (!button) {
      return;
    }
    button.addEventListener("click", function () {
      var message;
      if (subject.local) {
        message =
          "Удалить предмет «" +
          subject.title +
          "»? Он создан только в этом браузере и будет удалён из него. Файлы в репозитории не изменяются.";
      } else {
        message =
          "Скрыть предмет «" +
          subject.title +
          "» в этом браузере? Файлы в репозитории не изменяются; конспекты, фрагменты и локальные правки сохранятся. Вернуть предмет можно на главной.";
      }
      if (!window.confirm(message)) {
        return;
      }
      if (subject.local) {
        performAction(
          {
            type: "subject-delete",
            action: "Удалён локальный предмет",
            object: effectiveSubjectTitle(subject),
            href: "#/",
            ref: subjectRef(subject),
          },
          function () {
            deleteLocalSubject(subject);
          }
        );
      } else {
        performAction(
          {
            type: "subject-visibility",
            action: "Предмет скрыт",
            object: effectiveSubjectTitle(subject),
            href: "#/",
            ref: subjectRef(subject),
          },
          function () {
            hideSubject(subject);
          }
        );
      }
    });
  }

  // Перетаскивание фрагментов. Порядок задаётся мышью в двух местах: в дереве
  // навигации (активный конспект) и в списке карточек на странице конспекта.
  // Оба списка живут в DOM одновременно, поэтому обработчики висят на
  // document, а состояние перетаскивания общее: исходная карточка скрывается
  // сразу в обоих списках.
  var activeDragContext = null;
  var dragState = null;

  function dragItemFromEvent(event) {
    var target = event.target;
    return target && target.closest ? target.closest("[data-scene-file]") : null;
  }

  function dragListFromEvent(event) {
    var target = event.target;
    return target && target.closest ? target.closest("[data-scene-list]") : null;
  }

  function validDragItem(item) {
    return !!(
      item &&
      dragState &&
      item.getAttribute("data-conspect-id") === dragState.conspect.id &&
      item.getAttribute("data-subject-id") === dragState.subjectId
    );
  }

  function validDragList(list) {
    return !!(
      list &&
      dragState &&
      list.getAttribute("data-scene-list") === dragState.conspect.dir
    );
  }

  function clearDropIndicators() {
    Array.prototype.forEach.call(
      document.querySelectorAll(".drop-before, .drop-after, .drop-end"),
      function (element) {
        element.classList.remove("drop-before", "drop-after", "drop-end");
      }
    );
    if (dragState) {
      dragState.dropTarget = null;
    }
  }

  function cleanupSceneDrag() {
    Array.prototype.forEach.call(
      document.querySelectorAll(".is-dragging"),
      function (element) {
        element.classList.remove("is-dragging");
      }
    );
    document.body.classList.remove("scene-dragging");
    clearDropIndicators();
    dragState = null;
  }

  function markDropIndicator(element, place) {
    if (!dragState) {
      return;
    }
    if (
      dragState.dropTarget &&
      dragState.dropTarget.element === element &&
      dragState.dropTarget.place === place
    ) {
      return;
    }
    clearDropIndicators();
    element.classList.add(place === "before" ? "drop-before" : "drop-after");
    dragState.dropTarget = { element: element, place: place };
  }

  // Место вставки — по середине элемента под указателем; ниже последнего
  // элемента (или в пустом списке) линия уходит в конец. Перетаскиваемый
  // элемент схлопнут в ноль и исключается: иначе его нулевая высота
  // перехватывала бы дроп в начало списка и на место источника.
  function sceneDropPoint(list, clientY) {
    var items = Array.prototype.slice.call(
      list.querySelectorAll("[data-scene-file]")
    ).filter(function (element) {
      return (
        !dragState ||
        element.getAttribute("data-scene-file") !== dragState.file
      );
    });
    for (var index = 0; index < items.length; index += 1) {
      var rect = items[index].getBoundingClientRect();
      if (clientY < rect.top + rect.height / 2) {
        return { element: items[index], place: "before" };
      }
    }
    if (items.length) {
      return { element: items[items.length - 1], place: "after" };
    }
    return { element: list, place: "end" };
  }

  function moveSceneFile(conspect, file, targetFile, place) {
    var files = conspect.scenes.map(function (scene) {
      return scene.file;
    });
    var from = files.indexOf(file);
    if (from === -1) {
      return false;
    }
    var next = files.slice();
    next.splice(from, 1);
    var insertAt = next.length;
    if (place !== "end" && targetFile) {
      var targetIndex = next.indexOf(targetFile);
      if (targetIndex === -1) {
        return false;
      }
      insertAt = place === "before" ? targetIndex : targetIndex + 1;
    }
    next.splice(insertAt, 0, file);
    if (next.join("\n") === files.join("\n")) {
      return false;
    }
    // Возврат к исходному порядку из data.js не оставляет локальной правки.
    var orderLib = window.LEARNING_SCENE_ORDER;
    var base =
      orderLib && typeof orderLib.baseFiles === "function"
        ? orderLib.baseFiles(conspect.scenes)
        : null;
    storeSceneOrder(
      conspect,
      base && next.join("\n") === base.join("\n") ? [] : next
    );
    return true;
  }

  function commitSceneDrop(conspect, list, clientY) {
    var point = sceneDropPoint(list, clientY);
    var file = dragState.file;
    if (
      point.place !== "end" &&
      point.element.getAttribute("data-scene-file") === file
    ) {
      return false;
    }
    var targetFile =
      point.place === "end" ? null : point.element.getAttribute("data-scene-file");
    return moveSceneFile(conspect, file, targetFile, point.place);
  }

  function attachSceneDragging() {
    document.addEventListener("dragstart", function (event) {
      if (!activeDragContext || !activeDragContext.conspect) {
        return;
      }
      var item = dragItemFromEvent(event);
      if (!item || !item.closest("[data-scene-list]")) {
        return;
      }
      var file = item.getAttribute("data-scene-file");
      if (
        !file ||
        item.getAttribute("data-conspect-id") !== activeDragContext.conspect.id ||
        item.getAttribute("data-subject-id") !== activeDragContext.subject.id
      ) {
        return;
      }
      dragState = {
        file: file,
        subjectId: activeDragContext.subject.id,
        conspect: activeDragContext.conspect,
        dropTarget: null,
      };
      if (event.dataTransfer) {
        try {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", file);
        } catch (error) {
          /* некоторые браузеры запрещают менять dataTransfer */
        }
      }
      Array.prototype.forEach.call(
        document.querySelectorAll("[data-scene-file]"),
        function (element) {
          if (element.getAttribute("data-scene-file") === file) {
            element.classList.add("is-dragging");
          }
        }
      );
      document.body.classList.add("scene-dragging");
    });

    document.addEventListener("dragover", function (event) {
      if (!dragState) {
        return;
      }
      var item = dragItemFromEvent(event);
      if (item && !validDragItem(item)) {
        clearDropIndicators();
        return;
      }
      var list = item ? item.closest("[data-scene-list]") : dragListFromEvent(event);
      if (!validDragList(list)) {
        clearDropIndicators();
        return;
      }
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = "move";
      }
      var point = sceneDropPoint(list, event.clientY);
      if (point.place === "end") {
        if (
          dragState.dropTarget &&
          dragState.dropTarget.element === list &&
          dragState.dropTarget.place === "end"
        ) {
          return;
        }
        clearDropIndicators();
        list.classList.add("drop-end");
        dragState.dropTarget = { element: list, place: "end" };
        return;
      }
      if (point.element.getAttribute("data-scene-file") === dragState.file) {
        // Над самим перетаскиваемым элементом линия не нужна.
        clearDropIndicators();
        return;
      }
      markDropIndicator(point.element, point.place);
    });

    document.addEventListener("drop", function (event) {
      if (!dragState) {
        return;
      }
      var item = dragItemFromEvent(event);
      var list = item ? item.closest("[data-scene-list]") : dragListFromEvent(event);
      if (!validDragList(list) || (item && !validDragItem(item))) {
        cleanupSceneDrag();
        return;
      }
      event.preventDefault();
      var context = activeDragContext;
      var conspect = dragState.conspect;
      if (!context || !context.subject || context.conspect !== conspect) {
        cleanupSceneDrag();
        return;
      }
      var parts = parseHash();
      var openScene = parts.length > 3 ? findScene(conspect, parts[3]) : null;
      var scrollY = window.pageYOffset || window.scrollY || 0;
      performAction(
        {
          type: "order",
          action: "Изменён порядок фрагментов",
          ref: makeActionRef(context.subject, conspect, openScene),
        },
        function () {
          var changed = commitSceneDrop(conspect, list, event.clientY);
          cleanupSceneDrag();
          if (!changed) {
            return;
          }
          applySceneOrder(conspect);
          if (openScene) {
            // Открытый фрагмент мог сменить префикс — hash ведёт на него же.
            setSceneHash(sceneHref(context.subject, conspect, openScene));
          }
          render();
          window.scrollTo(0, scrollY);
        }
      );
    });

    document.addEventListener("dragend", cleanupSceneDrag);
    document.addEventListener("dragleave", function (event) {
      if (!dragState) {
        return;
      }
      var over =
        typeof event.clientX === "number" && typeof event.clientY === "number"
          ? document.elementFromPoint(event.clientX, event.clientY)
          : null;
      var list = over && over.closest ? over.closest("[data-scene-list]") : null;
      if (!validDragList(list)) {
        clearDropIndicators();
      }
    });
  }

  function attachSceneOrderReset(subject, conspect) {
    // Два входа к одному действию: компактная кнопка рядом с меткой
    // «изменён» и прежняя ссылка в подсказке под списком.
    ["scene-order-reset", "scene-order-reset-badge"].forEach(function (id) {
      var button = document.getElementById(id);
      if (!button) {
        return;
      }
      button.addEventListener("click", function () {
        var scrollY = window.pageYOffset || window.scrollY || 0;
        var parts = parseHash();
        var openScene = parts.length > 3 ? findScene(conspect, parts[3]) : null;
        performAction(
          {
            type: "order",
            action: "Возвращён исходный порядок фрагментов",
            ref: makeActionRef(subject, conspect, openScene),
          },
          function () {
            storeSceneOrder(conspect, []);
            applySceneOrder(conspect);
            if (openScene) {
              setSceneHash(sceneHref(subject, conspect, openScene));
            }
            render();
            window.scrollTo(0, scrollY);
          }
        );
      });
    });
  }

  function totalCounts() {
    var conspects = 0;
    var scenes = 0;
    data.subjects.forEach(function (subject) {
      conspects += subject.conspectuses.length;
      subject.conspectuses.forEach(function (conspect) {
        scenes += conspect.scenes.length;
      });
    });
    return { subjects: data.subjects.length, conspects: conspects, scenes: scenes };
  }

  function renderSidebar(state) {
    var historyCount = readActionHistory().length;
    var html = '<nav aria-label="Навигация"><a class="nav-history' +
      (state.history ? " active" : "") +
      '" href="#/history" ' +
      'data-longhint="Локальные правки в этом браузере. Последнее действие отменяется кнопкой на странице или сочетанием Ctrl+Z.">' +
      "История действий" +
      (historyCount
        ? ' <span class="nav-count" aria-hidden="true">' + historyCount + "</span>"
        : "") +
      "</a>";
    html += '<a class="nav-home" href="#/">Все предметы</a>';

    if (!data.subjects.length) {
      html += '<p class="muted">Пока пусто</p>';
    } else {
      html += '<ul class="nav-subjects">';
      data.subjects.forEach(function (subject) {
        var subjectActive = state.subject && state.subject.id === subject.id;
        html += '<li class="nav-subject"><a href="' + esc(subjectHref(subject)) + '"' +
          ' data-longhint="' + esc(effectiveSubjectTitle(subject)) + '"';
        html += subjectActive ? ' class="active"' : "";
        html += ">" + esc(effectiveSubjectTitle(subject)) + "</a>";

        if (subjectActive) {
          html += '<ul class="nav-conspects">';
          subject.conspectuses.forEach(function (conspect) {
            var conspectActive = state.conspect && state.conspect.id === conspect.id;
            html += '<li class="nav-conspect"><a href="' + esc(conspectHref(subject, conspect)) + '"' +
              ' data-longhint="' + esc(effectiveConspectTitle(conspect)) + '"';
            html += conspectActive ? ' class="active"' : "";
            html += ">" + esc(effectiveConspectTitle(conspect)) +
              (conspect.local ? '<span class="nav-draft">черновик</span>' : "") +
              "</a>";

            if (conspectActive) {
              html += '<ul class="nav-scenes" data-scene-list="' + esc(conspect.dir) + '">';
              conspect.scenes.forEach(function (scene) {
                var sceneActive = state.scene && state.scene.id === scene.id;
                html += '<li class="nav-scene" draggable="true"' +
                  ' data-scene-file="' + esc(scene.file) + '"' +
                  ' data-subject-id="' + esc(subject.id) + '"' +
                  ' data-conspect-id="' + esc(conspect.id) + '">' +
                  '<a draggable="false" href="' + esc(sceneHref(subject, conspect, scene)) + '"' +
                  ' data-longhint="' + esc(sceneTitle(scene)) + '"';
                html += sceneActive ? ' class="active"' : "";
                html += ">" + esc(sceneTitle(scene)) +
                  (isLocalScene(scene) ? '<span class="nav-draft">черновик</span>' : "") +
                  "</a></li>";
              });
              html += "</ul>";
            }

            html += "</li>";
          });
          html += "</ul>";
        }

        html += "</li>";
      });
      html += "</ul>";
    }

    html += "</nav>";
    sidebarEl.innerHTML = html;
  }

  function renderBreadcrumbs(items) {
    return (
      '<p class="breadcrumbs">' +
      items
        .map(function (item) {
          if (item.href) {
            return '<a href="' + esc(item.href) + '">' + esc(item.label) + "</a>";
          }
          return esc(item.label);
        })
        .join(" / ") +
      "</p>"
    );
  }

  // Кнопка «Добавить предмет»: сразу создаёт черновик с названием
  // «Новый предмет», без формы ввода. Название и описание правятся на месте.
  function renderAddSubject() {
    return (
      '<p class="add-scene-row add-subject-row">' +
      '<button type="button" class="add-scene" id="add-subject" ' +
      'data-longhint="Предмет появится только в этом браузере и в репозиторий не попадёт: черновик хранится в localStorage и переживает перезагрузку. Название и описание правятся прямо на странице, удалить предмет можно там же.">' +
      '<span class="add-scene-icon" aria-hidden="true">+</span>Добавить предмет</button></p>'
    );
  }

  // Скрытые локально предметы на главной: та же секция и разметка строк, что
  // у «Скрытых фрагментов», поэтому стили и переносы длинных слов общие.
  function renderRemovedSubjects() {
    var entries = removedSubjectEntries();
    if (!entries.length) {
      return "";
    }
    var html = '<section class="removed-scenes removed-subjects" id="removed-subjects">';
    html += "<h2>Скрытые предметы (" + entries.length + ")</h2>";
    html +=
      '<p class="hint">Скрыты только в этом браузере; файлы в репозитории не изменены. ' +
      "Конспекты, фрагменты и локальные правки вернутся вместе с предметом.</p>";
    html += '<ul class="removed-scenes-list">';
    entries.forEach(function (entry) {
      var subject = entry.subject;
      html +=
        '<li class="removed-scene">' +
        '<span class="removed-scene-text">' +
        '<span class="removed-scene-title">' + esc(subject.title) + "</span>" +
        '<span class="removed-scene-path">' + esc(subject.dir) + "</span>" +
        "</span>" +
        '<span class="removed-scene-side">' +
        '<button type="button" class="button-link restore-subject" ' +
        'data-restore-subject="' + esc(entry.dir) + '" ' +
        'aria-label="Вернуть предмет «' + esc(subject.title) + '»">Вернуть</button>' +
        "</span>" +
        "</li>";
    });
    html += "</ul></section>";
    return html;
  }

  function renderHome() {
    var counts = totalCounts();
    var html = '<section class="hero"><h1>Видео-конспекты, которые можно править по фрагментам</h1>';
    html += '<p>Открытая база учебных видео-конспектов на Manim. Один конспект разбит на небольшие сцены: каждую можно изменить отдельно — вручную или с помощью нейросети.</p>';
    html += "</section>";
    html +=
      '<div class="stats">' +
      '<div class="stat"><b>' + counts.subjects + "</b><span>" +
      plural(counts.subjects, "предмет", "предмета", "предметов") + "</span></div>" +
      '<div class="stat"><b>' + counts.conspects + "</b><span>" +
      plural(counts.conspects, "конспект", "конспекта", "конспектов") + "</span></div>" +
      '<div class="stat"><b>' + counts.scenes + "</b><span>" +
      plural(counts.scenes, "фрагмент", "фрагмента", "фрагментов") + "</span></div>" +
      renderCommentsStat() +
      "</div>";

    if (!data.subjects.length) {
      html += '<p class="notice">В базе пока нет ни одного конспекта. Добавьте первый по инструкции в <code>data/README.md</code>.</p>';
    } else {
      html += '<h2>Предметы</h2><div class="card-grid">';
      data.subjects.forEach(function (subject) {
        var scenes = 0;
        subject.conspectuses.forEach(function (conspect) {
          scenes += conspect.scenes.length;
        });
        // У локального черновика главная метка одна — «черновик в браузере».
        // «изменён» остаётся элементам из репозитория с локальными правками.
        // Обе метки закреплены одинаково: один угол, один уровень с заголовком,
        // одна строка; ширина резерва зависит только от длины текста метки.
        var draft = !!subject.local;
        var edited = !draft && hasSubjectLocalEdits(subject);
        html += '<article class="card' +
          (draft ? " card-pinned card-pinned-draft" : edited ? " card-pinned" : "") +
          '" data-comments-subject="' + esc(subject.id) + '">';
        if (draft) {
          html += '<span class="badge badge-local badge-pinned">черновик в браузере</span>';
        } else if (edited) {
          html += '<span class="badge badge-local badge-pinned">изменён</span>';
        }
        html += '<h3><a href="' + esc(subjectHref(subject)) + '">' + esc(effectiveSubjectTitle(subject)) + "</a></h3>";
        html += "<p>" + esc(effectiveSubjectDescription(subject)) + "</p>";
        html += '<p class="card-meta"><span class="card-meta-text">' +
          subject.conspectuses.length + " " +
          plural(subject.conspectuses.length, "конспект", "конспекта", "конспектов") +
          " · " + scenes + " " + plural(scenes, "фрагмент", "фрагмента", "фрагментов") +
          "</span>" + renderMetaComments(cachedSubjectComments(subject)) + "</p></article>";
      });
      html += "</div>";
    }

    html += renderAddSubject();
    html += renderRemovedSubjects();

    return html;
  }

  function renderSubject(subject) {
    var html = '<div class="page-head">';
    html += renderBreadcrumbs([
      { label: "Все предметы", href: "#/" },
      { label: effectiveSubjectTitle(subject) },
    ]);
    if (!subject.local) {
      html += '<a class="page-head-link" href="' + esc(repoTreeUrl(subject.dir)) + '" target="_blank" rel="noopener">Исходники предмета на GitHub</a>';
    }
    html += "</div>";
    html += '<h1 class="inline-editable" id="subject-title" tabindex="0" role="button" ' +
      'data-longhint="Двойной клик или Enter — изменить название; клик вне текста сохраняет правку. Изменение останется только в этом браузере." ' +
      'aria-label="Название предмета. Двойной клик или Enter — изменить.">' +
      '<span class="inline-editable-text">' + esc(effectiveSubjectTitle(subject)) + "</span>" +
      '<span class="inline-edit-mark">' + EDIT_MARK_SVG + "</span>" +
      "</h1>";
    html += '<p class="muted inline-editable" id="subject-description" tabindex="0" role="button" ' +
      'data-longhint="Двойной клик или Enter — изменить описание; клик вне текста сохраняет правку. Изменение останется только в этом браузере." ' +
      'aria-label="Описание предмета. Двойной клик или Enter — изменить.">' +
      '<span class="inline-editable-text">' + esc(effectiveSubjectDescription(subject)) + "</span>" +
      '<span class="inline-edit-mark">' + EDIT_MARK_SVG + "</span>" +
      "</p>";
    html += renderSubjectMetaHint(subject);

    if (!subject.conspectuses.length) {
      html += '<p class="notice">У предмета пока нет конспектов.</p>';
    } else {
      html += '<div class="card-grid subject-grid">';
      subject.conspectuses.forEach(function (conspect) {
        // У черновика конспекта метка одна — «черновик в браузере»;
        // «изменён» остаётся конспектам из репозитория с локальными правками.
        var draft = !!conspect.local;
        var edited = !draft && hasConspectLocalEdits(conspect);
        html += '<article class="card' +
          (draft ? " card-pinned card-pinned-draft" : edited ? " card-pinned" : "") +
          '" data-comments-conspect="' + esc(conspect.id) + '">';
        if (draft) {
          html += '<span class="badge badge-local badge-pinned">черновик в браузере</span>';
        } else if (edited) {
          html += '<span class="badge badge-local badge-pinned">изменён</span>';
        }
        html += '<h3><a href="' + esc(conspectHref(subject, conspect)) + '">' + esc(effectiveConspectTitle(conspect)) + "</a></h3>";
        html += "<p>" + esc(effectiveConspectDescription(conspect)) + "</p>";
        html += '<p class="card-meta"><span class="card-meta-text">' +
          conspect.scenes.length + " " +
          plural(conspect.scenes.length, "фрагмент", "фрагмента", "фрагментов") +
          " · " + esc(STATUS_LABELS[effectiveStatus(conspect)] || effectiveStatus(conspect)) +
          "</span>" + renderMetaComments(cachedConspectComments(subject, conspect)) + "</p></article>";
      });
      html += "</div>";
    }

    html += '<p class="add-scene-row add-conspect-row">' +
      '<button type="button" class="add-scene" id="add-conspect" ' +
      'data-longhint="Конспект появится только в этом браузере и в репозиторий не попадёт: черновик хранится в localStorage и переживает перезагрузку. Название и описание правятся прямо на его странице, удалить конспект можно там же.">' +
      '<span class="add-scene-icon" aria-hidden="true">+</span>Добавить конспект</button></p>';

    html += '<p class="subject-danger-row">' +
      '<button type="button" class="danger-action" id="delete-subject">Удалить предмет</button></p>';

    return html;
  }

  function renderBadges(conspect) {
    var html = '<div class="badges" id="conspect-badges">';
    var status = effectiveStatus(conspect);
    html += '<span class="badge status-' + esc(status) + '">' + esc(STATUS_LABELS[status] || status) + "</span>";
    if (conspect.local) {
      html += '<span class="badge badge-local">черновик в браузере</span>';
    } else if (hasConspectLocalEdits(conspect)) {
      html += '<span class="badge badge-local">изменён</span>';
    }
    effectiveConspectTags(conspect).forEach(function (tag, index) {
      html += '<span class="badge badge-tag" data-tag="' + esc(tag) + '" data-tag-index="' + index + '">' +
        '<span class="tag-text" tabindex="0" role="button" ' +
        'data-longhint="Двойной клик или Enter — переименовать тег. Изменение останется только в этом браузере." ' +
        'aria-label="Тег «' + esc(tag) + '». Двойной клик или Enter — переименовать.">' +
        esc(tag) + "</span>" +
        '<button type="button" class="tag-remove" title="Удалить тег" ' +
        'aria-label="Удалить тег «' + esc(tag) + '»">×</button>' +
        "</span>";
    });
    html += '<button type="button" class="badge badge-tag-add" id="conspect-tag-add" ' +
      'data-longhint="Добавить тег. Новый тег сохранится только в этом браузере." ' +
      'aria-label="Добавить тег">+</button>';
    return html + "</div>";
  }

  function renderConspectTagsHint(conspect) {
    if (!hasConspectTagEdit(conspect)) {
      return "";
    }
    return '<p class="hint tags-hint">' +
      "Теги изменены только в этом браузере — в репозитории остались исходные. " +
      '<button type="button" class="button-link" id="conspect-tags-reset">Вернуть теги</button>' +
      "</p>";
  }

  function renderConspectMetaHint(conspect) {
    if (!hasConspectMetaEdit(conspect)) {
      return "";
    }
    return '<p class="hint scene-edit-hint">' +
      "Заголовок или описание изменены только в этом браузере — в репозитории остались исходные значения. " +
      '<button type="button" class="button-link" id="conspect-meta-reset">Вернуть оригинал</button>' +
      "</p>";
  }

  function renderSubjectMetaHint(subject) {
    if (!hasSubjectMetaEdit(subject)) {
      return "";
    }
    return '<p class="hint scene-edit-hint">' +
      "Название или описание изменены только в этом браузере — в репозитории остались исходные значения. " +
      '<button type="button" class="button-link" id="subject-meta-reset">Вернуть оригинал</button>' +
      "</p>";
  }

  function renderSceneOrderHint(conspect) {
    if (!sceneOrderChanged(conspect)) {
      return "";
    }
    return '<p class="hint scene-order-hint">' +
      "Порядок изменён только в этом браузере: id и пути пересчитаны, файлы в репозитории не переименованы. " +
      '<button type="button" class="button-link" id="scene-order-reset">Вернуть порядок</button>' +
      "</p>";
  }

  function renderRemovedScenes(conspect) {
    var scenes = removedScenesForConspect(conspect);
    if (!scenes.length) {
      return "";
    }
    var html = '<section class="removed-scenes" id="removed-scenes">';
    html += "<h2>Скрытые фрагменты (" + scenes.length + ")</h2>";
    html += '<p class="hint">Скрыты только в этом браузере; файлы в репозитории не изменены.</p>';
    html += '<ul class="removed-scenes-list">';
    scenes.forEach(function (scene) {
      var title = sceneTitle(scene);
      // Скрытыми бывают только фрагменты репозитория, но правило то же:
      // у черновика метка одна, «изменён» — только для правок репозитория.
      var edited = !isLocalScene(scene) && hasSceneLocalEdits(scene);
      html += '<li class="removed-scene">' +
        '<span class="removed-scene-text">' +
        '<span class="removed-scene-title">' + esc(title) + "</span>" +
        '<span class="removed-scene-path">' + esc(scenePath(conspect, scene)) + "</span>" +
        "</span>" +
        '<span class="removed-scene-side">' +
        (edited ? '<span class="badge badge-local badge-pinned">изменён</span>' : "") +
        '<button type="button" class="button-link restore-scene" ' +
        'data-restore-scene="' + esc(scene.file) + '" ' +
        'aria-label="Вернуть фрагмент «' + esc(title) + '»">Вернуть</button>' +
        "</span>" +
        "</li>";
    });
    html += "</ul></section>";
    return html;
  }

  function renderConspect(subject, conspect) {
    var html = '<div class="page-head">';
    html += renderBreadcrumbs([
      { label: "Все предметы", href: "#/" },
      { label: effectiveSubjectTitle(subject), href: subjectHref(subject) },
      { label: effectiveConspectTitle(conspect) },
    ]);
    // У черновика конспекта файла в репозитории ещё нет.
    if (!conspect.local) {
      html += '<a class="page-head-link" href="' + esc(repoTreeUrl(conspect.dir)) + '" target="_blank" rel="noopener">Исходники конспекта на GitHub</a>';
    }
    html += "</div>";
    html += '<h1 class="inline-editable" id="conspect-title" tabindex="0" role="button" ' +
      'data-longhint="Двойной клик или Enter — изменить заголовок; клик вне текста сохраняет правку. Изменение останется только в этом браузере." ' +
      'aria-label="Заголовок конспекта. Двойной клик или Enter — изменить.">' +
      '<span class="inline-editable-text">' + esc(effectiveConspectTitle(conspect)) + "</span>" +
      '<span class="inline-edit-mark">' + EDIT_MARK_SVG + "</span>" +
      "</h1>";
    html += '<p class="muted inline-editable" id="conspect-description" tabindex="0" role="button" ' +
      'data-longhint="Двойной клик или Enter — изменить описание; клик вне текста сохраняет правку. Изменение останется только в этом браузере." ' +
      'aria-label="Описание конспекта. Двойной клик или Enter — изменить.">' +
      '<span class="inline-editable-text">' + esc(effectiveConspectDescription(conspect)) + "</span>" +
      '<span class="inline-edit-mark">' + EDIT_MARK_SVG + "</span>" +
      "</p>";
    html += renderConspectMetaHint(conspect);
    html += renderBadges(conspect);
    html += renderConspectTagsHint(conspect);
    html += renderStatusControl(conspect);

    // Сброс порядка — справа от заголовка списка, а не рядом с меткой
    // «изменён»: так его видно и он не смешивается с плашками статуса и тегов.
    html += '<div class="section-head">' +
      "<h2>Фрагменты (" + conspect.scenes.length + ")</h2>" +
      (!conspect.local && sceneOrderChanged(conspect)
        ? '<button type="button" class="button-link" id="scene-order-reset-badge" ' +
          'aria-label="Сбросить порядок фрагментов" ' +
          'title="Вернуть исходный порядок фрагментов">Сбросить</button>'
        : "") +
      "</div>";
    html += '<ul class="scene-list" data-scene-list="' + esc(conspect.dir) + '">';
    conspect.scenes.forEach(function (scene, index) {
      // Локальный черновик фрагмента показывает только «черновик в браузере»;
      // «изменён» — для фрагментов из репозитория с локальными правками.
      var draft = isLocalScene(scene);
      var edited = !draft && hasSceneLocalEdits(scene);
      html += '<li class="scene-item' + (draft ? " is-draft" : "") +
        '" draggable="true"' +
        ' data-scene-file="' + esc(scene.file) + '"' +
        ' data-subject-id="' + esc(subject.id) + '"' +
        ' data-conspect-id="' + esc(conspect.id) + '"' +
        ' data-longhint="Перетащите, чтобы изменить порядок фрагментов: id и пути пересчитаются только в этом браузере, файлы в репозитории не переименовываются.">' +
        // У ссылки своя подсказка: ближайший data-longhint выигрывает
        // у карточки, и о перетаскивании при наведении на заголовок
        // речи не идёт.
        '<div class="scene-head">' +
        '<h3><a draggable="false" data-longhint="Открыть фрагмент «' +
        esc(sceneTitle(scene)) +
        '»" href="' + esc(sceneHref(subject, conspect, scene)) + '">';
      html += (index + 1) + ". " + esc(sceneTitle(scene)) + "</a></h3>";
      if (draft || edited) {
        html += '<span class="scene-badges">';
        if (draft) {
          html += '<span class="badge badge-local badge-pinned">черновик в браузере</span>';
        } else {
          html += '<span class="badge badge-local badge-pinned">изменён</span>';
        }
        html += "</span>";
      }
      html += "</div>";
      html += "<p>" + esc(sceneSummary(scene)) + "</p>";
      html += '<p class="scene-meta"><span class="scene-meta-path">' +
        esc(scenePath(conspect, scene)) + "</span>" +
        renderMetaComments(cachedSceneComments(subject, conspect, scene)) + "</p></li>";
    });
    html += "</ul>";
    html += renderRemovedScenes(conspect);
    if (conspect.scenes.length > 1 || hasSceneOrder(conspect)) {
      html += renderSceneOrderHint(conspect);
    }

    html += '<p class="add-scene-row"><button type="button" class="add-scene" id="add-scene" ' +
      'data-longhint="Фрагмент появится только в этом браузере и в репозиторий не попадёт: черновик хранится в localStorage и переживает перезагрузку, удалить его можно на странице фрагмента. Формат описан в CONTRIBUTING.md.">' +
      '<span class="add-scene-icon" aria-hidden="true">+</span>Добавить фрагмент</button></p>';

    if (conspect.local) {
      html += '<p class="conspect-danger-row">' +
        '<button type="button" class="danger-action" id="delete-conspect">Удалить конспект</button></p>';
    }

    return html;
  }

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
      config: config,
      subject: subject,
      conspect: conspect,
      scene: scene,
      subjectTitle: effectiveSubjectTitle(subject),
      conspectTitle: effectiveConspectTitle(conspect),
      sceneTitle: sceneTitle(scene),
      pageUrl: window.location.href,
    });
    commentsWidget = window.LEARNING_COMMENTS.mount(mountEl, {
      context: context,
      config: config,
      onUpdate: function (result, error, fresh) {
        handleCommentsUpdate(result, error, fresh);
      },
    });
  }

  function destroyCommentsWidget() {
    if (!commentsWidget) {
      return;
    }
    try {
      commentsWidget.destroy();
    } catch (error) {}
    commentsWidget = null;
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
    commentsCountReader = window.LEARNING_COMMENTS.createCommentIndexReader(config);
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
    return reader ? reader.totalAll(data.subjects) : null;
  }

  // Подпись счётчика: «5 комментариев» с правильным склонением.
  function commentsCountText(count) {
    return count + " " + plural(count, "комментарий", "комментария", "комментариев");
  }

  // Счётчик в строке метаданных карточки — у правого края той же строки.
  function renderMetaComments(count) {
    if (count == null) {
      return "";
    }
    return '<span class="meta-comments">' + esc(commentsCountText(count)) + "</span>";
  }

  // Счётчик в полосе статистики главной — тем же `.stat`, что у предметов,
  // конспектов и фрагментов, правее счётчика фрагментов.
  function renderCommentsStat() {
    var total = cachedAllComments();
    if (total == null) {
      return "";
    }
    return '<div class="stat stat-comments" id="stats-comments"><b>' + total + "</b><span>" +
      plural(total, "комментарий", "комментария", "комментариев") + "</span></div>";
  }

  // Маленькая плашка-счётчик сразу правее «фрагмент X из Y».
  function renderSceneCommentsBadge(count) {
    if (count == null) {
      return "";
    }
    return '<span class="badge badge-comments" id="scene-comments-badge">' +
      esc(commentsCountText(count)) + "</span>";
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
      var subject = findSubject(card.getAttribute("data-comments-subject"));
      var meta = card.querySelector(".card-meta");
      registerCommentCounter(function () {
        setMetaComments(meta, subject ? cachedSubjectComments(subject) : null);
      });
    });
  }

  function registerConspectCardCounters(subject) {
    Array.prototype.forEach.call(document.querySelectorAll("[data-comments-conspect]"), function (card) {
      var conspect = findConspect(subject, card.getAttribute("data-comments-conspect"));
      var meta = card.querySelector(".card-meta");
      registerCommentCounter(function () {
        setMetaComments(meta, conspect ? cachedConspectComments(subject, conspect) : null);
      });
    });
  }

  function registerSceneRowCounters(subject, conspect) {
    Array.prototype.forEach.call(document.querySelectorAll(".scene-item[data-scene-file]"), function (item) {
      var scene = findSceneByFile(conspect, item.getAttribute("data-scene-file"));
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

  function renderSceneMetaHint(scene) {
    if (!hasSceneMetaEdit(scene)) {
      return "";
    }
    return '<p class="hint scene-edit-hint">' +
      "Заголовок, описание или id изменены только в этом браузере — в репозитории остались исходные значения. " +
      '<button type="button" class="button-link" id="scene-meta-reset">Вернуть оригинал</button>' +
      "</p>";
  }

  function renderSceneIdRow(conspect, scene) {
    var prefix = effectiveScenePrefix(scene);
    var slug = effectiveSceneSlug(scene);
    var github =
      '<a class="scene-id-github" href="' +
      esc(
        isLocalScene(scene)
          ? repoNewFileUrl(
              conspect.dir + "/scenes",
              effectiveSceneId(scene) + ".py"
            )
          : repoUrl(scenePath(conspect, scene))
      ) +
      '" target="_blank" rel="noopener">' +
      (isLocalScene(scene) ? "Создать файл на GitHub" : "Открыть на GitHub") +
      "</a>";
    return (
      '<div class="scene-id-row">' +
      '<label class="scene-id-label" for="scene-id">id фрагмента</label>' +
      (prefix
        ? '<span class="scene-id-prefix" tabindex="0" aria-label="Числовой префикс ' +
          esc(prefix) +
          ' задаёт порядок фрагментов и не редактируется" ' +
          'data-longhint="Числовой префикс задаёт порядок фрагментов и не редактируется">' +
          esc(prefix) +
          "</span>"
        : "") +
      '<input type="text" id="scene-id" class="scene-id-input" value="' +
      esc(slug) +
      '" size="' +
      Math.max(8, slug.length + 2) +
      '" autocomplete="off" autocapitalize="off" spellcheck="false" ' +
      'aria-label="id фрагмента" data-longhint="Строчные латинские буквы, цифры и подчёркивания. id меняет имя файла фрагмента; числовой префикс задаёт порядок и не редактируется." />' +
      '<span class="scene-id-suffix">.py</span>' +
      '<span class="scene-id-status" id="scene-id-status" role="status" aria-live="polite"></span>' +
      github +
      "</div>"
    );
  }

  function setSceneHash(href) {
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, "", href);
      return true;
    }
    window.location.hash = href;
    return false;
  }

  // Правка «прямо в строке» для заголовков и описаний. `options.id` — id
  // элемента с разметкой `.inline-editable`, `options.save` получает новое
  // значение и сохраняет его, `options.onEmpty` вызывается при очистке
  // текста, если пустое значение означает больше, чем «вернуть прежний вид»
  // (сброс правки конспекта к исходнику из data.js).
  function attachInlineTextEditing(options) {
    var el = document.getElementById(options.id);
    if (!el) {
      return;
    }
    var text = el.querySelector(".inline-editable-text");
    if (!text) {
      return;
    }

    function begin() {
      if (text.isContentEditable) {
        return;
      }
      var original = text.textContent;
      var cancelled = false;
      var finished = false;

      text.setAttribute("contenteditable", "plaintext-only");
      el.classList.add("is-editing");
      text.focus({ preventScroll: true });

      function onKey(event) {
        if (event.key === "Enter") {
          event.preventDefault();
          text.blur();
        } else if (event.key === "Escape") {
          event.preventDefault();
          cancelled = true;
          text.blur();
        }
      }

      function finish() {
        if (finished) {
          return;
        }
        finished = true;
        var value = (text.innerText || text.textContent || "")
          .replace(/\s+/g, " ")
          .trim();
        var previous = original.replace(/\s+/g, " ").trim();
        text.removeEventListener("keydown", onKey);
        text.removeAttribute("contenteditable");
        text.classList.remove("is-editing");
        el.classList.remove("is-editing");
        if (cancelled || value === previous) {
          text.textContent = original;
          return;
        }
        if (!value) {
          text.textContent = original;
          if (options.onEmpty) {
            options.onEmpty();
            window.setTimeout(render, 60);
          }
          return;
        }
        text.textContent = value;
        options.save(value);
        window.setTimeout(render, 60);
      }

      text.addEventListener("keydown", onKey);
      text.addEventListener("blur", finish, { once: true });
    }

    el.addEventListener("dblclick", function (event) {
      event.preventDefault();
      begin();
    });
    el.addEventListener("keydown", function (event) {
      if (
        !text.isContentEditable &&
        (event.key === "Enter" || event.key === "F2")
      ) {
        event.preventDefault();
        begin();
      }
    });
    var mark = el.querySelector(".inline-edit-mark");
    if (mark) {
      mark.addEventListener("click", function (event) {
        event.stopPropagation();
        begin();
      });
    }
  }

  function attachConspectMetaEditing(subject, conspect) {
    attachInlineTextEditing({
      id: "conspect-title",
      save: function (value) {
        performAction(
          {
            type: "conspect-meta",
            action: "Изменён заголовок конспекта",
            ref: conspectRef(subject, conspect),
          },
          function () {
            storeConspectMeta(conspect, { title: value });
          }
        );
      },
      onEmpty: function () {
        performAction(
          {
            type: "conspect-meta",
            action: "Возвращён исходный заголовок конспекта",
            ref: conspectRef(subject, conspect),
          },
          function () {
            storeConspectMeta(conspect, { title: "" });
          }
        );
      },
    });
    attachInlineTextEditing({
      id: "conspect-description",
      save: function (value) {
        performAction(
          {
            type: "conspect-meta",
            action: "Изменено описание конспекта",
            ref: conspectRef(subject, conspect),
          },
          function () {
            storeConspectMeta(conspect, { description: value });
          }
        );
      },
      onEmpty: function () {
        performAction(
          {
            type: "conspect-meta",
            action: "Возвращено исходное описание конспекта",
            ref: conspectRef(subject, conspect),
          },
          function () {
            storeConspectMeta(conspect, { description: "" });
          }
        );
      },
    });

    var reset = document.getElementById("conspect-meta-reset");
    if (reset) {
      reset.addEventListener("click", function () {
        performAction(
          {
            type: "conspect-meta",
            action: "Возвращены исходные заголовок и описание конспекта",
            ref: conspectRef(subject, conspect),
          },
          function () {
            var edits = readStore(CONSPECT_META_KEY);
            delete edits[conspect.dir];
            writeStore(CONSPECT_META_KEY, edits);
          }
        );
        render();
      });
    }
  }

  function attachSubjectMetaEditing(subject) {
    attachInlineTextEditing({
      id: "subject-title",
      save: function (value) {
        performAction(
          {
            type: "subject-meta",
            action: "Изменён заголовок предмета",
            ref: subjectRef(subject),
          },
          function () {
            storeSubjectMeta(subject, { title: value });
          }
        );
      },
      onEmpty: function () {
        performAction(
          {
            type: "subject-meta",
            action: "Возвращён исходный заголовок предмета",
            ref: subjectRef(subject),
          },
          function () {
            storeSubjectMeta(subject, { title: "" });
          }
        );
      },
    });
    attachInlineTextEditing({
      id: "subject-description",
      save: function (value) {
        performAction(
          {
            type: "subject-meta",
            action: "Изменено описание предмета",
            ref: subjectRef(subject),
          },
          function () {
            storeSubjectMeta(subject, { description: value });
          }
        );
      },
      onEmpty: function () {
        performAction(
          {
            type: "subject-meta",
            action: "Возвращено исходное описание предмета",
            ref: subjectRef(subject),
          },
          function () {
            storeSubjectMeta(subject, { description: "" });
          }
        );
      },
    });

    var reset = document.getElementById("subject-meta-reset");
    if (reset) {
      reset.addEventListener("click", function () {
        performAction(
          {
            type: "subject-meta",
            action: "Возвращены исходные заголовок и описание предмета",
            ref: subjectRef(subject),
          },
          function () {
            var edits = readStore(SUBJECT_META_KEY);
            delete edits[subject.dir];
            writeStore(SUBJECT_META_KEY, edits);
          }
        );
        render();
      });
    }
  }

  // Теги правятся прямо в плашке: переименование — двойной клик или
  // Enter/F2 на тексте, удаление — крестик, добавление — «+». Плашка
  // остаётся бейджем, поэтому полей ввода, модалок и `window.prompt` нет.
  var activeTagText = null;
  var suppressTagRender = false;

  function selectTagText(element) {
    try {
      var range = document.createRange();
      range.selectNodeContents(element);
      var selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    } catch (error) {
      /* выделение может быть недоступно */
    }
  }

  // Плашки могут содержать одинаковые теги, поэтому операции правки идут
  // по индексу в effectiveConspectTags, а не по строковому значению тега.
  function tagIndex(wrapper) {
    var value = parseInt(wrapper.getAttribute("data-tag-index"), 10);
    return isNaN(value) ? -1 : value;
  }

  function reindexTagWrappers(container) {
    Array.prototype.slice
      .call(container.querySelectorAll(".badge-tag"))
      .forEach(function (wrapper, index) {
        wrapper.setAttribute("data-tag-index", String(index));
      });
  }

  function beginTagEditing(subject, conspect, wrapper, text, isNew) {
    if (text.isContentEditable) {
      return;
    }
    var original = wrapper.getAttribute("data-tag") || "";
    var cancelled = false;
    var finished = false;

    text.setAttribute("contenteditable", "plaintext-only");
    wrapper.classList.add("is-editing");
    text.focus({ preventScroll: true });
    if (!isNew) {
      selectTagText(text);
    }
    activeTagText = text;

    function scheduleRender() {
      // При переходе к «+» рендер откладывает вызывающий код, иначе новая
      // плашка исчезла бы вместе с введённым в неё текстом.
      if (suppressTagRender) {
        return;
      }
      window.setTimeout(render, 60);
    }

    function finish() {
      if (finished) {
        return;
      }
      finished = true;
      var value = normalizeTag(text.innerText || text.textContent || "");
      text.removeEventListener("keydown", onKey);
      text.removeAttribute("contenteditable");
      wrapper.classList.remove("is-editing");
      if (activeTagText === text) {
        activeTagText = null;
      }

      var index = tagIndex(wrapper);

      if (isNew) {
        // Пустой тег не сохраняется: плашка просто исчезает.
        if (cancelled || !value) {
          if (wrapper.parentNode) {
            wrapper.parentNode.removeChild(wrapper);
          }
          return;
        }
        text.textContent = value;
        text.removeAttribute("data-placeholder");
        var added = effectiveConspectTags(conspect);
        if (index < 0 || index > added.length) {
          index = added.length;
        }
        added.splice(index, 0, value);
        performAction(
          {
            type: "tags",
            action: "Добавлен тег «" + value + "»",
            ref: conspectRef(subject, conspect),
          },
          function () {
            storeConspectTags(conspect, added);
          }
        );
        scheduleRender();
        return;
      }

      if (cancelled) {
        text.textContent = original;
        return;
      }

      var tags = effectiveConspectTags(conspect);
      if (index < 0 || index >= tags.length) {
        text.textContent = original;
        return;
      }

      if (!value) {
        // Пустое значение удаляет только эту плашку.
        var removedTag = tags[index];
        tags.splice(index, 1);
        performAction(
          {
            type: "tags",
            action: "Удалён тег «" + removedTag + "»",
            ref: conspectRef(subject, conspect),
          },
          function () {
            storeConspectTags(conspect, tags);
          }
        );
        var container = wrapper.parentNode;
        if (container) {
          container.removeChild(wrapper);
          reindexTagWrappers(container);
        }
        scheduleRender();
        return;
      }

      if (value === tags[index]) {
        text.textContent = value;
        return;
      }

      var previousTag = tags[index];
      tags[index] = value;
      performAction(
        {
          type: "tags",
          action:
            "Тег «" + previousTag + "» переименован в «" + value + "»",
          ref: conspectRef(subject, conspect),
        },
        function () {
          storeConspectTags(conspect, tags);
        }
      );
      text.textContent = value;
      // Рендер после сохранения может быть отложен (переход к «+»),
      // поэтому данные плашки обновляем сразу, без него.
      wrapper.setAttribute("data-tag", value);
      text.setAttribute(
        "aria-label",
        "Тег «" + value + "». Двойной клик или Enter — переименовать."
      );
      var cross = wrapper.querySelector(".tag-remove");
      if (cross) {
        cross.setAttribute("aria-label", "Удалить тег «" + value + "»");
      }
      scheduleRender();
    }

    function onKey(event) {
      if (event.key === "Enter") {
        event.preventDefault();
        text.blur();
      } else if (event.key === "Escape") {
        event.preventDefault();
        cancelled = true;
        text.blur();
      }
    }

    text.addEventListener("keydown", onKey);
    text.addEventListener("blur", finish, { once: true });
  }

  function attachConspectTagEditing(subject, conspect) {
    var badges = document.getElementById("conspect-badges");
    if (!badges) {
      return;
    }

    Array.prototype.slice
      .call(badges.querySelectorAll(".badge-tag"))
      .forEach(function (wrapper) {
        var text = wrapper.querySelector(".tag-text");
        var remove = wrapper.querySelector(".tag-remove");
        if (text) {
          text.addEventListener("dblclick", function (event) {
            event.preventDefault();
            beginTagEditing(subject, conspect, wrapper, text, false);
          });
          text.addEventListener("keydown", function (event) {
            if (
              !text.isContentEditable &&
              (event.key === "Enter" || event.key === "F2")
            ) {
              event.preventDefault();
              beginTagEditing(subject, conspect, wrapper, text, false);
            }
          });
        }
        if (remove) {
          remove.addEventListener("click", function () {
            var index = tagIndex(wrapper);
            var tags = effectiveConspectTags(conspect);
            if (index < 0 || index >= tags.length) {
              return;
            }
            var removedTag = tags[index];
            tags.splice(index, 1);
            performAction(
              {
                type: "tags",
                action: "Удалён тег «" + removedTag + "»",
                ref: conspectRef(subject, conspect),
              },
              function () {
                storeConspectTags(conspect, tags);
              }
            );
            render();
          });
        }
      });

    var addButton = document.getElementById("conspect-tag-add");
    if (addButton) {
      // Кнопка не должна забирать фокус у открытой правки: иначе правка
      // закроется и перерисует DOM раньше, чем начнётся новый тег.
      addButton.addEventListener("mousedown", function (event) {
        if (activeTagText && activeTagText.isContentEditable) {
          event.preventDefault();
        }
      });
      addButton.addEventListener("click", function () {
        if (activeTagText && activeTagText.isContentEditable) {
          suppressTagRender = true;
          activeTagText.blur();
          suppressTagRender = false;
        }
        var wrapper = document.createElement("span");
        wrapper.className = "badge badge-tag is-editing";
        wrapper.setAttribute("data-tag", "");
        wrapper.setAttribute(
          "data-tag-index",
          String(effectiveConspectTags(conspect).length)
        );
        var text = document.createElement("span");
        text.className = "tag-text";
        text.setAttribute("data-placeholder", "новый тег");
        text.setAttribute(
          "title",
          "Введите тег; Enter или клик вне — сохранить, Escape — отменить"
        );
        wrapper.appendChild(text);
        badges.insertBefore(wrapper, addButton);
        beginTagEditing(subject, conspect, wrapper, text, true);
      });
    }

    var reset = document.getElementById("conspect-tags-reset");
    if (reset) {
      reset.addEventListener("click", function () {
        performAction(
          {
            type: "tags",
            action: "Возвращены исходные теги",
            ref: conspectRef(subject, conspect),
          },
          function () {
            var edits = readStore(CONSPECT_TAGS_KEY);
            delete edits[conspect.dir];
            writeTagStore(edits);
          }
        );
        render();
      });
    }
  }

  function attachSceneMetaEditing(subject, conspect, scene) {
    ["title", "summary"].forEach(function (kind) {
      attachInlineTextEditing({
        id: "scene-" + kind,
        save: function (value) {
          var patch = {};
          patch[kind] = value;
          performAction(
            {
              type: "scene-meta",
              action:
                kind === "title"
                  ? "Изменён заголовок фрагмента"
                  : "Изменено описание фрагмента",
              ref: sceneRef(subject, conspect, scene),
            },
            function () {
              storeSceneMeta(scene, patch);
            }
          );
        },
      });
    });

    var reset = document.getElementById("scene-meta-reset");
    if (reset) {
      reset.addEventListener("click", function () {
        performAction(
          {
            type: "scene-meta",
            action: "Возвращены исходные заголовок, описание и id фрагмента",
            ref: sceneRef(subject, conspect, scene),
          },
          function () {
            var edits = readStore(SCENE_META_KEY);
            delete edits[scene.file];
            writeStore(SCENE_META_KEY, edits);
          }
        );
        setSceneHash(sceneHref(subject, conspect, scene));
        render();
      });
    }
  }

  function attachSceneIdEditing(subject, conspect, scene) {
    var input = document.getElementById("scene-id");
    if (!input) {
      return;
    }
    var status = document.getElementById("scene-id-status");
    var prefix = effectiveScenePrefix(scene);
    var committing = false;

    function setStatus(message) {
      if (status) {
        status.textContent = message || "";
      }
    }

    function commit() {
      if (committing) {
        return;
      }
      committing = true;
      var slug = input.value.trim().toLowerCase();
      if (prefix && slug.indexOf(prefix) === 0) {
        slug = slug.slice(prefix.length);
      }
      if (!slug) {
        input.classList.add("is-invalid");
        setStatus("id не может быть пустым");
        committing = false;
        return;
      }
      if (!SCENE_ID_RE.test(slug)) {
        input.classList.add("is-invalid");
        setStatus("Только строчные латинские буквы, цифры и _");
        committing = false;
        return;
      }
      input.classList.remove("is-invalid");
      setStatus("");
      if (slug === effectiveSceneSlug(scene)) {
        input.value = slug;
        committing = false;
        return;
      }
      var previousSlug = effectiveSceneSlug(scene);
      performAction(
        {
          type: "scene-meta",
          action: "Изменён id фрагмента: «" + previousSlug + "» → «" + slug + "»",
          ref: sceneRef(subject, conspect, scene),
        },
        function () {
          storeSceneMeta(scene, { id: slug });
        }
      );
      setSceneHash(sceneHref(subject, conspect, scene));
      committing = false;
      render();
    }

    input.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        commit();
      } else if (event.key === "Escape") {
        event.preventDefault();
        input.value = effectiveSceneSlug(scene);
        input.classList.remove("is-invalid");
        setStatus("");
      }
    });
    input.addEventListener("blur", commit);
  }

  function attachCopyPath(conspect, scene) {
    var button = document.getElementById("copy-path");
    if (!button) {
      return;
    }
    button.addEventListener("click", function () {
      var path = scenePath(conspect, scene);
      var label = "Скопировать путь к файлу";

      function done() {
        button.classList.add("is-copied");
        button.setAttribute("aria-label", "Путь скопирован");
        button.title = "Путь скопирован";
        window.setTimeout(function () {
          button.classList.remove("is-copied");
          button.setAttribute("aria-label", label);
          button.title = label;
        }, 1500);
      }

      copyTextToClipboard(path, done, function () {
        window.prompt("Скопируйте путь к файлу:", path);
      });
    });
  }

  /* ---------- Блок кода: подсветка, редактор, стили ---------- */

  var PY_KEYWORDS = {
    False: true,
    None: true,
    True: true,
    and: true,
    as: true,
    assert: true,
    async: true,
    await: true,
    break: true,
    class: true,
    continue: true,
    def: true,
    del: true,
    elif: true,
    else: true,
    except: true,
    finally: true,
    for: true,
    from: true,
    global: true,
    if: true,
    import: true,
    in: true,
    is: true,
    lambda: true,
    nonlocal: true,
    not: true,
    or: true,
    pass: true,
    raise: true,
    return: true,
    try: true,
    while: true,
    with: true,
    yield: true,
  };

  // Один проход по тексту: альтернативы идут от специфичных к общим.
  // Строки (тройные, f-строки, префиксы r/b/u) и комментарии забирают свой
  // текст целиком, поэтому кавычки и `#` внутри них не ломают разметку.
  var PY_TOKEN_RE = /(?:[rRbBuUfF]{1,2})?(?:'''[\s\S]*?(?:'''|$)|"""[\s\S]*?(?:"""|$)|'(?:\\[\s\S]|[^'\\\n])*'?|"(?:\\[\s\S]|[^"\\\n])*"?)|#[^\n]*|@[A-Za-z_][A-Za-z0-9_.]*|(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.[\d_]*)?(?:[eE][+-]?\d+)?[jJ]?)|[A-Za-z_][A-Za-z0-9_]*|\s+|[^]/g;
  var PY_CONST_RE = /^[A-Z][A-Z0-9_]+$/;
  // <pre> не рисует пустую строку после последнего перевода строки, а
  // textarea — рисует. Невидимый маркер выравнивает число строк подсветки,
  // нумерации и редактора.
  var CODE_EOL_MARK = "\u200b";

  function isPythonCall(text, index) {
    var position = index;
    while (position < text.length && /[ \t]/.test(text.charAt(position))) {
      position += 1;
    }
    return text.charAt(position) === "(";
  }

  function highlightPythonToken(text, index, token) {
    var first = token.charAt(0);
    var className = "";
    if (first === "#") {
      className = "tok-comment";
    } else if (first === "'" || first === '"' || /^[rRbBuUfF]{1,2}['"]/.test(token)) {
      className = "tok-string";
    } else if (first === "@") {
      className = "tok-decorator";
    } else if (/^[0-9]/.test(token)) {
      className = "tok-number";
    } else if (/^[A-Za-z_]/.test(token)) {
      if (PY_KEYWORDS[token]) {
        className = "tok-keyword";
      } else if (token === "self" || token === "cls") {
        className = "tok-self";
      } else if (PY_CONST_RE.test(token)) {
        className = "tok-const";
      } else if (isPythonCall(text, index + token.length)) {
        className = "tok-call";
      }
    }
    if (!className) {
      return esc(token);
    }
    return '<span class="' + className + '">' + esc(token) + "</span>";
  }

  function highlightPython(code) {
    var text = normalizeCode(code);
    var html = "";
    var match;
    PY_TOKEN_RE.lastIndex = 0;
    while ((match = PY_TOKEN_RE.exec(text)) !== null) {
      if (!match[0]) {
        PY_TOKEN_RE.lastIndex += 1;
        continue;
      }
      html += highlightPythonToken(text, match.index, match[0]);
    }
    return html;
  }

  function highlightedCodeHtml(code) {
    var text = normalizeCode(code);
    var suffix = text.charAt(text.length - 1) === "\n" ? CODE_EOL_MARK : "";
    return highlightPython(text) + suffix;
  }

  function codeLineNumbers(count) {
    var numbers = [];
    for (var index = 1; index <= count; index += 1) {
      numbers.push(index);
    }
    return numbers.join("\n");
  }

  // Полосы изменённых строк в gutter. Высоты задаются через
  // --code-line-height: тот же множитель использует общая типографика кода,
  // поэтому полосы не разъезжаются с номерами и текстом.
  function codeMarksHtml(base, current) {
    var helper = window.LEARNING_CODE_DIFF;
    if (!helper || !helper.diffLines) {
      return "";
    }
    var diff = helper.diffLines(base, current);
    if (!diff.changed) {
      return "";
    }
    function offset(count) {
      return "calc(var(--code-line-height, 1.5) * 1em * " + count + ")";
    }
    var html = "";
    diff.runs.forEach(function (run) {
      html +=
        '<span class="code-mark is-' +
        run.kind +
        '" style="top:' +
        offset(run.start) +
        ";height:" +
        offset(run.count) +
        '"></span>';
    });
    diff.deletedAt.forEach(function (index) {
      html +=
        '<span class="code-mark is-deleted" style="top:' +
        offset(index) +
        '"></span>';
    });
    return html;
  }

  function normalizeCodeStyle(value) {
    return CODE_STYLES.indexOf(value) === -1 ? "classic" : value;
  }

  function effectiveCodeStyle() {
    return normalizeCodeStyle(
      document.documentElement.getAttribute("data-code-style")
    );
  }

  function readStoredCodeStyle() {
    try {
      var value = window.localStorage.getItem(CODE_STYLE_KEY);
      return CODE_STYLES.indexOf(value) === -1 ? null : value;
    } catch (error) {
      return null;
    }
  }

  // Стиль применяется атрибутом на <html>, поэтому переключение не требует
  // render() и не трогает остальную страницу.
  function applyCodeStyle(style, persist) {
    var value = normalizeCodeStyle(style);
    document.documentElement.setAttribute("data-code-style", value);
    var buttons = document.querySelectorAll(".code-style-option");
    for (var index = 0; index < buttons.length; index += 1) {
      var active = buttons[index].getAttribute("data-code-choice") === value;
      buttons[index].setAttribute("aria-pressed", active ? "true" : "false");
      if (active) {
        buttons[index].classList.add("is-active");
      } else {
        buttons[index].classList.remove("is-active");
      }
    }
    if (persist) {
      try {
        window.localStorage.setItem(CODE_STYLE_KEY, value);
      } catch (error) {
        /* приватный режим: стиль применится, но не сохранится */
      } finally {
        invalidateStoreKey(CODE_STYLE_KEY);
      }
    }
    return value;
  }

  function attachCodeStyleSwitch() {
    var container = document.getElementById("code-style");
    if (!container) {
      return;
    }
    var buttons = container.querySelectorAll(".code-style-option");
    for (var index = 0; index < buttons.length; index += 1) {
      (function (button) {
        // preventDefault на mousedown не даёт редактору потерять фокус:
        // иначе blur сохранил бы правку и render() съел бы клик.
        button.addEventListener("mousedown", function (event) {
          event.preventDefault();
        });
        button.addEventListener("click", function () {
          applyCodeStyle(button.getAttribute("data-code-choice"), true);
        });
      })(buttons[index]);
    }
  }

  function renderCodeStyleSwitch() {
    var current = effectiveCodeStyle();
    var html = '<p class="code-style" id="code-style">' +
      '<span class="code-style-label">Стиль:</span>';
    CODE_STYLES.forEach(function (style, index) {
      if (index) {
        html += '<span class="code-style-sep" aria-hidden="true">·</span>';
      }
      html += '<button type="button" class="button-link code-style-option' +
        (style === current ? " is-active" : "") +
        '" data-code-choice="' + esc(style) + '" aria-pressed="' +
        (style === current ? "true" : "false") + '">' +
        esc(CODE_STYLE_LABELS[style]) +
        "</button>";
    });
    html += "</p>";
    return html;
  }

  function renderCodeLocalNotice(scene) {
    if (isLocalScene(scene) || getCodeEdit(scene) === null) {
      return "";
    }
    var original = normalizeCode(scene.code || "");
    var html = '<div class="local-notice">' +
      '<p class="local-hint">Изменена — в репозитории остался исходный код.</p>' +
      '<button type="button" class="button-link" id="code-reset">Вернуть оригинал</button>' +
      "</div>";
    if (original.trim()) {
      html += '<details class="code-original"><summary>Оригинал из файла</summary>' +
        "<pre><code>" + esc(original) + "</code></pre></details>";
    }
    return html;
  }

  // Кнопка полного экрана у редактора кода: видимой подписи нет, состояние
  // читается иконкой и aria-pressed. Разворачивание сделано CSS-классом, а не
  // Fullscreen API: API требует жеста, может быть отклонён политикой браузера
  // и не работает в headless Chrome, а CSS-режим даёт детерминированные
  // Escape, возврат фокуса и очистку при смене маршрута.
  var CODE_EXPAND_SVG =
    '<svg class="icon-button-icon icon-button-icon-main" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>';
  var CODE_COLLAPSE_SVG =
    '<svg class="icon-button-icon icon-button-icon-alt" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M16 21v-3a2 2 0 0 1 2-2h3"/></svg>';
  var CODE_FULLSCREEN_LABEL = "Развернуть редактор кода на весь экран";
  var CODE_FULLSCREEN_EXIT_LABEL = "Свернуть редактор кода";
  var CODE_FULLSCREEN_HINT =
    "Развернуть редактор кода на весь экран. Escape в полноэкранном режиме сворачивает редактор, а не отменяет правку.";
  var CODE_FULLSCREEN_EXIT_HINT =
    "Свернуть редактор кода. Escape в полноэкранном режиме сворачивает редактор, а не отменяет правку.";
  var COPY_ICON_SVG =
    '<svg class="icon-button-icon icon-button-icon-main" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  var COPY_DONE_SVG =
    '<svg class="icon-button-icon icon-button-icon-alt" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 6 9 17l-5-5"/></svg>';

  // Общая иконочная кнопка копирования: без видимой подписи, доступное имя
  // в aria-label/title, успех — галочка вместо иконки. Классы .icon-button и
  // .copy-button переиспользуемы, в том числе для будущих блоков кода.
  function renderCopyIconButton(id, label) {
    return (
      '<button type="button" class="icon-button copy-button code-copy" id="' +
      esc(id) +
      '" aria-label="' +
      esc(label) +
      '" title="' +
      esc(label) +
      '">' +
      COPY_ICON_SVG +
      COPY_DONE_SVG +
      "</button>"
    );
  }

  function renderCodeFullscreenButton() {
    return (
      '<button type="button" class="icon-button code-fullscreen" id="code-fullscreen" ' +
      'aria-label="' + esc(CODE_FULLSCREEN_LABEL) + '" ' +
      'title="' + esc(CODE_FULLSCREEN_LABEL) + '" ' +
      'aria-pressed="false" ' +
      'data-longhint="' + esc(CODE_FULLSCREEN_HINT) + '">' +
      CODE_EXPAND_SVG +
      CODE_COLLAPSE_SVG +
      "</button>"
    );
  }

  function renderSceneCode(scene) {
    var code = effectiveSceneCode(scene);
    var baseCode = normalizeCode(scene.code || "");
    var hasCode = !!code.trim();
    var editHint = hasCode
      ? "Двойной клик или Enter — редактировать код; клик вне или Ctrl+Enter — сохранить, Escape — отменить. Изменения сохранятся только в этом браузере."
      : "Двойной клик или Enter — добавить код; клик вне или Ctrl+Enter — сохранить, Escape — отменить. Изменения сохранятся только в этом браузере.";
    var lines = code.split("\n");
    var digits = String(lines.length).length;
    var html = '<div class="code-block' + (hasCode ? " has-copy" : " code-block-empty") +
      '" id="scene-code" data-scene-file="' + esc(scene.file) +
      '" tabindex="0" role="button"' +
      ' data-longhint="' + esc(editHint) + '"' +
      ' aria-label="Код фрагмента. Двойной клик или Enter — ' +
      (hasCode ? "редактировать." : "добавить код.") + '">';
    if (hasCode) {
      html += '<div class="code-actions">' +
        renderCopyIconButton("code-copy", "Скопировать код фрагмента") +
        '<span class="visually-hidden" id="code-copy-status" role="status"></span>' +
        renderCodeFullscreenButton() +
        "</div>";
    } else {
      html += '<div class="code-actions">' + renderCodeFullscreenButton() + "</div>";
    }
    if (!hasCode) {
      html += '<div class="code-empty" data-placeholder="Двойной клик, чтобы добавить код"></div>';
    }
    html += '<div class="code-scroll" id="code-scroll">';
    html += '<div class="code-lines" id="code-lines" aria-hidden="true" ' +
      'style="min-width: ' + (digits + 1) + 'ch">' +
      '<span class="code-marks" id="code-marks">' + codeMarksHtml(baseCode, code) + "</span>" +
      '<span class="code-numbers" id="code-numbers">' +
      esc(codeLineNumbers(lines.length)) + "</span></div>";
    html += '<div class="code-main" id="code-main"><pre class="code-view">' +
      '<code class="code-highlight" id="code-highlight">' + highlightedCodeHtml(code) +
      "</code></pre></div>";
    html += "</div>";
    html += "</div>";
    html += renderCodeStyleSwitch();
    html += renderCodeLocalNotice(scene);
    return html;
  }

  function codeLineStart(value, index) {
    if (index <= 0) {
      return 0;
    }
    return value.lastIndexOf("\n", index - 1) + 1;
  }

  function insertCodeNewline(textarea) {
    var value = textarea.value;
    var start = textarea.selectionStart;
    var end = textarea.selectionEnd;
    var lineStart = codeLineStart(value, start);
    var line = value.slice(lineStart, start);
    var indentMatch = /^[ \t]*/.exec(line);
    var indent = indentMatch ? indentMatch[0] : "";
    var trimmed = line.replace(/\s+$/, "");
    if (trimmed.charAt(trimmed.length - 1) === ":") {
      indent += "    ";
    }
    textarea.setRangeText("\n" + indent, start, end, "end");
    return true;
  }

  // Tab/Shift+Tab: без выделения — 4 пробела в позицию каретки, с выделением
  // нескольких строк — отступ/снятие отступа у всех строк.
  function indentCodeSelection(textarea, outdent) {
    var value = textarea.value;
    var start = textarea.selectionStart;
    var end = textarea.selectionEnd;
    if (!outdent && value.slice(start, end).indexOf("\n") === -1) {
      textarea.setRangeText("    ", start, end, "end");
      return true;
    }
    var first = codeLineStart(value, start);
    var lastStart = codeLineStart(value, end > start ? end - 1 : end);
    var blockEnd = value.indexOf("\n", lastStart);
    if (blockEnd === -1) {
      blockEnd = value.length;
    }
    var block = value.slice(first, blockEnd);
    var oldLines = block.split("\n");
    var newLines = oldLines.map(function (line) {
      if (outdent) {
        return line.replace(/^\t|^ {1,4}/, "");
      }
      return line ? "    " + line : line;
    });
    var next = newLines.join("\n");
    if (next === block) {
      return false;
    }
    textarea.setRangeText(next, first, blockEnd, "start");
    if (start === end) {
      var lineIndex = value.slice(first, start).split("\n").length - 1;
      var removed = oldLines[lineIndex].length - newLines[lineIndex].length;
      var caret = Math.max(first, start - removed);
      textarea.setSelectionRange(caret, caret);
    } else {
      textarea.setSelectionRange(first, first + next.length);
    }
    return true;
  }

  // Полноэкранный режим редактора кода — CSS-разворачивание блока поверх
  // вьюпорта. Состояние хранится отдельно от DOM: renderRoute обязан снять
  // классы и блокировку прокрутки, даже если редактор уже пересоздан.
  var codeFullscreenState = null;

  function isCodeFullscreen() {
    return codeFullscreenState !== null;
  }

  function syncCodeFullscreenButton(button, active) {
    if (!button) {
      return;
    }
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
    button.setAttribute(
      "aria-label",
      active ? CODE_FULLSCREEN_EXIT_LABEL : CODE_FULLSCREEN_LABEL
    );
    button.title = active
      ? CODE_FULLSCREEN_EXIT_LABEL + ". Escape — выйти."
      : CODE_FULLSCREEN_LABEL;
    button.setAttribute(
      "data-longhint",
      active ? CODE_FULLSCREEN_EXIT_HINT : CODE_FULLSCREEN_HINT
    );
  }

  // Ширина классического скроллбара страницы: пока режим открыт, body
  // не прокручивается, и без компенсации центрированная страница сдвигается.
  function codeFullscreenScrollbarWidth() {
    return Math.max(0, window.innerWidth - document.documentElement.clientWidth);
  }

  function enterCodeFullscreen(block, button) {
    if (codeFullscreenState) {
      return;
    }
    var scrollEl = block.querySelector(".code-scroll");
    var textarea = block.querySelector(".code-input");
    codeFullscreenState = {
      block: block,
      button: button,
      scrollEl: scrollEl,
      // Ссылка на исходный textarea: при выходе по ней понимаем, что
      // selectionStart/End всё ещё принадлежат тому же полю.
      textarea: textarea,
      scrollLeft: scrollEl ? scrollEl.scrollLeft : 0,
      scrollTop: scrollEl ? scrollEl.scrollTop : 0,
      caretStart: textarea ? textarea.selectionStart : 0,
      caretEnd: textarea ? textarea.selectionEnd : 0,
    };
    document.documentElement.style.setProperty(
      "--code-scrollbar-w",
      codeFullscreenScrollbarWidth() + "px"
    );
    document.body.classList.add("code-fullscreen-open");
    block.classList.add("is-fullscreen");
    syncCodeFullscreenButton(button, true);
    document.addEventListener("keydown", onCodeFullscreenKeydown, false);

    // Метрики блока меняются после переключения в fixed; прокрутку и каретку
    // возвращаем на следующем кадре, когда браузер уже пересчитал layout.
    window.requestAnimationFrame(function () {
      if (!codeFullscreenState || codeFullscreenState.block !== block) {
        return;
      }
      if (scrollEl) {
        scrollEl.scrollLeft = codeFullscreenState.scrollLeft;
        scrollEl.scrollTop = codeFullscreenState.scrollTop;
      }
      var active = block.querySelector(".code-input");
      if (active) {
        active.focus({ preventScroll: true });
        active.setSelectionRange(
          codeFullscreenState.caretStart,
          codeFullscreenState.caretEnd
        );
      }
    });
  }

  function exitCodeFullscreen(options) {
    var state = codeFullscreenState;
    if (!state) {
      return;
    }
    var focus = !!(options && options.focus);
    codeFullscreenState = null;
    document.removeEventListener("keydown", onCodeFullscreenKeydown, false);

    // Пока редактор был развёрнут, пользователь мог прокрутить код.
    // Возвращаем актуальную прокрутку, а не ту, что была при входе.
    var currentLeft = state.scrollEl ? state.scrollEl.scrollLeft : 0;
    var currentTop = state.scrollEl ? state.scrollEl.scrollTop : 0;
    state.block.classList.remove("is-fullscreen");
    document.body.classList.remove("code-fullscreen-open");
    document.documentElement.style.removeProperty("--code-scrollbar-w");
    syncCodeFullscreenButton(state.button, false);

    if (state.scrollEl) {
      state.scrollEl.scrollLeft = currentLeft;
      state.scrollEl.scrollTop = currentTop;
    }
    if (!focus) {
      return;
    }
    window.requestAnimationFrame(function () {
      var textarea = state.block.querySelector(".code-input");
      if (textarea) {
        // Каретка могла сдвинуться, пока редактор был развёрнут. Берём её
        // текущую позицию до focus(); сохранённую при входе используем
        // только если поле успели пересоздать.
        var start = state.caretStart;
        var end = state.caretEnd;
        if (
          textarea === state.textarea &&
          typeof textarea.selectionStart === "number" &&
          typeof textarea.selectionEnd === "number"
        ) {
          start = textarea.selectionStart;
          end = textarea.selectionEnd;
        }
        textarea.focus({ preventScroll: true });
        textarea.setSelectionRange(start, end);
      } else if (state.button && state.button.isConnected) {
        state.button.focus({ preventScroll: true });
      }
    });
  }

  // Вызывается из renderRoute: DOM страницы заменяется, поэтому режим надо
  // снять без возврата фокуса на исчезающий элемент.
  function resetCodeFullscreen() {
    exitCodeFullscreen({ focus: false });
  }

  function onCodeFullscreenKeydown(event) {
    if (event.key !== "Escape" || !codeFullscreenState) {
      return;
    }
    event.preventDefault();
    exitCodeFullscreen({ focus: true });
  }

  // Попадание в полосу прокрутки .code-scroll: цель события — сам скроллер,
  // а координаты лежат правее clientWidth или ниже clientHeight (включая
  // место под классический скроллбар). Такие клики не перехватываем, иначе
  // перетаскивание ползунка перестанет работать.
  function isCodeScrollbarHit(event, scrollEl) {
    if (!scrollEl || typeof event.clientX !== "number") {
      return false;
    }
    var rect = scrollEl.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX >= rect.right ||
      event.clientY < rect.top ||
      event.clientY >= rect.bottom
    ) {
      return false;
    }
    var x = event.clientX - rect.left - scrollEl.clientLeft;
    var y = event.clientY - rect.top - scrollEl.clientTop;
    return x >= scrollEl.clientWidth || y >= scrollEl.clientHeight;
  }

  function attachCodeEditing(subject, conspect, scene, block) {
    var highlightEl = document.getElementById("code-highlight");
    var linesEl = document.getElementById("code-lines");
    var numbersEl = document.getElementById("code-numbers");
    var marksEl = document.getElementById("code-marks");
    var mainEl = document.getElementById("code-main");
    var fullscreenButton = document.getElementById("code-fullscreen");
    if (!highlightEl || !linesEl || !mainEl) {
      return;
    }
    var original = effectiveSceneCode(scene);
    var baseCode = normalizeCode(scene.code || "");
    var textarea = null;
    var finished = false;

    function updateView(value) {
      var code = normalizeCode(value);
      var lines = code.split("\n");
      highlightEl.innerHTML = highlightedCodeHtml(code);
      if (numbersEl) {
        numbersEl.textContent = codeLineNumbers(lines.length);
      }
      linesEl.style.minWidth = String(lines.length).length + 1 + "ch";
      if (marksEl) {
        marksEl.innerHTML = codeMarksHtml(baseCode, code);
      }
    }

    function beginEditing() {
      if (textarea) {
        return;
      }
      finished = false;
      textarea = document.createElement("textarea");
      textarea.className = "code-input";
      textarea.id = "code-input";
      textarea.value = normalizeCode(original);
      textarea.setAttribute("spellcheck", "false");
      textarea.setAttribute("autocomplete", "off");
      textarea.setAttribute("autocapitalize", "off");
      textarea.setAttribute("wrap", "off");
      textarea.setAttribute(
        "aria-label",
        "Редактор кода фрагмента. Ctrl+Enter — сохранить, Escape — отменить."
      );
      mainEl.appendChild(textarea);
      block.classList.add("is-editing");

      textarea.addEventListener("input", function () {
        updateView(textarea.value);
      });
      textarea.addEventListener("keydown", function (event) {
        if (event.key === "Tab") {
          event.preventDefault();
          if (indentCodeSelection(textarea, event.shiftKey)) {
            updateView(textarea.value);
          }
        } else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          finishEditing(false);
        } else if (event.key === "Enter") {
          event.preventDefault();
          if (insertCodeNewline(textarea)) {
            updateView(textarea.value);
          }
        } else if (event.key === "Escape") {
          event.preventDefault();
          // В полном экране Escape сначала сворачивает редактор и только
          // второй Escape отменяет правку.
          if (isCodeFullscreen()) {
            exitCodeFullscreen({ focus: true });
            return;
          }
          finishEditing(true);
        }
      });
      textarea.addEventListener("blur", function () {
        finishEditing(false);
      });

      textarea.focus();
      textarea.setSelectionRange(0, 0);
      textarea.scrollTop = 0;
    }

    function finishEditing(cancelled) {
      if (finished) {
        return;
      }
      finished = true;
      if (isCodeFullscreen() && codeFullscreenState.block === block) {
        exitCodeFullscreen({ focus: false });
      }
      var value = normalizeCode(textarea.value);
      block.classList.remove("is-editing");
      if (textarea.parentNode) {
        textarea.parentNode.removeChild(textarea);
      }
      textarea = null;
      if (cancelled || value === original) {
        updateView(original);
        return;
      }
      var baseCode = normalizeCode(scene.code || "");
      performAction(
        {
          type: "code",
          action:
            trimCodeEnd(value) === trimCodeEnd(baseCode)
              ? "Возвращён исходный код фрагмента"
              : "Изменён код фрагмента",
          ref: sceneRef(subject, conspect, scene),
        },
        function () {
          storeSceneCode(conspect, scene, value);
        }
      );
      // render() отложен, как у озвучки: иначе клик по ссылке или кнопке,
      // который вызвал blur, теряется вместе с заменённым DOM.
      if (value.trim()) {
        block.classList.remove("code-block-empty");
        block.classList.add("has-copy");
        var emptyEl = block.querySelector(".code-empty");
        if (emptyEl && emptyEl.parentNode) {
          emptyEl.parentNode.removeChild(emptyEl);
        }
      }
      window.setTimeout(render, 60);
    }

    if (fullscreenButton) {
      // preventDefault на mousedown не даёт textarea потерять фокус: иначе
      // blur сохранил бы правку и render() убрал бы блок вместе с режимом.
      fullscreenButton.addEventListener("mousedown", function (event) {
        event.preventDefault();
      });
      fullscreenButton.addEventListener("click", function () {
        if (isCodeFullscreen()) {
          exitCodeFullscreen({ focus: true });
          return;
        }
        if (!textarea) {
          beginEditing();
        }
        enterCodeFullscreen(block, fullscreenButton);
      });
    }

    // В полноэкранном режиме клик по пустой области блока (padding
    // .code-scroll, gutter, пространство под последней строкой) не должен
    // через blur сохранять и закрывать редактор. Оставляем фокус в textarea
    // и ставим каретку в конец; кнопки действий и скроллбар не трогаем.
    // Вне fullscreen mousedown обрабатывается как прежде.
    block.addEventListener("mousedown", function (event) {
      if (!isCodeFullscreen() || !textarea) {
        return;
      }
      if (event.button !== undefined && event.button !== 0) {
        return;
      }
      if (event.target === textarea) {
        return;
      }
      if (event.target && event.target.closest && event.target.closest("button")) {
        return;
      }
      var scrollEl = block.querySelector(".code-scroll");
      if (isCodeScrollbarHit(event, scrollEl)) {
        return;
      }
      event.preventDefault();
      textarea.focus({ preventScroll: true });
      var end = textarea.value.length;
      textarea.setSelectionRange(end, end);
    });

    block.addEventListener("dblclick", function (event) {
      if (event.target && event.target.closest && event.target.closest("button")) {
        return;
      }
      event.preventDefault();
      beginEditing();
    });
    block.addEventListener("keydown", function (event) {
      if (block.classList.contains("is-editing")) {
        return;
      }
      if (event.key !== "Enter" && event.key !== "F2") {
        return;
      }
      if (event.target && event.target !== block) {
        return;
      }
      event.preventDefault();
      beginEditing();
    });
  }

  function attachSceneCode(subject, conspect, scene) {
    var block = document.getElementById("scene-code");
    if (!block) {
      return;
    }
    var copyButton = document.getElementById("code-copy");
    if (copyButton) {
      var copyStatus = document.getElementById("code-copy-status");
      var copyLabel = "Скопировать код фрагмента";
      var copiedLabel = "Код скопирован";

      function setCopied(copied) {
        copyButton.classList.toggle("is-copied", copied);
        copyButton.setAttribute(
          "aria-label",
          copied ? copiedLabel : copyLabel
        );
        copyButton.title = copied ? copiedLabel : copyLabel;
        if (copyStatus) {
          copyStatus.textContent = copied ? copiedLabel : "";
        }
      }

      copyButton.addEventListener("click", function () {
        var text = effectiveSceneCode(scene);
        copyTextToClipboard(
          text,
          function () {
            setCopied(true);
            window.setTimeout(function () {
              setCopied(false);
            }, 1500);
          },
          function () {
            window.prompt("Скопируйте код фрагмента:", text);
          }
        );
      });
    }

    var reset = document.getElementById("code-reset");
    if (reset) {
      reset.addEventListener("click", function () {
        performAction(
          {
            type: "code",
            action: "Возвращён исходный код фрагмента",
            ref: sceneRef(subject, conspect, scene),
          },
          function () {
            var edits = readStore(CODE_KEY);
            delete edits[scene.file];
            writeStore(CODE_KEY, edits);
          }
        );
        render();
      });
    }

    attachCodeStyleSwitch();
    attachCodeEditing(subject, conspect, scene, block);
  }

  function renderScene(subject, conspect, scene) {
    var index = conspect.scenes.indexOf(scene);
    var html = renderBreadcrumbs([
      { label: "Все предметы", href: "#/" },
      { label: effectiveSubjectTitle(subject), href: subjectHref(subject) },
      { label: effectiveConspectTitle(conspect), href: conspectHref(subject, conspect) },
      { label: sceneTitle(scene) },
    ]);

    // Кнопка промпта стоит в одной строке с заголовком и прижата вправо.
    // Обёртка нужна только для раскладки: inline-редактор по-прежнему ищет
    // #scene-title и правит его содержимое, не задевая кнопку.
    html += '<div class="scene-title-row">';
    html += '<h1 class="inline-editable" id="scene-title" tabindex="0" role="button" ' +
      'data-longhint="Двойной клик или Enter — изменить заголовок; клик вне текста сохраняет правку. Изменение останется только в этом браузере." ' +
      'aria-label="Заголовок фрагмента. Двойной клик или Enter — изменить.">' +
      '<span class="inline-editable-text">' + esc(sceneTitle(scene)) + "</span>" +
      '<span class="inline-edit-mark">' + EDIT_MARK_SVG + "</span>" +
      "</h1>";
    html += renderPromptToggle();
    html += "</div>";
    html += '<p class="muted inline-editable" id="scene-summary" tabindex="0" role="button" ' +
      'data-longhint="Двойной клик или Enter — изменить описание; клик вне текста сохраняет правку. Изменение останется только в этом браузере." ' +
      'aria-label="Описание фрагмента. Двойной клик или Enter — изменить.">' +
      '<span class="inline-editable-text">' + esc(sceneSummary(scene)) + "</span>" +
      '<span class="inline-edit-mark">' + EDIT_MARK_SVG + "</span>" +
      "</p>";
    html += renderSceneMetaHint(scene);
    html += '<div class="badges" id="scene-badges">';
    html += '<span class="badge badge-position">фрагмент ' + (index + 1) + " из " + conspect.scenes.length + "</span>";
    html += renderSceneCommentsBadge(cachedSceneComments(subject, conspect, scene));
    if (isLocalScene(scene)) {
      html += '<span class="badge badge-local">черновик в браузере</span>';
    }
    html += '<span class="badge">' + esc(scene.class || "Scene") + "</span>";
    html += "</div>";
    html += renderNarration(scene);

    html += '<div class="section-head source-head">' +
      '<div class="source-title"><h2>Исходники фрагмента</h2>' +
      '<button type="button" class="copy-path" id="copy-path" title="Скопировать путь к файлу" aria-label="Скопировать путь к файлу">' +
      '<svg class="copy-path-icon copy-path-icon-link" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>' +
      '<svg class="copy-path-icon copy-path-icon-done" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 6 9 17l-5-5"/></svg>' +
      "</button></div></div>";
    html += renderSceneIdRow(conspect, scene);
    html += renderSceneCode(scene);
    html += '<p class="draft-actions">';
    if (isLocalScene(scene)) {
      html += '<span class="hint">Черновик хранится только в этом браузере (<code>localStorage</code>).</span>' +
        '<button type="button" class="danger-action" id="delete-draft">Удалить черновик</button>' +
        "</p>";
    } else {
      html += '<span class="hint">Скроется только в этом браузере; файл в репозитории не удаляется. ' +
        "Вернуть можно на странице конспекта.</span>" +
        '<button type="button" class="danger-action" id="delete-scene">Удалить фрагмент</button>' +
        "</p>";
    }

    html += renderCommentsMount(subject, conspect, scene);

    var prev = index > 0 ? conspect.scenes[index - 1] : null;
    var next = index < conspect.scenes.length - 1 ? conspect.scenes[index + 1] : null;
    if (prev || next) {
      html += '<nav class="scene-nav" aria-label="Соседние фрагменты">';
      html += prev
        ? '<a class="prev" href="' + esc(sceneHref(subject, conspect, prev)) + '">← ' + esc(sceneTitle(prev)) + "</a>"
        : "<span></span>";
      html += next
        ? '<a class="next" href="' + esc(sceneHref(subject, conspect, next)) + '">' + esc(sceneTitle(next)) + " →</a>"
        : "<span></span>";
      html += "</nav>";
    }

    // Панель промпта фиксирована и по умолчанию скрыта, поэтому в поток
    // страницы не попадает; в DOM она остаётся, чтобы attachPromptTools
    // нашёл #prompt-wish/#prompt-preview и обновил их до открытия.
    html += renderPromptTools(subject, conspect, scene);

    return html;
  }

  function renderNotFound(message) {
    return (
      '<h1>Страница не найдена</h1><p class="muted">' +
      esc(message) +
      '</p><p><a href="#/">Вернуться к списку предметов</a></p>'
    );
  }

  function renderRemovedSubjectPage(subject) {
    var html = renderBreadcrumbs([
      { label: "Все предметы", href: "#/" },
      { label: subject.title },
    ]);
    html += "<h1>Предмет скрыт локально</h1>";
    html += '<p class="muted">' + esc(subject.title) + "</p>";
    html +=
      '<p class="notice">Предмет скрыт только в этом браузере. Файлы в репозитории не изменены, ' +
      "а конспекты, фрагменты и локальные правки сохранены и вернутся вместе с предметом.</p>";
    html +=
      '<p><button type="button" class="button" data-restore-subject="' +
      esc(subject.dir) +
      '" aria-label="Вернуть предмет «' +
      esc(subject.title) +
      '»">Вернуть</button></p>';
    html += '<p><a href="#/">Вернуться к списку предметов</a></p>';
    return html;
  }

  function renderRemovedScenePage(subject, conspect, scene) {
    var html = renderBreadcrumbs([
      { label: "Все предметы", href: "#/" },
      { label: effectiveSubjectTitle(subject), href: subjectHref(subject) },
      { label: effectiveConspectTitle(conspect), href: conspectHref(subject, conspect) },
      { label: "Фрагмент скрыт локально" },
    ]);
    html += "<h1>Фрагмент скрыт локально</h1>";
    html += '<p class="muted">' + esc(sceneTitle(scene)) + "</p>";
    html += '<p class="notice">Фрагмент скрыт только в этом браузере. Файл в репозитории ' +
      "не удалён, а правки кода, озвучки и метаданных сохранены. Вернуть фрагмент можно " +
      "на странице конспекта.</p>";
    html += '<p><a href="' + esc(conspectHref(subject, conspect)) +
      '">Открыть конспект и вернуть фрагмент</a></p>';
    return html;
  }

  /* ---------- Подсказка по долгому наведению (data-longhint) ---------- */

  // Одна подсказка на документ: текст лежит в data-longhint элемента, а
  // показывается она после задержки при наведении, долгом нажатии на
  // touch-экране или сразу при фокусе с клавиатуры. Позицию считает
  // скрипт, стили — .long-hint в styles/overlays.css.
  var LONG_HINT_DELAY = 650;
  // Смещение пальца в пикселях, после которого долгое нажатие отменяется:
  // иначе прокрутка списка показывала бы подсказку вместо скролла.
  var LONG_HINT_TOUCH_SLOP = 10;
  var longHintEl = null;
  var longHintTimer = 0;
  var longHintPending = null;
  var longHintTarget = null;
  // Состояние долгого нажатия: {x, y, timer, shown}. Хранится отдельно
  // от longHintTimer, чтобы mouseover не сбрасывал таймер пальца.
  var longHintTouch = null;
  // После показа подсказки долгим нажатием следующий click гасится, иначе
  // ссылка открылась бы от того же касания.
  var longHintSuppressClick = false;

  function ensureLongHint() {
    if (!longHintEl) {
      longHintEl = document.createElement("div");
      longHintEl.className = "long-hint";
      longHintEl.id = "long-hint";
      longHintEl.setAttribute("role", "tooltip");
      document.body.appendChild(longHintEl);
    }
    return longHintEl;
  }

  function cancelTouchLongHint() {
    if (longHintTouch) {
      if (longHintTouch.timer) {
        window.clearTimeout(longHintTouch.timer);
      }
      longHintTouch = null;
    }
  }

  function hideLongHint() {
    if (longHintTimer) {
      window.clearTimeout(longHintTimer);
      longHintTimer = 0;
    }
    cancelTouchLongHint();
    longHintPending = null;
    if (longHintTarget) {
      longHintTarget.removeAttribute("aria-describedby");
      longHintTarget = null;
    }
    if (longHintEl) {
      longHintEl.classList.remove("is-visible");
      longHintEl.textContent = "";
    }
  }

  function positionLongHint(target) {
    var el = ensureLongHint();
    var gap = 8;
    var rect = target.getBoundingClientRect();
    var box = el.getBoundingClientRect();
    var width = box.width;
    var height = box.height;
    var left = rect.left + rect.width / 2 - width / 2;
    var top = rect.bottom + gap;
    if (top + height > window.innerHeight - gap) {
      top = rect.top - height - gap;
    }
    if (top < gap) {
      top = gap;
    }
    if (left + width > window.innerWidth - gap) {
      left = window.innerWidth - width - gap;
    }
    if (left < gap) {
      left = gap;
    }
    el.style.left = Math.round(left) + "px";
    el.style.top = Math.round(top) + "px";
  }

  function showLongHint(target) {
    var text = target.getAttribute("data-longhint");
    if (!text) {
      return;
    }
    longHintTimer = 0;
    longHintPending = null;
    if (longHintTarget && longHintTarget !== target) {
      longHintTarget.removeAttribute("aria-describedby");
    }
    longHintTarget = target;
    var el = ensureLongHint();
    el.textContent = text;
    el.classList.add("is-visible");
    // Нулевая точка нужна, чтобы измерить блок до выбора позиции.
    el.style.left = "0px";
    el.style.top = "0px";
    positionLongHint(target);
    target.setAttribute("aria-describedby", "long-hint");
  }

  function longHintFrom(target) {
    if (!target || target.nodeType !== 1) {
      return null;
    }
    // Element.closest берёт ближайший предок с data-longhint: у ссылки
    // фрагмента своя подсказка, поэтому текст карточки о перетаскивании
    // на ней не показывается.
    if (typeof target.closest === "function") {
      return target.closest("[data-longhint]");
    }
    // Фолбэк для браузеров без closest: тот же обход предков вручную.
    var node = target;
    while (node && node.nodeType === 1) {
      if (node.getAttribute("data-longhint")) {
        return node;
      }
      node = node.parentElement;
    }
    return null;
  }

  function attachLongHints() {
    document.addEventListener("mouseover", function (event) {
      var target = longHintFrom(event.target);
      if (target && (target === longHintTarget || target === longHintPending)) {
        return;
      }
      hideLongHint();
      if (!target) {
        return;
      }
      longHintPending = target;
      longHintTimer = window.setTimeout(function () {
        showLongHint(target);
      }, LONG_HINT_DELAY);
    });

    document.addEventListener("mouseout", function (event) {
      var target = longHintFrom(event.target);
      if (!target) {
        return;
      }
      if (event.relatedTarget && target.contains(event.relatedTarget)) {
        return;
      }
      hideLongHint();
    });

    // Касания: долгое нажатие пальцем или пером показывает ту же
    // подсказку. Блок подсказки не ловит события (pointer-events: none),
    // поэтому обычный тап по ссылке или кнопке работает как раньше,
    // а показанный текст остаётся до следующего касания или прокрутки.
    document.addEventListener("pointerdown", function (event) {
      if (event.pointerType !== "touch" && event.pointerType !== "pen") {
        return;
      }
      longHintSuppressClick = false;
      cancelTouchLongHint();
      var target = longHintFrom(event.target);
      if (!target || target === longHintTarget) {
        hideLongHint();
        return;
      }
      hideLongHint();
      var touch = {
        x: event.clientX,
        y: event.clientY,
        timer: 0,
        shown: false,
      };
      touch.timer = window.setTimeout(function () {
        if (longHintTouch !== touch) {
          return;
        }
        touch.timer = 0;
        touch.shown = true;
        longHintSuppressClick = true;
        showLongHint(target);
      }, LONG_HINT_DELAY);
      longHintTouch = touch;
    });

    document.addEventListener("pointermove", function (event) {
      if (!longHintTouch) {
        return;
      }
      var dx = event.clientX - longHintTouch.x;
      var dy = event.clientY - longHintTouch.y;
      if (dx * dx + dy * dy < LONG_HINT_TOUCH_SLOP * LONG_HINT_TOUCH_SLOP) {
        return;
      }
      cancelTouchLongHint();
      hideLongHint();
    });

    document.addEventListener("pointerup", function () {
      if (!longHintTouch) {
        return;
      }
      var shown = longHintTouch.shown;
      cancelTouchLongHint();
      // Показанную подсказку оставляем: палец уже поднят, и текст нужно
      // успеть прочитать; скроется она при следующем касании или скролле.
      if (!shown) {
        hideLongHint();
      }
    });

    document.addEventListener("pointercancel", function () {
      cancelTouchLongHint();
      hideLongHint();
    });

    document.addEventListener("focusin", function (event) {
      // Фокус от касания не должен отменять таймер долгого нажатия
      // и показывать подсказку раньше времени: этим управляет ветка
      // pointer-событий выше.
      if (longHintTouch) {
        return;
      }
      var target = longHintFrom(event.target);
      hideLongHint();
      // Только сам элемент с data-longhint: подсказка карточки про
      // перетаскивание не должна появляться при фокусе на её ссылке.
      if (target && target === event.target) {
        showLongHint(target);
      }
    });

    document.addEventListener("focusout", hideLongHint);
    document.addEventListener("click", function (event) {
      if (longHintSuppressClick) {
        longHintSuppressClick = false;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      hideLongHint();
    }, true);
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        hideLongHint();
      }
    });
    document.addEventListener("scroll", hideLongHint, true);
    document.addEventListener("dragstart", hideLongHint, true);
    window.addEventListener("resize", hideLongHint);
  }

  /* ---------- История локальных действий и отмена ---------- */

  // Снимок «до/после» берётся по сырым строкам localStorage: так отмена
  // возвращает ровно то состояние, включая удалённые ключи и пустые объекты,
  // а сравнение отсекает записи, где значение не изменилось.
  function readRawStore(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  // Ключи правок собираются динамически: новое действие другого модуля
  // с префиксом storagePrefix попадёт в снимок без правки списка.
  function currentActionKeys() {
    var keys = HISTORY_DATA_KEYS.slice();
    try {
      for (var index = 0; index < window.localStorage.length; index += 1) {
        var key = window.localStorage.key(index);
        if (
          HISTORY_PREFIX &&
          key &&
          key.indexOf(HISTORY_PREFIX) === 0 &&
          HISTORY_IGNORED_KEYS.indexOf(key) === -1 &&
          keys.indexOf(key) === -1
        ) {
          keys.push(key);
        }
      }
    } catch (error) {
      /* приватный режим: снимок соберётся из известных ключей */
    }
    return keys;
  }

  function snapshotActionStores() {
    var snapshot = {};
    currentActionKeys().forEach(function (key) {
      snapshot[key] = readRawStore(key);
    });
    return snapshot;
  }

  function diffActionStores(before, after) {
    var keys = Object.keys(after);
    Object.keys(before).forEach(function (key) {
      if (keys.indexOf(key) === -1) {
        keys.push(key);
      }
    });
    var changes = [];
    keys.forEach(function (key) {
      var previous = Object.prototype.hasOwnProperty.call(before, key)
        ? before[key]
        : null;
      var next = Object.prototype.hasOwnProperty.call(after, key)
        ? after[key]
        : null;
      if (previous !== next) {
        changes.push({ key: key, before: previous, after: next });
      }
    });
    return changes;
  }

  function historyChangeLabel(key) {
    var label = HISTORY_KEY_LABELS[key];
    return label ? label.action : "локальные данные";
  }

  // Резервная подпись для записи без явного `meta.action`: по ключам правок.
  // Незнакомый ключ получает нейтральное «локальные данные», а не пустоту.
  function describeHistoryChanges(changes) {
    var labels = [];
    changes.forEach(function (change) {
      var label = historyChangeLabel(change.key);
      if (labels.indexOf(label) === -1) {
        labels.push(label);
      }
    });
    return labels.length ? "Изменены: " + labels.join(", ") : "Локальная правка";
  }

  function normalizeActionRef(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return null;
    }
    return {
      subjectId: typeof raw.subjectId === "string" ? raw.subjectId : "",
      conspectDir: typeof raw.conspectDir === "string" ? raw.conspectDir : "",
      sceneFile: typeof raw.sceneFile === "string" ? raw.sceneFile : "",
    };
  }

  function makeActionRef(subject, conspect, scene) {
    return {
      subjectId: subject ? subject.id : "",
      conspectDir: conspect ? conspect.dir : "",
      sceneFile: scene ? scene.file : "",
    };
  }

  function conspectRef(subject, conspect) {
    return makeActionRef(subject, conspect, null);
  }

  function subjectRef(subject) {
    return makeActionRef(subject, null, null);
  }

  function sceneRef(subject, conspect, scene) {
    return makeActionRef(subject, conspect, scene);
  }

  function sceneByFile(conspect, file) {
    if (!conspect || !file) {
      return null;
    }
    var scene = findSceneByFile(conspect, file);
    if (scene) {
      return scene;
    }
    var cache = removedSceneCache[conspect.dir] || {};
    return cache[file] || null;
  }

  function actionRefSubject(ref) {
    return ref && ref.subjectId ? findSubject(ref.subjectId) : null;
  }

  function actionRefConspect(ref) {
    return ref && ref.conspectDir ? findConspectByDir(ref.conspectDir) : null;
  }

  function actionRefLabel(ref) {
    var subject = actionRefSubject(ref);
    if (!subject) {
      return "";
    }
    if (!ref.conspectDir) {
      return subject.title;
    }
    var conspect = actionRefConspect(ref);
    if (!conspect) {
      return subject.title;
    }
    var label = subject.title + " / " + effectiveConspectTitle(conspect);
    if (!ref.sceneFile) {
      return label;
    }
    var scene = sceneByFile(conspect, ref.sceneFile);
    return scene ? label + " / «" + sceneTitle(scene) + "»" : label;
  }

  function actionRefHref(ref) {
    var subject = actionRefSubject(ref);
    if (!subject) {
      return "#/";
    }
    if (!ref.conspectDir) {
      return subjectHref(subject);
    }
    var conspect = actionRefConspect(ref);
    if (!conspect) {
      return subjectHref(subject);
    }
    var scene = ref.sceneFile ? sceneByFile(conspect, ref.sceneFile) : null;
    return scene
      ? sceneHref(subject, conspect, scene)
      : conspectHref(subject, conspect);
  }

  function formatActionTime(ts) {
    var date = new Date(ts);
    if (isNaN(date.getTime())) {
      return "";
    }
    try {
      return date.toLocaleString("ru-RU", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch (error) {
      return date.toLocaleString();
    }
  }

  function actionTimeIso(ts) {
    var date = new Date(ts);
    return isNaN(date.getTime()) ? "" : date.toISOString();
  }

  function newActionId() {
    actionSeq += 1;
    return (
      Date.now().toString(36) +
      "-" +
      actionSeq.toString(36) +
      "-" +
      Math.random().toString(36).slice(2, 6)
    );
  }

  function normalizeActionRecord(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return null;
    }
    if (!Array.isArray(raw.changes)) {
      return null;
    }
    var changes = [];
    raw.changes.forEach(function (change) {
      if (!change || typeof change.key !== "string" || !change.key) {
        return;
      }
      changes.push({
        key: currentStorageKey(change.key),
        before: typeof change.before === "string" ? change.before : null,
        after: typeof change.after === "string" ? change.after : null,
      });
    });
    if (!changes.length) {
      return null;
    }
    var ts = typeof raw.ts === "number" && isFinite(raw.ts) ? raw.ts : Date.now();
    return {
      id: typeof raw.id === "string" && raw.id ? raw.id : "action-" + ts,
      ts: ts,
      type: typeof raw.type === "string" && raw.type ? raw.type : "edit",
      action:
        typeof raw.action === "string" && raw.action
          ? raw.action
          : describeHistoryChanges(changes),
      object: typeof raw.object === "string" ? raw.object : "",
      href: typeof raw.href === "string" ? raw.href : "",
      route: typeof raw.route === "string" ? raw.route : "",
      ref: normalizeActionRef(raw.ref),
      changes: changes,
    };
  }

  function readActionList(key, cacheName) {
    var cache = cacheName === "redo" ? actionRedoCache : actionHistoryCache;
    if (cache) {
      return cache.slice();
    }
    var list = [];
    try {
      var raw = window.localStorage.getItem(key);
      var parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        parsed.forEach(function (item) {
          var record = normalizeActionRecord(item);
          if (record) {
            list.push(record);
          }
        });
      }
    } catch (error) {
      list = [];
    }
    if (cacheName === "redo") {
      actionRedoCache = list;
    } else {
      actionHistoryCache = list;
    }
    return list.slice();
  }

  function readActionHistory() {
    return readActionList(HISTORY_KEY, "history");
  }

  function readRedoHistory() {
    return readActionList(REDO_KEY, "redo");
  }

  // Не больше `limit` записей и общего бюджета байт: старейшие (в конце
  // списка) отбрасываются первыми.
  function trimActionList(list, limit) {
    var trimmed = list.slice(0, limit);
    var sizes = trimmed.map(function (record) {
      try {
        return JSON.stringify(record).length;
      } catch (error) {
        return 0;
      }
    });
    var total = sizes.reduce(function (sum, size) {
      return sum + size;
    }, 0);
    while (trimmed.length > 1 && total > HISTORY_MAX_BYTES) {
      total -= sizes[trimmed.length - 1];
      trimmed.pop();
    }
    return trimmed;
  }

  // Запись может не поместиться в квоту localStorage: уменьшаем список
  // вдвое и пробуем снова, а не теряем молча всю историю.
  function writeActionList(key, list, limit, cacheName) {
    var trimmed = trimActionList(list, limit);
    while (trimmed.length) {
      try {
        window.localStorage.setItem(key, JSON.stringify(trimmed));
        if (cacheName === "redo") {
          actionRedoCache = trimmed;
        } else {
          actionHistoryCache = trimmed;
        }
        return trimmed;
      } catch (error) {
        if (trimmed.length === 1) {
          trimmed = [];
          break;
        }
        trimmed = trimmed.slice(0, Math.max(1, Math.floor(trimmed.length / 2)));
      } finally {
        invalidateStoreKey(key);
      }
    }
    // Пустая история не хранится отдельным ключом.
    removeStoreKey(key);
    if (cacheName === "redo") {
      actionRedoCache = [];
    } else {
      actionHistoryCache = [];
    }
    return [];
  }

  function writeActionHistory(list) {
    return writeActionList(HISTORY_KEY, list, HISTORY_LIMIT, "history");
  }

  function writeRedoHistory(list) {
    return writeActionList(REDO_KEY, list, REDO_LIMIT, "redo");
  }

  function clearRedoHistory() {
    actionRedoCache = [];
    removeStoreKey(REDO_KEY);
  }

  function clearActionHistory() {
    actionHistoryCache = [];
    clearRedoHistory();
    removeStoreKey(HISTORY_KEY);
  }

  // Действия, которые перерисовывают DOM внутри performAction, успевают
  // отрисовать сайдбар до записи в историю: счётчик поправляем точечно,
  // не пересобирая страницу.
  function refreshHistoryCount() {
    var link = document.querySelector(".nav-history");
    if (!link) {
      return;
    }
    var count = readActionHistory().length;
    var badge = link.querySelector(".nav-count");
    if (!count) {
      if (badge && badge.parentNode) {
        badge.parentNode.removeChild(badge);
      }
      return;
    }
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "nav-count";
      badge.setAttribute("aria-hidden", "true");
      link.appendChild(badge);
    }
    badge.textContent = String(count);
  }

  function recordAction(meta, changes) {
    var info = meta || {};
    var ref = info.ref || null;
    var list = readActionHistory();
    var record = {
      id: newActionId(),
      ts: Date.now(),
      type: info.type || "edit",
      action: info.action || describeHistoryChanges(changes),
      object: info.object || actionRefLabel(ref),
      href: info.href || actionRefHref(ref),
      route: window.location.hash || "#/",
      ref: ref,
      changes: changes,
    };
    list.unshift(record);
    writeActionHistory(list);
    // Любое новое действие обнуляет цепочку повторной отмены (redo).
    clearRedoHistory();
    refreshHistoryCount();
    return record;
  }

  // Одна пользовательская операция = одна запись истории. Обёртка снимает
  // сырые значения всех ключей правок до и после действия; нормализационные
  // перезаписи при загрузке сюда не попадают, потому что не обёрнуты.
  function performAction(meta, action) {
    var before = snapshotActionStores();
    var result = action();
    var changes = diffActionStores(before, snapshotActionStores());
    if (changes.length) {
      recordAction(meta, changes);
    }
    return result;
  }

  function applyActionChanges(record, side) {
    (record.changes || []).forEach(function (change) {
      try {
        if (typeof change[side] === "string") {
          window.localStorage.setItem(change.key, change[side]);
        } else {
          window.localStorage.removeItem(change.key);
        }
      } catch (error) {
        /* приватный режим: после перезагрузки значение не восстановится */
      } finally {
        invalidateStoreKey(change.key);
      }
    });
  }

  function hashFromParts(parts) {
    if (!parts || !parts.length) {
      return "#/";
    }
    return (
      "#/" +
      parts
        .map(function (part) {
          return encodeURIComponent(part);
        })
        .join("/")
    );
  }

  function routeIsValid(hash) {
    var parts = parseHashString(hash);
    if (!parts.length) {
      return true;
    }
    if (parts[0] === "history") {
      return true;
    }
    if (parts[0] !== "subject") {
      return false;
    }
    var subject = findSubject(parts[1]);
    if (!subject) {
      // Скрытый предмет живёт по тому же адресу: вместо страницы предмета
      // показывается «Предмет скрыт локально». Так отмена и повтор возврата
      // не уводят пользователя с этой страницы.
      return !parts[2] && !!findRemovedSubject(parts[1]);
    }
    if (!parts[2]) {
      return true;
    }
    var conspect = findConspect(subject, parts[2]);
    if (!conspect) {
      return false;
    }
    if (!parts[3]) {
      return true;
    }
    return !!(
      findScene(conspect, parts[3]) || findRemovedScene(conspect, parts[3])
    );
  }

  function sceneFileForHash(hash) {
    var parts = parseHashString(hash);
    if (parts.length < 4 || parts[0] !== "subject") {
      return "";
    }
    var subject = findSubject(parts[1]);
    var conspect = subject ? findConspect(subject, parts[2]) : null;
    var scene = conspect ? findScene(conspect, parts[3]) : null;
    return scene ? scene.file : "";
  }

  // Ссылка на тот же фрагмент после отмены: id мог измениться (правка id
  // или перенумерация порядка), поэтому ищем по `scene.file`.
  function sceneHashForRecord(record) {
    var ref = record && record.ref;
    if (!ref || !ref.subjectId || !ref.conspectDir || !ref.sceneFile) {
      return "";
    }
    var subject = findSubject(ref.subjectId);
    var conspect = subject ? findConspectByDir(ref.conspectDir) : null;
    if (!subject || !conspect) {
      return "";
    }
    var scene = sceneByFile(conspect, ref.sceneFile);
    return scene ? sceneHref(subject, conspect, scene) : "";
  }

  function nearestValidHash(hash) {
    var parts = parseHashString(hash);
    while (parts.length) {
      parts.pop();
      var candidate = hashFromParts(parts);
      if (routeIsValid(candidate)) {
        return candidate;
      }
    }
    return "#/";
  }

  // После отмены страница могла исчезнуть: скрытый фрагмент вернулся,
  // черновик удалён, id пересчитан. Держимся за тот же объект, а если его
  // больше нет — уходим на ближайший существующий маршрут.
  function resolveHistoryRoute(currentHash, record) {
    var sceneTarget = sceneHashForRecord(record);
    var parts = parseHashString(currentHash);
    var ref = record && record.ref;
    if (
      sceneTarget &&
      parts[0] === "subject" &&
      parts.length > 3 &&
      ref &&
      ref.sceneFile &&
      sceneFileForHash(currentHash) !== ref.sceneFile
    ) {
      if (routeIsValid(sceneTarget)) {
        return sceneTarget;
      }
    }
    if (routeIsValid(currentHash)) {
      return currentHash;
    }
    if (sceneTarget && routeIsValid(sceneTarget)) {
      return sceneTarget;
    }
    var route = record && typeof record.route === "string" ? record.route : "";
    if (route && routeIsValid(route)) {
      return route;
    }
    return nearestValidHash(currentHash);
  }

  // Пересборка производных данных из data.js и localStorage. Вызывается
  // при загрузке и после каждой отмены/повтора: локальные предметы →
  // черновики конспектов → черновики фрагментов → порядок → скрытые
  // фрагменты → скрытые предметы, затем render().
  function rehydrate(options) {
    var settings = options || {};
    var currentHash = window.location.hash || "";
    var scrollY = window.pageYOffset || window.scrollY || 0;
    removedSceneCache = {};
    removedSubjectCache = {};
    if (historyBaseData) {
      data.subjects = JSON.parse(historyBaseData);
    }
    mergeLocalSubjects();
    // Черновики конспектов добавляются до mergeLocalScenes: фрагменты
    // черновика ищут свой конспект по `dir`.
    mergeLocalConspects();
    mergeLocalScenes();
    applyAllSceneOrders();
    applyRemovedScenes();
    // Скрытые предметы убираются последними: их конспекты уже прошли слияние
    // черновиков, порядок и скрытие фрагментов.
    applyRemovedSubjects();
    if (settings.record) {
      var nextHash = resolveHistoryRoute(currentHash, settings.record);
      if (nextHash !== currentHash) {
        setSceneHash(nextHash);
        scrollY = 0;
      }
    }
    render();
    window.scrollTo(0, scrollY);
  }

  function undoLastAction() {
    var list = readActionHistory();
    if (!list.length) {
      return false;
    }
    var record = list.shift();
    applyActionChanges(record, "before");
    writeActionHistory(list);
    var redo = readRedoHistory();
    redo.unshift(record);
    writeRedoHistory(redo);
    rehydrate({ record: record });
    refreshHistoryCount();
    showToast("Действие отменено");
    return true;
  }

  function redoLastAction() {
    var redo = readRedoHistory();
    if (!redo.length) {
      return false;
    }
    var record = redo.shift();
    applyActionChanges(record, "after");
    writeRedoHistory(redo);
    var list = readActionHistory();
    list.unshift(record);
    writeActionHistory(list);
    rehydrate({ record: record });
    refreshHistoryCount();
    showToast("Действие повторено");
    return true;
  }

  var toastEl = null;
  var toastTimer = 0;

  function ensureToast() {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "site-toast";
      toastEl.id = "site-toast";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      document.body.appendChild(toastEl);
    }
    return toastEl;
  }

  function showToast(message) {
    var el = ensureToast();
    el.textContent = message;
    el.classList.add("is-visible");
    if (toastTimer) {
      window.clearTimeout(toastTimer);
    }
    toastTimer = window.setTimeout(function () {
      el.classList.remove("is-visible");
      toastTimer = 0;
    }, 2600);
  }

  function editableTarget(target) {
    if (!target || !target.closest) {
      return false;
    }
    return !!target.closest("input, textarea, select, [contenteditable]");
  }

  // Ctrl+Z / Cmd+Z отменяет последнее действие, Ctrl+Shift+Z — повторяет.
  // В полях ввода и contenteditable не вмешиваемся: там работает нативная
  // отмена. `event.code` учитывает русскую раскладку (Ctrl+Я).
  function attachHistoryShortcuts() {
    document.addEventListener("keydown", function (event) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) {
        return;
      }
      if (event.defaultPrevented || event.isComposing) {
        return;
      }
      var key = (event.key || "").toLowerCase();
      if (event.code !== "KeyZ" && key !== "z" && key !== "я") {
        return;
      }
      if (editableTarget(event.target)) {
        return;
      }
      event.preventDefault();
      if (event.shiftKey) {
        redoLastAction();
      } else {
        undoLastAction();
      }
    });
  }

  function renderHistory() {
    var list = readActionHistory();
    var redo = readRedoHistory();
    var redoButton = redo.length
      ? '<button type="button" class="button-link" id="history-redo" ' +
        'aria-label="Повторить отменённое действие">Повторить отменённое (' +
        redo.length +
        ")</button>"
      : "";
    var clearButton =
      '<button type="button" class="danger-action" id="history-clear" ' +
      'aria-label="Очистить историю действий">Очистить историю</button>';
    var html =
      "<h1>История действий</h1>" +
      '<p class="muted">Локальные правки в этом браузере: предметы (создание, ' +
      "скрытие и возврат, название и описание), статус, заголовки, теги, " +
      "озвучка, код, порядок и черновики. Данные в репозитории не меняются. " +
      "Последнее действие можно отменить кнопкой или сочетанием Ctrl+Z " +
      "(Cmd+Z), повтор — Ctrl+Shift+Z.</p>";

    if (!list.length) {
      html +=
        '<p class="notice history-empty">Пока нет действий. Любая локальная правка ' +
        "появится здесь, и её можно будет отменить.</p>";
      // Отменённые действия можно вернуть, даже когда список опустел.
      if (redo.length) {
        html +=
          '<div class="history-toolbar"><span class="hint">История пуста, ' +
          "но отменённые действия можно повторить.</span>" +
          '<span class="history-toolbar-actions">' +
          redoButton +
          clearButton +
          "</span></div>";
      }
      return html;
    }

    html +=
      '<div class="history-toolbar">' +
      '<span class="hint">Записей: ' +
      list.length +
      " из " +
      HISTORY_LIMIT +
      " · хранятся только в этом браузере</span>" +
      '<span class="history-toolbar-actions">' +
      redoButton +
      clearButton +
      "</span></div>";

    html += '<ul class="history-list">';
    list.forEach(function (record, index) {
      var latest = index === 0;
      var action = record.action || describeHistoryChanges(record.changes);
      var object = record.object || "";
      html +=
        '<li class="history-item' +
        (latest ? " is-latest" : "") +
        '">' +
        '<time class="history-time" datetime="' +
        esc(actionTimeIso(record.ts)) +
        '">' +
        esc(formatActionTime(record.ts)) +
        "</time>" +
        '<div class="history-body"><p class="history-action">' +
        esc(action) +
        "</p>";
      if (object) {
        html +=
          '<p class="history-object">' +
          (record.href
            ? '<a href="' + esc(record.href) + '">' + esc(object) + "</a>"
            : esc(object)) +
          "</p>";
      }
      html += "</div>";
      if (latest) {
        html +=
          '<button type="button" class="button-link history-undo" ' +
          'data-history-undo="' +
          esc(record.id) +
          '" aria-label="Отменить действие: ' +
          esc(action + (object ? " — " + object : "")) +
          '">Отменить</button>';
      }
      html += "</li>";
    });
    html += "</ul>";
    return html;
  }

  function attachHistoryActions() {
    var undoButtons = document.querySelectorAll("[data-history-undo]");
    Array.prototype.forEach.call(undoButtons, function (button) {
      button.addEventListener("click", function () {
        undoLastAction();
      });
    });
    var redo = document.getElementById("history-redo");
    if (redo) {
      redo.addEventListener("click", function () {
        redoLastAction();
      });
    }
    var clear = document.getElementById("history-clear");
    if (clear) {
      clear.addEventListener("click", function () {
        var confirmed = window.confirm(
          "Очистить историю действий? Отменить прошлые правки будет нельзя."
        );
        if (!confirmed) {
          return;
        }
        clearActionHistory();
        render();
        refreshHistoryCount();
        showToast("История очищена");
      });
    }
  }

  // -------------------------------------------------------------------
  // Коммит: кнопка в шапке и панель с git-патчем.
  //
  // Кнопка видна, когда есть правки в файлы репозитория (это решает
  // LEARNING_PATCH.plan, синхронно и без сети) или локальные правки, которые
  // в патч не войдут (порядок, скрытие, переименования): панель объясняет,
  // почему их нельзя закоммитить.
  // Панель показывает список файлов с diff'ами, блок «Не войдут в патч» и
  // предупреждения; «Коммит» скачивает mailbox-файл для `git am`.
  // -------------------------------------------------------------------

  var commitDebug = /(?:^|[?&])patch-debug=1(?:&|$)/.test(
    window.location.search || ""
  );
  var commitPanelOpen = false;
  var commitBuildToken = 0;
  var commitReport = null;
  // Пока идёт пересчёт, в списке остаётся прошлый отчёт: высота панели не
  // схлопывается, а diff'ы и счётчики обновятся вместе с новым отчётом.
  // Кнопки при этом выключены (commitCalculating).
  var commitCalculating = false;
  var commitFullPlan = null;
  // Карта выбора: путь файла → включён ли он в патч. null — выбор ещё не
  // инициализирован (при открытии панели включены все файлы).
  var commitSelection = null;
  var commitOpenFiles = {};
  var commitRefreshTimer = 0;
  var commitFileName = "";
  var commitLastFocus = null;
  // Якорь прокрутки: путь файла у верхней границы области просмотра и его
  // смещение. applied — scrollTop, который мы выставили сами: если он не
  // изменился, пользователь не прокручивал панель и якорь надо сохранить.
  var commitScrollIntent = null;
  // Куда вернуть фокус после перерисовки: путь файла и вид элемента.
  var commitFocusIntent = null;
  // Размер панели коммита, выбранный пользователем. null — размер из CSS
  // (width/height: min(...)); при перезагрузке значение читается из
  // localStorage. Таймер склеивает изменения размера при перетаскивании.
  var commitPanelSize = null;
  var commitPanelResizeTimer = 0;
  var commitSyncTimer = 0;
  var commitBaseCache = null;
  // Задержка пересчёта: build ходит в сеть за исходными JSON, поэтому
  // переключение чекбоксов не должно запускать запрос на каждый клик.
  var COMMIT_REFRESH_DELAY = 250;
  // Тип по умолчанию: патч с сайта обычно исправляет локальные правки.
  var COMMIT_TYPE_DEFAULT = "fix";
  // Запасное значение, если patch.js не отдал subjectLimit.
  var COMMIT_SUBJECT_LIMIT = 72;
  // Раздел в скобках: длина (как в patch.js) и признак ручной правки.
  // Пока пользователь не трогал раздел, он подставляется по выбранным файлам.
  var COMMIT_SCOPE_LIMIT = 20;
  var commitScopeTouched = false;
  // Верхняя папка правок → раздел темы. Корневые *.md дают `docs`.
  var COMMIT_SCOPE_TOPS = {
    data: "data",
    site: "site",
    tools: "tools",
    ".github": "ci",
  };

  function commitEl(id) {
    return document.getElementById(id);
  }

  // Размер панели коммита. CSS задаёт его явно (width/height: min(...)), а
  // JS только подставляет сохранённое пользователем значение, зажатое под
  // текущий вьюпорт, и запоминает размер после перетаскивания за угол.
  function commitPanelIsMobile() {
    if (typeof window.matchMedia === "function") {
      return window.matchMedia(
        "(max-width: " + COMMIT_PANEL_MOBILE + "px)"
      ).matches;
    }
    return window.innerWidth <= COMMIT_PANEL_MOBILE;
  }

  function commitPanelBounds() {
    var maxWidth = Math.max(0, window.innerWidth - COMMIT_PANEL_INSET);
    var maxHeight = Math.max(0, window.innerHeight - COMMIT_PANEL_INSET);
    return {
      minWidth: Math.min(COMMIT_PANEL_MIN_WIDTH, maxWidth),
      minHeight: Math.min(COMMIT_PANEL_MIN_HEIGHT, maxHeight),
      maxWidth: maxWidth,
      maxHeight: maxHeight,
    };
  }

  function commitPanelClamp(width, height) {
    var bounds = commitPanelBounds();
    return {
      width: Math.round(
        Math.min(bounds.maxWidth, Math.max(bounds.minWidth, width))
      ),
      height: Math.round(
        Math.min(bounds.maxHeight, Math.max(bounds.minHeight, height))
      ),
    };
  }

  // Размер по умолчанию из CSS: 780×720, но не больше вьюпорта минус
  // отступы подложки (по 1rem с каждой стороны).
  function commitPanelDefaultSize() {
    var bounds = commitPanelBounds();
    return commitPanelClamp(
      Math.min(COMMIT_PANEL_WIDTH, bounds.maxWidth),
      Math.min(COMMIT_PANEL_HEIGHT, bounds.maxHeight)
    );
  }

  function commitPanelForgetSize() {
    try {
      window.localStorage.removeItem(COMMIT_PANEL_SIZE_KEY);
    } catch (error) {
      /* приватный режим: ключа всё равно нет */
    }
    invalidateStoreKey(COMMIT_PANEL_SIZE_KEY);
    scheduleCommitSync();
  }

  // Значение хранится объектом {width, height} в px. Битое или нечисловое
  // значение сбрасывается; выход за пределы вьюпорта — это не ошибка,
  // такой размер зажимается при применении.
  function readCommitPanelSize() {
    var raw;
    try {
      raw = window.localStorage.getItem(COMMIT_PANEL_SIZE_KEY);
    } catch (error) {
      return null;
    }
    if (raw === null) {
      return null;
    }
    var parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      parsed = null;
    }
    var valid =
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      typeof parsed.width === "number" &&
      typeof parsed.height === "number" &&
      isFinite(parsed.width) &&
      isFinite(parsed.height) &&
      parsed.width > 0 &&
      parsed.height > 0;
    if (!valid) {
      commitPanelForgetSize();
      return null;
    }
    return { width: parsed.width, height: parsed.height };
  }

  function writeCommitPanelSize(size) {
    try {
      window.localStorage.setItem(
        COMMIT_PANEL_SIZE_KEY,
        JSON.stringify({ width: size.width, height: size.height })
      );
    } catch (error) {
      /* приватный режим: размер применится, но не сохранится */
    }
    invalidateStoreKey(COMMIT_PANEL_SIZE_KEY);
    scheduleCommitSync();
  }

  // Текущий целевой размер: сохранённый (с клампингом) или размер из CSS.
  function commitPanelTargetSize() {
    return commitPanelSize
      ? commitPanelClamp(commitPanelSize.width, commitPanelSize.height)
      : commitPanelDefaultSize();
  }

  // Ставит inline width/height. На мобильном и без сохранённого размера
  // свойства снимаются, чтобы работали правила CSS (медиазапрос и min()).
  function commitPanelApplySize() {
    var dialog = commitEl("commit-dialog");
    if (!dialog) {
      return;
    }
    if (commitPanelIsMobile() || !commitPanelSize) {
      dialog.style.removeProperty("width");
      dialog.style.removeProperty("height");
      return;
    }
    var size = commitPanelTargetSize();
    dialog.style.width = size.width + "px";
    dialog.style.height = size.height + "px";
  }

  // После перетаскивания за угол браузер сам выставляет inline width/height.
  // Сверяем фактический размер с целевым: отличие значит, что пользователь
  // изменил панель, и этот размер нужно запомнить.
  function commitPanelRememberSize() {
    if (commitPanelResizeTimer) {
      window.clearTimeout(commitPanelResizeTimer);
      commitPanelResizeTimer = 0;
    }
    var dialog = commitEl("commit-dialog");
    if (!commitPanelOpen || !dialog || commitPanelIsMobile()) {
      return;
    }
    var rect = dialog.getBoundingClientRect();
    var width = Math.round(rect.width);
    var height = Math.round(rect.height);
    var target = commitPanelTargetSize();
    if (
      Math.abs(width - target.width) <= 1 &&
      Math.abs(height - target.height) <= 1
    ) {
      return;
    }
    commitPanelSize = commitPanelClamp(width, height);
    writeCommitPanelSize(commitPanelSize);
  }

  function commitPanelScheduleRememberSize() {
    if (!commitPanelOpen || commitPanelIsMobile()) {
      return;
    }
    if (commitPanelResizeTimer) {
      window.clearTimeout(commitPanelResizeTimer);
    }
    commitPanelResizeTimer = window.setTimeout(commitPanelRememberSize, 120);
  }

  // Оформление — тоже локальная настройка: в патч оно не входит, но блок
  // «Не войдут в патч» должен честно сказать, что такие ключи есть.
  function commitPresentation() {
    function stored(key) {
      try {
        return window.localStorage.getItem(key);
      } catch (error) {
        return null;
      }
    }
    return !!(
      stored(THEME_KEY) ||
      stored(SIDEBAR_KEY) ||
      stored(LAYOUT_KEY) ||
      stored(COMMIT_PANEL_SIZE_KEY) ||
      stored(CODE_STYLE_KEY)
    );
  }

  // Снимок для patch.js: исходные данные (до слияния localStorage) и сырые
  // значения сторов. historyBaseData хранит JSON исходных data.subjects.
  function commitInput() {
    // historyBaseData — строка примерно на мегабайт; plan() вызывается после
    // каждой перерисовки, поэтому разбираем её один раз.
    if (!commitBaseCache && historyBaseData) {
      try {
        commitBaseCache = JSON.parse(historyBaseData);
      } catch (error) {
        commitBaseCache = [];
      }
    }
    var baseSubjects = commitBaseCache || [];
    return {
      base: { schema: 1, subjects: baseSubjects },
      edits: {
        subjectMeta: readStore(SUBJECT_META_KEY),
        conspectMeta: readStore(CONSPECT_META_KEY),
        conspectTags: readStore(CONSPECT_TAGS_KEY),
        status: readStore(STATUS_KEY),
        sceneMeta: readStore(SCENE_META_KEY),
        narration: readStore(NARRATION_KEY),
        code: readStore(CODE_KEY),
        sceneOrder: readStore(SCENE_ORDER_KEY),
        localScenes: readStore(LOCAL_SCENES_KEY),
        localSubjects: readStore(LOCAL_SUBJECTS_KEY),
        localConspects: readStore(LOCAL_CONSPECTS_KEY),
      },
      excluded: {
        removedScenes: readStore(REMOVED_SCENES_KEY),
        removedSubjects: readStore(REMOVED_SUBJECTS_KEY),
        presentation: commitPresentation(),
      },
      config: {
        owner: config.owner,
        repo: config.repo,
        branch: config.branch,
      },
    };
  }

  // include === undefined — прежний вызов «весь план»; массив путей —
  // план только по выбранным правкам (site/data.js пересоберётся из них).
  function buildCommitPlan(include) {
    if (!window.LEARNING_PATCH || !historyBaseData) {
      return null;
    }
    try {
      var input = commitInput();
      if (include === undefined) {
        return window.LEARNING_PATCH.plan(input);
      }
      return window.LEARNING_PATCH.plan(input, { include: include });
    } catch (error) {
      return null;
    }
  }

  // Если patch.js не загружен или базовых данных ещё нет, кнопка ведёт себя
  // как при пустом плане — без исключения на каждом render().
  function commitPlanInfo(plan) {
    if (!plan || !window.LEARNING_PATCH || !window.LEARNING_PATCH.commitPlanState) {
      return { files: 0, localOnly: 0, skipped: 0, visible: false };
    }
    return window.LEARNING_PATCH.commitPlanState(plan);
  }

  // Вызывается после render(), записи в localStorage и из другой вкладки:
  // кнопка не должна «залипать» ни в одном состоянии.
  function syncCommitButton() {
    var button = commitEl("commit-toggle");
    if (!button) {
      return;
    }
    var plan = buildCommitPlan();
    var state = commitPlanInfo(plan);
    var count = state.files;
    // Локальные правки, которые не становятся файлами патча (порядок
    // фрагментов, скрытие, переименования), тоже должны открывать панель:
    // иначе кнопка пропадает, хотя конспект помечен «изменён», и пользователь
    // не видит объяснения из блока «Не войдут в патч». Туда же входят
    // пропущенные правки: минимальный фрагмент без SCENE_META и конспект
    // без валидных сцен пока не коммитятся, но панель должна объяснить почему.
    // Настройки оформления сюда не входят — они не являются правкой данных.
    var localOnly = state.localOnly;
    var skipped = state.skipped;
    button.hidden = !state.visible;
    if (!count) {
      if (localOnly) {
        button.title = "Только локальные изменения — в патч они не войдут";
        button.setAttribute(
          "aria-label",
          "Коммит изменений: только локальные правки, в патч они не войдут"
        );
      } else if (skipped) {
        button.title = "Есть правки, которые пока не войдут в патч — причины в панели";
        button.setAttribute(
          "aria-label",
          "Коммит изменений: есть правки, которые пока не войдут в патч"
        );
      } else {
        button.title = "Нет изменений для коммита";
        button.setAttribute("aria-label", "Коммит изменений: нет правок");
      }
      return;
    }
    button.title = "Коммит изменений";
    button.setAttribute(
      "aria-label",
      "Коммит изменений: файлов в плане — " + count
    );
  }

  function scheduleCommitSync() {
    if (commitSyncTimer) {
      window.clearTimeout(commitSyncTimer);
    }
    commitSyncTimer = window.setTimeout(function () {
      commitSyncTimer = 0;
      syncCommitButton();
    }, 40);
  }

  function commitStatusClass(status) {
    if (status === "added") {
      return " is-added";
    }
    if (status === "deleted") {
      return " is-deleted";
    }
    if (status === "renamed") {
      return " is-renamed";
    }
    return "";
  }

  /* ---------- Подсветка diff'а панели коммита ---------- */

  // Строки собираются в массив и склеиваются join(""): на большом diff'е
  // (site/data.js) строк тысячи, и конкатенация через "+=" дороже.
  // Переводы строк лежат в невидимых span'ах, чтобы textContent <pre>
  // оставался равным file.patch символ в символ.
  var COMMIT_META_RE = /^(?:diff --git |index |new file mode |deleted file mode |old mode |new mode |similarity index |dissimilarity index |rename from |rename to |copy from |copy to |Binary files |--- |\+\+\+ )/;
  var COMMIT_HUNK_RE = /^@@(?: |$)/;
  var COMMIT_NO_NEWLINE_RE = /^\\ /;
  var COMMIT_JS_KEYWORDS = {
    as: true,
    async: true,
    await: true,
    break: true,
    case: true,
    catch: true,
    class: true,
    const: true,
    continue: true,
    debugger: true,
    default: true,
    delete: true,
    do: true,
    else: true,
    export: true,
    extends: true,
    finally: true,
    for: true,
    from: true,
    function: true,
    get: true,
    if: true,
    import: true,
    in: true,
    instanceof: true,
    let: true,
    new: true,
    of: true,
    return: true,
    set: true,
    static: true,
    super: true,
    switch: true,
    this: true,
    throw: true,
    try: true,
    typeof: true,
    var: true,
    void: true,
    while: true,
    with: true,
    yield: true,
  };
  var COMMIT_JS_TOKEN_RE = /\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*|'(?:\\[\s\S]|[^'\\\n])*'?|"(?:\\[\s\S]|[^"\\\n])*"?|`(?:\\[\s\S]|[^`\\])*`?|0[xX][0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[A-Za-z_$][A-Za-z0-9_$]*|\s+|[^]/g;
  var COMMIT_JSON_TOKEN_RE = /"(?:\\[\s\S]|[^"\\])*"?|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[A-Za-z_]+|\s+|[^]/g;

  function commitDiffLang(path) {
    var name = String(path === null || path === undefined ? "" : path)
      .toLowerCase()
      .split("/")
      .pop();
    if (/\.py$/.test(name)) {
      return "python";
    }
    if (/\.json$/.test(name)) {
      return "json";
    }
    if (/\.js$/.test(name)) {
      return "js";
    }
    return "";
  }

  function highlightCommitJs(code) {
    var html = [];
    var match;
    COMMIT_JS_TOKEN_RE.lastIndex = 0;
    while ((match = COMMIT_JS_TOKEN_RE.exec(code)) !== null) {
      var token = match[0];
      if (!token) {
        COMMIT_JS_TOKEN_RE.lastIndex += 1;
        continue;
      }
      var first = token.charAt(0);
      var className = "";
      if (first === "/" && (token.charAt(1) === "/" || token.charAt(1) === "*")) {
        className = "tok-comment";
      } else if (first === "'" || first === '"' || first === "`") {
        className = "tok-string";
      } else if (/^-?[0-9]/.test(token)) {
        className = "tok-number";
      } else if (/^[A-Za-z_$]/.test(token)) {
        if (COMMIT_JS_KEYWORDS[token]) {
          className = "tok-keyword";
        } else if (
          token === "true" ||
          token === "false" ||
          token === "null" ||
          token === "undefined" ||
          token === "NaN" ||
          token === "Infinity"
        ) {
          className = "tok-const";
        }
      }
      html.push(
        className
          ? '<span class="' + className + '">' + esc(token) + "</span>"
          : esc(token)
      );
    }
    return html.join("");
  }

  // Ключ JSON — строка перед двоеточием; подсвечиваем её отдельно от значений.
  function commitJsonIsKey(code, position) {
    var index = position;
    while (index < code.length && /\s/.test(code.charAt(index))) {
      index += 1;
    }
    return code.charAt(index) === ":";
  }

  function highlightCommitJson(code) {
    var html = [];
    var match;
    COMMIT_JSON_TOKEN_RE.lastIndex = 0;
    while ((match = COMMIT_JSON_TOKEN_RE.exec(code)) !== null) {
      var token = match[0];
      if (!token) {
        COMMIT_JSON_TOKEN_RE.lastIndex += 1;
        continue;
      }
      var first = token.charAt(0);
      var className = "";
      if (first === '"') {
        className = commitJsonIsKey(code, match.index + token.length)
          ? "tok-decorator"
          : "tok-string";
      } else if (/^-?[0-9]/.test(token)) {
        className = "tok-number";
      } else if (
        token === "true" ||
        token === "false" ||
        token === "null"
      ) {
        className = "tok-keyword";
      }
      html.push(
        className
          ? '<span class="' + className + '">' + esc(token) + "</span>"
          : esc(token)
      );
    }
    return html.join("");
  }

  // Подсветка по расширению: Python переиспользует highlightPython, а \r
  // остаётся простым текстом — normalizeCode внутри неё съел бы символ
  // и textContent перестал бы совпадать с патчем.
  function commitDiffCodeHtml(code, lang) {
    if (!lang || code.indexOf("\r") !== -1) {
      return esc(code);
    }
    if (lang === "python") {
      return highlightPython(code);
    }
    if (lang === "json") {
      return highlightCommitJson(code);
    }
    return highlightCommitJs(code);
  }

  function commitDiffLineHtml(line, lang) {
    if (!line) {
      return '<span class="commit-diff-line is-ctx"></span>';
    }
    if (COMMIT_HUNK_RE.test(line)) {
      return '<span class="commit-diff-line is-hunk">' + esc(line) + "</span>";
    }
    if (COMMIT_NO_NEWLINE_RE.test(line) || COMMIT_META_RE.test(line)) {
      return '<span class="commit-diff-line is-meta">' + esc(line) + "</span>";
    }
    var marker = line.charAt(0);
    var kind = "is-ctx";
    var code = line;
    if (marker === "+") {
      kind = "is-add";
      code = line.slice(1);
    } else if (marker === "-") {
      kind = "is-del";
      code = line.slice(1);
    } else if (marker === " ") {
      code = line.slice(1);
    } else {
      // Строка без маркера (битый diff): не выдумываем знак.
      marker = "";
    }
    return (
      '<span class="commit-diff-line ' + kind + '">' +
      '<span class="commit-diff-mark">' + esc(marker) + "</span>" +
      '<span class="commit-diff-code">' +
      commitDiffCodeHtml(code, lang) +
      "</span></span>"
    );
  }

  function commitDiffHtml(patch, path) {
    var text = String(patch === null || patch === undefined ? "" : patch);
    var lang = commitDiffLang(path);
    var lines = text.split("\n");
    var last = lines.length - 1;
    var html = ['<pre class="commit-diff"><span class="commit-diff-body">'];
    for (var index = 0; index <= last; index += 1) {
      // Хвостовой перевод строки уже учтён предыдущей строкой.
      if (index === last && lines[index] === "") {
        break;
      }
      html.push(commitDiffLineHtml(lines[index], lang));
      if (index < last) {
        html.push('<span class="commit-diff-eol">\n</span>');
      }
    }
    html.push("</span></pre>");
    return html.join("");
  }

  /* ---------- Выбор файлов для патча ---------- */

  function commitSelectableFiles(plan) {
    var files = plan && Array.isArray(plan.files) ? plan.files : [];
    return files.filter(function (file) {
      return file.path !== "site/data.js";
    });
  }

  // Переименования — групповая правка порядка: их нельзя снять по одному,
  // иначе патч перестанет соответствовать выбранным файлам. Снять порядок
  // можно кнопкой «Сбросить».
  function commitRenamePaths(plan) {
    var files = plan && Array.isArray(plan.files) ? plan.files : [];
    var paths = {};
    files.forEach(function (file) {
      if (file.status === "renamed") {
        paths[file.path] = true;
      }
    });
    return paths;
  }

  function commitSelectedPaths() {
    var paths = [];
    if (!commitSelection) {
      return paths;
    }
    Object.keys(commitSelection).forEach(function (path) {
      if (commitSelection[path]) {
        paths.push(path);
      }
    });
    var locked = commitRenamePaths(commitFullPlan);
    Object.keys(locked).forEach(function (path) {
      if (paths.indexOf(path) === -1) {
        paths.push(path);
      }
    });
    return paths;
  }

  function commitSelectionCount() {
    return commitSelectedPaths().length;
  }

  // Новые файлы включаются по умолчанию, исчезнувшие из плана — убираются.
  function commitSyncSelection(plan) {
    var paths = {};
    var locked = commitRenamePaths(plan);
    commitSelectableFiles(plan).forEach(function (file) {
      paths[file.path] = true;
    });
    var next = {};
    Object.keys(paths).forEach(function (path) {
      next[path] = locked[path]
        ? true
        : commitSelection && commitSelection[path] === false
        ? false
        : true;
    });
    commitSelection = next;
  }

  // Зависимости новых черновиков: фрагмент не входит в патч без своего
  // нового конспекта, конспект — без нового предмета. Связи строятся только
  // по добавленным файлам полного плана.
  function commitDependencies(plan) {
    var added = {};
    commitSelectableFiles(plan).forEach(function (file) {
      if (file.status === "added") {
        added[file.path] = true;
      }
    });
    var parents = {};
    Object.keys(added).forEach(function (path) {
      var parent = "";
      var scene = /^(.*)\/scenes\/[^/]+\.py$/.exec(path);
      if (scene) {
        parent = scene[1] + "/conspect.json";
      } else if (/\/conspect\.json$/.test(path)) {
        parent = path.replace(/\/[^/]+\/conspect\.json$/, "/subject.json");
      }
      if (parent && added[parent]) {
        parents[path] = parent;
      }
    });
    return parents;
  }

  function commitApplyDependencies(path, checked, parents) {
    var children = {};
    Object.keys(parents).forEach(function (child) {
      var parent = parents[child];
      if (!children[parent]) {
        children[parent] = [];
      }
      children[parent].push(child);
    });
    function uncheck(child) {
      if (commitSelection[child] === false) {
        return;
      }
      commitSelection[child] = false;
      (children[child] || []).forEach(uncheck);
    }
    function check(child) {
      if (commitSelection[child] === true) {
        return;
      }
      commitSelection[child] = true;
      if (parents[child]) {
        check(parents[child]);
      }
    }
    if (checked) {
      check(path);
    } else {
      uncheck(path);
    }
  }

  function commitUpdateCheckboxes() {
    var files = commitEl("commit-files");
    if (!files) {
      return;
    }
    var inputs = files.querySelectorAll("input.commit-file-checkbox");
    var locked = commitRenamePaths(commitFullPlan);
    Array.prototype.forEach.call(inputs, function (input) {
      var path = input.getAttribute("data-path");
      if (!path || path === "site/data.js") {
        input.checked = true;
        return;
      }
      if (locked[path]) {
        input.checked = true;
        if (commitSelection) {
          commitSelection[path] = true;
        }
        return;
      }
      input.checked = !!commitSelection && commitSelection[path] !== false;
    });
  }

  function commitUpdateSelectionUi() {
    var master = commitEl("commit-select-all");
    var row = commitEl("commit-select-all-row");
    var hint = commitEl("commit-empty-hint");
    var total = commitSelection ? Object.keys(commitSelection).length : 0;
    var chosen = commitSelectionCount();
    if (master) {
      master.disabled = !total;
      master.checked = total > 0 && chosen === total;
      master.indeterminate = chosen > 0 && chosen < total;
    }
    if (row) {
      row.hidden = !total;
    }
    if (hint) {
      hint.hidden = !(commitPanelOpen && total > 0 && chosen === 0);
    }
    // Раздел темы следует за выбором файлов, пока его не правили вручную.
    commitUpdateScopeAuto(commitSelectedPaths());
    updateCommitState();
  }

  function commitSetCalculating() {
    var summary = commitEl("commit-summary");
    if (summary) {
      summary.textContent = "Считаем изменения…";
    }
  }

  // Переключение чекбокса: зависимости, состояние кнопок и отложенный
  // пересчёт. Незавершённая сборка относится к прежнему выбору — отменяем.
  function commitToggleFile(input) {
    var path = input.getAttribute("data-path");
    if (!path || path === "site/data.js" || !commitSelection) {
      return;
    }
    var checked = !!input.checked;
    commitApplyDependencies(path, checked, commitDependencies(commitFullPlan));
    commitUpdateCheckboxes();
    commitBuildToken += 1;
    // Прошлый отчёт остаётся для отрисовки: список не схлопывается на время
    // пересчёта, а данные обновятся вместе с отчётом.
    commitCalculating = true;
    commitSetCalculating();
    commitUpdateSelectionUi();
    commitScheduleRefresh(false);
  }

  function commitToggleAll(checked) {
    if (!commitSelection) {
      return;
    }
    var locked = commitRenamePaths(commitFullPlan);
    Object.keys(commitSelection).forEach(function (path) {
      commitSelection[path] = locked[path] ? true : checked;
    });
    commitUpdateCheckboxes();
    commitBuildToken += 1;
    commitCalculating = true;
    commitSetCalculating();
    commitUpdateSelectionUi();
    commitScheduleRefresh(false);
  }

  function commitBindFileCheckboxes(files) {
    var inputs = files.querySelectorAll("input.commit-file-checkbox");
    Array.prototype.forEach.call(inputs, function (input) {
      // Клик по чекбоксу не должен открывать или закрывать <details>.
      input.addEventListener("click", function (event) {
        event.stopPropagation();
      });
      input.addEventListener("change", function () {
        commitToggleFile(input);
      });
    });
  }

  function commitRememberOpen() {
    var files = commitEl("commit-files");
    if (!files) {
      return;
    }
    var nodes = files.querySelectorAll("details.commit-file");
    Array.prototype.forEach.call(nodes, function (node) {
      var path = node.getAttribute("data-path");
      if (!path) {
        return;
      }
      if (node.open) {
        commitOpenFiles[path] = true;
      } else {
        delete commitOpenFiles[path];
      }
    });
  }

  function commitRestoreOpen(files) {
    var nodes = files.querySelectorAll("details.commit-file");
    Array.prototype.forEach.call(nodes, function (node) {
      var path = node.getAttribute("data-path");
      if (path && commitOpenFiles[path]) {
        node.open = true;
      }
    });
  }

  function commitReportFile(report, path) {
    if (!report || !Array.isArray(report.files)) {
      return null;
    }
    for (var index = 0; index < report.files.length; index += 1) {
      if (report.files[index].path === path) {
        return report.files[index];
      }
    }
    return null;
  }

  function commitCheckboxHtml(path, checked, locked, lockedTitle) {
    return (
      '<span class="commit-file-check">' +
      '<input type="checkbox" class="commit-file-checkbox" data-path="' +
      esc(path) +
      '"' +
      (locked ? " checked disabled" : checked ? " checked" : "") +
      ' aria-label="Включить в патч: ' +
      esc(path) +
      '"' +
      (locked
        ? ' title="' +
          esc(
            lockedTitle ||
              "Файл собирается из выбранных изменений и всегда входит в патч"
          ) +
          '"'
        : "") +
      ">" +
      "</span>"
    );
  }

  function commitFileHtml(file, checked, reportFile) {
    var renamed = file.status === "renamed";
    var locked = file.path === "site/data.js" || renamed;
    var head =
      commitCheckboxHtml(
        file.path,
        checked,
        locked,
        renamed
          ? "Файл переименовывается вместе с порядком и всегда входит в патч"
          : ""
      ) +
      '<span class="commit-file-status' + commitStatusClass(file.status) + '">' +
      esc(window.LEARNING_PATCH.statusLabel(file.status)) +
      "</span>" +
      '<span class="commit-file-path">' +
      (renamed && file.from
        ? esc(file.from) + " → " + esc(file.path)
        : esc(file.path)) +
      "</span>" +
      '<span class="commit-file-count">' +
      esc(
        reportFile
          ? window.LEARNING_PATCH.countLabel(
              reportFile.additions,
              reportFile.deletions
            )
          : checked
          ? "…"
          : "—"
      ) +
      "</span>";
    if (!checked) {
      return (
        '<div class="commit-file is-excluded" data-path="' +
        esc(file.path) +
        '"><div class="commit-file-summary">' +
        head +
        "</div></div>"
      );
    }
    if (!reportFile) {
      return (
        '<div class="commit-file is-pending" data-path="' +
        esc(file.path) +
        '"><div class="commit-file-summary">' +
        head +
        "</div></div>"
      );
    }
    return (
      '<details class="commit-file" data-path="' +
      esc(file.path) +
      '"><summary>' +
      head +
      "</summary>" +
      commitDiffHtml(reportFile.patch, reportFile.path) +
      "</details>"
    );
  }

  // Прокручиваемая поверхность панели: на десктопе это сам диалог, а на
  // мобильном (≤560px) у диалога max-height: none, и прокручивается подложка.
  // Определяем фактически, а не по ширине окна: так правило не разойдётся
  // с CSS, если медиазапрос поменяется.
  function commitScrollSurface() {
    var dialog = commitEl("commit-dialog");
    var backdrop = commitEl("commit-backdrop");
    if (!dialog || !backdrop) {
      return null;
    }
    if (dialog.scrollHeight > dialog.clientHeight + 1) {
      return dialog;
    }
    if (backdrop.scrollHeight > backdrop.clientHeight + 1) {
      return backdrop;
    }
    return dialog;
  }

  // Верхний файл области просмотра: последний, чей верх уже за границей,
  // иначе первый файл. Смещение считается от верха поверхности, поэтому
  // восстановление не зависит от абсолютного scrollTop.
  function commitTopFile(files, surface) {
    var surfaceTop = surface.getBoundingClientRect().top;
    var nodes = files.querySelectorAll("details.commit-file, div.commit-file");
    var best = null;
    for (var index = 0; index < nodes.length; index += 1) {
      var node = nodes[index];
      var path = node.getAttribute("data-path");
      if (!path) {
        continue;
      }
      var offset = node.getBoundingClientRect().top - surfaceTop;
      if (offset <= 0.5) {
        best = { path: path, offset: offset };
        continue;
      }
      if (!best) {
        best = { path: path, offset: offset };
      }
      break;
    }
    return best;
  }

  function commitFileNode(path) {
    var files = commitEl("commit-files");
    if (!files || !path) {
      return null;
    }
    var nodes = files.querySelectorAll("details.commit-file, div.commit-file");
    for (var index = 0; index < nodes.length; index += 1) {
      if (nodes[index].getAttribute("data-path") === path) {
        return nodes[index];
      }
    }
    return null;
  }

  function commitCaptureScroll() {
    var surface = commitScrollSurface();
    var files = commitEl("commit-files");
    if (!surface || !files) {
      commitScrollIntent = null;
      return;
    }
    // Позиция осталась той, что выставили мы: якорь не перезаписываем, даже
    // если содержимое успело схлопнуться и scrollTop упёрся в максимум.
    if (
      commitScrollIntent &&
      Math.abs(surface.scrollTop - commitScrollIntent.applied) <= 1
    ) {
      return;
    }
    var anchor = commitTopFile(files, surface);
    if (!anchor) {
      commitScrollIntent = null;
      return;
    }
    commitScrollIntent = {
      path: anchor.path,
      offset: anchor.offset,
      applied: surface.scrollTop,
    };
  }

  function commitRestoreScroll() {
    var intent = commitScrollIntent;
    if (!intent) {
      return;
    }
    var surface = commitScrollSurface();
    var node = commitFileNode(intent.path);
    if (!surface || !node) {
      commitScrollIntent = null;
      return;
    }
    var surfaceTop = surface.getBoundingClientRect().top;
    var content =
      surface.scrollTop + node.getBoundingClientRect().top - surfaceTop;
    var target = content - intent.offset;
    var max = surface.scrollHeight - surface.clientHeight;
    if (target < 0) {
      target = 0;
    }
    if (target > max) {
      target = max;
    }
    if (Math.abs(surface.scrollTop - target) > 0.5) {
      surface.scrollTop = target;
    }
    intent.applied = surface.scrollTop;
  }

  // Ближайший предок активного элемента с data-path — это файл списка;
  // у чекбокса data-path свой, поэтому он находится сразу.
  function commitFocusPath(node, files) {
    while (node && node !== files) {
      if (node.getAttribute && node.getAttribute("data-path")) {
        return node.getAttribute("data-path");
      }
      node = node.parentNode;
    }
    return "";
  }

  function commitCaptureFocus() {
    var files = commitEl("commit-files");
    var active = document.activeElement;
    if (!files || !active || active === document.body) {
      commitFocusIntent = null;
      return;
    }
    // Фокус уже на элементе, который мы вернули: не теряем вид (summary,
    // временно заменённый чекбоксом, снова станет summary после отчёта).
    if (commitFocusIntent && commitFocusIntent.lastTarget === active) {
      return;
    }
    var path = commitFocusPath(active, files);
    var kind = "";
    if (active.tagName === "SUMMARY") {
      kind = "summary";
    } else if (active.tagName === "INPUT") {
      kind = "checkbox";
    }
    if (!path || !kind) {
      commitFocusIntent = null;
      return;
    }
    commitFocusIntent = { path: path, kind: kind, lastTarget: active };
  }

  function commitRestoreFocus() {
    var intent = commitFocusIntent;
    if (!intent) {
      return;
    }
    var node = commitFileNode(intent.path);
    if (!node) {
      commitFocusIntent = null;
      return;
    }
    var target = null;
    if (intent.kind === "summary") {
      target = node.querySelector("summary");
    }
    if (!target) {
      target = node.querySelector("input.commit-file-checkbox");
    }
    if (!target) {
      commitFocusIntent = null;
      return;
    }
    target.focus({ preventScroll: true });
    // Вид запоминаем по фактически выбранному элементу: после fallback
    // с summary на чекбокс следующий возврат не должен прыгать обратно.
    intent.kind = target.tagName === "SUMMARY" ? "summary" : "checkbox";
    intent.lastTarget = target;
  }

  // Список всегда показывает все файлы полного плана: снятая галочка
  // оставляет строку на месте, чтобы файл можно было включить обратно.
  function commitRenderFiles() {
    var files = commitEl("commit-files");
    if (!files) {
      return;
    }
    commitCaptureScroll();
    commitCaptureFocus();
    commitRememberOpen();
    var html = "";
    if (commitFullPlan && commitFullPlan.files.length) {
      commitFullPlan.files.forEach(function (file) {
        var checked = !!commitSelection && commitSelection[file.path] !== false;
        html += commitFileHtml(
          file,
          checked,
          commitReportFile(commitReport, file.path)
        );
      });
      if (commitSelectionCount()) {
        html += commitFileHtml(
          { path: "site/data.js", status: "modified" },
          true,
          commitReportFile(commitReport, "site/data.js")
        );
      }
    }
    if (!html) {
      var hasReasons =
        commitFullPlan &&
        ((commitFullPlan.excluded && commitFullPlan.excluded.length) ||
          (commitFullPlan.skipped && commitFullPlan.skipped.length));
      html = hasReasons
        ? '<p class="hint">В патч нечего включить: причины перечислены ниже.</p>'
        : '<p class="hint">Изменений нет.</p>';
    }
    files.innerHTML = html;
    commitBindFileCheckboxes(files);
    commitRestoreOpen(files);
    commitRestoreScroll();
    commitRestoreFocus();
  }

  function commitSummaryHtml(report) {
    return (
      "<b>Файлов: " + report.files.length + "</b> · <b>+" +
      report.totals.additions + "</b> / <b>−" +
      report.totals.deletions + "</b> строк"
    );
  }

  function renderCommitExcluded(excluded) {
    var block = commitEl("commit-excluded");
    var list = commitEl("commit-excluded-list");
    if (!block || !list) {
      return;
    }
    block.hidden = !excluded.length;
    list.innerHTML = excluded
      .map(function (item) {
        return '<li><b>' + esc(item.title) + ".</b> " + esc(item.detail) + "</li>";
      })
      .join("");
  }

  function renderCommitWarnings(report) {
    var block = commitEl("commit-warnings");
    var list = commitEl("commit-warnings-list");
    if (!block || !list) {
      return;
    }
    var items = [];
    (report.warnings || []).forEach(function (warning) {
      items.push(warning);
    });
    (report.skipped || []).forEach(function (item) {
      items.push("Пропущено: " + item);
    });
    block.hidden = !items.length;
    list.innerHTML = items
      .map(function (item) {
        return "<li>" + esc(item) + "</li>";
      })
      .join("");
  }

  function commitSubjectLimit() {
    return window.LEARNING_PATCH && window.LEARNING_PATCH.subjectLimit
      ? window.LEARNING_PATCH.subjectLimit
      : COMMIT_SUBJECT_LIMIT;
  }

  /* ---------- Раздел темы коммита ---------- */

  // Нормализация живёт в patch.js — там же, где собирается тема. Запасной
  // вариант нужен только если patch.js не загрузился.
  function commitNormalizeScope(value) {
    if (window.LEARNING_PATCH && window.LEARNING_PATCH.normalizeScope) {
      return window.LEARNING_PATCH.normalizeScope(value);
    }
    var clean = String(value == null ? "" : value)
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .replace(/[()]/g, "")
      .replace(/:/g, "")
      .replace(/\s+/g, "-")
      .trim()
      .replace(/^-+|-+$/g, "");
    return Array.from(clean)
      .slice(0, COMMIT_SCOPE_LIMIT)
      .join("")
      .replace(/^-+|-+$/g, "");
  }

  // Раздел по выбранным файлам: верхняя папка. site/data.js собирается
  // всегда и не должен определять раздел; корневой *.md — это `docs`.
  // Одна верхняя папка → её раздел, несколько → раздела нет.
  function commitScopeFromPaths(paths) {
    var list = Array.isArray(paths) ? paths : [];
    var tops = {};
    list.forEach(function (path) {
      var value = String(path == null ? "" : path);
      if (!value || value === "site/data.js") {
        return;
      }
      if (value.indexOf("/") === -1) {
        if (/\.md$/i.test(value)) {
          tops.docs = true;
        }
        return;
      }
      tops[value.split("/")[0]] = true;
    });
    var keys = Object.keys(tops);
    if (keys.length !== 1) {
      return "";
    }
    return commitNormalizeScope(COMMIT_SCOPE_TOPS[keys[0]] || keys[0]);
  }

  // Подпись под строкой: почему раздел такой.
  function commitScopeNote(value) {
    var note = commitEl("commit-subject-scope-note");
    if (!note) {
      return;
    }
    if (commitScopeTouched) {
      note.textContent = "Раздел изменён вручную";
    } else if (value) {
      note.textContent = "Раздел подставляется по выбранным файлам";
    } else {
      note.textContent = "Раздел не определён — можно ввести";
    }
  }

  // Автоширина поля раздела по его значению: ghost повторяет текст
  // невидимой копией, поэтому ширина считается по фактическому шрифту.
  function commitSyncScopeWidth() {
    var input = commitEl("commit-scope");
    var ghost = commitEl("commit-scope-ghost");
    if (!input) {
      return;
    }
    var value = input.value;
    if (ghost) {
      ghost.textContent = value;
    }
    if (!value) {
      input.style.width = "";
      return;
    }
    var width = ghost ? ghost.getBoundingClientRect().width : 0;
    input.style.width = Math.ceil(width + 1) + "px";
  }

  function commitScopeChanged() {
    var input = commitEl("commit-scope");
    var wrap = commitEl("commit-scope-wrap");
    if (!input) {
      return;
    }
    var value = commitNormalizeScope(input.value);
    if (wrap) {
      wrap.classList.toggle("is-empty", !value);
    }
    commitSyncScopeWidth();
    commitScopeNote(value);
  }

  // Нормализовать поле после ввода: blur, change и конец композиции.
  function commitScopeNormalizeValue() {
    var input = commitEl("commit-scope");
    if (!input) {
      return;
    }
    var clean = commitNormalizeScope(input.value);
    if (input.value !== clean) {
      input.value = clean;
    }
    commitScopeChanged();
    updateCommitState();
  }

  // Любая IME-композиция — ручная правка раздела, даже если `input`
  // приходит с `isComposing` и текст ещё не итоговый. Blur/change без
  // ввода touched не ставят: иначе автораздел перестанет обновляться
  // после простого Tab через поле.
  function commitScopeCompositionStart() {
    commitScopeTouched = true;
  }

  function commitScopeCompositionEnd() {
    commitScopeTouched = true;
    commitScopeNormalizeValue();
  }

  // Автоподстановка раздела: только пока пользователь его не правил.
  function commitUpdateScopeAuto(paths) {
    if (commitScopeTouched) {
      return;
    }
    var input = commitEl("commit-scope");
    if (!input) {
      return;
    }
    input.value = commitScopeFromPaths(paths);
    commitScopeChanged();
  }

  // <option> строятся из списка в patch.js: в app.js типов нет.
  function fillCommitTypes() {
    var select = commitEl("commit-type");
    if (!select || !window.LEARNING_PATCH || !window.LEARNING_PATCH.commitTypes) {
      return;
    }
    var html = "";
    window.LEARNING_PATCH.commitTypes.forEach(function (item) {
      html +=
        '<option value="' + esc(item.id) + '">' +
        esc(item.id + " — " + item.label) +
        "</option>";
    });
    select.innerHTML = html;
    select.value = COMMIT_TYPE_DEFAULT;
    commitRenderType();
  }

  function commitTypeValue() {
    var select = commitEl("commit-type");
    return select && select.value ? select.value : COMMIT_TYPE_DEFAULT;
  }

  function commitTypeInfo(type) {
    var list =
      window.LEARNING_PATCH && window.LEARNING_PATCH.commitTypes
        ? window.LEARNING_PATCH.commitTypes
        : [];
    for (var index = 0; index < list.length; index += 1) {
      if (list[index].id === type) {
        return list[index];
      }
    }
    return null;
  }

  // В строке виден только код, полная подпись — в списке и note. Короткое
  // имя select не дублирует значение option и подпись под строкой.
  function commitRenderType() {
    var value = commitEl("commit-type-value");
    var note = commitEl("commit-subject-type-note");
    var select = commitEl("commit-type");
    var type = commitTypeValue();
    var info = commitTypeInfo(type);
    var label = info ? info.id + " — " + info.label : type;
    if (value) {
      value.textContent = type;
    }
    if (note) {
      note.textContent = label;
    }
    if (select) {
      select.removeAttribute("title");
      select.setAttribute("aria-label", "Тип коммита");
    }
  }

  // Итоговая тема и её длина: предпросмотр и проверка лимита считаются
  // одной функцией, чтобы правило не разошлось.
  function commitSubjectState() {
    var titleInput = commitEl("commit-title");
    var scopeInput = commitEl("commit-scope");
    var rawTitle = titleInput ? titleInput.value : "";
    var type = commitTypeValue();
    var scope = commitNormalizeScope(scopeInput ? scopeInput.value : "");
    var state = {
      type: type,
      scope: scope,
      title: "",
      prefix: "",
      subject: "",
      length: 0,
      tooLong: false,
      empty: true,
      limit: commitSubjectLimit(),
    };
    var patch = window.LEARNING_PATCH;
    if (patch && patch.formatSubject) {
      try {
        // Без типа formatSubject возвращает нормализованное сообщение —
        // оно и есть «название» для проверки на пустоту.
        state.title = patch.formatSubject("", rawTitle);
        state.prefix = patch.subjectPrefix ? patch.subjectPrefix(type, scope) : "";
        state.subject = patch.formatSubject(type, rawTitle, scope);
      } catch (error) {
        state.title = "";
        state.prefix = "";
        state.subject = "";
      }
    }
    // Длина считается по итоговой теме, а не по prefix + сообщение: иначе
    // граница 72 разъедется с тем, что реально уйдёт в патч.
    state.length = state.subject.length;
    state.tooLong = state.length > state.limit;
    state.empty = !state.title;
    return state;
  }

  function commitSubjectLimitText(state) {
    return (
      "Тема — " +
      state.subject.length +
      " " +
      plural(state.subject.length, "символ", "символа", "символов") +
      ", лимит " +
      state.limit +
      ". Сократите тему."
    );
  }

  function renderCommitSubject() {
    var state = commitSubjectState();
    var count = commitEl("commit-subject-count");
    var hint = commitEl("commit-subject-hint");
    var titleInput = commitEl("commit-title");
    var line = commitEl("commit-subject");
    if (count) {
      count.textContent =
        state.length +
        " " +
        plural(state.length, "символ", "символа", "символов") +
        " из " +
        state.limit;
    }
    if (hint) {
      hint.hidden = !state.tooLong;
      hint.textContent = state.tooLong ? commitSubjectLimitText(state) : "";
    }
    if (titleInput) {
      if (state.tooLong) {
        titleInput.setAttribute("aria-invalid", "true");
      } else {
        titleInput.removeAttribute("aria-invalid");
      }
    }
    if (line) {
      line.classList.toggle("is-over-limit", state.tooLong);
    }
    return state;
  }

  function updateCommitState() {
    var submit = commitEl("commit-submit");
    var copy = commitEl("commit-copy");
    var command = commitEl("commit-command");
    var state = renderCommitSubject();
    var ready =
      !commitCalculating &&
      commitSelectionCount() > 0 &&
      !!(commitReport && commitReport.files.length);
    if (submit) {
      submit.disabled = !ready || state.empty || state.tooLong;
    }
    if (copy) {
      copy.disabled = !ready || !commitFileName;
    }
    if (command) {
      command.textContent = commitFileName
        ? "git am " + commitFileName
        : "git am …";
    }
  }

  // Пересчёт: полный план (все правки) задаёт список файлов и зависимости,
  // а build получает план только по выбранным путям. Поэтому payload и
  // site/data.js собираются из того же подмножества правок, что и патч.
  function runCommitRefresh() {
    if (!commitPanelOpen) {
      return;
    }
    commitBuildToken += 1;
    var token = commitBuildToken;
    commitCalculating = true;
    commitSetCalculating();
    var fullPlan = buildCommitPlan();
    commitFullPlan = fullPlan;
    if (!fullPlan || !fullPlan.files.length) {
      commitSelection = {};
      commitReport = null;
      commitCalculating = false;
      commitOpenFiles = {};
      commitRenderFiles();
      renderCommitExcluded(fullPlan ? fullPlan.excluded : []);
      renderCommitWarnings(fullPlan || { warnings: [], skipped: [] });
      var fullState = commitPlanInfo(fullPlan);
      if (fullState.localOnly) {
        commitSetLocalOnlySummary();
      } else if (fullState.skipped) {
        commitSetSkippedSummary();
      } else {
        commitSetEmptySummary();
      }
      commitUpdateSelectionUi();
      return;
    }
    commitSyncSelection(fullPlan);
    var selected = commitSelectedPaths();
    var plan = buildCommitPlan(selected);
    if (!plan) {
      commitReport = null;
      commitCalculating = false;
      // Список перерисовываем без отчёта: иначе остаются diff'ы прошлого
      // отчёта, а якорь прокрутки и фокус не пересчитываются.
      commitRenderFiles();
      var summary = commitEl("commit-summary");
      if (summary) {
        summary.textContent = "Не удалось собрать план патча";
      }
      commitUpdateSelectionUi();
      return;
    }
    // План мог пропустить выбранный путь (например, у нового конспекта не
    // осталось ни одного фрагмента): галочка не должна обещать файл,
    // которого нет в патче.
    var present = {};
    plan.files.forEach(function (file) {
      present[file.path] = true;
    });
    Object.keys(commitSelection).forEach(function (path) {
      if (commitSelection[path] && !present[path]) {
        commitSelection[path] = false;
      }
    });
    commitRenderFiles();
    renderCommitExcluded(plan.excluded);
    renderCommitWarnings(plan);
    commitUpdateSelectionUi();
    if (!commitSelectionCount()) {
      commitCalculating = false;
      commitSetEmptySummary();
      return;
    }
    window.LEARNING_PATCH.build(plan).then(
      function (report) {
        if (!commitPanelOpen || token !== commitBuildToken) {
          return;
        }
        commitReport = report;
        commitCalculating = false;
        // Отчёт — окончательный список: путь без diff'а выключаем.
        var reportPaths = {};
        report.files.forEach(function (file) {
          reportPaths[file.path] = true;
        });
        Object.keys(commitSelection).forEach(function (path) {
          if (commitSelection[path] && !reportPaths[path]) {
            commitSelection[path] = false;
          }
        });
        commitRenderFiles();
        renderCommitExcluded(report.excluded);
        renderCommitWarnings(report);
        var summary = commitEl("commit-summary");
        if (summary) {
          summary.innerHTML = commitSummaryHtml(report);
        }
        commitUpdateSelectionUi();
      },
      function (error) {
        if (!commitPanelOpen || token !== commitBuildToken) {
          return;
        }
        commitReport = null;
        commitCalculating = false;
        commitUpdateSelectionUi();
        var summary = commitEl("commit-summary");
        if (summary) {
          summary.textContent =
            "Не удалось собрать патч: " +
            (error && error.message ? error.message : "неизвестная ошибка");
        }
      }
    );
  }

  function commitSetEmptySummary() {
    var summary = commitEl("commit-summary");
    if (summary) {
      summary.innerHTML = commitSummaryHtml({
        files: [],
        totals: { additions: 0, deletions: 0 },
      });
    }
  }

  function commitSetLocalOnlySummary() {
    var summary = commitEl("commit-summary");
    if (summary) {
      summary.textContent =
        "В патч нечего включить: изменения хранятся только в браузере.";
    }
  }

  function commitSetSkippedSummary() {
    var summary = commitEl("commit-summary");
    if (summary) {
      summary.textContent =
        "В патч пока нечего включить: есть пропущенные правки — причины ниже.";
    }
  }

  function commitScheduleRefresh(immediate) {
    if (commitRefreshTimer) {
      window.clearTimeout(commitRefreshTimer);
      commitRefreshTimer = 0;
    }
    if (!commitPanelOpen) {
      return;
    }
    if (immediate) {
      runCommitRefresh();
      return;
    }
    commitRefreshTimer = window.setTimeout(function () {
      commitRefreshTimer = 0;
      runCommitRefresh();
    }, COMMIT_REFRESH_DELAY);
  }

  // Ширина классического скроллбара страницы. `overflow: hidden` у панели
  // убирает полосу, поэтому ширину надо измерить заранее и компенсировать.
  function commitScrollbarWidth() {
    return Math.max(0, window.innerWidth - document.documentElement.clientWidth);
  }

  // Блокировка прокрутки фона вместе с компенсацией ширины скроллбара:
  // иначе вьюпорт расширяется, и центрированная страница сдвигается вправо.
  function commitLockPageScroll() {
    document.documentElement.style.setProperty(
      "--commit-scrollbar-w",
      commitScrollbarWidth() + "px"
    );
    document.body.classList.add("commit-panel-open");
  }

  function commitUnlockPageScroll() {
    document.body.classList.remove("commit-panel-open");
    document.documentElement.style.removeProperty("--commit-scrollbar-w");
  }

  function openCommitPanel() {
    if (commitPanelOpen) {
      return;
    }
    var plan = buildCommitPlan();
    var state = commitPlanInfo(plan);
    if (!state.visible) {
      showToast("Нет изменений, которые войдут в патч");
      return;
    }
    commitPanelOpen = true;
    // Размер читается один раз при открытии: панель сразу получает
    // финальные width/height, а не подстраивается под ещё не пришедший отчёт.
    commitPanelSize = readCommitPanelSize();
    commitPanelApplySize();
    commitReport = null;
    commitCalculating = false;
    commitScrollIntent = null;
    commitFocusIntent = null;
    commitFullPlan = null;
    commitSelection = null;
    commitOpenFiles = {};
    commitLastFocus = document.activeElement;
    commitFileName = window.LEARNING_PATCH.fileName(
      new Date(),
      PATCH_IDENTITY ? PATCH_IDENTITY.fileNamePrefix : ""
    );
    commitBuildToken += 1;

    var backdrop = commitEl("commit-backdrop");
    if (backdrop) {
      backdrop.hidden = false;
    }
    commitLockPageScroll();

    var title = commitEl("commit-title");
    var description = commitEl("commit-description");
    var scope = commitEl("commit-scope");
    // Панель открывается с чистого листа: ручная правка раздела сбрасывается,
    // раздел заново подставится по плану.
    commitScopeTouched = false;
    if (title) {
      title.value = "";
    }
    if (description) {
      description.value = "";
    }
    if (scope) {
      scope.value = "";
      scope.style.width = "";
    }
    var type = commitEl("commit-type");
    if (type) {
      type.value = COMMIT_TYPE_DEFAULT;
    }
    commitRenderType();
    commitUpdateScopeAuto(
      plan.files.map(function (file) {
        return file.path;
      })
    );
    var result = commitEl("commit-result");
    if (result) {
      result.hidden = true;
      result.innerHTML = "";
    }
    var files = commitEl("commit-files");
    if (files) {
      files.innerHTML = "";
    }
    commitSetCalculating();
    commitUpdateSelectionUi();
    if (title) {
      title.focus();
    }
    commitScheduleRefresh(true);
  }

  function closeCommitPanel() {
    if (!commitPanelOpen) {
      return;
    }
    // Если панель закрыли сразу после перетаскивания, не теряем последний
    // размер из-за ещё не сработавшего таймера.
    commitPanelRememberSize();
    commitPanelOpen = false;
    if (commitRefreshTimer) {
      window.clearTimeout(commitRefreshTimer);
      commitRefreshTimer = 0;
    }
    commitBuildToken += 1;
    commitReport = null;
    commitCalculating = false;
    commitScrollIntent = null;
    commitFocusIntent = null;
    commitFullPlan = null;
    commitSelection = null;
    commitOpenFiles = {};
    var dialog = commitEl("commit-dialog");
    if (dialog) {
      dialog.style.removeProperty("width");
      dialog.style.removeProperty("height");
    }
    commitPanelSize = null;
    var backdrop = commitEl("commit-backdrop");
    if (backdrop) {
      backdrop.hidden = true;
    }
    commitUnlockPageScroll();
    var target = commitLastFocus;
    commitLastFocus = null;
    if (
      !target ||
      target === document.body ||
      !document.body.contains(target) ||
      target.hidden
    ) {
      target = commitEl("commit-toggle");
    }
    if (!target || target.hidden || !document.body.contains(target)) {
      target = commitEl("theme-toggle");
    }
    if (target && typeof target.focus === "function") {
      // Возврат фокуса не должен прокручивать страницу к шапке: иначе
      // закрытие панели сбрасывает позицию прокрутки наверх.
      target.focus({ preventScroll: true });
    }
  }

  function commitFocusable() {
    var dialog = commitEl("commit-dialog");
    if (!dialog) {
      return [];
    }
    var nodes = dialog.querySelectorAll(
      'button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])'
    );
    var list = [];
    Array.prototype.forEach.call(nodes, function (node) {
      if (node.disabled || node.hidden) {
        return;
      }
      var rects = node.getClientRects ? node.getClientRects() : [];
      if (!rects.length) {
        return;
      }
      list.push(node);
    });
    return list;
  }

  // Простой focus trap: Tab и Shift+Tab не уводят фокус за панель.
  function onCommitKeydown(event) {
    if (!commitPanelOpen) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      closeCommitPanel();
      return;
    }
    if (event.key !== "Tab") {
      return;
    }
    var list = commitFocusable();
    if (!list.length) {
      event.preventDefault();
      return;
    }
    var first = list[0];
    var last = list[list.length - 1];
    var active = document.activeElement;
    var inside = list.indexOf(active) !== -1;
    if (event.shiftKey) {
      if (!inside || active === first) {
        event.preventDefault();
        last.focus();
      }
      return;
    }
    if (!inside || active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function downloadCommitFile(text, name) {
    var blob = new Blob([text], { type: "text/x-patch;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 10000);
    if (commitDebug) {
      window.__lastPatch = text;
      window.__lastPatchName = name;
    }
  }

  function commitNow() {
    if (
      commitCalculating ||
      !commitReport ||
      !commitReport.files.length ||
      !commitSelectionCount()
    ) {
      return;
    }
    var state = renderCommitSubject();
    var titleInput = commitEl("commit-title");
    if (state.empty) {
      if (titleInput) {
        titleInput.focus();
      }
      return;
    }
    if (state.tooLong) {
      if (titleInput) {
        titleInput.focus();
      }
      showToast(commitSubjectLimitText(state));
      return;
    }
    var description = commitEl("commit-description");
    var text;
    try {
      text = window.LEARNING_PATCH.formatPatch(commitReport, {
        type: state.type,
        title: state.title,
        scope: state.scope,
        description: description ? description.value : "",
        author: PATCH_IDENTITY ? PATCH_IDENTITY.name : "",
        email: PATCH_IDENTITY ? PATCH_IDENTITY.email : "",
      });
    } catch (error) {
      showToast("Не удалось собрать патч");
      return;
    }
    var name =
      commitFileName ||
      window.LEARNING_PATCH.fileName(
        new Date(),
        PATCH_IDENTITY ? PATCH_IDENTITY.fileNamePrefix : ""
      );
    commitFileName = name;
    downloadCommitFile(text, name);
    var result = commitEl("commit-result");
    if (result) {
      result.hidden = false;
      result.innerHTML =
        "<p><b>Файл:</b> <code>" + esc(name) + "</code></p>" +
        "<p>Примените его в корне репозитория: <code>git am " +
        esc(name) + "</code>. Локальные правки в браузере не очищены.</p>";
    }
    updateCommitState();
    showToast("Патч скачан: " + name);
  }

  function copyCommitCommand() {
    if (
      commitCalculating ||
      !commitFileName ||
      !commitSelectionCount() ||
      !commitReport ||
      !commitReport.files.length
    ) {
      return;
    }
    var command = "git am " + commitFileName;
    copyTextToClipboard(
      command,
      function () {
        showToast("Скопировано: " + command);
      },
      function () {
        showToast("Не удалось скопировать команду");
      }
    );
  }

  function attachCommitPanel() {
    fillCommitTypes();
    // Лимит раздела живёт в patch.js; maxlength в разметке — только
    // запасное значение до инициализации.
    if (window.LEARNING_PATCH && window.LEARNING_PATCH.scopeLimit) {
      var scopeInput = commitEl("commit-scope");
      if (scopeInput) {
        scopeInput.maxLength = window.LEARNING_PATCH.scopeLimit;
      }
    }
    // Вьюпорт/зум изменились — сохранённый размер заново зажимается под
    // новые границы; на ≤560px inline-размер снимается, и работает CSS
    // полноэкранной панели.
    window.addEventListener("resize", function () {
      if (!commitPanelOpen) {
        return;
      }
      if (commitPanelResizeTimer) {
        window.clearTimeout(commitPanelResizeTimer);
        commitPanelResizeTimer = 0;
      }
      commitPanelApplySize();
    });
    var dialog = commitEl("commit-dialog");
    if (dialog) {
      if (typeof ResizeObserver === "function") {
        // Нативный resize: both меняет inline-размер без событий на ручке,
        // поэтому ловим новую геометрию наблюдателем за размером.
        new ResizeObserver(function () {
          commitPanelScheduleRememberSize();
        }).observe(dialog);
      } else {
        window.addEventListener("mouseup", function () {
          commitPanelScheduleRememberSize();
        });
      }
    }
    var button = commitEl("commit-toggle");
    if (button) {
      button.addEventListener("click", openCommitPanel);
    }
    var close = commitEl("commit-close");
    if (close) {
      close.addEventListener("click", closeCommitPanel);
    }
    var cancel = commitEl("commit-cancel");
    if (cancel) {
      cancel.addEventListener("click", closeCommitPanel);
    }
    var submit = commitEl("commit-submit");
    if (submit) {
      submit.addEventListener("click", commitNow);
    }
    var copy = commitEl("commit-copy");
    if (copy) {
      copy.addEventListener("click", copyCommitCommand);
    }
    var selectAll = commitEl("commit-select-all");
    if (selectAll) {
      selectAll.addEventListener("change", function () {
        commitToggleAll(!!selectAll.checked);
      });
    }
    var title = commitEl("commit-title");
    if (title) {
      title.addEventListener("input", updateCommitState);
    }
    var type = commitEl("commit-type");
    if (type) {
      type.addEventListener("change", function () {
        commitRenderType();
        updateCommitState();
      });
    }
    var scope = commitEl("commit-scope");
    if (scope) {
      // Скобки и двоеточие принадлежат оформлению строки — в значении
      // раздела их быть не должно, даже если пользователь их напечатал.
      scope.addEventListener("beforeinput", function (event) {
        if (event.inputType !== "insertText") {
          return;
        }
        var data = event.data;
        if (data && data.length === 1 && /[():]/.test(data)) {
          event.preventDefault();
        }
      });
      scope.addEventListener("paste", function (event) {
        event.preventDefault();
        var text = event.clipboardData ? event.clipboardData.getData("text") : "";
        var clean = commitNormalizeScope(text);
        commitScopeTouched = true;
        var start = scope.selectionStart == null ? scope.value.length : scope.selectionStart;
        var end = scope.selectionEnd == null ? start : scope.selectionEnd;
        scope.setRangeText(clean, start, end, "end");
        commitScopeNormalizeValue();
      });
      scope.addEventListener("input", function (event) {
        // Во время IME-композиции значение ещё не итоговое: правим только
        // ширину, нормализация — на compositionend.
        if (event.isComposing) {
          commitSyncScopeWidth();
          return;
        }
        commitScopeTouched = true;
        commitScopeChanged();
        updateCommitState();
      });
      scope.addEventListener("compositionstart", commitScopeCompositionStart);
      scope.addEventListener("compositionend", commitScopeCompositionEnd);
      scope.addEventListener("blur", commitScopeNormalizeValue);
      scope.addEventListener("change", commitScopeNormalizeValue);
    }
    var subjectLine = commitEl("commit-subject");
    if (subjectLine) {
      // Клик по пустому месту строки ведёт в сообщение, клик по обёртке
      // раздела (не по самому полю) — в раздел.
      subjectLine.addEventListener("click", function (event) {
        var target = event.target;
        if (!target || !target.tagName) {
          return;
        }
        if (target.tagName === "INPUT" || target.tagName === "SELECT") {
          return;
        }
        if (target.closest && target.closest(".commit-subject-type")) {
          return;
        }
        var scopeWrap = commitEl("commit-scope-wrap");
        if (scopeWrap && scopeWrap.contains(target)) {
          if (scope) {
            scope.focus();
          }
          return;
        }
        if (title) {
          title.focus();
        }
      });
    }
    window.addEventListener("resize", commitSyncScopeWidth);
    var backdrop = commitEl("commit-backdrop");
    if (backdrop) {
      // Закрываем панель только если нажатие началось на самой подложке.
      // Иначе отпускание указателя после перетаскивания ручки размера
      // (mousedown был на диалоге, а mouseup оказался уже за ним) порождало
      // click с target === backdrop и закрывало панель. Программный
      // backdrop.click() (detail === 0) по-прежнему закрывает её.
      var backdropPressed = false;
      backdrop.addEventListener("pointerdown", function (event) {
        backdropPressed = event.target === backdrop;
      });
      backdrop.addEventListener("mousedown", function (event) {
        if (typeof window.PointerEvent !== "function") {
          backdropPressed = event.target === backdrop;
        }
      });
      backdrop.addEventListener("click", function (event) {
        if (event.target !== backdrop) {
          return;
        }
        if (event.detail > 0 && !backdropPressed) {
          return;
        }
        closeCommitPanel();
      });
    }
    document.addEventListener("keydown", onCommitKeydown);
    // Отладочный доступ к снимку для временных headless-проверок.
    if (commitDebug && window.LEARNING_PATCH) {
      window.LEARNING_COMMIT_DEBUG = {
        input: commitInput,
        plan: buildCommitPlan,
        open: openCommitPanel,
        close: closeCommitPanel,
        status: function () {
          return {
            open: commitPanelOpen,
            files: commitReport ? commitReport.files.length : 0,
            name: commitFileName,
          };
        },
        subject: commitSubjectState,
        scopeFromPaths: commitScopeFromPaths,
        selectedPaths: commitSelectedPaths,
        setScope: function (value) {
          var input = commitEl("commit-scope");
          if (!input) {
            return;
          }
          commitScopeTouched = true;
          input.value = value == null ? "" : String(value);
          commitScopeChanged();
          updateCommitState();
        },
      };
    }
  }

  // renderRoute — прежний render(); обёртка дополнительно обновляет
  // видимость кнопки коммита после каждой перерисовки страницы.
  function renderRoute() {
    hideLongHint();
    destroyCommentsWidget();
    resetCodeFullscreen();
    resetPromptPanel();
    resetCommentCounters();
    activeDragContext = null;
    var parts = parseHash();
    var state = { subject: null, conspect: null, scene: null, history: false };

    if (parts.length && parts[0] === "history") {
      state.history = true;
      setTitle("История действий");
      renderSidebar(state);
      contentEl.innerHTML = renderHistory();
      attachHistoryActions();
      return;
    }

    if (!parts.length || parts[0] !== "subject") {
      setTitle("");
      renderSidebar(state);
      contentEl.innerHTML = renderHome();
      attachAddSubject();
      attachRestoreRemovedSubjects();
      registerCommentsStatCounter();
      registerSubjectCardCounters();
      ensureCommentsIndex();
      return;
    }

    var subject = findSubject(parts[1]);
    if (!subject) {
      var hiddenSubject = findRemovedSubject(parts[1]);
      if (hiddenSubject) {
        setTitle("Предмет скрыт локально");
        renderSidebar(state);
        contentEl.innerHTML = renderRemovedSubjectPage(hiddenSubject);
        attachRestoreRemovedSubjects();
        return;
      }
      setTitle("Страница не найдена");
      renderSidebar(state);
      contentEl.innerHTML = renderNotFound("Такого предмета нет в базе.");
      return;
    }
    state.subject = subject;

    if (!parts[2]) {
      setTitle(effectiveSubjectTitle(subject));
      renderSidebar(state);
      contentEl.innerHTML = renderSubject(subject);
      attachSubjectMetaEditing(subject);
      attachDeleteSubject(subject);
      attachAddConspect(subject);
      registerConspectCardCounters(subject);
      ensureCommentsIndex();
      return;
    }

    var conspect = findConspect(subject, parts[2]);
    if (!conspect) {
      setTitle("Страница не найдена");
      renderSidebar(state);
      contentEl.innerHTML = renderNotFound("Такого конспекта нет в предмете.");
      return;
    }
    state.conspect = conspect;
    activeDragContext = { subject: subject, conspect: conspect };

    if (!parts[3]) {
      setTitle(effectiveConspectTitle(conspect));
      renderSidebar(state);
      contentEl.innerHTML = renderConspect(subject, conspect);
      attachStatusControl(subject, conspect);
      attachConspectMetaEditing(subject, conspect);
      attachConspectTagEditing(subject, conspect);
      attachAddScene(subject, conspect);
      attachSceneOrderReset(subject, conspect);
      attachRestoreRemovedScenes(subject, conspect);
      if (conspect.local) {
        attachDeleteConspect(subject, conspect);
      }
      registerSceneRowCounters(subject, conspect);
      ensureCommentsIndex();
      return;
    }

    var scene = findScene(conspect, parts[3]);
    if (!scene) {
      var removed = findRemovedScene(conspect, parts[3]);
      if (removed) {
        setTitle("Фрагмент скрыт локально");
        renderSidebar(state);
        contentEl.innerHTML = renderRemovedScenePage(subject, conspect, removed);
        return;
      }
      setTitle("Страница не найдена");
      renderSidebar(state);
      contentEl.innerHTML = renderNotFound("Такого фрагмента нет в конспекте.");
      return;
    }
    state.scene = scene;
    setTitle(sceneTitle(scene) + " — " + effectiveConspectTitle(conspect));
    renderSidebar(state);
    contentEl.innerHTML = renderScene(subject, conspect, scene);
    attachPromptTools(subject, conspect, scene);
    attachNarrationTools(subject, conspect, scene);
    attachSceneCode(subject, conspect, scene);
    attachSceneMetaEditing(subject, conspect, scene);
    attachSceneIdEditing(subject, conspect, scene);
    attachCopyPath(conspect, scene);
    if (isLocalScene(scene)) {
      attachLocalDraftActions(subject, conspect, scene);
    } else {
      attachDeleteScene(subject, conspect, scene);
    }
    mountCommentsWidget(subject, conspect, scene);
    registerSceneBadgeCounter(subject, conspect, scene);
  }

  function render() {
    renderRoute();
    syncCommitButton();
  }

  applySiteBrand();
  updateVersionFooter();

  if (!window.LEARNING_DATA) {
    contentEl.innerHTML =
      '<h1>Данные не собраны</h1><p class="notice">Файл <code>site/data.js</code> отсутствует. Запустите <code>python tools/build_site.py</code> в корне репозитория.</p>';
    return;
  }

  // Исходные данные до применения localStorage: нужны, чтобы отмена
  // пересобрала состояние с нуля, не накапливая производные поля сцен.
  historyBaseData = JSON.stringify(data.subjects);

  applyTheme(document.documentElement.getAttribute("data-theme") || "light");
  applyCodeStyle(
    readStoredCodeStyle() || document.documentElement.getAttribute("data-code-style"),
    false
  );
  attachThemeToggle();
  attachSidebarResize();
  attachLayoutResize();
  attachSceneDragging();
  attachLongHints();
  attachHistoryShortcuts();
  attachCommitPanel();

  // Изменения из другой вкладки не синхронизируют данные, но кэш не должен
  // показывать устаревшие значения до перезагрузки.
  window.addEventListener("storage", function () {
    clearStoreCache();
    scheduleCommitSync();
  });

  window.addEventListener("hashchange", function () {
    render();
    window.scrollTo(0, 0);
  });

  // Единая точка инициализации: черновики → порядок → скрытые → render().
  // Функция же вызывается после отмены и повтора.
  rehydrate();
})();
