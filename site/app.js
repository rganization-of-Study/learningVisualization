(function (root) {
  "use strict";

  // Финальный bootstrap: только здесь запускается DOM-инициализация.
  // При загрузке app.js в Node/VM без DOM функция молча выходит,
  // поэтому части можно проверять без страницы.
  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  if (typeof document === "undefined" || !document.getElementById) {
    return;
  }
  A.applySiteBrand();
  A.updateVersionFooter();

  if (!window.LEARNING_DATA) {
    A.contentEl.innerHTML =
      '<h1>Данные не собраны</h1><p class="notice">Файл <code>site/data.js</code> отсутствует. Запустите <code>python tools/build_site.py</code> в корне репозитория.</p>';
    return;
  }

  // Исходные данные до применения localStorage: нужны, чтобы отмена
  // пересобрала состояние с нуля, не накапливая производные поля сцен.
  A.historyBaseData = JSON.stringify(A.data.subjects);

  A.applyTheme(document.documentElement.getAttribute("data-theme") || "light");
  A.applyCodeStyle(
    A.readStoredCodeStyle() || document.documentElement.getAttribute("data-code-style"),
    false
  );
  A.attachThemeToggle();
  A.attachSidebarResize();
  A.attachLayoutResize();
  A.attachSceneDragging();
  A.attachLongHints();
  A.attachHistoryShortcuts();
  A.attachCommitPanel();
  A.attachNotifications();

  // Изменения из другой вкладки не синхронизируют данные, но кэш не должен
  // показывать устаревшие значения до перезагрузки.
  window.addEventListener("storage", function () {
    A.clearStoreCache();
    A.scheduleCommitSync();
    A.syncNotificationsView();
  });

  window.addEventListener("hashchange", function () {
    A.render();
    window.scrollTo(0, 0);
  });

  // Единая точка инициализации: черновики → порядок → скрытые → render().
  // Функция же вызывается после отмены и повтора.
  A.rehydrate();
})(typeof window !== "undefined" ? window : globalThis);
