(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function readLocalSubjects() {
    var store = A.readStore(A.LOCAL_SUBJECTS_KEY);
    return store && typeof store === "object" && !Array.isArray(store) ? store : {};
  }

  // Пустой стор удаляет ключ, как writeLocalScenesStore.
  function writeLocalSubjectsStore(store) {
    var cleaned = {};
    Object.keys(store).forEach(function (id) {
      if (store[id] && typeof store[id] === "object" && !Array.isArray(store[id])) {
        cleaned[id] = store[id];
      }
    });
    if (Object.keys(cleaned).length) {
      A.writeStore(A.LOCAL_SUBJECTS_KEY, cleaned);
      return;
    }
    A.removeStoreKey(A.LOCAL_SUBJECTS_KEY);
  }

  // Пользовательский заголовок и описание: trim и схлопывание пробелов.
  function normalizeSubjectField(value) {
    return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  }

  // Запись из localStorage проверяется как черновик сцены: id — только
  // `local-N`, заголовок обязателен, описание приводится к строке.
  function normalizeLocalSubject(raw, id) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return null;
    }
    if (!/^local-\d+$/.test(id || "")) {
      return null;
    }
    var title = normalizeSubjectField(raw.title);
    if (!title) {
      return null;
    }
    return {
      id: id,
      title: title,
      description: normalizeSubjectField(raw.description),
    };
  }

  function localSubjectIdTaken(id) {
    if (A.findSubject(id)) {
      return true;
    }
    return Object.keys(A.removedSubjectCache).some(function (dir) {
      var subject = A.removedSubjectCache[dir];
      return !!subject && subject.id === id;
    });
  }

  function nextLocalSubjectId() {
    var number = 1;
    while (localSubjectIdTaken("local-" + number)) {
      number += 1;
    }
    return "local-" + number;
  }

  function createLocalSubject(title, description) {
    var id = nextLocalSubjectId();
    return {
      id: id,
      dir: "data/" + id,
      title: title,
      description: description,
      conspectuses: [],
      local: true,
    };
  }

  function storeLocalSubject(subject) {
    var store = readLocalSubjects();
    store[subject.id] = {
      id: subject.id,
      title: subject.title,
      description: subject.description,
    };
    writeLocalSubjectsStore(store);
  }

  // --- exports ---
  A.readLocalSubjects = readLocalSubjects;
  A.writeLocalSubjectsStore = writeLocalSubjectsStore;
  A.normalizeSubjectField = normalizeSubjectField;
  A.normalizeLocalSubject = normalizeLocalSubject;
  A.localSubjectIdTaken = localSubjectIdTaken;
  A.nextLocalSubjectId = nextLocalSubjectId;
  A.createLocalSubject = createLocalSubject;
  A.storeLocalSubject = storeLocalSubject;
})(window);
