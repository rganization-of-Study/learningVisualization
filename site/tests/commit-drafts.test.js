"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SITE = path.resolve(__dirname, "..");
const REAL_DIR = "data/mathematics/limits";
const REAL_SCENE_FILE = REAL_DIR + "/scenes/00_limit.py";
const LOCAL_SUBJECT = "local-1";
const LOCAL_CONSPECT_DIR = "data/mathematics/local-1";

function patchApi() {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(SITE, "patch.js"), "utf8"), sandbox, {
    filename: "site/patch.js",
  });
  return sandbox.window.LEARNING_PATCH;
}

function sceneCode(className) {
  return (
    '"""Фрагмент."""\n\nfrom manim import *\n\nSCENE_META = {\n' +
    '    "title": "Фрагмент",\n' +
    '    "summary": "Кратко.",\n' +
    "}\n\n\nclass " + className + "(Scene):\n    def construct(self):\n        pass\n"
  );
}

const BASE = {
  schema: 1,
  subjects: [
    {
      id: "mathematics",
      dir: "data/mathematics",
      title: "Математика",
      description: "",
      conspectuses: [
        {
          id: "limits",
          dir: REAL_DIR,
          title: "Пределы",
          description: "",
          status: "draft",
          tags: [],
          scenes: [
            {
              id: "00_limit",
              file: REAL_SCENE_FILE,
              class: "LimitScene",
              title: "Предел",
              summary: "Кратко.",
              narration: "",
              code: sceneCode("LimitScene"),
            },
          ],
        },
      ],
    },
  ],
};

function plan(api, edits, excluded) {
  return api.plan({
    base: BASE,
    edits: edits || {},
    excluded: excluded || {},
    config: { owner: "o", repo: "r", branch: "main" },
  });
}

function paths(result) {
  return Array.from(result.files, function (file) {
    return file.path;
  }).sort();
}

function localSubject(description) {
  return {
    id: LOCAL_SUBJECT,
    title: "Новый предмет",
    description: description === undefined ? "Описание предмета." : description,
  };
}

function localConspect(subjectId, id, description) {
  return {
    subjectId: subjectId,
    id: id || "local-1",
    title: "Новый конспект",
    description:
      description === undefined ? "Описание черновика." : description,
  };
}

test("черновик фрагмента без кода: патча нет, но кнопка коммита видна и объясняет отказ", () => {
  const api = patchApi();
  const result = plan(api, {
    localScenes: {
      [REAL_DIR]: [{ id: "00_draft", title: "Новый фрагмент", code: "" }],
    },
  });

  assert.equal(result.files.length, 0);
  assert.ok(
    result.skipped.some(function (message) {
      return /SCENE_META/.test(message) && /check_data\.py/.test(message);
    }),
    "должна быть причина про SCENE_META и check_data.py"
  );
  const state = api.commitPlanState(result);
  assert.equal(state.files, 0);
  assert.equal(state.localOnly, 0);
  assert.ok(state.skipped > 0);
  assert.equal(state.visible, true);
});

test("черновик конспекта в реальном предмете: «нет фрагментов», а не «неверный предмет»", () => {
  const api = patchApi();
  const result = plan(api, {
    localConspects: {
      [LOCAL_CONSPECT_DIR]: localConspect("mathematics"),
    },
  });

  assert.equal(result.files.length, 0);
  assert.ok(
    !result.skipped.some(function (message) {
      return /неверный предмет/.test(message);
    }),
    "mathematics — валидный kebab-case id существующего предмета"
  );
  assert.ok(
    result.skipped.some(function (message) {
      return /нет ни одного валидного фрагмента/.test(message);
    }),
    "пустой конспект должен объясняться отсутствием сцен"
  );
  assert.ok(
    result.warnings.some(function (message) {
      return /README\.md/.test(message);
    })
  );
  const state = api.commitPlanState(result);
  assert.equal(state.files, 0);
  assert.equal(state.skipped, 1);
  assert.equal(state.visible, true);
});

test("фрагмент пропущенного конспекта ссылается на родителя, а не на отсутствие конспекта", () => {
  const api = patchApi();
  const result = plan(api, {
    localConspects: {
      [LOCAL_CONSPECT_DIR]: localConspect("mathematics", "local-1", ""),
    },
    localScenes: {
      [LOCAL_CONSPECT_DIR]: [
        { id: "00_draft", title: "Новый фрагмент", code: sceneCode("DraftScene") },
      ],
    },
  });

  assert.equal(result.files.length, 0);
  assert.ok(
    result.skipped.some(function (message) {
      return /Черновик конспекта «Новый конспект» пропущен: не заполнено описание/.test(message);
    })
  );
  assert.ok(
    result.skipped.some(function (message) {
      return /Черновик фрагмента «Новый фрагмент» пропущен: родительский конспект пропущен/.test(
        message
      );
    })
  );
  assert.ok(
    !result.skipped.some(function (message) {
      return message.indexOf("конспект " + LOCAL_CONSPECT_DIR + " не найден") !== -1;
    }),
    "не должно быть ложного «конспект … не найден»"
  );
  assert.ok(
    !result.skipped.some(function (message) {
      return /SCENE_META/.test(message);
    }),
    "валидный фрагмент не проверяется дальше пропущенного родителя"
  );
  assert.equal(result.skipped.length, 2);
  const state = api.commitPlanState(result);
  assert.equal(state.files, 0);
  assert.equal(state.skipped, 2);
  assert.equal(state.visible, true);

  const orphan = plan(api, {
    localScenes: {
      [LOCAL_CONSPECT_DIR]: [
        { id: "00_draft", title: "Новый фрагмент", code: sceneCode("DraftScene") },
      ],
    },
  });
  assert.ok(
    orphan.skipped.some(function (message) {
      return message.indexOf("конспект " + LOCAL_CONSPECT_DIR + " не найден") !== -1;
    }),
    "без записи конспекта сообщение «не найден» остаётся"
  );
});

test("черновик конспекта в реальном предмете с валидным фрагментом становится патчем", async () => {
  const api = patchApi();
  const result = plan(api, {
    localConspects: {
      [LOCAL_CONSPECT_DIR]: localConspect("mathematics"),
    },
    localScenes: {
      [LOCAL_CONSPECT_DIR]: [
        { id: "00_draft", title: "Новый фрагмент", code: sceneCode("DraftScene") },
      ],
    },
  });

  assert.deepEqual(paths(result), [
    LOCAL_CONSPECT_DIR + "/conspect.json",
    LOCAL_CONSPECT_DIR + "/scenes/00_draft.py",
  ]);
  assert.ok(
    result.files.every(function (file) {
      return file.status === "added";
    })
  );
  assert.equal(result.skipped.length, 0);

  const subject = result.subjects.filter(function (item) {
    return item.id === "mathematics";
  })[0];
  assert.ok(subject, "реальный предмет остаётся в плане");
  assert.equal(subject.local, false);
  const conspect = subject.conspects.filter(function (item) {
    return item.dir === LOCAL_CONSPECT_DIR;
  })[0];
  assert.ok(conspect && conspect.local);
  assert.equal(conspect.status, "draft");
  assert.deepEqual(Array.from(conspect.tags), []);
  assert.equal(conspect.scenes.length, 1);
  assert.equal(conspect.scenes[0].title, "Фрагмент");

  const report = await api.build(result);
  const reportPaths = Array.from(report.files, function (file) {
    return file.path;
  });
  assert.ok(reportPaths.indexOf(LOCAL_CONSPECT_DIR + "/conspect.json") !== -1);
  assert.ok(reportPaths.indexOf(LOCAL_CONSPECT_DIR + "/scenes/00_draft.py") !== -1);
  assert.ok(reportPaths.indexOf("site/data.js") !== -1);
  assert.equal(
    api.commitPlanState(result).files,
    2,
    "оба новых файла входят в план"
  );
});

test("новый предмет с пустым описанием пропущен, но кнопка коммита видна", () => {
  const api = patchApi();
  const result = plan(api, {
    localSubjects: {
      [LOCAL_SUBJECT]: localSubject(""),
    },
  });

  assert.equal(result.files.length, 0);
  assert.ok(
    result.skipped.some(function (message) {
      return /не заполнено описание/.test(message) && /check_data\.py/.test(message);
    }),
    "пустое описание предмета не должно давать невалидный subject.json"
  );
  const state = api.commitPlanState(result);
  assert.equal(state.files, 0);
  assert.ok(state.skipped > 0);
  assert.equal(state.visible, true);
});

test("новый предмет с заполненным описанием коммитабелен", () => {
  const api = patchApi();
  const result = plan(api, {
    localSubjects: {
      [LOCAL_SUBJECT]: localSubject(),
    },
  });

  assert.deepEqual(paths(result), ["data/local-1/subject.json"]);
  assert.equal(result.files[0].status, "added");
  assert.equal(result.files[0].jsonKind, "subject");
  assert.deepEqual(Object.assign({}, result.files[0].desired), {
    title: "Новый предмет",
    description: "Описание предмета.",
  });
  assert.equal(result.skipped.length, 0);
  const state = api.commitPlanState(result);
  assert.equal(state.files, 1);
  assert.equal(state.visible, true);
});

test("новый предмет → новый конспект → пустой фрагмент: патч только с предметом, причина видна", () => {
  const api = patchApi();
  const conspectDir = "data/local-1/local-1";
  const result = plan(api, {
    localSubjects: {
      [LOCAL_SUBJECT]: localSubject(),
    },
    localConspects: {
      [conspectDir]: localConspect(LOCAL_SUBJECT),
    },
    localScenes: {
      [conspectDir]: [{ id: "00_draft", title: "Новый фрагмент", code: "" }],
    },
  });

  assert.deepEqual(paths(result), ["data/local-1/subject.json"]);
  assert.ok(
    result.skipped.some(function (message) {
      return /SCENE_META/.test(message);
    })
  );
  assert.ok(
    result.skipped.some(function (message) {
      return /нет ни одного валидного фрагмента/.test(message);
    })
  );
  assert.ok(
    result.warnings.some(function (message) {
      return /README\.md/.test(message);
    })
  );
  const state = api.commitPlanState(result);
  assert.equal(state.files, 1);
  assert.equal(state.skipped, 2);
  assert.equal(state.visible, true);
});

test("новый предмет → новый конспект → новый фрагмент совсем без описаний: файлов нет, кнопка видна", () => {
  const api = patchApi();
  const conspectDir = "data/local-1/local-1";
  const result = plan(api, {
    localSubjects: {
      [LOCAL_SUBJECT]: localSubject(""),
    },
    localConspects: {
      [conspectDir]: localConspect(LOCAL_SUBJECT, "local-1", ""),
    },
    localScenes: {
      [conspectDir]: [{ id: "00_draft", title: "Новый фрагмент", code: "" }],
    },
  });

  assert.equal(result.files.length, 0);
  assert.ok(
    result.skipped.some(function (message) {
      return /Локальный предмет/.test(message) && /не заполнено описание/.test(message);
    })
  );
  const state = api.commitPlanState(result);
  assert.equal(state.files, 0);
  assert.equal(state.skipped, 3);
  assert.equal(state.visible, true);
});

test("новый предмет → новый конспект → валидный фрагмент даёт три файла", () => {
  const api = patchApi();
  const conspectDir = "data/local-1/local-1";
  const result = plan(api, {
    localSubjects: {
      [LOCAL_SUBJECT]: localSubject(),
    },
    localConspects: {
      [conspectDir]: localConspect(LOCAL_SUBJECT),
    },
    localScenes: {
      [conspectDir]: [
        { id: "00_draft", title: "Новый фрагмент", code: sceneCode("DraftScene") },
      ],
    },
  });

  assert.deepEqual(paths(result), [
    "data/local-1/local-1/conspect.json",
    "data/local-1/local-1/scenes/00_draft.py",
    "data/local-1/subject.json",
  ]);
  assert.equal(result.skipped.length, 0);
  const state = api.commitPlanState(result);
  assert.equal(state.files, 3);
  assert.equal(state.visible, true);
});

test("commitPlanState: пустой план и оформление кнопку не показывают, локальные правки — показывают", () => {
  const api = patchApi();

  const empty = plan(api, {}, { presentation: true });
  assert.equal(api.commitPlanState(empty).visible, false);
  assert.equal(api.commitPlanState(null).visible, false);

  const localOnly = plan(api, {}, { removedScenes: { [REAL_DIR]: [REAL_SCENE_FILE] } });
  const localState = api.commitPlanState(localOnly);
  assert.equal(localState.files, 0);
  assert.equal(localState.localOnly, 1);
  assert.equal(localState.visible, true);

  const skipped = plan(api, {
    localConspects: { [LOCAL_CONSPECT_DIR]: localConspect("mathematics") },
  });
  const skippedState = api.commitPlanState(skipped);
  assert.equal(skippedState.files, 0);
  assert.equal(skippedState.localOnly, 0);
  assert.ok(skippedState.skipped > 0);
  assert.equal(skippedState.visible, true);
});
