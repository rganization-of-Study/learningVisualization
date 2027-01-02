(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function commitFileHtml(file, checked, reportFile) {
    var renamed = file.status === "renamed";
    var locked = file.path === "site/data.js" || renamed;
    var head =
      A.commitCheckboxHtml(
        file.path,
        checked,
        locked,
        renamed
          ? "Файл переименовывается вместе с порядком и всегда входит в патч"
          : ""
      ) +
      '<span class="commit-file-status' + A.commitStatusClass(file.status) + '">' +
      A.esc(window.LEARNING_PATCH.statusLabel(file.status)) +
      "</span>" +
      '<span class="commit-file-path">' +
      (renamed && file.from
        ? A.esc(file.from) + " → " + A.esc(file.path)
        : A.esc(file.path)) +
      "</span>" +
      '<span class="commit-file-count">' +
      A.esc(
        reportFile
          ? window.LEARNING_PATCH.countLabel(
              reportFile.additions,
              reportFile.deletions
            )
          : checked
          ? "…"
          : "—"
      ) +
      "</span>";
    if (!checked) {
      return (
        '<div class="commit-file is-excluded" data-path="' +
        A.esc(file.path) +
        '"><div class="commit-file-summary">' +
        head +
        "</div></div>"
      );
    }
    if (!reportFile) {
      return (
        '<div class="commit-file is-pending" data-path="' +
        A.esc(file.path) +
        '"><div class="commit-file-summary">' +
        head +
        "</div></div>"
      );
    }
    return (
      '<details class="commit-file" data-path="' +
      A.esc(file.path) +
      '"><summary>' +
      head +
      "</summary>" +
      A.commitDiffHtml(reportFile.patch, reportFile.path) +
      "</details>"
    );
  }

  // --- exports ---
  A.commitFileHtml = commitFileHtml;
})(window);
