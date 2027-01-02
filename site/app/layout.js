(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function applySidebarWidth(px, persist) {
    var root = document.documentElement;
    A.sidebarWidth = Math.min(A.SIDEBAR_MAX, Math.max(A.SIDEBAR_MIN, Math.round(px)));
    root.style.setProperty("--sidebar-w", A.sidebarWidth + "px");
    var resizer = document.getElementById("sidebar-resizer");
    if (resizer) {
      resizer.setAttribute("aria-valuenow", String(A.sidebarWidth));
    }
    if (persist) {
      try {
        window.localStorage.setItem(A.SIDEBAR_KEY, String(A.sidebarWidth));
      } catch (error) {
        /* приватный режим: ширина применится, но не сохранится */
      } finally {
        A.invalidateStoreKey(A.SIDEBAR_KEY);
      }
    }
    return A.sidebarWidth;
  }

  function attachSidebarResize() {
    var resizer = document.getElementById("sidebar-resizer");
    var layout = document.querySelector(".layout");
    if (!resizer || !layout) {
      return;
    }
    var saved = A.storedNumber(A.SIDEBAR_KEY);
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
      applySidebarWidth(A.sidebarWidth, true);
    }

    resizer.addEventListener("pointerup", stopDrag);
    resizer.addEventListener("pointercancel", stopDrag);
    resizer.addEventListener("dblclick", function () {
      applySidebarWidth(A.SIDEBAR_DEFAULT, true);
    });

    resizer.addEventListener("keydown", function (event) {
      var next = null;
      if (event.key === "ArrowLeft") {
        next = A.sidebarWidth - 16;
      } else if (event.key === "ArrowRight") {
        next = A.sidebarWidth + 16;
      } else if (event.key === "Home") {
        next = A.SIDEBAR_DEFAULT;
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
    return Math.min(A.LAYOUT_MAX, Math.max(A.LAYOUT_MIN, window.innerWidth - 48));
  }

  function displayedLayoutWidth() {
    return Math.min(A.layoutWidth, layoutMaxWidth());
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
    if (window.innerWidth <= A.LAYOUT_NARROW) {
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
    if (window.innerWidth <= A.LAYOUT_NARROW) {
      // Маркеры скрыты: контейнер занимает всю ширину, как до появления
      // настройки. Сохранённое значение не трогаем — на широком экране
      // оно вернётся.
      root.style.removeProperty("--layout-max");
      updateLayoutLineX();
      return Math.min(A.layoutWidth, window.innerWidth);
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
      handle.setAttribute("aria-valuemin", String(A.LAYOUT_MIN));
      handle.setAttribute("aria-valuemax", max);
      handle.setAttribute("aria-valuetext", value);
    });
    updateLayoutLineX();
    return applied;
  }

  function applyLayoutWidth(px, persist) {
    A.layoutWidth = Math.round(
      Math.min(layoutMaxWidth(), Math.max(A.LAYOUT_MIN, px))
    );
    renderLayoutWidth();
    if (persist) {
      try {
        window.localStorage.setItem(A.LAYOUT_KEY, String(A.layoutWidth));
      } catch (error) {
        /* приватный режим: ширина применится, но не сохранится */
      } finally {
        A.invalidateStoreKey(A.LAYOUT_KEY);
      }
    }
    return A.layoutWidth;
  }

  function attachLayoutResize() {
    var layout = document.querySelector(".layout");
    var leftHandle = document.getElementById("layout-resizer-left");
    var rightHandle = document.getElementById("layout-resizer-right");
    if (!layout || !leftHandle || !rightHandle) {
      return;
    }

    var saved = A.storedNumber(A.LAYOUT_KEY);
    A.layoutWidth = Math.min(
      A.LAYOUT_MAX,
      Math.max(A.LAYOUT_MIN, saved === null ? A.LAYOUT_DEFAULT : saved)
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
        applyLayoutWidth(A.layoutWidth, true);
      }

      handle.addEventListener("pointerup", stopDrag);
      handle.addEventListener("pointercancel", stopDrag);
      handle.addEventListener("dblclick", function () {
        applyLayoutWidth(A.LAYOUT_DEFAULT, true);
      });

      handle.addEventListener("keydown", function (event) {
        var next = null;
        if (event.key === "ArrowLeft") {
          next = displayedLayoutWidth() - 32;
        } else if (event.key === "ArrowRight") {
          next = displayedLayoutWidth() + 32;
        } else if (event.key === "Home") {
          next = A.LAYOUT_DEFAULT;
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

  // --- exports ---
  A.applySidebarWidth = applySidebarWidth;
  A.attachSidebarResize = attachSidebarResize;
  A.layoutMaxWidth = layoutMaxWidth;
  A.displayedLayoutWidth = displayedLayoutWidth;
  A.updateLayoutLineX = updateLayoutLineX;
  A.renderLayoutWidth = renderLayoutWidth;
  A.applyLayoutWidth = applyLayoutWidth;
  A.attachLayoutResize = attachLayoutResize;
})(window);
