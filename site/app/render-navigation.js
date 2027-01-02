(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function totalCounts() {
    var conspects = 0;
    var scenes = 0;
    A.data.subjects.forEach(function (subject) {
      conspects += subject.conspectuses.length;
      subject.conspectuses.forEach(function (conspect) {
        scenes += conspect.scenes.length;
      });
    });
    return { subjects: A.data.subjects.length, conspects: conspects, scenes: scenes };
  }

  function renderSidebar(state) {
    var historyCount = A.readActionHistory().length;
    var html = '<nav aria-label="Навигация"><a class="nav-history' +
      (state.history ? " active" : "") +
      '" href="#/history" ' +
      'data-longhint="Локальные правки в этом браузере. Последнее действие отменяется кнопкой на странице или сочетанием Ctrl+Z.">' +
      "История действий" +
      (historyCount
        ? ' <span class="nav-count" aria-hidden="true">' + historyCount + "</span>"
        : "") +
      "</a>";
    html += '<a class="nav-home" href="#/">Все предметы</a>';

    if (!A.data.subjects.length) {
      html += '<p class="muted">Пока пусто</p>';
    } else {
      html += '<ul class="nav-subjects">';
      A.data.subjects.forEach(function (subject) {
        var subjectActive = state.subject && state.subject.id === subject.id;
        html += '<li class="nav-subject"><a href="' + A.esc(A.subjectHref(subject)) + '"' +
          ' data-longhint="' + A.esc(A.effectiveSubjectTitle(subject)) + '"';
        html += subjectActive ? ' class="active"' : "";
        html += ">" + A.esc(A.effectiveSubjectTitle(subject)) + "</a>";

        if (subjectActive) {
          html += '<ul class="nav-conspects">';
          subject.conspectuses.forEach(function (conspect) {
            var conspectActive = state.conspect && state.conspect.id === conspect.id;
            html += '<li class="nav-conspect"><a href="' + A.esc(A.conspectHref(subject, conspect)) + '"' +
              ' data-longhint="' + A.esc(A.effectiveConspectTitle(conspect)) + '"';
            html += conspectActive ? ' class="active"' : "";
            html += ">" + A.esc(A.effectiveConspectTitle(conspect)) +
              (conspect.local ? '<span class="nav-draft">черновик</span>' : "") +
              "</a>";

            if (conspectActive) {
              html += '<ul class="nav-scenes" data-scene-list="' + A.esc(conspect.dir) + '">';
              conspect.scenes.forEach(function (scene) {
                var sceneActive = state.scene && state.scene.id === scene.id;
                html += '<li class="nav-scene" draggable="true"' +
                  ' data-scene-file="' + A.esc(scene.file) + '"' +
                  ' data-subject-id="' + A.esc(subject.id) + '"' +
                  ' data-conspect-id="' + A.esc(conspect.id) + '">' +
                  '<a draggable="false" href="' + A.esc(A.sceneHref(subject, conspect, scene)) + '"' +
                  ' data-longhint="' + A.esc(A.sceneTitle(scene)) + '"';
                html += sceneActive ? ' class="active"' : "";
                html += ">" + A.esc(A.sceneTitle(scene)) +
                  (A.isLocalScene(scene) ? '<span class="nav-draft">черновик</span>' : "") +
                  "</a></li>";
              });
              html += "</ul>";
            }

            html += "</li>";
          });
          html += "</ul>";
        }

        html += "</li>";
      });
      html += "</ul>";
    }

    html += "</nav>";
    A.sidebarEl.innerHTML = html;
  }

  function renderBreadcrumbs(items) {
    return (
      '<p class="breadcrumbs">' +
      items
        .map(function (item) {
          if (item.href) {
            return '<a href="' + A.esc(item.href) + '">' + A.esc(item.label) + "</a>";
          }
          return A.esc(item.label);
        })
        .join(" / ") +
      "</p>"
    );
  }

  // Кнопка «Добавить предмет»: сразу создаёт черновик с названием
  // «Новый предмет», без формы ввода. Название и описание правятся на месте.
  function renderAddSubject() {
    return (
      '<p class="add-scene-row add-subject-row">' +
      '<button type="button" class="add-scene" id="add-subject" ' +
      'data-longhint="Предмет появится только в этом браузере и в репозиторий не попадёт: черновик хранится в localStorage и переживает перезагрузку. Название и описание правятся прямо на странице, удалить предмет можно там же.">' +
      '<span class="add-scene-icon" aria-hidden="true">+</span>Добавить предмет</button></p>'
    );
  }

  // Скрытые локально предметы на главной: та же секция и разметка строк, что
  // у «Скрытых фрагментов», поэтому стили и переносы длинных слов общие.
  function renderRemovedSubjects() {
    var entries = A.removedSubjectEntries();
    if (!entries.length) {
      return "";
    }
    var html = '<section class="removed-scenes removed-subjects" id="removed-subjects">';
    html += "<h2>Скрытые предметы (" + entries.length + ")</h2>";
    html +=
      '<p class="hint">Скрыты только в этом браузере; файлы в репозитории не изменены. ' +
      "Конспекты, фрагменты и локальные правки вернутся вместе с предметом.</p>";
    html += '<ul class="removed-scenes-list">';
    entries.forEach(function (entry) {
      var subject = entry.subject;
      html +=
        '<li class="removed-scene">' +
        '<span class="removed-scene-text">' +
        '<span class="removed-scene-title">' + A.esc(subject.title) + "</span>" +
        '<span class="removed-scene-path">' + A.esc(subject.dir) + "</span>" +
        "</span>" +
        '<span class="removed-scene-side">' +
        '<button type="button" class="button-link restore-subject" ' +
        'data-restore-subject="' + A.esc(entry.dir) + '" ' +
        'aria-label="Вернуть предмет «' + A.esc(subject.title) + '»">Вернуть</button>' +
        "</span>" +
        "</li>";
    });
    html += "</ul></section>";
    return html;
  }

  // --- exports ---
  A.totalCounts = totalCounts;
  A.renderSidebar = renderSidebar;
  A.renderBreadcrumbs = renderBreadcrumbs;
  A.renderAddSubject = renderAddSubject;
  A.renderRemovedSubjects = renderRemovedSubjects;
})(window);
