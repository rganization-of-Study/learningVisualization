(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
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
      active ? A.PROMPT_PANEL_CLOSE_LABEL : A.PROMPT_PANEL_OPEN_LABEL
    );
    button.title = active ? A.PROMPT_PANEL_CLOSE_LABEL : A.PROMPT_PANEL_OPEN_LABEL;
    button.setAttribute(
      "data-longhint",
      active ? A.PROMPT_PANEL_CLOSE_HINT : A.PROMPT_PANEL_OPEN_HINT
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

  // --- exports ---
  Object.defineProperty(A, "promptPanelState", {
    enumerable: true,
    get: function () { return promptPanelState; },
    set: function (value) { promptPanelState = value; },
  });
  A.syncPromptPanelToggle = syncPromptPanelToggle;
  A.promptPanelFocusable = promptPanelFocusable;
  A.onPromptPanelKeydown = onPromptPanelKeydown;
  A.onPromptPanelPointerDown = onPromptPanelPointerDown;
  A.onPromptPanelClick = onPromptPanelClick;
  A.promptPanelScrollbarWidth = promptPanelScrollbarWidth;
  A.promptPanelLockPageScroll = promptPanelLockPageScroll;
  A.promptPanelUnlockPageScroll = promptPanelUnlockPageScroll;
  A.addPromptPanelDocumentListeners = addPromptPanelDocumentListeners;
  A.removePromptPanelDocumentListeners = removePromptPanelDocumentListeners;
  A.fitPromptWishHeight = fitPromptWishHeight;
  A.onPromptPanelResize = onPromptPanelResize;
  A.openPromptPanel = openPromptPanel;
  A.closePromptPanel = closePromptPanel;
  A.resetPromptPanel = resetPromptPanel;
  A.attachPromptPanel = attachPromptPanel;
})(window);
