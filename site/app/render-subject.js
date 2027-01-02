(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function renderSubject(subject) {
    var html = '<div class="page-head">';
    html += A.renderBreadcrumbs([
      { label: "Все предметы", href: "#/" },
      { label: A.effectiveSubjectTitle(subject) },
    ]);
    if (!subject.local) {
      html += '<a class="page-head-link" href="' + A.esc(A.repoTreeUrl(subject.dir)) + '" target="_blank" rel="noopener">Исходники предмета на GitHub</a>';
    }
    html += "</div>";
    html += '<h1 class="inline-editable" id="subject-title" tabindex="0" role="button" ' +
      'data-longhint="Двойной клик или Enter — изменить название; клик вне текста сохраняет правку. Изменение останется только в этом браузере." ' +
      'aria-label="Название предмета. Двойной клик или Enter — изменить.">' +
      '<span class="inline-editable-text">' + A.esc(A.effectiveSubjectTitle(subject)) + "</span>" +
      '<span class="inline-edit-mark">' + A.EDIT_MARK_SVG + "</span>" +
      "</h1>";
    html += '<p class="muted inline-editable" id="subject-description" tabindex="0" role="button" ' +
      'data-longhint="Двойной клик или Enter — изменить описание; клик вне текста сохраняет правку. Изменение останется только в этом браузере." ' +
      'aria-label="Описание предмета. Двойной клик или Enter — изменить.">' +
      '<span class="inline-editable-text">' + A.esc(A.effectiveSubjectDescription(subject)) + "</span>" +
      '<span class="inline-edit-mark">' + A.EDIT_MARK_SVG + "</span>" +
      "</p>";
    html += renderSubjectMetaHint(subject);

    if (!subject.conspectuses.length) {
      html += '<p class="notice">У предмета пока нет конспектов.</p>';
    } else {
      html += '<div class="card-grid subject-grid">';
      subject.conspectuses.forEach(function (conspect) {
        // У черновика конспекта метка одна — «черновик в браузере»;
        // «изменён» остаётся конспектам из репозитория с локальными правками.
        var draft = !!conspect.local;
        var edited = !draft && A.hasConspectLocalEdits(conspect);
        html += '<article class="card' +
          (draft ? " card-pinned card-pinned-draft" : edited ? " card-pinned" : "") +
          '" data-comments-conspect="' + A.esc(conspect.id) + '">';
        if (draft) {
          html += '<span class="badge badge-local badge-pinned">черновик в браузере</span>';
        } else if (edited) {
          html += '<span class="badge badge-local badge-pinned">изменён</span>';
        }
        html += '<h3><a href="' + A.esc(A.conspectHref(subject, conspect)) + '">' + A.esc(A.effectiveConspectTitle(conspect)) + "</a></h3>";
        html += "<p>" + A.esc(A.effectiveConspectDescription(conspect)) + "</p>";
        html += '<p class="card-meta"><span class="card-meta-text">' +
          conspect.scenes.length + " " +
          A.plural(conspect.scenes.length, "фрагмент", "фрагмента", "фрагментов") +
          " · " + A.esc(A.STATUS_LABELS[A.effectiveStatus(conspect)] || A.effectiveStatus(conspect)) +
          "</span>" + A.renderMetaComments(A.cachedConspectComments(subject, conspect)) + "</p></article>";
      });
      html += "</div>";
    }

    html += '<p class="add-scene-row add-conspect-row">' +
      '<button type="button" class="add-scene" id="add-conspect" ' +
      'data-longhint="Конспект появится только в этом браузере и в репозиторий не попадёт: черновик хранится в localStorage и переживает перезагрузку. Название и описание правятся прямо на его странице, удалить конспект можно там же.">' +
      '<span class="add-scene-icon" aria-hidden="true">+</span>Добавить конспект</button></p>';

    html += '<p class="subject-danger-row">' +
      '<button type="button" class="danger-action" id="delete-subject">Удалить предмет</button></p>';

    return html;
  }

  function renderBadges(conspect) {
    var html = '<div class="badges" id="conspect-badges">';
    var status = A.effectiveStatus(conspect);
    html += '<span class="badge status-' + A.esc(status) + '">' + A.esc(A.STATUS_LABELS[status] || status) + "</span>";
    if (conspect.local) {
      html += '<span class="badge badge-local">черновик в браузере</span>';
    } else if (A.hasConspectLocalEdits(conspect)) {
      html += '<span class="badge badge-local">изменён</span>';
    }
    A.effectiveConspectTags(conspect).forEach(function (tag, index) {
      html += '<span class="badge badge-tag" data-tag="' + A.esc(tag) + '" data-tag-index="' + index + '">' +
        '<span class="tag-text" tabindex="0" role="button" ' +
        'data-longhint="Двойной клик или Enter — переименовать тег. Изменение останется только в этом браузере." ' +
        'aria-label="Тег «' + A.esc(tag) + '». Двойной клик или Enter — переименовать.">' +
        A.esc(tag) + "</span>" +
        '<button type="button" class="tag-remove" title="Удалить тег" ' +
        'aria-label="Удалить тег «' + A.esc(tag) + '»">×</button>' +
        "</span>";
    });
    html += '<button type="button" class="badge badge-tag-add" id="conspect-tag-add" ' +
      'data-longhint="Добавить тег. Новый тег сохранится только в этом браузере." ' +
      'aria-label="Добавить тег">+</button>';
    return html + "</div>";
  }

  function renderConspectTagsHint(conspect) {
    if (!A.hasConspectTagEdit(conspect)) {
      return "";
    }
    return '<p class="hint tags-hint">' +
      "Теги изменены только в этом браузере — в репозитории остались исходные. " +
      '<button type="button" class="button-link" id="conspect-tags-reset">Вернуть теги</button>' +
      "</p>";
  }

  function renderConspectMetaHint(conspect) {
    if (!A.hasConspectMetaEdit(conspect)) {
      return "";
    }
    return '<p class="hint scene-edit-hint">' +
      "Заголовок или описание изменены только в этом браузере — в репозитории остались исходные значения. " +
      '<button type="button" class="button-link" id="conspect-meta-reset">Вернуть оригинал</button>' +
      "</p>";
  }

  function renderSubjectMetaHint(subject) {
    if (!A.hasSubjectMetaEdit(subject)) {
      return "";
    }
    return '<p class="hint scene-edit-hint">' +
      "Название или описание изменены только в этом браузере — в репозитории остались исходные значения. " +
      '<button type="button" class="button-link" id="subject-meta-reset">Вернуть оригинал</button>' +
      "</p>";
  }

  function renderSceneOrderHint(conspect) {
    if (!A.sceneOrderChanged(conspect)) {
      return "";
    }
    return '<p class="hint scene-order-hint">' +
      "Порядок изменён только в этом браузере: id и пути пересчитаны, файлы в репозитории не переименованы. " +
      '<button type="button" class="button-link" id="scene-order-reset">Вернуть порядок</button>' +
      "</p>";
  }

  function renderRemovedScenes(conspect) {
    var scenes = A.removedScenesForConspect(conspect);
    if (!scenes.length) {
      return "";
    }
    var html = '<section class="removed-scenes" id="removed-scenes">';
    html += "<h2>Скрытые фрагменты (" + scenes.length + ")</h2>";
    html += '<p class="hint">Скрыты только в этом браузере; файлы в репозитории не изменены.</p>';
    html += '<ul class="removed-scenes-list">';
    scenes.forEach(function (scene) {
      var title = A.sceneTitle(scene);
      // Скрытыми бывают только фрагменты репозитория, но правило то же:
      // у черновика метка одна, «изменён» — только для правок репозитория.
      var edited = !A.isLocalScene(scene) && A.hasSceneLocalEdits(scene);
      html += '<li class="removed-scene">' +
        '<span class="removed-scene-text">' +
        '<span class="removed-scene-title">' + A.esc(title) + "</span>" +
        '<span class="removed-scene-path">' + A.esc(A.scenePath(conspect, scene)) + "</span>" +
        "</span>" +
        '<span class="removed-scene-side">' +
        (edited ? '<span class="badge badge-local badge-pinned">изменён</span>' : "") +
        '<button type="button" class="button-link restore-scene" ' +
        'data-restore-scene="' + A.esc(scene.file) + '" ' +
        'aria-label="Вернуть фрагмент «' + A.esc(title) + '»">Вернуть</button>' +
        "</span>" +
        "</li>";
    });
    html += "</ul></section>";
    return html;
  }

  // --- exports ---
  A.renderSubject = renderSubject;
  A.renderBadges = renderBadges;
  A.renderConspectTagsHint = renderConspectTagsHint;
  A.renderConspectMetaHint = renderConspectMetaHint;
  A.renderSubjectMetaHint = renderSubjectMetaHint;
  A.renderSceneOrderHint = renderSceneOrderHint;
  A.renderRemovedScenes = renderRemovedScenes;
})(window);
