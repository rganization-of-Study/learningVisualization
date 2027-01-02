(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function renderHome() {
    var counts = A.totalCounts();
    var html = '<section class="hero"><h1>Видео-конспекты, которые можно править по фрагментам</h1>';
    html += '<p>Открытая база учебных видео-конспектов на Manim. Один конспект разбит на небольшие сцены: каждую можно изменить отдельно — вручную или с помощью нейросети.</p>';
    html += "</section>";
    html +=
      '<div class="stats">' +
      '<div class="stat"><b>' + counts.subjects + "</b><span>" +
      A.plural(counts.subjects, "предмет", "предмета", "предметов") + "</span></div>" +
      '<div class="stat"><b>' + counts.conspects + "</b><span>" +
      A.plural(counts.conspects, "конспект", "конспекта", "конспектов") + "</span></div>" +
      '<div class="stat"><b>' + counts.scenes + "</b><span>" +
      A.plural(counts.scenes, "фрагмент", "фрагмента", "фрагментов") + "</span></div>" +
      A.renderCommentsStat() +
      "</div>";

    if (!A.data.subjects.length) {
      html += '<p class="notice">В базе пока нет ни одного конспекта. Добавьте первый по инструкции в <code>data/README.md</code>.</p>';
    } else {
      html += '<h2>Предметы</h2><div class="card-grid">';
      A.data.subjects.forEach(function (subject) {
        var scenes = 0;
        subject.conspectuses.forEach(function (conspect) {
          scenes += conspect.scenes.length;
        });
        // У локального черновика главная метка одна — «черновик в браузере».
        // «изменён» остаётся элементам из репозитория с локальными правками.
        // Обе метки закреплены одинаково: один угол, один уровень с заголовком,
        // одна строка; ширина резерва зависит только от длины текста метки.
        var draft = !!subject.local;
        var edited = !draft && A.hasSubjectLocalEdits(subject);
        html += '<article class="card' +
          (draft ? " card-pinned card-pinned-draft" : edited ? " card-pinned" : "") +
          '" data-comments-subject="' + A.esc(subject.id) + '">';
        if (draft) {
          html += '<span class="badge badge-local badge-pinned">черновик в браузере</span>';
        } else if (edited) {
          html += '<span class="badge badge-local badge-pinned">изменён</span>';
        }
        html += '<h3><a href="' + A.esc(A.subjectHref(subject)) + '">' + A.esc(A.effectiveSubjectTitle(subject)) + "</a></h3>";
        html += "<p>" + A.esc(A.effectiveSubjectDescription(subject)) + "</p>";
        html += '<p class="card-meta"><span class="card-meta-text">' +
          subject.conspectuses.length + " " +
          A.plural(subject.conspectuses.length, "конспект", "конспекта", "конспектов") +
          " · " + scenes + " " + A.plural(scenes, "фрагмент", "фрагмента", "фрагментов") +
          "</span>" + A.renderMetaComments(A.cachedSubjectComments(subject)) + "</p></article>";
      });
      html += "</div>";
    }

    html += A.renderAddSubject();
    html += A.renderRemovedSubjects();

    return html;
  }

  // --- exports ---
  A.renderHome = renderHome;
})(window);
