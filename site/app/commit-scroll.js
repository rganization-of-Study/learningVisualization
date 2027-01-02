(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  // Прокручиваемая поверхность панели: на десктопе это сам диалог, а на
  // мобильном (≤560px) у диалога max-height: none, и прокручивается подложка.
  // Определяем фактически, а не по ширине окна: так правило не разойдётся
  // с CSS, если медиазапрос поменяется.
  function commitScrollSurface() {
    var dialog = A.commitEl("commit-dialog");
    var backdrop = A.commitEl("commit-backdrop");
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
    var files = A.commitEl("commit-files");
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
    var files = A.commitEl("commit-files");
    if (!surface || !files) {
      A.commitScrollIntent = null;
      return;
    }
    // Позиция осталась той, что выставили мы: якорь не перезаписываем, даже
    // если содержимое успело схлопнуться и scrollTop упёрся в максимум.
    if (
      A.commitScrollIntent &&
      Math.abs(surface.scrollTop - A.commitScrollIntent.applied) <= 1
    ) {
      return;
    }
    var anchor = commitTopFile(files, surface);
    if (!anchor) {
      A.commitScrollIntent = null;
      return;
    }
    A.commitScrollIntent = {
      path: anchor.path,
      offset: anchor.offset,
      applied: surface.scrollTop,
    };
  }

  function commitRestoreScroll() {
    var intent = A.commitScrollIntent;
    if (!intent) {
      return;
    }
    var surface = commitScrollSurface();
    var node = commitFileNode(intent.path);
    if (!surface || !node) {
      A.commitScrollIntent = null;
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
    var files = A.commitEl("commit-files");
    var active = document.activeElement;
    if (!files || !active || active === document.body) {
      A.commitFocusIntent = null;
      return;
    }
    // Фокус уже на элементе, который мы вернули: не теряем вид (summary,
    // временно заменённый чекбоксом, снова станет summary после отчёта).
    if (A.commitFocusIntent && A.commitFocusIntent.lastTarget === active) {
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
      A.commitFocusIntent = null;
      return;
    }
    A.commitFocusIntent = { path: path, kind: kind, lastTarget: active };
  }

  function commitRestoreFocus() {
    var intent = A.commitFocusIntent;
    if (!intent) {
      return;
    }
    var node = commitFileNode(intent.path);
    if (!node) {
      A.commitFocusIntent = null;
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
      A.commitFocusIntent = null;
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
    var files = A.commitEl("commit-files");
    if (!files) {
      return;
    }
    commitCaptureScroll();
    commitCaptureFocus();
    A.commitRememberOpen();
    var html = "";
    if (A.commitFullPlan && A.commitFullPlan.files.length) {
      A.commitFullPlan.files.forEach(function (file) {
        var checked = !!A.commitSelection && A.commitSelection[file.path] !== false;
        html += A.commitFileHtml(
          file,
          checked,
          A.commitReportFile(A.commitReport, file.path)
        );
      });
      if (A.commitSelectionCount()) {
        html += A.commitFileHtml(
          { path: "site/data.js", status: "modified" },
          true,
          A.commitReportFile(A.commitReport, "site/data.js")
        );
      }
    }
    if (!html) {
      var hasReasons =
        A.commitFullPlan &&
        ((A.commitFullPlan.excluded && A.commitFullPlan.excluded.length) ||
          (A.commitFullPlan.skipped && A.commitFullPlan.skipped.length));
      html = hasReasons
        ? '<p class="hint">В патч нечего включить: причины перечислены ниже.</p>'
        : '<p class="hint">Изменений нет.</p>';
    }
    files.innerHTML = html;
    A.commitBindFileCheckboxes(files);
    A.commitRestoreOpen(files);
    commitRestoreScroll();
    commitRestoreFocus();
  }

  // --- exports ---
  A.commitScrollSurface = commitScrollSurface;
  A.commitTopFile = commitTopFile;
  A.commitFileNode = commitFileNode;
  A.commitCaptureScroll = commitCaptureScroll;
  A.commitRestoreScroll = commitRestoreScroll;
  A.commitFocusPath = commitFocusPath;
  A.commitCaptureFocus = commitCaptureFocus;
  A.commitRestoreFocus = commitRestoreFocus;
  A.commitRenderFiles = commitRenderFiles;
})(window);
