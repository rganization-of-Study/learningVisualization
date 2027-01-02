/*
 * Сцены плана: локальные черновики, их SCENE_META, правки кода и
 * метаданных существующих сцен, порядок и переименования при перестановке.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(require("./text.js"), require("./constants.js"), require("./scene.js"), require("./scene-edit.js"), require("./order.js"));
  } else {
    var parts = root.LEARNING_PATCH_PARTS || (root.LEARNING_PATCH_PARTS = {});
    parts.planScenes = factory(parts.text, parts.constants, parts.scene, parts.sceneEdit, parts.order);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (textParts, constants, scenePart, sceneEditPart, orderPart) {
  "use strict";

  var isObject = textParts.isObject;
  var text = textParts.text;
  var normalizeCode = textParts.normalizeCode;
  var trimCodeEnd = textParts.trimCodeEnd;
  var hasOwn = textParts.hasOwn;
  var stem = textParts.stem;
  var padScenePrefix = textParts.padScenePrefix;
  var scenePrefix = textParts.scenePrefix;
  var sceneSlug = textParts.sceneSlug;
  var DRAFT_ID_RE = constants.DRAFT_ID_RE;
  var sceneInfo = scenePart.sceneInfo;
  var patchSceneMeta = sceneEditPart.patchSceneMeta;
  var sortSceneEntries = orderPart.sortSceneEntries;
  var compareSceneFiles = orderPart.compareSceneFiles;
  var compareTitles = orderPart.compareTitles;

  function addLocalScenes(context) {
    var edits = context.edits;
    var conspectByDir = context.conspectByDir;
    var skippedConspects = context.skippedConspects;
    var index = context.index;
    var draftFiles = context.draftFiles;
    var result = context.result;
    var skip = context.skip;

    Object.keys(edits.localScenes).forEach(function (dir) {
      var list = edits.localScenes[dir];
      if (!Array.isArray(list)) {
        return;
      }
      var conspect = conspectByDir[dir];
      var parentSkipped = hasOwn(skippedConspects, dir);
      list.forEach(function (raw) {
        if (!isObject(raw)) {
          return;
        }
        var id = typeof raw.id === "string" ? raw.id.trim() : "";
        var title = typeof raw.title === "string" ? raw.title.trim() : "";
        var label = title || id || "без id";
        if (!conspect) {
          if (parentSkipped) {
            skip(
              "Черновик фрагмента «" + label + "» пропущен: родительский конспект " +
                "пропущен (см. причину выше)."
            );
          } else {
            skip(
              "Черновик фрагмента «" + label + "» пропущен: конспект " + dir +
                " не найден."
            );
          }
          return;
        }
        var match = DRAFT_ID_RE.exec(id);
        if (!match) {
          skip(
            "Черновик фрагмента «" + label +
              "» пропущен: имя файла должно быть NN_slug.py (ровно две цифры)."
          );
          return;
        }
        var path = conspect.dir + "/scenes/" + id + ".py";
        if (hasOwn(index.sceneByFile, path)) {
          skip(
            "Черновик фрагмента «" + label + "» пропущен: файл " + path +
              " уже есть в репозитории."
          );
          return;
        }
        if (hasOwn(draftFiles, path)) {
          skip("Черновик фрагмента «" + label + "» пропущен: путь " + path + " уже занят.");
          return;
        }
        draftFiles[path] = true;
        var code = normalizeCode(text(raw.code, ""));
        var info = sceneInfo(code);
        if (!info.ok) {
          skip(
            "Черновик фрагмента «" + label + "» пропущен: " + info.errors.join("; ") +
              " (check_data.py его не примет)."
          );
          return;
        }
        // У черновика нет отдельного `scene.code`: правки заголовка, описания
        // и озвучки лежат в sceneMetaEdits/narrationEdits по его будущему
        // пути. Переносим их в SCENE_META так же, как у реальных фрагментов,
        // иначе в патч попал бы код без правок, которые видит пользователь.
        var draftMeta = isObject(edits.sceneMeta[path]) ? edits.sceneMeta[path] : {};
        var draftValues = {};
        if (typeof draftMeta.title === "string" && draftMeta.title.trim()) {
          draftValues.title = draftMeta.title.trim();
        }
        if (typeof draftMeta.summary === "string" && draftMeta.summary.trim()) {
          draftValues.summary = draftMeta.summary.trim();
        }
        var draftNarration = edits.narration[path];
        if (typeof draftNarration === "string" && draftNarration.trim()) {
          draftValues.narration = draftNarration;
        }
        if (typeof draftMeta.id === "string" && draftMeta.id.trim()) {
          if (draftMeta.id.trim() !== match[2]) {
            result.excluded.push({
              kind: "renames",
              title: "Переименования фрагментов",
              detail:
                path + " → " + draftMeta.id.trim() +
                " (id и путь нового файла в патч не входят).",
            });
          }
        }
        if (Object.keys(draftValues).length) {
          var draftPatched = patchSceneMeta(code, draftValues);
          if (draftPatched) {
            code = draftPatched;
          }
          info = sceneInfo(code);
          if (!info.ok) {
            skip(
              "Черновик фрагмента «" + label + "» пропущен: правки SCENE_META " +
                "не удалось наложить (" + info.errors.join("; ") + ")."
            );
            return;
          }
        }
        conspect.newScenes.push({
          id: id,
          file: path,
          base: null,
          targetCode: code,
          info: info,
        });
      });
    });

  }

  function dropEmptyLocalConspects(context) {
    var result = context.result;
    var skip = context.skip;
    var conspectByDir = context.conspectByDir;

    // Локальный конспект без единого валидного фрагмента в патч не идёт:
    // check_data.py требует непустую папку scenes/.
    result.subjects.forEach(function (subject) {
      subject.conspects = subject.conspects.filter(function (conspect) {
        if (conspect.local && !conspect.newScenes.length) {
          skip(
            "Черновик конспекта «" + conspect.title +
              "» пропущен: нет ни одного валидного фрагмента."
          );
          delete conspectByDir[conspect.dir];
          return false;
        }
        return true;
      });
    });

  }

  function resolveScenes(context) {
    var result = context.result;
    var edits = context.edits;
    var index = context.index;
    var warn = context.warn;
    var skip = context.skip;

    function sceneTarget(baseScene, targetFile) {
      var file = baseScene.file;
      var target = targetFile || file;
      var meta = isObject(edits.sceneMeta[file]) ? edits.sceneMeta[file] : {};
      var narrationEdit = edits.narration[file];
      var codeEdit = edits.code[file];
      var hasNarration = typeof narrationEdit === "string" && !!narrationEdit.trim();
      var values;
      var fieldEdits = {};
      if (typeof meta.title === "string" && meta.title.trim()) {
        fieldEdits.title = meta.title.trim();
      }
      if (typeof meta.summary === "string" && meta.summary.trim()) {
        fieldEdits.summary = meta.summary.trim();
      }
      if (hasNarration) {
        fieldEdits.narration = narrationEdit;
      }
      if (typeof meta.id === "string" && meta.id.trim()) {
        var slug = baseScene.id.replace(/^\d+_/, "");
        if (meta.id.trim() !== slug) {
          result.excluded.push({
            kind: "renames",
            title: "Переименования фрагментов",
            detail:
              baseScene.file + " → " + meta.id.trim() +
              " (id и путь в патч не входят).",
          });
        }
      }
      var targetCode = null;
      var codeChanged = false;
      if (typeof codeEdit === "string") {
        var normalized = normalizeCode(codeEdit);
        if (trimCodeEnd(normalized) !== trimCodeEnd(text(baseScene.code, ""))) {
          var codeInfo = sceneInfo(normalized);
          if (!codeInfo.ok) {
            skip(
              "Правка кода " + baseScene.file + " не попала в патч: " +
                codeInfo.errors.join("; ") + " (check_data.py её не примет)."
            );
          } else {
            targetCode = normalized;
            codeChanged = true;
            var mismatches = [];
            ["title", "summary", "narration"].forEach(function (key) {
              if (!hasOwn(fieldEdits, key)) {
                return;
              }
              var effective = fieldEdits[key];
              var inCode = codeInfo.meta ? codeInfo.meta[key] : undefined;
              if (effective !== inCode) {
                mismatches.push(key);
              }
            });
            if (mismatches.length) {
              warn(
                "В " + baseScene.file + " изменён и код, и метаданные (" +
                  mismatches.join(", ") +
                  "): в патч попал код, правки метаданных с сайта не применены."
              );
            }
          }
        }
      }
      if (!codeChanged && Object.keys(fieldEdits).length) {
        var patched = patchSceneMeta(text(baseScene.code, ""), fieldEdits);
        if (patched && patched !== baseScene.code) {
          var patchedInfo = sceneInfo(patched);
          if (patchedInfo.ok) {
            targetCode = patched;
          } else {
            skip(
              "Правки метаданных " + baseScene.file + " не попали в патч: " +
                patchedInfo.errors.join("; ") + "."
            );
          }
        }
      }
      if (targetCode !== null) {
        var targetInfo = sceneInfo(targetCode);
        values = {
          className: targetInfo.className,
          // check_data.py отдаёт title/summary/narration уже обрезанными
          // через str.strip(), поэтому и в data.js они должны быть без
          // краевых пробелов.
          title: String(targetInfo.meta.title).trim(),
          summary: String(targetInfo.meta.summary).trim(),
          narration: hasOwn(targetInfo.meta, "narration")
            ? String(targetInfo.meta.narration).trim()
            : "",
          code: targetCode,
        };
      } else {
        values = {
          className: baseScene["class"],
          title: baseScene.title,
          summary: baseScene.summary,
          narration: baseScene.narration || "",
          code: text(baseScene.code, ""),
        };
      }
      return {
        id: stem(target),
        file: target,
        baseFile: file,
        base: baseScene,
        targetCode: targetCode,
        className: values.className,
        title: values.title,
        summary: values.summary,
        narration: values.narration,
        code: values.code,
      };
    }


    result.subjects.forEach(function (subject) {
      subject.conspects.forEach(function (conspect) {
        var baseConspect = index.conspectByDir[conspect.dir] || null;
        var baseScenes = baseConspect ? baseConspect.scenes || [] : [];
        var entries = [];
        baseScenes.forEach(function (baseScene, index) {
          entries.push({
            file: baseScene.file,
            baseOrder: index,
            base: baseScene,
            draft: null,
          });
        });
        conspect.newScenes.forEach(function (draft, index) {
          entries.push({
            file: draft.file,
            baseOrder: baseScenes.length + index,
            base: null,
            draft: draft,
          });
        });
        var ordered = sortSceneEntries(entries, edits.sceneOrder[conspect.dir]);
        if (ordered.hasOrder) {
          warn(
            "Порядок в конспекте «" + conspect.title +
              "» переименует файлы: старые hash-ссылки, README.md и привязка " +
              "комментариев к путям переставленных фрагментов могут перестать " +
              "совпадать."
          );
        }
        ordered.entries.forEach(function (item, index) {
          var sourceId = item.base ? item.base.id : item.draft.id;
          var targetPrefix = ordered.hasOrder
            ? padScenePrefix(index)
            : scenePrefix(sourceId);
          var targetFile =
            conspect.dir + "/scenes/" + targetPrefix + sceneSlug(sourceId) + ".py";
          if (item.base) {
            conspect.scenes.push(sceneTarget(item.base, targetFile));
            return;
          }
          var meta = item.draft.info.meta || {};
          conspect.scenes.push({
            id: stem(targetFile),
            file: targetFile,
            baseFile: item.draft.file,
            base: null,
            targetCode: item.draft.targetCode,
            className: item.draft.info.className,
            title: String(meta.title).trim(),
            summary: String(meta.summary).trim(),
            narration: hasOwn(meta, "narration")
              ? String(meta.narration).trim()
              : "",
            code: item.draft.targetCode,
          });
        });
        conspect.newScenes = [];
        conspect.scenes.sort(compareSceneFiles);
      });
      subject.conspects.sort(compareTitles);
    });
    result.subjects.sort(compareTitles);

  }

  return {
    addLocalScenes: addLocalScenes,
    dropEmptyLocalConspects: dropEmptyLocalConspects,
    resolveScenes: resolveScenes,
  };

});
