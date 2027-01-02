/*
 * Общие константы публичного чтения комментариев GitHub Issues.
 * Часть namespace LEARNING_COMMENTS_PARTS; подключается первой.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory();
  } else {
    var parts = root.LEARNING_COMMENTS_PARTS || (root.LEARNING_COMMENTS_PARTS = {});
    parts.constants = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var API_ORIGIN = "https://api.github.com";
  var WEB_ORIGIN = "https://github.com";
  var COMMENT_LABEL_DEFAULT = "comment";
  var DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;
  var DEFAULT_SEARCH_PAGE_LIMIT = 2;
  var DEFAULT_COMMENTS_PAGE_LIMIT = 2;
  var DEFAULT_INDEX_PAGE_LIMIT = 5;
  // Лента уведомлений: repository-wide список комментариев репозитория,
  // по 100 на страницу; лишние страницы не запрашиваются.
  var DEFAULT_NOTIFICATIONS_PAGE_LIMIT = 3;
  // 10 Issue × (детали + до двух страниц ответов) укладываются в анонимный
  // лимит core API (60 запросов/час) с запасом на другие вкладки.
  var DEFAULT_ISSUES_LIMIT = 10;
  var DEFAULT_PER_PAGE = 100;
  // Общий индекс комментариев репозитория: один поисковый запрос на
  // страницу по 100 Issues. Отдельный ключ кеша с общим TTL. Namespace
  // ключей кеша берётся из config.storagePrefix (см. createCommentsClient).
  var EDIT_THRESHOLD_MS = 60 * 1000;
  var COMMENT_PLACEHOLDER = "<!-- Опишите комментарий ниже этой строки -->";
  var PAGE_ID_MARKER_RE = /<!--\s*learning-comments:page_id=([^\s>]+)\s*-->/;
  var HEADER_RE = /^[ \t]*\*\*(?:Фрагмент|Конспект|Страница):\*\*/;
  var HTML_COMMENT_RE = /<!--[\s\S]*?-->/g;

  var REACTION_TYPES = ["+1", "-1", "laugh", "hooray", "confused", "heart", "rocket", "eyes"];
  var REACTION_EMOJI = {
    "+1": "👍",
    "-1": "👎",
    laugh: "😄",
    hooray: "🎉",
    confused: "😕",
    heart: "❤️",
    rocket: "🚀",
    eyes: "👀",
  };
  var REACTION_LABELS = {
    "+1": "нравится",
    "-1": "не нравится",
    laugh: "смешно",
    hooray: "ура",
    confused: "непонятно",
    heart: "сердце",
    rocket: "ракета",
    eyes: "глаза",
  };
  var MONTHS = [
    "января", "февраля", "марта", "апреля", "мая", "июня",
    "июля", "августа", "сентября", "октября", "ноября", "декабря",
  ];

  // Кнопка копирования в кодовом блоке комментария. Разметка статическая:
  // текст кода в HTML-атрибуты не попадает, кнопка берёт его из DOM
  // (code.textContent) в момент клика.
  var COPY_CODE_LABEL = "Скопировать код";
  var COPIED_CODE_LABEL = "Код скопирован";
  var COPY_PROMPT_HINT = "Скопируйте код:";
  // Сколько кнопка показывает успех, как у кнопки копирования кода фрагмента.
  var COPY_FEEDBACK_MS = 1500;
  var COPY_ICON_SVG =
    '<svg class="icon-button-icon icon-button-icon-main" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  var COPY_DONE_SVG =
    '<svg class="icon-button-icon icon-button-icon-alt" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 6 9 17l-5-5"/></svg>';

  return {
    API_ORIGIN: API_ORIGIN,
    WEB_ORIGIN: WEB_ORIGIN,
    COMMENT_LABEL_DEFAULT: COMMENT_LABEL_DEFAULT,
    DEFAULT_CACHE_TTL_MS: DEFAULT_CACHE_TTL_MS,
    DEFAULT_SEARCH_PAGE_LIMIT: DEFAULT_SEARCH_PAGE_LIMIT,
    DEFAULT_COMMENTS_PAGE_LIMIT: DEFAULT_COMMENTS_PAGE_LIMIT,
    DEFAULT_INDEX_PAGE_LIMIT: DEFAULT_INDEX_PAGE_LIMIT,
    DEFAULT_NOTIFICATIONS_PAGE_LIMIT: DEFAULT_NOTIFICATIONS_PAGE_LIMIT,
    DEFAULT_ISSUES_LIMIT: DEFAULT_ISSUES_LIMIT,
    DEFAULT_PER_PAGE: DEFAULT_PER_PAGE,
    EDIT_THRESHOLD_MS: EDIT_THRESHOLD_MS,
    COMMENT_PLACEHOLDER: COMMENT_PLACEHOLDER,
    PAGE_ID_MARKER_RE: PAGE_ID_MARKER_RE,
    HEADER_RE: HEADER_RE,
    HTML_COMMENT_RE: HTML_COMMENT_RE,
    REACTION_TYPES: REACTION_TYPES,
    REACTION_EMOJI: REACTION_EMOJI,
    REACTION_LABELS: REACTION_LABELS,
    MONTHS: MONTHS,
    COPY_CODE_LABEL: COPY_CODE_LABEL,
    COPIED_CODE_LABEL: COPIED_CODE_LABEL,
    COPY_PROMPT_HINT: COPY_PROMPT_HINT,
    COPY_FEEDBACK_MS: COPY_FEEDBACK_MS,
    COPY_ICON_SVG: COPY_ICON_SVG,
    COPY_DONE_SVG: COPY_DONE_SVG,
  };
});
