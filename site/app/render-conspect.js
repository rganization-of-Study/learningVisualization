(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function renderConspect(subject, conspect) {
    var html = '<div class="page-head">';
    html += A.renderBreadcrumbs([
      { label: "Все предметы", href: "#/" },
      { label: A.effectiveSubjectTitle(subject), href: A.subjectHref(subject) },
      { label: A.effectiveConspectTitle(conspect) },
    ]);
    // У черновика конспекта файла в репозитории ещё нет.
    if (!conspect.local) {
      html += '<a class="page-head-link" href="' + A.esc(A.repoTreeUrl(conspect.dir)) + '" target="_blank" rel="noopener">Исходники конспекта на GitHub</a>';
    }
    html += "</div>";
    html += '<h1 class="inline-editable" id="conspect-title" tabindex="0" role="button" ' +
      'data-longhint="Двойной клик или Enter — изменить заголовок; клик вне текста сохраняет правку. Изменение останется только в этом браузере." ' +
      'aria-label="Заголовок конспекта. Двойной клик или Enter — изменить.">' +
      '<span class="inline-editable-text">' + A.esc(A.effectiveConspectTitle(conspect)) + "</span>" +
      '<span class="inline-edit-mark">' + A.EDIT_MARK_SVG + "</span>" +
      "</h1>";
    html += '<p class="muted inline-editable" id="conspect-description" tabindex="0" role="button" ' +
      'data-longhint="Двойной клик или Enter — изменить описание; клик вне текста сохраняет правку. Изменение останется только в этом браузере." ' +
      'aria-label="Описание конспекта. Двойной клик или Enter — изменить.">' +
      '<span class="inline-editable-text">' + A.esc(A.effectiveConspectDescription(conspect)) + "</span>" +
      '<span class="inline-edit-mark">' + A.EDIT_MARK_SVG + "</span>" +
      "</p>";
    html += A.renderConspectMetaHint(conspect);
    html += A.renderBadges(conspect);
    html += A.renderConspectTagsHint(conspect);
    html += A.renderStatusControl(conspect);

    // Сброс порядка — справа от заголовка списка, а не рядом с меткой
    // «изменён»: так его видно и он не смешивается с плашками статуса и тегов.
    html += '<div class="section-head">' +
      "<h2>Фрагменты (" + conspect.scenes.length + ")</h2>" +
      (!conspect.local && A.sceneOrderChanged(conspect)
        ? '<button type="button" class="button-link" id="scene-order-reset-badge" ' +
          'aria-label="Сбросить порядок фрагментов" ' +
          'title="Вернуть исходный порядок фрагментов">Сбросить</button>'
        : "") +
      "</div>";
    html += '<ul class="scene-list" data-scene-list="' + A.esc(conspect.dir) + '">';
    conspect.scenes.forEach(function (scene, index) {
      // Локальный черновик фрагмента показывает только «черновик в браузере»;
      // «изменён» — для фрагментов из репозитория с локальными правками.
      var draft = A.isLocalScene(scene);
      var edited = !draft && A.hasSceneLocalEdits(scene);
      html += '<li class="scene-item' + (draft ? " is-draft" : "") +
        '" draggable="true"' +
        ' data-scene-file="' + A.esc(scene.file) + '"' +
        ' data-subject-id="' + A.esc(subject.id) + '"' +
        ' data-conspect-id="' + A.esc(conspect.id) + '"' +
        ' data-longhint="Перетащите, чтобы изменить порядок фрагментов: id и пути пересчитаются только в этом браузере, файлы в репозитории не переименовываются.">' +
        // У ссылки своя подсказка: ближайший data-longhint выигрывает
        // у карточки, и о перетаскивании при наведении на заголовок
        // речи не идёт.
        '<div class="scene-head">' +
        '<h3><a draggable="false" data-longhint="Открыть фрагмент «' +
        A.esc(A.sceneTitle(scene)) +
        '»" href="' + A.esc(A.sceneHref(subject, conspect, scene)) + '">';
      html += (index + 1) + ". " + A.esc(A.sceneTitle(scene)) + "</a></h3>";
      if (draft || edited) {
        html += '<span class="scene-badges">';
        if (draft) {
          html += '<span class="badge badge-local badge-pinned">черновик в браузере</span>';
        } else {
          html += '<span class="badge badge-local badge-pinned">изменён</span>';
        }
        html += "</span>";
      }
      html += "</div>";
      html += "<p>" + A.esc(A.sceneSummary(scene)) + "</p>";
      html += '<p class="scene-meta"><span class="scene-meta-path">' +
        A.esc(A.scenePath(conspect, scene)) + "</span>" +
        A.renderMetaComments(A.cachedSceneComments(subject, conspect, scene)) + "</p></li>";
    });
    html += "</ul>";
    html += A.renderRemovedScenes(conspect);
    if (conspect.scenes.length > 1 || A.hasSceneOrder(conspect)) {
      html += A.renderSceneOrderHint(conspect);
    }

    html += '<p class="add-scene-row"><button type="button" class="add-scene" id="add-scene" ' +
      'data-longhint="Фрагмент появится только в этом браузере и в репозиторий не попадёт: черновик хранится в localStorage и переживает перезагрузку, удалить его можно на странице фрагмента. Формат описан в CONTRIBUTING.md.">' +
      '<span class="add-scene-icon" aria-hidden="true">+</span>Добавить фрагмент</button></p>';

    if (conspect.local) {
      html += '<p class="conspect-danger-row">' +
        '<button type="button" class="danger-action" id="delete-conspect">Удалить конспект</button></p>';
    }

    return html;
  }

  // --- exports ---
  A.renderConspect = renderConspect;
})(window);
