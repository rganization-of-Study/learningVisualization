(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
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
      if (A.themeTransitionActive) {
        return;
      }
      var root = document.documentElement;
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      try {
        window.localStorage.setItem(A.THEME_KEY, next);
      } catch (error) {
        /* приватный режим: тема применится, но не сохранится */
      } finally {
        A.invalidateStoreKey(A.THEME_KEY);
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

      A.themeTransitionActive = true;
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
        A.themeTransitionActive = false;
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
    var version = A.config.version ? A.esc(String(A.config.version)) : "";
    if (!version) {
      el.textContent = "неизвестна";
      return;
    }
    var label = "v" + version;
    if (A.config.owner && A.config.repo && A.config.branch) {
      el.innerHTML =
        '<a href="' +
        A.esc(A.repoUrl("site/CHANGELOG.md")) +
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
    if (A.identity && typeof A.identity.applyBrand === "function") {
      A.identity.applyBrand(document, A.config);
    }
  }

  // --- exports ---
  A.applyTheme = applyTheme;
  A.attachThemeToggle = attachThemeToggle;
  A.updateVersionFooter = updateVersionFooter;
  A.applySiteBrand = applySiteBrand;
})(window);
