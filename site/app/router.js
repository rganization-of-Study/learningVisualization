(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  // renderRoute — прежний render(); обёртка дополнительно обновляет
  // видимость кнопки коммита после каждой перерисовки страницы.
  function renderRoute() {
    A.hideLongHint();
    A.destroyCommentsWidget();
    A.resetCodeFullscreen();
    A.resetPromptPanel();
    A.resetCommentCounters();
    A.resetNotificationsForRoute();
    A.activeDragContext = null;
    var parts = A.parseHash();
    var state = { subject: null, conspect: null, scene: null, history: false };

    if (parts.length && parts[0] === "history") {
      state.history = true;
      A.setTitle("История действий");
      A.renderSidebar(state);
      A.contentEl.innerHTML = A.renderHistory();
      A.attachHistoryActions();
      return;
    }

    if (!parts.length || parts[0] !== "subject") {
      A.setTitle("");
      A.renderSidebar(state);
      A.contentEl.innerHTML = A.renderHome();
      A.attachAddSubject();
      A.attachRestoreRemovedSubjects();
      A.registerCommentsStatCounter();
      A.registerSubjectCardCounters();
      A.ensureCommentsIndex();
      return;
    }

    var subject = A.findSubject(parts[1]);
    if (!subject) {
      var hiddenSubject = A.findRemovedSubject(parts[1]);
      if (hiddenSubject) {
        A.setTitle("Предмет скрыт локально");
        A.renderSidebar(state);
        A.contentEl.innerHTML = A.renderRemovedSubjectPage(hiddenSubject);
        A.attachRestoreRemovedSubjects();
        return;
      }
      A.setTitle("Страница не найдена");
      A.renderSidebar(state);
      A.contentEl.innerHTML = A.renderNotFound("Такого предмета нет в базе.");
      return;
    }
    state.subject = subject;

    if (!parts[2]) {
      A.setTitle(A.effectiveSubjectTitle(subject));
      A.renderSidebar(state);
      A.contentEl.innerHTML = A.renderSubject(subject);
      A.attachSubjectMetaEditing(subject);
      A.attachDeleteSubject(subject);
      A.attachAddConspect(subject);
      A.registerConspectCardCounters(subject);
      A.ensureCommentsIndex();
      return;
    }

    var conspect = A.findConspect(subject, parts[2]);
    if (!conspect) {
      A.setTitle("Страница не найдена");
      A.renderSidebar(state);
      A.contentEl.innerHTML = A.renderNotFound("Такого конспекта нет в предмете.");
      return;
    }
    state.conspect = conspect;
    A.activeDragContext = { subject: subject, conspect: conspect };

    if (!parts[3]) {
      A.setTitle(A.effectiveConspectTitle(conspect));
      A.renderSidebar(state);
      A.contentEl.innerHTML = A.renderConspect(subject, conspect);
      A.attachStatusControl(subject, conspect);
      A.attachConspectMetaEditing(subject, conspect);
      A.attachConspectTagEditing(subject, conspect);
      A.attachAddScene(subject, conspect);
      A.attachSceneOrderReset(subject, conspect);
      A.attachRestoreRemovedScenes(subject, conspect);
      if (conspect.local) {
        A.attachDeleteConspect(subject, conspect);
      }
      A.registerSceneRowCounters(subject, conspect);
      A.ensureCommentsIndex();
      return;
    }

    var scene = A.findScene(conspect, parts[3]);
    if (!scene) {
      var removed = A.findRemovedScene(conspect, parts[3]);
      if (removed) {
        A.setTitle("Фрагмент скрыт локально");
        A.renderSidebar(state);
        A.contentEl.innerHTML = A.renderRemovedScenePage(subject, conspect, removed);
        return;
      }
      A.setTitle("Страница не найдена");
      A.renderSidebar(state);
      A.contentEl.innerHTML = A.renderNotFound("Такого фрагмента нет в конспекте.");
      return;
    }
    state.scene = scene;
    A.setTitle(A.sceneTitle(scene) + " — " + A.effectiveConspectTitle(conspect));
    A.renderSidebar(state);
    A.contentEl.innerHTML = A.renderScene(subject, conspect, scene);
    A.attachPromptTools(subject, conspect, scene);
    A.attachNarrationTools(subject, conspect, scene);
    A.attachSceneCode(subject, conspect, scene);
    A.attachSceneMetaEditing(subject, conspect, scene);
    A.attachSceneIdEditing(subject, conspect, scene);
    A.attachCopyPath(conspect, scene);
    if (A.isLocalScene(scene)) {
      A.attachLocalDraftActions(subject, conspect, scene);
    } else {
      A.attachDeleteScene(subject, conspect, scene);
    }
    A.mountCommentsWidget(subject, conspect, scene);
    A.registerSceneBadgeCounter(subject, conspect, scene);
  }

  function render() {
    renderRoute();
    A.syncCommitButton();
  }

  // --- exports ---
  A.renderRoute = renderRoute;
  A.render = render;
})(window);
