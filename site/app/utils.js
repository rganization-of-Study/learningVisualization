(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function esc(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function plural(count, one, few, many) {
    var remainder = Math.abs(count) % 100;
    if (remainder >= 11 && remainder <= 19) {
      return many;
    }
    remainder %= 10;
    if (remainder === 1) {
      return one;
    }
    if (remainder >= 2 && remainder <= 4) {
      return few;
    }
    return many;
  }

  function encodePath(path) {
    return String(path)
      .split("/")
      .map(function (part) {
        return encodeURIComponent(part);
      })
      .join("/");
  }

  function repoUrl(path) {
    return (
      "https://github.com/" +
      A.config.owner +
      "/" +
      A.config.repo +
      "/blob/" +
      A.config.branch +
      "/" +
      encodePath(path)
    );
  }

  function repoTreeUrl(path) {
    return (
      "https://github.com/" +
      A.config.owner +
      "/" +
      A.config.repo +
      "/tree/" +
      A.config.branch +
      "/" +
      encodePath(path)
    );
  }

  function repoNewFileUrl(path, fileName) {
    return (
      "https://github.com/" +
      A.config.owner +
      "/" +
      A.config.repo +
      "/new/" +
      A.config.branch +
      "/" +
      encodePath(path) +
      "?filename=" +
      encodeURIComponent(fileName)
    );
  }

  function repoHomeUrl() {
    return "https://github.com/" + A.config.owner + "/" + A.config.repo;
  }

  function safeDecode(value) {
    try {
      return decodeURIComponent(value);
    } catch (error) {
      return value;
    }
  }

  function parseHashString(hash) {
    return (hash || "")
      .replace(/^#\/?/, "")
      .split("/")
      .filter(Boolean)
      .map(safeDecode);
  }

  function parseHash() {
    return parseHashString(window.location.hash || "");
  }

  function setTitle(text) {
    if (A.identity) {
      document.title = A.identity.pageTitle(A.config, text);
      return;
    }
    var name = A.siteBrand();
    document.title = text ? (name ? text + " — " + name : text) : name;
  }

  function findSubject(id) {
    return A.data.subjects.find(function (subject) {
      return subject.id === id;
    });
  }

  function findConspect(subject, id) {
    if (!subject) {
      return null;
    }
    return subject.conspectuses.find(function (conspect) {
      return conspect.id === id;
    });
  }

  function findScene(conspect, id) {
    if (!conspect) {
      return null;
    }
    return conspect.scenes.find(function (scene) {
      return A.effectiveSceneId(scene) === id;
    });
  }

  // Файл фрагмента стабилен, пока фрагмент не переименован вручную:
  // по нему история находит объект после отмены правки id или порядка.
  function findSceneByFile(conspect, file) {
    if (!conspect || !Array.isArray(conspect.scenes) || !file) {
      return null;
    }
    for (var index = 0; index < conspect.scenes.length; index += 1) {
      if (conspect.scenes[index].file === file) {
        return conspect.scenes[index];
      }
    }
    return null;
  }

  function subjectHref(subject) {
    return "#/subject/" + encodeURIComponent(subject.id);
  }

  function conspectHref(subject, conspect) {
    return (
      "#/subject/" +
      encodeURIComponent(subject.id) +
      "/" +
      encodeURIComponent(conspect.id)
    );
  }

  function sceneHref(subject, conspect, scene) {
    return (
      conspectHref(subject, conspect) +
      "/" +
      encodeURIComponent(A.effectiveSceneId(scene))
    );
  }

  // Следующий свободный числовой префикс фрагмента: максимум по существующим
  // id плюс один, минимум две цифры. Для пустого конспекта — `00_`.
  function nextScenePrefix(conspect) {
    var max = -1;
    (conspect.scenes || []).forEach(function (scene) {
      var prefix = parseInt(A.effectiveScenePrefix(scene), 10);
      if (!isNaN(prefix) && prefix > max) {
        max = prefix;
      }
    });
    var next = String(max + 1);
    while (next.length < 2) {
      next = "0" + next;
    }
    return next + "_";
  }

  function isLocalScene(scene) {
    return !!(scene && scene.local);
  }

  // Локальные правки элемента для метки «изменён» в списках. Правка кода
  // проверяется через `!== null`: пустой код — такая же правка, как и любой
  // другой текст.
  function hasSceneLocalEdits(scene) {
    if (isLocalScene(scene) || A.hasSceneMetaEdit(scene)) {
      return true;
    }
    if (A.getNarrationEdit(scene) !== null) {
      return true;
    }
    return A.getCodeEdit(scene) !== null;
  }

  function hasConspectLocalEdits(conspect) {
    // У черновика конспекта главная метка одна — «черновик в браузере»:
    // «изменён» остаётся конспектам из репозитория с локальными правками.
    if (conspect.local) {
      return false;
    }
    if (
      A.hasConspectMetaEdit(conspect) ||
      A.hasConspectTagEdit(conspect) ||
      A.sceneOrderChanged(conspect) ||
      A.removedScenesForConspect(conspect).length
    ) {
      return true;
    }
    if (A.effectiveStatus(conspect) !== (conspect.status || "draft")) {
      return true;
    }
    return (conspect.scenes || []).some(function (scene) {
      return hasSceneLocalEdits(scene);
    });
  }

  function hasSubjectLocalEdits(subject) {
    if (A.hasSubjectMetaEdit(subject)) {
      return true;
    }
    return (subject.conspectuses || []).some(function (conspect) {
      // Черновик конспекта — тоже локальная правка предмета, хотя сам
      // конспект помечается только как «черновик в браузере».
      return !!conspect.local || hasConspectLocalEdits(conspect);
    });
  }

  // --- exports ---
  A.esc = esc;
  A.plural = plural;
  A.encodePath = encodePath;
  A.repoUrl = repoUrl;
  A.repoTreeUrl = repoTreeUrl;
  A.repoNewFileUrl = repoNewFileUrl;
  A.repoHomeUrl = repoHomeUrl;
  A.safeDecode = safeDecode;
  A.parseHashString = parseHashString;
  A.parseHash = parseHash;
  A.setTitle = setTitle;
  A.findSubject = findSubject;
  A.findConspect = findConspect;
  A.findScene = findScene;
  A.findSceneByFile = findSceneByFile;
  A.subjectHref = subjectHref;
  A.conspectHref = conspectHref;
  A.sceneHref = sceneHref;
  A.nextScenePrefix = nextScenePrefix;
  A.isLocalScene = isLocalScene;
  A.hasSceneLocalEdits = hasSceneLocalEdits;
  A.hasConspectLocalEdits = hasConspectLocalEdits;
  A.hasSubjectLocalEdits = hasSubjectLocalEdits;
})(window);
