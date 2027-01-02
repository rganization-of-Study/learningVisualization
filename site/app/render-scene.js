(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function renderScene(subject, conspect, scene) {
    var index = conspect.scenes.indexOf(scene);
    var html = A.renderBreadcrumbs([
      { label: "Все предметы", href: "#/" },
      { label: A.effectiveSubjectTitle(subject), href: A.subjectHref(subject) },
      { label: A.effectiveConspectTitle(conspect), href: A.conspectHref(subject, conspect) },
      { label: A.sceneTitle(scene) },
    ]);

    // Кнопка промпта стоит в одной строке с заголовком и прижата вправо.
    // Обёртка нужна только для раскладки: inline-редактор по-прежнему ищет
    // #scene-title и правит его содержимое, не задевая кнопку.
    html += '<div class="scene-title-row">';
    html += '<h1 class="inline-editable" id="scene-title" tabindex="0" role="button" ' +
      'data-longhint="Двойной клик или Enter — изменить заголовок; клик вне текста сохраняет правку. Изменение останется только в этом браузере." ' +
      'aria-label="Заголовок фрагмента. Двойной клик или Enter — изменить.">' +
      '<span class="inline-editable-text">' + A.esc(A.sceneTitle(scene)) + "</span>" +
      '<span class="inline-edit-mark">' + A.EDIT_MARK_SVG + "</span>" +
      "</h1>";
    html += A.renderPromptToggle();
    html += "</div>";
    html += '<p class="muted inline-editable" id="scene-summary" tabindex="0" role="button" ' +
      'data-longhint="Двойной клик или Enter — изменить описание; клик вне текста сохраняет правку. Изменение останется только в этом браузере." ' +
      'aria-label="Описание фрагмента. Двойной клик или Enter — изменить.">' +
      '<span class="inline-editable-text">' + A.esc(A.sceneSummary(scene)) + "</span>" +
      '<span class="inline-edit-mark">' + A.EDIT_MARK_SVG + "</span>" +
      "</p>";
    html += A.renderSceneMetaHint(scene);
    html += '<div class="badges" id="scene-badges">';
    html += '<span class="badge badge-position">фрагмент ' + (index + 1) + " из " + conspect.scenes.length + "</span>";
    html += A.renderSceneCommentsBadge(A.cachedSceneComments(subject, conspect, scene));
    if (A.isLocalScene(scene)) {
      html += '<span class="badge badge-local">черновик в браузере</span>';
    }
    html += '<span class="badge">' + A.esc(scene.class || "Scene") + "</span>";
    html += "</div>";
    html += A.renderNarration(scene);

    html += '<div class="section-head source-head">' +
      '<div class="source-title"><h2>Исходники фрагмента</h2>' +
      '<button type="button" class="copy-path" id="copy-path" title="Скопировать путь к файлу" aria-label="Скопировать путь к файлу">' +
      '<svg class="copy-path-icon copy-path-icon-link" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>' +
      '<svg class="copy-path-icon copy-path-icon-done" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 6 9 17l-5-5"/></svg>' +
      "</button></div></div>";
    html += A.renderSceneIdRow(conspect, scene);
    html += A.renderSceneCode(scene);
    html += '<p class="draft-actions">';
    if (A.isLocalScene(scene)) {
      html += '<span class="hint">Черновик хранится только в этом браузере (<code>localStorage</code>).</span>' +
        '<button type="button" class="danger-action" id="delete-draft">Удалить черновик</button>' +
        "</p>";
    } else {
      html += '<span class="hint">Скроется только в этом браузере; файл в репозитории не удаляется. ' +
        "Вернуть можно на странице конспекта.</span>" +
        '<button type="button" class="danger-action" id="delete-scene">Удалить фрагмент</button>' +
        "</p>";
    }

    html += A.renderCommentsMount(subject, conspect, scene);

    var prev = index > 0 ? conspect.scenes[index - 1] : null;
    var next = index < conspect.scenes.length - 1 ? conspect.scenes[index + 1] : null;
    if (prev || next) {
      html += '<nav class="scene-nav" aria-label="Соседние фрагменты">';
      html += prev
        ? '<a class="prev" href="' + A.esc(A.sceneHref(subject, conspect, prev)) + '">← ' + A.esc(A.sceneTitle(prev)) + "</a>"
        : "<span></span>";
      html += next
        ? '<a class="next" href="' + A.esc(A.sceneHref(subject, conspect, next)) + '">' + A.esc(A.sceneTitle(next)) + " →</a>"
        : "<span></span>";
      html += "</nav>";
    }

    // Панель промпта фиксирована и по умолчанию скрыта, поэтому в поток
    // страницы не попадает; в DOM она остаётся, чтобы attachPromptTools
    // нашёл #prompt-wish/#prompt-preview и обновил их до открытия.
    html += A.renderPromptTools(subject, conspect, scene);

    return html;
  }

  function renderNotFound(message) {
    return (
      '<h1>Страница не найдена</h1><p class="muted">' +
      A.esc(message) +
      '</p><p><a href="#/">Вернуться к списку предметов</a></p>'
    );
  }

  function renderRemovedSubjectPage(subject) {
    var html = A.renderBreadcrumbs([
      { label: "Все предметы", href: "#/" },
      { label: subject.title },
    ]);
    html += "<h1>Предмет скрыт локально</h1>";
    html += '<p class="muted">' + A.esc(subject.title) + "</p>";
    html +=
      '<p class="notice">Предмет скрыт только в этом браузере. Файлы в репозитории не изменены, ' +
      "а конспекты, фрагменты и локальные правки сохранены и вернутся вместе с предметом.</p>";
    html +=
      '<p><button type="button" class="button" data-restore-subject="' +
      A.esc(subject.dir) +
      '" aria-label="Вернуть предмет «' +
      A.esc(subject.title) +
      '»">Вернуть</button></p>';
    html += '<p><a href="#/">Вернуться к списку предметов</a></p>';
    return html;
  }

  function renderRemovedScenePage(subject, conspect, scene) {
    var html = A.renderBreadcrumbs([
      { label: "Все предметы", href: "#/" },
      { label: A.effectiveSubjectTitle(subject), href: A.subjectHref(subject) },
      { label: A.effectiveConspectTitle(conspect), href: A.conspectHref(subject, conspect) },
      { label: "Фрагмент скрыт локально" },
    ]);
    html += "<h1>Фрагмент скрыт локально</h1>";
    html += '<p class="muted">' + A.esc(A.sceneTitle(scene)) + "</p>";
    html += '<p class="notice">Фрагмент скрыт только в этом браузере. Файл в репозитории ' +
      "не удалён, а правки кода, озвучки и метаданных сохранены. Вернуть фрагмент можно " +
      "на странице конспекта.</p>";
    html += '<p><a href="' + A.esc(A.conspectHref(subject, conspect)) +
      '">Открыть конспект и вернуть фрагмент</a></p>';
    return html;
  }

  // --- exports ---
  A.renderScene = renderScene;
  A.renderNotFound = renderNotFound;
  A.renderRemovedSubjectPage = renderRemovedSubjectPage;
  A.renderRemovedScenePage = renderRemovedScenePage;
})(window);
