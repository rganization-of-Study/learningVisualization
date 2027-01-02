(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  // Правки фрагментов конспекта лежат под ключами `dir/scenes/...`:
  // удаление черновика конспекта не должно оставлять их в localStorage.
  // Пустой стор удаляется ключом, а не остаётся как `{}`.
  function writeOrRemoveStore(key, store) {
    if (Object.keys(store).length) {
      A.writeStore(key, store);
      return;
    }
    A.removeStoreKey(key);
  }

  function removeStorePathEntries(key, prefix) {
    var store = A.readStore(key);
    var removed = false;
    Object.keys(store).forEach(function (path) {
      if (path.indexOf(prefix) === 0) {
        delete store[path];
        removed = true;
      }
    });
    if (removed) {
      writeOrRemoveStore(key, store);
    }
    return removed;
  }

  // Черновик конспекта уносит с собой все локальные данные, привязанные
  // к его `dir`: фрагменты, порядок, скрытые фрагменты, метаданные, теги,
  // статус, озвучку, код и правки файлов. Отмена возвращает их снимком
  // истории, поэтому очистка вызывается только внутри performAction.
  function cleanConspectLocalData(dir) {
    var localScenes = A.readLocalScenes();
    if (Object.prototype.hasOwnProperty.call(localScenes, dir)) {
      delete localScenes[dir];
      A.writeLocalScenesStore(localScenes);
    }

    var order = A.readSceneOrders();
    if (Object.prototype.hasOwnProperty.call(order, dir)) {
      delete order[dir];
      A.writeSceneOrderStore(order);
    }

    var removed = A.readRemovedScenes();
    if (Object.prototype.hasOwnProperty.call(removed, dir)) {
      delete removed[dir];
      A.writeRemovedScenesStore(removed);
    }
    delete A.removedSceneCache[dir];

    var meta = A.readStore(A.CONSPECT_META_KEY);
    if (Object.prototype.hasOwnProperty.call(meta, dir)) {
      delete meta[dir];
      writeOrRemoveStore(A.CONSPECT_META_KEY, meta);
    }

    var tags = A.readStore(A.CONSPECT_TAGS_KEY);
    if (Object.prototype.hasOwnProperty.call(tags, dir)) {
      delete tags[dir];
      A.writeTagStore(tags);
    }

    var status = A.readStore(A.STATUS_KEY);
    if (Object.prototype.hasOwnProperty.call(status, dir)) {
      delete status[dir];
      writeOrRemoveStore(A.STATUS_KEY, status);
    }

    removeStorePathEntries(A.NARRATION_KEY, dir + "/");
    removeStorePathEntries(A.CODE_KEY, dir + "/");
    removeStorePathEntries(A.SCENE_META_KEY, dir + "/");
  }

  // Удаляет из стора все ключи с префиксом пути. Возвращает true, если
  // что-то изменилось: лишнюю запись в localStorage не делаем.
  function removeMatchingKeys(store, prefix) {
    var removed = false;
    Object.keys(store).forEach(function (key) {
      if (key.indexOf(prefix) === 0) {
        delete store[key];
        removed = true;
      }
    });
    return removed;
  }

  // Локальный предмет уносит с собой все свои черновики конспектов и
  // фрагментов, порядок, скрытые фрагменты и правки по их `dir`/файлам.
  // Вызывается внутри performAction, поэтому отмена возвращает всё снимком.
  function cleanLocalSubjectData(subject) {
    var prefix = subject.dir + "/";

    var conspects = A.readLocalConspects();
    var conspectDirs = [];
    Object.keys(conspects).forEach(function (dir) {
      var record = conspects[dir];
      if (dir.indexOf(prefix) === 0 || (record && record.subjectId === subject.id)) {
        conspectDirs.push(dir);
        delete conspects[dir];
      }
    });
    A.writeLocalConspectsStore(conspects);
    (subject.conspectuses || []).forEach(function (conspect) {
      if (conspect && conspect.dir && conspectDirs.indexOf(conspect.dir) === -1) {
        conspectDirs.push(conspect.dir);
      }
    });
    conspectDirs.forEach(cleanConspectLocalData);

    // Осиротевшие записи внутри предмета: их конспекта уже нет в данных.
    var localScenes = A.readLocalScenes();
    if (removeMatchingKeys(localScenes, prefix)) {
      A.writeLocalScenesStore(localScenes);
    }
    var order = A.readSceneOrders();
    if (removeMatchingKeys(order, prefix)) {
      A.writeSceneOrderStore(order);
    }
    var removedScenes = A.readRemovedScenes();
    if (removeMatchingKeys(removedScenes, prefix)) {
      A.writeRemovedScenesStore(removedScenes);
    }
    Object.keys(A.removedSceneCache).forEach(function (dir) {
      if (dir.indexOf(prefix) === 0) {
        delete A.removedSceneCache[dir];
      }
    });

    var conspectMeta = A.readStore(A.CONSPECT_META_KEY);
    if (removeMatchingKeys(conspectMeta, prefix)) {
      writeOrRemoveStore(A.CONSPECT_META_KEY, conspectMeta);
    }
    var tags = A.readStore(A.CONSPECT_TAGS_KEY);
    if (removeMatchingKeys(tags, prefix)) {
      A.writeTagStore(tags);
    }
    var status = A.readStore(A.STATUS_KEY);
    if (removeMatchingKeys(status, prefix)) {
      writeOrRemoveStore(A.STATUS_KEY, status);
    }

    var subjectMeta = A.readStore(A.SUBJECT_META_KEY);
    if (Object.prototype.hasOwnProperty.call(subjectMeta, subject.dir)) {
      delete subjectMeta[subject.dir];
      writeOrRemoveStore(A.SUBJECT_META_KEY, subjectMeta);
    }

    removeStorePathEntries(A.NARRATION_KEY, prefix);
    removeStorePathEntries(A.CODE_KEY, prefix);
    removeStorePathEntries(A.SCENE_META_KEY, prefix);
  }

  function deleteLocalConspect(subject, conspect) {
    var store = A.readLocalConspects();
    delete store[conspect.dir];
    A.writeLocalConspectsStore(store);
    cleanConspectLocalData(conspect.dir);
    var index = subject.conspectuses.indexOf(conspect);
    if (index !== -1) {
      subject.conspectuses.splice(index, 1);
    }
    A.setSceneHash(A.subjectHref(subject));
    A.render();
    window.scrollTo(0, 0);
  }

  function deleteLocalDraft(subject, conspect, scene) {
    var index = conspect.scenes.indexOf(scene);
    if (index !== -1) {
      conspect.scenes.splice(index, 1);
    }
    var store = A.readLocalScenes();
    var list = Array.isArray(store[conspect.dir]) ? store[conspect.dir] : [];
    store[conspect.dir] = list.filter(function (item) {
      return item && item.id !== scene.id;
    });
    A.writeLocalScenesStore(store);
    // Порядок ссылается на файлы: удалённый черновик не должен оставлять
    // «дыру» в сохранённом списке.
    A.removeSceneOrderFile(conspect, scene.file);
    A.applySceneOrder(conspect);

    // Правки метаданных и озвучки привязаны к scene.file, а не к id:
    // после правки id ключ остаётся прежним.
    var metaEdits = A.readStore(A.SCENE_META_KEY);
    delete metaEdits[scene.file];
    A.writeStore(A.SCENE_META_KEY, metaEdits);

    var narrationEdits = A.readStore(A.NARRATION_KEY);
    delete narrationEdits[scene.file];
    A.writeStore(A.NARRATION_KEY, narrationEdits);

    var codeEdits = A.readStore(A.CODE_KEY);
    delete codeEdits[scene.file];
    A.writeStore(A.CODE_KEY, codeEdits);

    A.setSceneHash(A.conspectHref(subject, conspect));
    A.render();
  }

  // --- exports ---
  A.writeOrRemoveStore = writeOrRemoveStore;
  A.removeStorePathEntries = removeStorePathEntries;
  A.cleanConspectLocalData = cleanConspectLocalData;
  A.removeMatchingKeys = removeMatchingKeys;
  A.cleanLocalSubjectData = cleanLocalSubjectData;
  A.deleteLocalConspect = deleteLocalConspect;
  A.deleteLocalDraft = deleteLocalDraft;
})(window);
