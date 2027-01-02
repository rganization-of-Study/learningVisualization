/*
 * Точка входа плана: собирает контекст и последовательно проводит
 * предметы, конспекты, сцены и файлы. Сеть не нужна, порядок фаз важен.
 */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module && module.exports) {
    module.exports = factory(require("./plan-context.js"), require("./plan-subjects.js"), require("./plan-conspects.js"), require("./plan-scenes.js"), require("./plan-files.js"), require("./plan-excluded.js"));
  } else {
    var parts = root.LEARNING_PATCH_PARTS || (root.LEARNING_PATCH_PARTS = {});
    parts.plan = factory(parts.planContext, parts.planSubjects, parts.planConspects, parts.planScenes, parts.planFiles, parts.planExcluded);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (contextPart, subjectsPart, conspectsPart, scenesPart, filesPart, excludedPart) {
  "use strict";

  function plan(input, options) {
    var context = contextPart.createPlanContext(input, options);
    subjectsPart.addBaseSubjects(context);
    subjectsPart.addLocalSubjects(context);
    conspectsPart.addBaseConspects(context);
    conspectsPart.addLocalConspects(context);
    scenesPart.addLocalScenes(context);
    scenesPart.dropEmptyLocalConspects(context);
    scenesPart.resolveScenes(context);
    filesPart.collectFiles(context);
    excludedPart.collectExcluded(context.result, context.source.excluded);
    context.result.editCount = context.result.files.length;
    return context.result;
  }

  return {
    plan: plan,
  };

});
