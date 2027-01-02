(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function effectiveStatus(conspect) {
    var override = A.readStore(A.STATUS_KEY)[conspect.dir];
    return override && A.STATUS_LABELS[override]
      ? override
      : conspect.status || "draft";
  }

  function renderStatusControl(conspect) {
    var current = effectiveStatus(conspect);
    var html = '<div class="status-control"><label for="status-select">Статус конспекта:</label> ';
    html += '<select id="status-select" class="status-select">';
    Object.keys(A.STATUS_LABELS).forEach(function (key) {
      html +=
        '<option value="' + A.esc(key) + '"' + (key === current ? " selected" : "") + ">" +
        A.esc(A.STATUS_LABELS[key]) +
        "</option>";
    });
    html += "</select>";
    if (current !== (conspect.status || "draft")) {
      html += ' <button type="button" class="button-link" id="status-reset">Сбросить</button>';
    }
    html += "</div>";
    html += '<p class="hint">Статус меняется только в этом браузере. Чтобы изменить его для всех, обновите <code>conspect.json</code> конспекта через pull request.</p>';
    return html;
  }

  function attachStatusControl(subject, conspect) {
    var select = document.getElementById("status-select");
    if (!select) {
      return;
    }
    var baseStatus = conspect.status || "draft";
    select.addEventListener("change", function () {
      var next = select.value;
      A.performAction(
        {
          type: "status",
          action:
            next === baseStatus
              ? "Сброшен статус конспекта"
              : "Статус конспекта изменён: «" +
                (A.STATUS_LABELS[next] || next) +
                "»",
          ref: A.conspectRef(subject, conspect),
        },
        function () {
          var overrides = A.readStore(A.STATUS_KEY);
          if (next === baseStatus) {
            delete overrides[conspect.dir];
          } else {
            overrides[conspect.dir] = next;
          }
          A.writeStore(A.STATUS_KEY, overrides);
        }
      );
      A.render();
    });
    var reset = document.getElementById("status-reset");
    if (reset) {
      reset.addEventListener("click", function () {
        A.performAction(
          {
            type: "status",
            action: "Сброшен статус конспекта",
            ref: A.conspectRef(subject, conspect),
          },
          function () {
            var overrides = A.readStore(A.STATUS_KEY);
            delete overrides[conspect.dir];
            A.writeStore(A.STATUS_KEY, overrides);
          }
        );
        A.render();
      });
    }
  }

  function getConspectMetaEdit(conspect) {
    var edit = A.readStore(A.CONSPECT_META_KEY)[conspect.dir];
    return edit && typeof edit === "object" && !Array.isArray(edit) ? edit : {};
  }

  function effectiveConspectTitle(conspect) {
    var edit = getConspectMetaEdit(conspect);
    return typeof edit.title === "string" && edit.title.trim()
      ? edit.title
      : conspect.title;
  }

  function effectiveConspectDescription(conspect) {
    var edit = getConspectMetaEdit(conspect);
    return typeof edit.description === "string" && edit.description.trim()
      ? edit.description
      : conspect.description;
  }

  function hasConspectMetaEdit(conspect) {
    var edit = getConspectMetaEdit(conspect);
    return Object.keys(edit).some(function (key) {
      return typeof edit[key] === "string" && edit[key].trim();
    });
  }

  function storeConspectMeta(conspect, patch) {
    var edits = A.readStore(A.CONSPECT_META_KEY);
    var current =
      edits[conspect.dir] && typeof edits[conspect.dir] === "object"
        ? edits[conspect.dir]
        : {};
    Object.keys(patch).forEach(function (key) {
      var value = patch[key];
      if (typeof value !== "string" || !value.trim()) {
        delete current[key];
      } else {
        current[key] = value.trim();
      }
    });
    if (current.title === (conspect.title || "").trim()) {
      delete current.title;
    }
    if (current.description === (conspect.description || "").trim()) {
      delete current.description;
    }
    if (Object.keys(current).length) {
      edits[conspect.dir] = current;
    } else {
      delete edits[conspect.dir];
    }
    A.writeStore(A.CONSPECT_META_KEY, edits);
  }

  function getSubjectMetaEdit(subject) {
    var edit = A.readStore(A.SUBJECT_META_KEY)[subject.dir];
    return edit && typeof edit === "object" && !Array.isArray(edit) ? edit : {};
  }

  function effectiveSubjectTitle(subject) {
    var edit = getSubjectMetaEdit(subject);
    return typeof edit.title === "string" && edit.title.trim()
      ? edit.title
      : subject.title;
  }

  function effectiveSubjectDescription(subject) {
    var edit = getSubjectMetaEdit(subject);
    return typeof edit.description === "string" && edit.description.trim()
      ? edit.description
      : subject.description;
  }

  function hasSubjectMetaEdit(subject) {
    var edit = getSubjectMetaEdit(subject);
    return Object.keys(edit).some(function (key) {
      return typeof edit[key] === "string" && edit[key].trim();
    });
  }

  function storeSubjectMeta(subject, patch) {
    var edits = A.readStore(A.SUBJECT_META_KEY);
    var current =
      edits[subject.dir] && typeof edits[subject.dir] === "object"
        ? edits[subject.dir]
        : {};
    Object.keys(patch).forEach(function (key) {
      var value = patch[key];
      if (typeof value !== "string" || !value.trim()) {
        delete current[key];
      } else {
        current[key] = value.trim();
      }
    });
    if (current.title === (subject.title || "").trim()) {
      delete current.title;
    }
    if (current.description === (subject.description || "").trim()) {
      delete current.description;
    }
    if (Object.keys(current).length) {
      edits[subject.dir] = current;
    } else {
      delete edits[subject.dir];
    }
    A.writeStore(A.SUBJECT_META_KEY, edits);
  }

  function normalizeTag(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeTagList(tags) {
    var result = [];
    if (!Array.isArray(tags)) {
      return result;
    }
    tags.forEach(function (tag) {
      var value = normalizeTag(tag);
      if (value) {
        result.push(value);
      }
    });
    return result;
  }

  function sameTagList(left, right) {
    if (left.length !== right.length) {
      return false;
    }
    for (var index = 0; index < left.length; index += 1) {
      if (left[index] !== right[index]) {
        return false;
      }
    }
    return true;
  }

  function storedConspectTags(conspect) {
    var stored = A.readStore(A.CONSPECT_TAGS_KEY)[conspect.dir];
    return Array.isArray(stored) ? normalizeTagList(stored) : null;
  }

  function effectiveConspectTags(conspect) {
    var local = storedConspectTags(conspect);
    return local ? local : normalizeTagList(conspect.tags);
  }

  function hasConspectTagEdit(conspect) {
    return storedConspectTags(conspect) !== null;
  }

  function writeTagStore(edits) {
    if (Object.keys(edits).length) {
      A.writeStore(A.CONSPECT_TAGS_KEY, edits);
      return;
    }
    // Пустой список конспектов не оставляет ключ в localStorage вовсе.
    A.removeStoreKey(A.CONSPECT_TAGS_KEY);
  }

  function storeConspectTags(conspect, tags) {
    var edits = A.readStore(A.CONSPECT_TAGS_KEY);
    var next = normalizeTagList(tags);
    if (sameTagList(next, normalizeTagList(conspect.tags))) {
      delete edits[conspect.dir];
    } else {
      edits[conspect.dir] = next;
    }
    writeTagStore(edits);
  }

  // --- exports ---
  A.effectiveStatus = effectiveStatus;
  A.renderStatusControl = renderStatusControl;
  A.attachStatusControl = attachStatusControl;
  A.getConspectMetaEdit = getConspectMetaEdit;
  A.effectiveConspectTitle = effectiveConspectTitle;
  A.effectiveConspectDescription = effectiveConspectDescription;
  A.hasConspectMetaEdit = hasConspectMetaEdit;
  A.storeConspectMeta = storeConspectMeta;
  A.getSubjectMetaEdit = getSubjectMetaEdit;
  A.effectiveSubjectTitle = effectiveSubjectTitle;
  A.effectiveSubjectDescription = effectiveSubjectDescription;
  A.hasSubjectMetaEdit = hasSubjectMetaEdit;
  A.storeSubjectMeta = storeSubjectMeta;
  A.normalizeTag = normalizeTag;
  A.normalizeTagList = normalizeTagList;
  A.sameTagList = sameTagList;
  A.storedConspectTags = storedConspectTags;
  A.effectiveConspectTags = effectiveConspectTags;
  A.hasConspectTagEdit = hasConspectTagEdit;
  A.writeTagStore = writeTagStore;
  A.storeConspectTags = storeConspectTags;
})(window);
