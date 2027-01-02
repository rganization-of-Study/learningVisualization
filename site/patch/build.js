/*
 * Сборка отчёта: подтягивает исходные JSON из ветки, строит diff'ы файлов,
 * пересобирает site/data.js и считает итоги. fetch/таймеры берутся из root.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(root, require("./constants.js"), require("./text.js"), require("./json.js"), require("./diff.js"));
  } else {
    var parts = root.LEARNING_PATCH_PARTS || (root.LEARNING_PATCH_PARTS = {});
    parts.build = factory(root, parts.constants, parts.text, parts.json, parts.diff);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (root, constants, textPart, jsonPart, diffPart) {
  "use strict";

  var HEADER = constants.HEADER;
  var textValue = textPart.text;
  var patchJsonText = jsonPart.patchJsonText;
  var renderJsonFile = jsonPart.renderJsonFile;
  var filePatch = diffPart.filePatch;

  function rawJsonUrl(planData, path) {
    var config = planData.config;
    if (!config.owner || !config.repo || !config.branch) {
      return "";
    }
    var encoded = String(path)
      .split("/")
      .map(function (part) {
        return encodeURIComponent(part);
      })
      .join("/");
    return (
      "https://raw.githubusercontent.com/" +
      encodeURIComponent(config.owner) +
      "/" +
      encodeURIComponent(config.repo) +
      "/" +
      encodeURIComponent(config.branch) +
      "/" +
      encoded
    );
  }

  function fetchText(url) {
    if (!url || typeof root.fetch !== "function") {
      return Promise.reject(new Error("fetch недоступен"));
    }
    var options = { cache: "no-store", mode: "cors" };
    var timer = null;
    if (typeof root.AbortController === "function") {
      var controller = new root.AbortController();
      options.signal = controller.signal;
      timer = root.setTimeout(function () {
        controller.abort();
      }, 12000);
    }
    return root.fetch(url, options).then(
      function (response) {
        if (timer) {
          root.clearTimeout(timer);
        }
        if (!response.ok) {
          throw new Error("HTTP " + response.status);
        }
        return response.text();
      },
      function (error) {
        if (timer) {
          root.clearTimeout(timer);
        }
        throw error;
      }
    );
  }

  function sameJson(left, right) {
    return JSON.stringify(left) === JSON.stringify(right);
  }

  function build(planData) {
    if (!planData || !Array.isArray(planData.files)) {
      return Promise.reject(new Error("пустой план патча"));
    }
    var jsonFiles = planData.files.filter(function (file) {
      return file.kind === "json" && file.status === "modified";
    });
    var tasks = jsonFiles.map(function (file) {
      var url = rawJsonUrl(planData, file.path);
      return fetchText(url).then(
        function (content) {
          return { path: file.path, text: content, fetched: true };
        },
        function (error) {
          return {
            path: file.path,
            text: null,
            fetched: false,
            error: error && error.message ? error.message : "ошибка сети",
          };
        }
      );
    });
    return Promise.all(tasks).then(function (fetchedList) {
      var bases = {};
      fetchedList.forEach(function (item) {
        bases[item.path] = item;
      });
      var report = {
        files: [],
        warnings: planData.warnings.slice(),
        skipped: planData.skipped.slice(),
        excluded: planData.excluded.slice(),
        totals: { files: 0, additions: 0, deletions: 0 },
        basePayload: planData.basePayload,
      };

      function warn(message) {
        if (report.warnings.indexOf(message) === -1) {
          report.warnings.push(message);
        }
      }

      planData.files.forEach(function (file) {
        if (file.kind === "json") {
          var targetText;
          var baseText;
          if (file.status === "added") {
            targetText = renderJsonFile(file.jsonKind, file.desired);
            baseText = "";
          } else {
            var fetched = bases[file.path];
            baseText = fetched && fetched.text;
            if (!baseText) {
              baseText = renderJsonFile(file.jsonKind, file.baseValues);
              warn(
                "Не удалось загрузить " + file.path + " с GitHub (" +
                  (fetched && fetched.error ? fetched.error : "нет ответа") +
                  "). Файл собран заново из site/data.js — патч может не примениться."
              );
            } else {
              var parsed = null;
              try {
                parsed = JSON.parse(baseText);
              } catch (error) {
                parsed = null;
              }
              if (!parsed) {
                baseText = renderJsonFile(file.jsonKind, file.baseValues);
                warn(
                  file.path + " в ветке не разбирается как JSON — файл " +
                    "собран заново из site/data.js, патч может не примениться."
                );
              } else {
                var mismatch = Object.keys(file.baseValues).some(function (key) {
                  return !sameJson(parsed[key], file.baseValues[key]);
                });
                if (mismatch) {
                  warn(
                    file.path + " в ветке " + planData.config.branch +
                      " отличается от site/data.js: патч может отменить чужие " +
                      "правки. Пересоберите data.js перед коммитом."
                  );
                }
              }
            }
            targetText = patchJsonText(baseText, file.fields);
            var valid = false;
            if (targetText) {
              try {
                var check = JSON.parse(targetText);
                valid = Object.keys(file.fields).every(function (key) {
                  return sameJson(check[key], file.fields[key]);
                });
              } catch (error) {
                valid = false;
              }
            }
            if (!valid) {
              targetText = renderJsonFile(file.jsonKind, file.desired);
              warn(
                file.path + ": не удалось сохранить исходное форматирование — " +
                  "файл пересобран целиком."
              );
            }
          }
          var jsonPatch = filePatch(file.path, file.status, baseText, targetText);
          if (jsonPatch) {
            report.files.push(jsonPatch);
          }
          return;
        }
        var baseCode = file.status === "added" ? "" : textValue(file.baseCode, "");
        var patch = filePatch(
          file.path,
          file.status,
          baseCode,
          file.targetCode,
          file.from
        );
        if (patch) {
          report.files.push(patch);
        }
      });

      var payload = buildPayload(planData);
      var basePayloadText = renderJs(planData.basePayload || { schema: 1, subjects: [] });
      var targetPayloadText = renderJs(payload);
      if (basePayloadText !== targetPayloadText) {
        var dataPatch = filePatch(
          "site/data.js",
          "modified",
          basePayloadText,
          targetPayloadText
        );
        if (dataPatch) {
          report.files.push(dataPatch);
        }
      }

      report.files.sort(function (left, right) {
        if (left.path === "site/data.js") {
          return 1;
        }
        if (right.path === "site/data.js") {
          return -1;
        }
        if (left.path < right.path) {
          return -1;
        }
        if (left.path > right.path) {
          return 1;
        }
        return 0;
      });
      report.files.forEach(function (file) {
        report.totals.files += 1;
        report.totals.additions += file.additions;
        report.totals.deletions += file.deletions;
      });
      report.empty = report.files.length === 0;
      return report;
    });
  }

  function buildPayload(planData) {
    return {
      schema: 1,
      subjects: planData.subjects.map(function (subject) {
        return {
          id: subject.id,
          dir: subject.dir,
          title: subject.title,
          description: subject.description,
          conspectuses: subject.conspects.map(function (conspect) {
            return {
              id: conspect.id,
              dir: conspect.dir,
              title: conspect.title,
              description: conspect.description,
              status: conspect.status,
              tags: conspect.tags,
              scenes: conspect.scenes.map(function (scene) {
                return {
                  id: scene.id,
                  file: scene.file,
                  "class": scene.className,
                  title: scene.title,
                  summary: scene.summary,
                  narration: scene.narration,
                  code: scene.code,
                };
              }),
            };
          }),
        };
      }),
    };
  }

  function renderJs(payload) {
    return (
      HEADER +
      "window.LEARNING_DATA = " +
      JSON.stringify(payload, null, 2) +
      ";\n"
    );
  }


  return {
    build: build,
  };

});
