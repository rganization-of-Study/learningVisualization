(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  // Скрытые фрагменты: конспект → список `scene.file`. Ключ конспекта
  // удаляется, когда список опустел, а общий ключ — когда не осталось
  // ни одного списка (как в writeLocalScenesStore и writeSceneOrderStore).
  function readRemovedScenes() {
    var store = A.readStore(A.REMOVED_SCENES_KEY);
    return store && typeof store === "object" && !Array.isArray(store) ? store : {};
  }

  function writeRemovedScenesStore(store) {
    var cleaned = {};
    Object.keys(store).forEach(function (dir) {
      var list = store[dir];
      if (!Array.isArray(list)) {
        return;
      }
      var files = list.filter(function (file) {
        return typeof file === "string" && file;
      });
      if (files.length) {
        cleaned[dir] = files;
      }
    });
    if (Object.keys(cleaned).length) {
      A.writeStore(A.REMOVED_SCENES_KEY, cleaned);
      return;
    }
    A.removeStoreKey(A.REMOVED_SCENES_KEY);
  }

  function removedScenesForConspect(conspect) {
    var store = readRemovedScenes();
    var files = Array.isArray(store[conspect.dir]) ? store[conspect.dir] : [];
    var cache = A.removedSceneCache[conspect.dir] || {};
    var scenes = [];
    files.forEach(function (file) {
      if (cache[file]) {
        scenes.push(cache[file]);
      }
    });
    return scenes;
  }

  function findRemovedScene(conspect, id) {
    var scenes = removedScenesForConspect(conspect);
    for (var index = 0; index < scenes.length; index += 1) {
      if (A.effectiveSceneId(scenes[index]) === id) {
        return scenes[index];
      }
    }
    return null;
  }

  // Вызывается после слияния черновиков и применения порядка, но до первого
  // render(): иначе скрытые фрагменты попадут в счётчики, навигацию и ссылки.
  // Список порядка не трогаем, а префиксы оставшихся не пересчитываем —
  // id и пути видимых фрагментов не должны меняться.
  function applyRemovedScenes() {
    var store = readRemovedScenes();
    var dirs = Object.keys(store);
    if (!dirs.length) {
      return;
    }
    dirs.forEach(function (dir) {
      var list = Array.isArray(store[dir]) ? store[dir] : [];
      var conspect = A.findConspectByDir(dir);
      if (!conspect || !Array.isArray(conspect.scenes)) {
        delete store[dir];
        return;
      }
      var kept = [];
      list.forEach(function (file) {
        if (typeof file !== "string" || !file) {
          return;
        }
        var index = -1;
        for (var i = 0; i < conspect.scenes.length; i += 1) {
          if (conspect.scenes[i].file === file) {
            index = i;
            break;
          }
        }
        // Файла больше нет в data.js — запись устарела, возвращать нечего.
        if (index === -1) {
          return;
        }
        if (!A.removedSceneCache[dir]) {
          A.removedSceneCache[dir] = {};
        }
        A.removedSceneCache[dir][file] = conspect.scenes[index];
        conspect.scenes.splice(index, 1);
        kept.push(file);
      });
      if (kept.length) {
        store[dir] = kept;
      } else {
        delete store[dir];
      }
    });
    writeRemovedScenesStore(store);
  }

  // Скрытые предметы: в localStorage лежит объект `dir: true`
  // (например, `{"data/mathematics": true}`), а сами объекты предметов
  // остаются в рантайм-кэше — так их можно вернуть без перезагрузки вместе
  // с конспектами, фрагментами и локальными правками.
  function readRemovedSubjects() {
    var store = A.readStore(A.REMOVED_SUBJECTS_KEY);
    return store && typeof store === "object" && !Array.isArray(store) ? store : {};
  }

  // Пустой стор удаляет ключ, как writeRemovedScenesStore.
  function writeRemovedSubjectsStore(store) {
    var cleaned = {};
    Object.keys(store).forEach(function (dir) {
      if (store[dir] === true) {
        cleaned[dir] = true;
      }
    });
    if (Object.keys(cleaned).length) {
      A.writeStore(A.REMOVED_SUBJECTS_KEY, cleaned);
      return;
    }
    A.removeStoreKey(A.REMOVED_SUBJECTS_KEY);
  }

  function findSubjectByDir(dir) {
    return (
      A.data.subjects.find(function (subject) {
        return subject.dir === dir;
      }) || null
    );
  }

  function findRemovedSubject(id) {
    var dirs = Object.keys(A.removedSubjectCache);
    for (var i = 0; i < dirs.length; i += 1) {
      var subject = A.removedSubjectCache[dirs[i]];
      if (subject && subject.id === id) {
        return subject;
      }
    }
    return null;
  }

  // Список для секции «Скрытые предметы»: по названию, как предметы в data.js.
  function removedSubjectEntries() {
    return Object.keys(A.removedSubjectCache)
      .map(function (dir) {
        return { dir: dir, subject: A.removedSubjectCache[dir] };
      })
      .filter(function (entry) {
        return !!entry.subject;
      })
      .sort(function (a, b) {
        var left = a.subject.title.toLowerCase();
        var right = b.subject.title.toLowerCase();
        if (left < right) {
          return -1;
        }
        if (left > right) {
          return 1;
        }
        return 0;
      });
  }

  // Вызывается до первого render() после слияния локальных данных и
  // скрытия фрагментов: скрытые предметы не должны попасть в счётчики и
  // навигацию. Конспекты и их локальные правки не трогаем.
  function applyRemovedSubjects() {
    var store = readRemovedSubjects();
    var dirs = Object.keys(store);
    if (!dirs.length) {
      return;
    }
    dirs.forEach(function (dir) {
      if (store[dir] !== true) {
        delete store[dir];
        return;
      }
      var subject = findSubjectByDir(dir);
      // Локальный предмет скрыть нельзя: он удаляется из localSubjects.
      if (!subject || subject.local) {
        delete store[dir];
        return;
      }
      A.removedSubjectCache[dir] = subject;
      var index = A.data.subjects.indexOf(subject);
      if (index !== -1) {
        A.data.subjects.splice(index, 1);
      }
    });
    writeRemovedSubjectsStore(store);
  }

  function hideSubject(subject) {
    var store = readRemovedSubjects();
    store[subject.dir] = true;
    writeRemovedSubjectsStore(store);
    A.removedSubjectCache[subject.dir] = subject;
    var index = A.data.subjects.indexOf(subject);
    if (index !== -1) {
      A.data.subjects.splice(index, 1);
    }
    A.setSceneHash("#/");
    A.render();
    window.scrollTo(0, 0);
  }

  function deleteLocalSubject(subject) {
    // Локальный предмет — владелец своих конспектов и фрагментов: вместе
    // с ним чистятся все локальные данные внутри его `dir`.
    A.cleanLocalSubjectData(subject);
    var store = A.readLocalSubjects();
    delete store[subject.id];
    A.writeLocalSubjectsStore(store);
    var index = A.data.subjects.indexOf(subject);
    if (index !== -1) {
      A.data.subjects.splice(index, 1);
    }
    A.setSceneHash("#/");
    A.render();
    window.scrollTo(0, 0);
  }

  function restoreRemovedSubject(dir) {
    var subject = A.removedSubjectCache[dir];
    if (!subject) {
      return;
    }
    var store = readRemovedSubjects();
    delete store[dir];
    writeRemovedSubjectsStore(store);
    delete A.removedSubjectCache[dir];
    // Возвращаем предмет на место по названию: data.js сортирует предметы по
    // заголовку, а локальные всегда идут в конце.
    var index = A.data.subjects.length;
    var title = subject.title.toLowerCase();
    for (var i = 0; i < A.data.subjects.length; i += 1) {
      var current = A.data.subjects[i];
      if (current.local) {
        index = i;
        break;
      }
      if (current.title.toLowerCase() > title) {
        index = i;
        break;
      }
    }
    A.data.subjects.splice(index, 0, subject);
    A.render();
  }

  function hideScene(subject, conspect, scene) {
    var store = readRemovedScenes();
    var list = Array.isArray(store[conspect.dir]) ? store[conspect.dir] : [];
    if (list.indexOf(scene.file) === -1) {
      list.push(scene.file);
    }
    store[conspect.dir] = list;
    writeRemovedScenesStore(store);
    if (!A.removedSceneCache[conspect.dir]) {
      A.removedSceneCache[conspect.dir] = {};
    }
    A.removedSceneCache[conspect.dir][scene.file] = scene;
    var index = conspect.scenes.indexOf(scene);
    if (index !== -1) {
      conspect.scenes.splice(index, 1);
    }
    // Порядок и префиксы остальных не пересчитываются: applySceneOrder здесь
    // не вызывается, иначе у видимых фрагментов сменились бы id и пути.
    A.setSceneHash(A.conspectHref(subject, conspect));
    A.render();
  }

  function restoreRemovedScene(conspect, file) {
    var cache = A.removedSceneCache[conspect.dir] || {};
    var scene = cache[file];
    if (!scene) {
      return;
    }
    var store = readRemovedScenes();
    var list = Array.isArray(store[conspect.dir]) ? store[conspect.dir] : [];
    list = list.filter(function (item) {
      return item !== file;
    });
    if (list.length) {
      store[conspect.dir] = list;
    } else {
      delete store[conspect.dir];
    }
    writeRemovedScenesStore(store);
    delete cache[file];
    if (!Object.keys(cache).length) {
      delete A.removedSceneCache[conspect.dir];
    }
    conspect.scenes.push(scene);
    // Если порядок задан и файла в нём почему-то нет, вставляем на место,
    // которое фрагмент занимал по `_orderPrefix`, иначе — в конец.
    var order = A.savedSceneOrder(conspect);
    if (order && order.indexOf(file) === -1) {
      var position = parseInt(scene._orderPrefix, 10);
      if (isNaN(position) || position < 0 || position > order.length) {
        position = order.length;
      }
      order.splice(position, 0, file);
      A.storeSceneOrder(conspect, order);
    }
    A.applySceneOrder(conspect);
    A.render();
  }

  // --- exports ---
  A.readRemovedScenes = readRemovedScenes;
  A.writeRemovedScenesStore = writeRemovedScenesStore;
  A.removedScenesForConspect = removedScenesForConspect;
  A.findRemovedScene = findRemovedScene;
  A.applyRemovedScenes = applyRemovedScenes;
  A.readRemovedSubjects = readRemovedSubjects;
  A.writeRemovedSubjectsStore = writeRemovedSubjectsStore;
  A.findSubjectByDir = findSubjectByDir;
  A.findRemovedSubject = findRemovedSubject;
  A.removedSubjectEntries = removedSubjectEntries;
  A.applyRemovedSubjects = applyRemovedSubjects;
  A.hideSubject = hideSubject;
  A.deleteLocalSubject = deleteLocalSubject;
  A.restoreRemovedSubject = restoreRemovedSubject;
  A.hideScene = hideScene;
  A.restoreRemovedScene = restoreRemovedScene;
})(window);
