(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function commitSummaryHtml(report) {
    return (
      "<b>Файлов: " + report.files.length + "</b> · <b>+" +
      report.totals.additions + "</b> / <b>−" +
      report.totals.deletions + "</b> строк"
    );
  }

  function renderCommitExcluded(excluded) {
    var block = A.commitEl("commit-excluded");
    var list = A.commitEl("commit-excluded-list");
    if (!block || !list) {
      return;
    }
    block.hidden = !excluded.length;
    list.innerHTML = excluded
      .map(function (item) {
        return '<li><b>' + A.esc(item.title) + ".</b> " + A.esc(item.detail) + "</li>";
      })
      .join("");
  }

  function renderCommitWarnings(report) {
    var block = A.commitEl("commit-warnings");
    var list = A.commitEl("commit-warnings-list");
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
        return "<li>" + A.esc(item) + "</li>";
      })
      .join("");
  }

  function commitSubjectLimit() {
    return window.LEARNING_PATCH && window.LEARNING_PATCH.subjectLimit
      ? window.LEARNING_PATCH.subjectLimit
      : A.COMMIT_SUBJECT_LIMIT;
  }

  // --- exports ---
  A.commitSummaryHtml = commitSummaryHtml;
  A.renderCommitExcluded = renderCommitExcluded;
  A.renderCommitWarnings = renderCommitWarnings;
  A.commitSubjectLimit = commitSubjectLimit;
})(window);
