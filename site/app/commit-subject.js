(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  /* ---------- Раздел темы коммита ---------- */

  // Нормализация живёт в patch.js — там же, где собирается тема. Запасной
  // вариант нужен только если patch.js не загрузился.
  function commitNormalizeScope(value) {
    if (window.LEARNING_PATCH && window.LEARNING_PATCH.normalizeScope) {
      return window.LEARNING_PATCH.normalizeScope(value);
    }
    var clean = String(value == null ? "" : value)
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .replace(/[()]/g, "")
      .replace(/:/g, "")
      .replace(/\s+/g, "-")
      .trim()
      .replace(/^-+|-+$/g, "");
    return Array.from(clean)
      .slice(0, A.COMMIT_SCOPE_LIMIT)
      .join("")
      .replace(/^-+|-+$/g, "");
  }

  // Раздел по выбранным файлам: верхняя папка. site/data.js собирается
  // всегда и не должен определять раздел; корневой *.md — это `docs`.
  // Одна верхняя папка → её раздел, несколько → раздела нет.
  function commitScopeFromPaths(paths) {
    var list = Array.isArray(paths) ? paths : [];
    var tops = {};
    list.forEach(function (path) {
      var value = String(path == null ? "" : path);
      if (!value || value === "site/data.js") {
        return;
      }
      if (value.indexOf("/") === -1) {
        if (/\.md$/i.test(value)) {
          tops.docs = true;
        }
        return;
      }
      tops[value.split("/")[0]] = true;
    });
    var keys = Object.keys(tops);
    if (keys.length !== 1) {
      return "";
    }
    return commitNormalizeScope(A.COMMIT_SCOPE_TOPS[keys[0]] || keys[0]);
  }

  // Подпись под строкой: почему раздел такой.
  function commitScopeNote(value) {
    var note = A.commitEl("commit-subject-scope-note");
    if (!note) {
      return;
    }
    if (A.commitScopeTouched) {
      note.textContent = "Раздел изменён вручную";
    } else if (value) {
      note.textContent = "Раздел подставляется по выбранным файлам";
    } else {
      note.textContent = "Раздел не определён — можно ввести";
    }
  }

  // Автоширина поля раздела по его значению: ghost повторяет текст
  // невидимой копией, поэтому ширина считается по фактическому шрифту.
  function commitSyncScopeWidth() {
    var input = A.commitEl("commit-scope");
    var ghost = A.commitEl("commit-scope-ghost");
    if (!input) {
      return;
    }
    var value = input.value;
    if (ghost) {
      ghost.textContent = value;
    }
    if (!value) {
      input.style.width = "";
      return;
    }
    var width = ghost ? ghost.getBoundingClientRect().width : 0;
    input.style.width = Math.ceil(width + 1) + "px";
  }

  function commitScopeChanged() {
    var input = A.commitEl("commit-scope");
    var wrap = A.commitEl("commit-scope-wrap");
    if (!input) {
      return;
    }
    var value = commitNormalizeScope(input.value);
    if (wrap) {
      wrap.classList.toggle("is-empty", !value);
    }
    commitSyncScopeWidth();
    commitScopeNote(value);
  }

  // Нормализовать поле после ввода: blur, change и конец композиции.
  function commitScopeNormalizeValue() {
    var input = A.commitEl("commit-scope");
    if (!input) {
      return;
    }
    var clean = commitNormalizeScope(input.value);
    if (input.value !== clean) {
      input.value = clean;
    }
    commitScopeChanged();
    updateCommitState();
  }

  // Любая IME-композиция — ручная правка раздела, даже если `input`
  // приходит с `isComposing` и текст ещё не итоговый. Blur/change без
  // ввода touched не ставят: иначе автораздел перестанет обновляться
  // после простого Tab через поле.
  function commitScopeCompositionStart() {
    A.commitScopeTouched = true;
  }

  function commitScopeCompositionEnd() {
    A.commitScopeTouched = true;
    commitScopeNormalizeValue();
  }

  // Автоподстановка раздела: только пока пользователь его не правил.
  function commitUpdateScopeAuto(paths) {
    if (A.commitScopeTouched) {
      return;
    }
    var input = A.commitEl("commit-scope");
    if (!input) {
      return;
    }
    input.value = commitScopeFromPaths(paths);
    commitScopeChanged();
  }

  // <option> строятся из списка в patch.js: в app.js типов нет.
  function fillCommitTypes() {
    var select = A.commitEl("commit-type");
    if (!select || !window.LEARNING_PATCH || !window.LEARNING_PATCH.commitTypes) {
      return;
    }
    var html = "";
    window.LEARNING_PATCH.commitTypes.forEach(function (item) {
      html +=
        '<option value="' + A.esc(item.id) + '">' +
        A.esc(item.id + " — " + item.label) +
        "</option>";
    });
    select.innerHTML = html;
    select.value = A.COMMIT_TYPE_DEFAULT;
    commitRenderType();
  }

  function commitTypeValue() {
    var select = A.commitEl("commit-type");
    return select && select.value ? select.value : A.COMMIT_TYPE_DEFAULT;
  }

  function commitTypeInfo(type) {
    var list =
      window.LEARNING_PATCH && window.LEARNING_PATCH.commitTypes
        ? window.LEARNING_PATCH.commitTypes
        : [];
    for (var index = 0; index < list.length; index += 1) {
      if (list[index].id === type) {
        return list[index];
      }
    }
    return null;
  }

  // В строке виден только код, полная подпись — в списке и note. Короткое
  // имя select не дублирует значение option и подпись под строкой.
  function commitRenderType() {
    var value = A.commitEl("commit-type-value");
    var note = A.commitEl("commit-subject-type-note");
    var select = A.commitEl("commit-type");
    var type = commitTypeValue();
    var info = commitTypeInfo(type);
    var label = info ? info.id + " — " + info.label : type;
    if (value) {
      value.textContent = type;
    }
    if (note) {
      note.textContent = label;
    }
    if (select) {
      select.removeAttribute("title");
      select.setAttribute("aria-label", "Тип коммита");
    }
  }

  // Итоговая тема и её длина: предпросмотр и проверка лимита считаются
  // одной функцией, чтобы правило не разошлось.
  function commitSubjectState() {
    var titleInput = A.commitEl("commit-title");
    var scopeInput = A.commitEl("commit-scope");
    var rawTitle = titleInput ? titleInput.value : "";
    var type = commitTypeValue();
    var scope = commitNormalizeScope(scopeInput ? scopeInput.value : "");
    var state = {
      type: type,
      scope: scope,
      title: "",
      prefix: "",
      subject: "",
      length: 0,
      tooLong: false,
      empty: true,
      limit: A.commitSubjectLimit(),
    };
    var patch = window.LEARNING_PATCH;
    if (patch && patch.formatSubject) {
      try {
        // Без типа formatSubject возвращает нормализованное сообщение —
        // оно и есть «название» для проверки на пустоту.
        state.title = patch.formatSubject("", rawTitle);
        state.prefix = patch.subjectPrefix ? patch.subjectPrefix(type, scope) : "";
        state.subject = patch.formatSubject(type, rawTitle, scope);
      } catch (error) {
        state.title = "";
        state.prefix = "";
        state.subject = "";
      }
    }
    // Длина считается по итоговой теме, а не по prefix + сообщение: иначе
    // граница 72 разъедется с тем, что реально уйдёт в патч.
    state.length = state.subject.length;
    state.tooLong = state.length > state.limit;
    state.empty = !state.title;
    return state;
  }

  function commitSubjectLimitText(state) {
    return (
      "Тема — " +
      state.subject.length +
      " " +
      A.plural(state.subject.length, "символ", "символа", "символов") +
      ", лимит " +
      state.limit +
      ". Сократите тему."
    );
  }

  function renderCommitSubject() {
    var state = commitSubjectState();
    var count = A.commitEl("commit-subject-count");
    var hint = A.commitEl("commit-subject-hint");
    var titleInput = A.commitEl("commit-title");
    var line = A.commitEl("commit-subject");
    if (count) {
      count.textContent =
        state.length +
        " " +
        A.plural(state.length, "символ", "символа", "символов") +
        " из " +
        state.limit;
    }
    if (hint) {
      hint.hidden = !state.tooLong;
      hint.textContent = state.tooLong ? commitSubjectLimitText(state) : "";
    }
    if (titleInput) {
      if (state.tooLong) {
        titleInput.setAttribute("aria-invalid", "true");
      } else {
        titleInput.removeAttribute("aria-invalid");
      }
    }
    if (line) {
      line.classList.toggle("is-over-limit", state.tooLong);
    }
    return state;
  }

  function updateCommitState() {
    var submit = A.commitEl("commit-submit");
    var copy = A.commitEl("commit-copy");
    var command = A.commitEl("commit-command");
    var state = renderCommitSubject();
    var ready =
      !A.commitCalculating &&
      A.commitSelectionCount() > 0 &&
      !!(A.commitReport && A.commitReport.files.length);
    if (submit) {
      submit.disabled = !ready || state.empty || state.tooLong;
    }
    if (copy) {
      copy.disabled = !ready || !A.commitFileName;
    }
    if (command) {
      command.textContent = A.commitFileName
        ? "git am " + A.commitFileName
        : "git am …";
    }
  }

  // --- exports ---
  A.commitNormalizeScope = commitNormalizeScope;
  A.commitScopeFromPaths = commitScopeFromPaths;
  A.commitScopeNote = commitScopeNote;
  A.commitSyncScopeWidth = commitSyncScopeWidth;
  A.commitScopeChanged = commitScopeChanged;
  A.commitScopeNormalizeValue = commitScopeNormalizeValue;
  A.commitScopeCompositionStart = commitScopeCompositionStart;
  A.commitScopeCompositionEnd = commitScopeCompositionEnd;
  A.commitUpdateScopeAuto = commitUpdateScopeAuto;
  A.fillCommitTypes = fillCommitTypes;
  A.commitTypeValue = commitTypeValue;
  A.commitTypeInfo = commitTypeInfo;
  A.commitRenderType = commitRenderType;
  A.commitSubjectState = commitSubjectState;
  A.commitSubjectLimitText = commitSubjectLimitText;
  A.renderCommitSubject = renderCommitSubject;
  A.updateCommitState = updateCommitState;
})(window);
