/*
 * Файлы плана: описания изменённых subject.json, conspect.json и сцен в
 * порядке data/…; site/data.js добавляет build. Дубли путей отсекает reserve.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(require("./text.js"));
  } else {
    var parts = root.LEARNING_PATCH_PARTS || (root.LEARNING_PATCH_PARTS = {});
    parts.planFiles = factory(parts.text);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (textParts) {
  "use strict";

  var text = textParts.text;
  var trimCodeEnd = textParts.trimCodeEnd;

  function collectFiles(context) {
    var result = context.result;
    var reserve = context.reserve;

    // Файлы. Порядок: data/... по пути, site/data.js добавляется последним.
    result.subjects.forEach(function (subject) {
      if (subject.local) {
        if (reserve(subject.dir + "/subject.json")) {
          result.files.push({
            kind: "json",
            jsonKind: "subject",
            status: "added",
            path: subject.dir + "/subject.json",
            desired: {
              title: subject.title,
              description: subject.description,
            },
          });
        }
      } else if (
        subject.title !== subject.baseTitle ||
        subject.description !== subject.baseDescription
      ) {
        var subjectFields = {};
        if (subject.title !== subject.baseTitle) {
          subjectFields.title = subject.title;
        }
        if (subject.description !== subject.baseDescription) {
          subjectFields.description = subject.description;
        }
        if (reserve(subject.dir + "/subject.json")) {
          result.files.push({
            kind: "json",
            jsonKind: "subject",
            status: "modified",
            path: subject.dir + "/subject.json",
            baseValues: {
              title: subject.baseTitle,
              description: subject.baseDescription,
            },
            fields: subjectFields,
            desired: {
              title: subject.title,
              description: subject.description,
            },
          });
        }
      }

      subject.conspects.forEach(function (conspect) {
        if (conspect.local) {
          if (reserve(conspect.dir + "/conspect.json")) {
            result.files.push({
              kind: "json",
              jsonKind: "conspect",
              status: "added",
              path: conspect.dir + "/conspect.json",
              desired: {
                title: conspect.title,
                description: conspect.description,
                status: conspect.status,
                tags: conspect.tags,
              },
            });
          }
        } else {
          var base = conspect.base;
          var fields = {};
          if (conspect.title !== base.title) {
            fields.title = conspect.title;
          }
          if (conspect.description !== base.description) {
            fields.description = conspect.description;
          }
          if (conspect.status !== base.status) {
            fields.status = conspect.status;
          }
          if (conspect.tagsChanged) {
            fields.tags = conspect.tags;
          }
          if (Object.keys(fields).length && reserve(conspect.dir + "/conspect.json")) {
            result.files.push({
              kind: "json",
              jsonKind: "conspect",
              status: "modified",
              path: conspect.dir + "/conspect.json",
              baseValues: {
                title: base.title,
                description: base.description,
                status: base.status,
                tags: Array.isArray(base.tags) ? base.tags : [],
              },
              fields: fields,
              desired: {
                title: conspect.title,
                description: conspect.description,
                status: conspect.status,
                tags: conspect.tags,
              },
            });
          }
        }

        conspect.scenes.forEach(function (scene) {
          if (!reserve(scene.file)) {
            return;
          }
          var baseScene = scene.base;
          if (!baseScene) {
            result.files.push({
              kind: "py",
              status: "added",
              path: scene.file,
              targetCode: scene.code,
            });
            return;
          }
          var baseFile = scene.baseFile || baseScene.file;
          if (baseFile !== scene.file) {
            result.files.push({
              kind: "py",
              status: "renamed",
              path: scene.file,
              from: baseFile,
              baseCode: text(baseScene.code, ""),
              targetCode: scene.code,
            });
            return;
          }
          if (scene.targetCode === null) {
            return;
          }
          if (
            trimCodeEnd(scene.code) !== trimCodeEnd(text(baseScene.code, ""))
          ) {
            result.files.push({
              kind: "py",
              status: "modified",
              path: scene.file,
              baseCode: text(baseScene.code, ""),
              targetCode: scene.code,
            });
          }
        });
      });
    });

  }

  return {
    collectFiles: collectFiles,
  };

});
