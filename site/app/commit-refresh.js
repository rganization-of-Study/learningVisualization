(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  // Пересчёт: полный план (все правки) задаёт список файлов и зависимости,
  // а build получает план только по выбранным путям. Поэтому payload и
  // site/data.js собираются из того же подмножества правок, что и патч.
  function runCommitRefresh() {
    if (!A.commitPanelOpen) {
      return;
    }
    A.commitBuildToken += 1;
    var token = A.commitBuildToken;
    A.commitCalculating = true;
    A.commitSetCalculating();
    var fullPlan = A.buildCommitPlan();
    A.commitFullPlan = fullPlan;
    if (!fullPlan || !fullPlan.files.length) {
      A.commitSelection = {};
      A.commitReport = null;
      A.commitCalculating = false;
      A.commitOpenFiles = {};
      A.commitRenderFiles();
      A.renderCommitExcluded(fullPlan ? fullPlan.excluded : []);
      A.renderCommitWarnings(fullPlan || { warnings: [], skipped: [] });
      var fullState = A.commitPlanInfo(fullPlan);
      if (fullState.localOnly) {
        commitSetLocalOnlySummary();
      } else if (fullState.skipped) {
        commitSetSkippedSummary();
      } else {
        commitSetEmptySummary();
      }
      A.commitUpdateSelectionUi();
      return;
    }
    A.commitSyncSelection(fullPlan);
    var selected = A.commitSelectedPaths();
    var plan = A.buildCommitPlan(selected);
    if (!plan) {
      A.commitReport = null;
      A.commitCalculating = false;
      // Список перерисовываем без отчёта: иначе остаются diff'ы прошлого
      // отчёта, а якорь прокрутки и фокус не пересчитываются.
      A.commitRenderFiles();
      var summary = A.commitEl("commit-summary");
      if (summary) {
        summary.textContent = "Не удалось собрать план патча";
      }
      A.commitUpdateSelectionUi();
      return;
    }
    // План мог пропустить выбранный путь (например, у нового конспекта не
    // осталось ни одного фрагмента): галочка не должна обещать файл,
    // которого нет в патче.
    var present = {};
    plan.files.forEach(function (file) {
      present[file.path] = true;
    });
    Object.keys(A.commitSelection).forEach(function (path) {
      if (A.commitSelection[path] && !present[path]) {
        A.commitSelection[path] = false;
      }
    });
    A.commitRenderFiles();
    A.renderCommitExcluded(plan.excluded);
    A.renderCommitWarnings(plan);
    A.commitUpdateSelectionUi();
    if (!A.commitSelectionCount()) {
      A.commitCalculating = false;
      commitSetEmptySummary();
      return;
    }
    window.LEARNING_PATCH.build(plan).then(
      function (report) {
        if (!A.commitPanelOpen || token !== A.commitBuildToken) {
          return;
        }
        A.commitReport = report;
        A.commitCalculating = false;
        // Отчёт — окончательный список: путь без diff'а выключаем.
        var reportPaths = {};
        report.files.forEach(function (file) {
          reportPaths[file.path] = true;
        });
        Object.keys(A.commitSelection).forEach(function (path) {
          if (A.commitSelection[path] && !reportPaths[path]) {
            A.commitSelection[path] = false;
          }
        });
        A.commitRenderFiles();
        A.renderCommitExcluded(report.excluded);
        A.renderCommitWarnings(report);
        var summary = A.commitEl("commit-summary");
        if (summary) {
          summary.innerHTML = A.commitSummaryHtml(report);
        }
        A.commitUpdateSelectionUi();
      },
      function (error) {
        if (!A.commitPanelOpen || token !== A.commitBuildToken) {
          return;
        }
        A.commitReport = null;
        A.commitCalculating = false;
        A.commitUpdateSelectionUi();
        var summary = A.commitEl("commit-summary");
        if (summary) {
          summary.textContent =
            "Не удалось собрать патч: " +
            (error && error.message ? error.message : "неизвестная ошибка");
        }
      }
    );
  }

  function commitSetEmptySummary() {
    var summary = A.commitEl("commit-summary");
    if (summary) {
      summary.innerHTML = A.commitSummaryHtml({
        files: [],
        totals: { additions: 0, deletions: 0 },
      });
    }
  }

  function commitSetLocalOnlySummary() {
    var summary = A.commitEl("commit-summary");
    if (summary) {
      summary.textContent =
        "В патч нечего включить: изменения хранятся только в браузере.";
    }
  }

  function commitSetSkippedSummary() {
    var summary = A.commitEl("commit-summary");
    if (summary) {
      summary.textContent =
        "В патч пока нечего включить: есть пропущенные правки — причины ниже.";
    }
  }

  function commitScheduleRefresh(immediate) {
    if (A.commitRefreshTimer) {
      window.clearTimeout(A.commitRefreshTimer);
      A.commitRefreshTimer = 0;
    }
    if (!A.commitPanelOpen) {
      return;
    }
    if (immediate) {
      runCommitRefresh();
      return;
    }
    A.commitRefreshTimer = window.setTimeout(function () {
      A.commitRefreshTimer = 0;
      runCommitRefresh();
    }, A.COMMIT_REFRESH_DELAY);
  }

  // --- exports ---
  A.runCommitRefresh = runCommitRefresh;
  A.commitSetEmptySummary = commitSetEmptySummary;
  A.commitSetLocalOnlySummary = commitSetLocalOnlySummary;
  A.commitSetSkippedSummary = commitSetSkippedSummary;
  A.commitScheduleRefresh = commitScheduleRefresh;
})(window);
