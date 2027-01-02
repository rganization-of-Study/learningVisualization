(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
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
    // Нативный title на том же элементе показал бы второй tooltip.
    if (target.hasAttribute("title")) {
      target.removeAttribute("title");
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
    // Идём от цели вверх: ближайший data-longhint — подсказка этого элемента
    // (у ссылки фрагмента своя, поэтому текст карточки о перетаскивании на
    // ней не показывается). Одновременно ищем ближайший нативный title.
    var hintTarget = null;
    var titleTarget = null;
    var node = target;
    while (node && node.nodeType === 1) {
      if (!hintTarget && node.getAttribute("data-longhint")) {
        hintTarget = node;
      }
      if (!titleTarget && node.getAttribute("title")) {
        titleTarget = node;
      }
      if (hintTarget && titleTarget) {
        break;
      }
      node = node.parentElement;
    }
    if (!hintTarget) {
      return null;
    }
    // Инвариант: у элемента с data-longhint не должно быть title. Если оба
    // атрибута всё же появились, снимаем нативный — остаётся одна кастомная
    // подсказка, текст которой по-прежнему задаёт data-longhint.
    if (hintTarget.hasAttribute("title")) {
      hintTarget.removeAttribute("title");
    }
    // У вложенного контрола со своим title (например, кнопки внутри
    // .code-block) остаётся только его более конкретная нативная подсказка.
    if (titleTarget && titleTarget !== hintTarget) {
      return null;
    }
    return hintTarget;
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

  // --- exports ---
  Object.defineProperty(A, "LONG_HINT_DELAY", {
    enumerable: true,
    get: function () { return LONG_HINT_DELAY; },
    set: function (value) { LONG_HINT_DELAY = value; },
  });
  Object.defineProperty(A, "LONG_HINT_TOUCH_SLOP", {
    enumerable: true,
    get: function () { return LONG_HINT_TOUCH_SLOP; },
    set: function (value) { LONG_HINT_TOUCH_SLOP = value; },
  });
  Object.defineProperty(A, "longHintEl", {
    enumerable: true,
    get: function () { return longHintEl; },
    set: function (value) { longHintEl = value; },
  });
  Object.defineProperty(A, "longHintTimer", {
    enumerable: true,
    get: function () { return longHintTimer; },
    set: function (value) { longHintTimer = value; },
  });
  Object.defineProperty(A, "longHintPending", {
    enumerable: true,
    get: function () { return longHintPending; },
    set: function (value) { longHintPending = value; },
  });
  Object.defineProperty(A, "longHintTarget", {
    enumerable: true,
    get: function () { return longHintTarget; },
    set: function (value) { longHintTarget = value; },
  });
  Object.defineProperty(A, "longHintTouch", {
    enumerable: true,
    get: function () { return longHintTouch; },
    set: function (value) { longHintTouch = value; },
  });
  Object.defineProperty(A, "longHintSuppressClick", {
    enumerable: true,
    get: function () { return longHintSuppressClick; },
    set: function (value) { longHintSuppressClick = value; },
  });
  A.ensureLongHint = ensureLongHint;
  A.cancelTouchLongHint = cancelTouchLongHint;
  A.hideLongHint = hideLongHint;
  A.positionLongHint = positionLongHint;
  A.showLongHint = showLongHint;
  A.longHintFrom = longHintFrom;
  A.attachLongHints = attachLongHints;
})(window);
