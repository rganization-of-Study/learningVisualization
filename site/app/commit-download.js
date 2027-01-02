(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function downloadCommitFile(text, name) {
    var blob = new Blob([text], { type: "text/x-patch;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 10000);
    if (A.commitDebug) {
      window.__lastPatch = text;
      window.__lastPatchName = name;
    }
  }

  function commitNow() {
    if (
      A.commitCalculating ||
      !A.commitReport ||
      !A.commitReport.files.length ||
      !A.commitSelectionCount()
    ) {
      return;
    }
    var state = A.renderCommitSubject();
    var titleInput = A.commitEl("commit-title");
    if (state.empty) {
      if (titleInput) {
        titleInput.focus();
      }
      return;
    }
    if (state.tooLong) {
      if (titleInput) {
        titleInput.focus();
      }
      A.showToast(A.commitSubjectLimitText(state));
      return;
    }
    var description = A.commitEl("commit-description");
    var text;
    try {
      text = window.LEARNING_PATCH.formatPatch(A.commitReport, {
        type: state.type,
        title: state.title,
        scope: state.scope,
        description: description ? description.value : "",
        author: A.PATCH_IDENTITY ? A.PATCH_IDENTITY.name : "",
        email: A.PATCH_IDENTITY ? A.PATCH_IDENTITY.email : "",
      });
    } catch (error) {
      A.showToast("Не удалось собрать патч");
      return;
    }
    var name =
      A.commitFileName ||
      window.LEARNING_PATCH.fileName(
        new Date(),
        A.PATCH_IDENTITY ? A.PATCH_IDENTITY.fileNamePrefix : ""
      );
    A.commitFileName = name;
    downloadCommitFile(text, name);
    var result = A.commitEl("commit-result");
    if (result) {
      result.hidden = false;
      result.innerHTML =
        "<p><b>Файл:</b> <code>" + A.esc(name) + "</code></p>" +
        "<p>Примените его в корне репозитория: <code>git am " +
        A.esc(name) + "</code>. Локальные правки в браузере не очищены.</p>";
    }
    A.updateCommitState();
    A.showToast("Патч скачан: " + name);
  }

  function copyCommitCommand() {
    if (
      A.commitCalculating ||
      !A.commitFileName ||
      !A.commitSelectionCount() ||
      !A.commitReport ||
      !A.commitReport.files.length
    ) {
      return;
    }
    var command = "git am " + A.commitFileName;
    A.copyTextToClipboard(
      command,
      function () {
        A.showToast("Скопировано: " + command);
      },
      function () {
        A.showToast("Не удалось скопировать команду");
      }
    );
  }

  // --- exports ---
  A.downloadCommitFile = downloadCommitFile;
  A.commitNow = commitNow;
  A.copyCommitCommand = copyCommitCommand;
})(window);
