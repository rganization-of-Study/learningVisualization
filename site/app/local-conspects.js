(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  // Вливает локальные предметы в данные до первого render(): они встают в
  // конец списка. Если id совпал с существующим (например, с предметом из
  // data.js), запись получает следующий свободный `local-N` — это сразу
  // сохраняется в localStorage, как у черновиков фрагментов.
  function mergeLocalSubjects() {
    var store = A.readLocalSubjects();
    var ids = Object.keys(store);
    if (!ids.length) {
      return;
    }
    var merged = {};
    ids.forEach(function (key) {
      var record = A.normalizeLocalSubject(store[key], key);
      if (!record) {
        return;
      }
      if (A.findSubject(record.id)) {
        record.id = A.nextLocalSubjectId();
      }
      merged[record.id] = record;
      A.data.subjects.push({
        id: record.id,
        dir: "data/" + record.id,
        title: record.title,
        description: record.description,
        conspectuses: [],
        local: true,
      });
    });
    A.writeLocalSubjectsStore(merged);
  }

  function readLocalConspects() {
    var store = A.readStore(A.LOCAL_CONSPECTS_KEY);
    return store && typeof store === "object" && !Array.isArray(store) ? store : {};
  }

  // Пустой стор удаляет ключ, как writeLocalSubjectsStore.
  function writeLocalConspectsStore(store) {
    var cleaned = {};
    Object.keys(store).forEach(function (dir) {
      var record = store[dir];
      if (record && typeof record === "object" && !Array.isArray(record)) {
        cleaned[dir] = record;
      }
    });
    if (Object.keys(cleaned).length) {
      A.writeStore(A.LOCAL_CONSPECTS_KEY, cleaned);
      return;
    }
    A.removeStoreKey(A.LOCAL_CONSPECTS_KEY);
  }

  // Запись из localStorage проверяется как черновик конспекта: id и subjectId —
  // строчная латиница, цифры и дефисы, заголовок обязателен, а ключ совпадает
  // с `dir` из `subjectId` и `id`. Лишние поля отбрасываются.
  function normalizeLocalConspect(raw, dir) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return null;
    }
    var subjectId = typeof raw.subjectId === "string" ? raw.subjectId.trim() : "";
    var id = typeof raw.id === "string" ? raw.id.trim() : "";
    if (!A.LOCAL_ID_RE.test(subjectId) || !A.LOCAL_ID_RE.test(id)) {
      return null;
    }
    if (dir !== "data/" + subjectId + "/" + id) {
      return null;
    }
    var title = A.normalizeSubjectField(raw.title);
    if (!title) {
      return null;
    }
    return {
      dir: dir,
      subjectId: subjectId,
      id: id,
      title: title,
      description: A.normalizeSubjectField(raw.description),
    };
  }

  function localConspectIdTaken(subject, id) {
    return (subject.conspectuses || []).some(function (conspect) {
      return conspect.id === id;
    });
  }

  function nextLocalConspectId(subject) {
    var number = 1;
    while (localConspectIdTaken(subject, "local-" + number)) {
      number += 1;
    }
    return "local-" + number;
  }

  function createLocalConspect(subject) {
    var id = nextLocalConspectId(subject);
    return {
      id: id,
      dir: subject.dir + "/" + id,
      title: "Новый конспект",
      description: "",
      status: "draft",
      tags: [],
      scenes: [],
      local: true,
    };
  }

  function storeLocalConspect(subject, conspect) {
    var store = readLocalConspects();
    store[conspect.dir] = {
      subjectId: subject.id,
      id: conspect.id,
      title: conspect.title,
      description: conspect.description,
    };
    writeLocalConspectsStore(store);
  }

  // Вливает черновики конспектов в данные до первого render(): они встают
  // в конец списка предмета, найденного по subjectId. Если предмета нет,
  // запись отбрасывается и чистится. Коллизия id с существующим конспектом
  // переводит черновик на следующий свободный `local-N`, как у предметов.
  // Вызывается после mergeLocalSubjects и до mergeLocalScenes: фрагменты
  // черновика ищут свой конспект по `dir`.
  function mergeLocalConspects() {
    var store = readLocalConspects();
    var dirs = Object.keys(store);
    if (!dirs.length) {
      return;
    }
    var merged = {};
    dirs.forEach(function (dir) {
      var record = normalizeLocalConspect(store[dir], dir);
      if (!record) {
        return;
      }
      var subject = A.findSubject(record.subjectId);
      if (!subject) {
        return;
      }
      if (localConspectIdTaken(subject, record.id)) {
        record.id = nextLocalConspectId(subject);
        record.dir = subject.dir + "/" + record.id;
      }
      merged[record.dir] = {
        subjectId: subject.id,
        id: record.id,
        title: record.title,
        description: record.description,
      };
      subject.conspectuses.push({
        id: record.id,
        dir: record.dir,
        title: record.title,
        description: record.description,
        status: "draft",
        tags: [],
        scenes: [],
        local: true,
      });
    });
    writeLocalConspectsStore(merged);
  }

  // --- exports ---
  A.mergeLocalSubjects = mergeLocalSubjects;
  A.readLocalConspects = readLocalConspects;
  A.writeLocalConspectsStore = writeLocalConspectsStore;
  A.normalizeLocalConspect = normalizeLocalConspect;
  A.localConspectIdTaken = localConspectIdTaken;
  A.nextLocalConspectId = nextLocalConspectId;
  A.createLocalConspect = createLocalConspect;
  A.storeLocalConspect = storeLocalConspect;
  A.mergeLocalConspects = mergeLocalConspects;
})(window);
