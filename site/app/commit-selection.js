(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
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
    if (!A.commitSelection) {
      return paths;
    }
    Object.keys(A.commitSelection).forEach(function (path) {
      if (A.commitSelection[path]) {
        paths.push(path);
      }
    });
    var locked = commitRenamePaths(A.commitFullPlan);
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
        : A.commitSelection && A.commitSelection[path] === false
        ? false
        : true;
    });
    A.commitSelection = next;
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
      if (A.commitSelection[child] === false) {
        return;
      }
      A.commitSelection[child] = false;
      (children[child] || []).forEach(uncheck);
    }
    function check(child) {
      if (A.commitSelection[child] === true) {
        return;
      }
      A.commitSelection[child] = true;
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
    var files = A.commitEl("commit-files");
    if (!files) {
      return;
    }
    var inputs = files.querySelectorAll("input.commit-file-checkbox");
    var locked = commitRenamePaths(A.commitFullPlan);
    Array.prototype.forEach.call(inputs, function (input) {
      var path = input.getAttribute("data-path");
      if (!path || path === "site/data.js") {
        input.checked = true;
        return;
      }
      if (locked[path]) {
        input.checked = true;
        if (A.commitSelection) {
          A.commitSelection[path] = true;
        }
        return;
      }
      input.checked = !!A.commitSelection && A.commitSelection[path] !== false;
    });
  }

  function commitUpdateSelectionUi() {
    var master = A.commitEl("commit-select-all");
    var row = A.commitEl("commit-select-all-row");
    var hint = A.commitEl("commit-empty-hint");
    var total = A.commitSelection ? Object.keys(A.commitSelection).length : 0;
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
      hint.hidden = !(A.commitPanelOpen && total > 0 && chosen === 0);
    }
    // Раздел темы следует за выбором файлов, пока его не правили вручную.
    A.commitUpdateScopeAuto(commitSelectedPaths());
    A.updateCommitState();
  }

  function commitSetCalculating() {
    var summary = A.commitEl("commit-summary");
    if (summary) {
      summary.textContent = "Считаем изменения…";
    }
  }

  // Переключение чекбокса: зависимости, состояние кнопок и отложенный
  // пересчёт. Незавершённая сборка относится к прежнему выбору — отменяем.
  function commitToggleFile(input) {
    var path = input.getAttribute("data-path");
    if (!path || path === "site/data.js" || !A.commitSelection) {
      return;
    }
    var checked = !!input.checked;
    commitApplyDependencies(path, checked, commitDependencies(A.commitFullPlan));
    commitUpdateCheckboxes();
    A.commitBuildToken += 1;
    // Прошлый отчёт остаётся для отрисовки: список не схлопывается на время
    // пересчёта, а данные обновятся вместе с отчётом.
    A.commitCalculating = true;
    commitSetCalculating();
    commitUpdateSelectionUi();
    A.commitScheduleRefresh(false);
  }

  function commitToggleAll(checked) {
    if (!A.commitSelection) {
      return;
    }
    var locked = commitRenamePaths(A.commitFullPlan);
    Object.keys(A.commitSelection).forEach(function (path) {
      A.commitSelection[path] = locked[path] ? true : checked;
    });
    commitUpdateCheckboxes();
    A.commitBuildToken += 1;
    A.commitCalculating = true;
    commitSetCalculating();
    commitUpdateSelectionUi();
    A.commitScheduleRefresh(false);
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
    var files = A.commitEl("commit-files");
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
        A.commitOpenFiles[path] = true;
      } else {
        delete A.commitOpenFiles[path];
      }
    });
  }

  function commitRestoreOpen(files) {
    var nodes = files.querySelectorAll("details.commit-file");
    Array.prototype.forEach.call(nodes, function (node) {
      var path = node.getAttribute("data-path");
      if (path && A.commitOpenFiles[path]) {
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
      A.esc(path) +
      '"' +
      (locked ? " checked disabled" : checked ? " checked" : "") +
      ' aria-label="Включить в патч: ' +
      A.esc(path) +
      '"' +
      (locked
        ? ' title="' +
          A.esc(
            lockedTitle ||
              "Файл собирается из выбранных изменений и всегда входит в патч"
          ) +
          '"'
        : "") +
      ">" +
      "</span>"
    );
  }

  // --- exports ---
  A.commitSelectableFiles = commitSelectableFiles;
  A.commitRenamePaths = commitRenamePaths;
  A.commitSelectedPaths = commitSelectedPaths;
  A.commitSelectionCount = commitSelectionCount;
  A.commitSyncSelection = commitSyncSelection;
  A.commitDependencies = commitDependencies;
  A.commitApplyDependencies = commitApplyDependencies;
  A.commitUpdateCheckboxes = commitUpdateCheckboxes;
  A.commitUpdateSelectionUi = commitUpdateSelectionUi;
  A.commitSetCalculating = commitSetCalculating;
  A.commitToggleFile = commitToggleFile;
  A.commitToggleAll = commitToggleAll;
  A.commitBindFileCheckboxes = commitBindFileCheckboxes;
  A.commitRememberOpen = commitRememberOpen;
  A.commitRestoreOpen = commitRestoreOpen;
  A.commitReportFile = commitReportFile;
  A.commitCheckboxHtml = commitCheckboxHtml;
})(window);
