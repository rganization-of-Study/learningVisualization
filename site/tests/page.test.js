"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const comments = require("../comments.js");

test("page_id фрагмента строится из исходных id и стабилен", () => {
  const subject = { id: "radio-materials", title: "Радиоматериалы" };
  const conspect = { id: "module-1-conductors-semiconductors", title: "Проводники" };
  const scene = {
    id: "00_stages_and_classes",
    file: "data/radio-materials/module-1-conductors-semiconductors/scenes/00_stages_and_classes.py",
    title: "Стадии и классы",
    _orderPrefix: "00_",
  };

  assert.equal(
    comments.scenePageId("radio-materials", "module-1-conductors-semiconductors", "00_stages_and_classes"),
    "scene:radio-materials/module-1-conductors-semiconductors/00_stages_and_classes"
  );
  const baseId = comments.pageIdForScene(subject, conspect, scene);
  assert.equal(baseId, "scene:radio-materials/module-1-conductors-semiconductors/00_stages_and_classes");

  // Локальные переименование заголовка, правка id (effective id) и порядок
  // не меняют page_id: он смотрит только на исходный scene.id.
  const changed = Object.assign({}, scene, {
    title: "Другое название",
    _orderPrefix: "11_",
  });
  const changedConspect = Object.assign({}, conspect, { title: "Другое название конспекта" });
  assert.equal(comments.pageIdForScene(subject, changedConspect, changed), baseId);
});

test("createSceneContext: page_id, путь фрагмента и признаки черновика", () => {
  const config = {
    owner: "rganization-of-Study",
    repo: "learningVisualization",
    branch: "main",
    commentsLabel: "comment",
  };
  const context = comments.createSceneContext({
    config,
    subject: { id: "mathematics", title: "Математика" },
    conspect: { id: "limits-introduction", title: "Предел последовательности" },
    scene: { id: "02_definition", file: "data/mathematics/limits-introduction/scenes/02_definition.py", title: "Определение" },
    pageUrl: "https://example.test/#/subject/mathematics/limits-introduction/02_definition",
  });

  assert.equal(context.isScene, true);
  assert.equal(context.local, false);
  assert.equal(context.pageId, "scene:mathematics/limits-introduction/02_definition");
  assert.equal(context.sceneFile, "data/mathematics/limits-introduction/scenes/02_definition.py");
  assert.equal(context.commentsLabel, "comment");
  assert.equal(context.owner, "rganization-of-Study");

  const draft = comments.createSceneContext({
    config,
    subject: { id: "mathematics", title: "Математика" },
    conspect: { id: "limits-introduction", title: "Предел" },
    scene: { id: "03_draft", file: "data/mathematics/limits-introduction/scenes/03_draft.py", title: "Черновик", local: true },
  });
  assert.equal(draft.local, true);
  assert.equal(draft.pageId, "scene:mathematics/limits-introduction/03_draft");
});
