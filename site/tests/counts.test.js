"use strict";

// Счётчики комментариев: только верхние Issues, только из кеша прошлого
// обновления, без сети; агрегаты — только при полном кеше.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const comments = require("../comments.js");

const SITE = path.resolve(__dirname, "..");
const NOW = Date.UTC(2027, 0, 1, 12, 0, 0);
const TTL = 5 * 60 * 1000;
const CONFIG = {
  owner: "o",
  repo: "r",
  commentsLabel: "comment",
  comments: {
    cacheTtlMs: TTL,
    searchPageLimit: 2,
    commentsPageLimit: 2,
    issuesLimit: 10,
    perPage: 100,
  },
};

function readSite(name) {
  return fs.readFileSync(path.join(SITE, name), "utf8");
}

function makeStorage(initial) {
  const values = new Map(initial || []);
  return {
    getItem: function (key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem: function (key, value) {
      values.set(key, String(value));
    },
    removeItem: function (key) {
      values.delete(key);
    },
    keys: function () {
      return Array.from(values.keys());
    },
  };
}

// Ключ кеша берётся у настоящего клиента: счётчик обязан читать те же
// записи, что пишет виджет.
function cacheKeyFor(pageId, sceneFile) {
  const client = comments.createCommentsClient({
    owner: CONFIG.owner,
    repo: CONFIG.repo,
    commentsLabel: CONFIG.commentsLabel,
    fetchImpl: function () {
      throw new Error("в этом тесте сеть запрещена");
    },
    storage: makeStorage(),
  });
  return client.cacheKey({ pageId: pageId, sceneFile: sceneFile });
}

// Пустой результат — валидный 0; ответы лежат в `comments` и в счётчик
// верхних комментариев не входят.
function seed(storage, pageId, sceneFile, topLevel, storedAt) {
  const issues = [];
  for (let index = 0; index < topLevel; index += 1) {
    issues.push({
      number: 100 + index,
      title: "[comment] Тема " + index,
      body: "**Фрагмент:** `" + sceneFile + "`",
      labels: [{ name: "comment" }],
      state: "open",
      html_url: "https://github.com/o/r/issues/" + (100 + index),
      user: { login: "user" + index },
      created_at: "2026-01-01T10:00:00Z",
      updated_at: "2026-01-01T10:00:00Z",
      comments: [{ id: index * 10 + 1 }, { id: index * 10 + 2 }],
      reactions: {},
    });
  }
  storage.setItem(
    cacheKeyFor(pageId, sceneFile),
    JSON.stringify({
      storedAt: storedAt == null ? NOW : storedAt,
      result: {
        issues: issues,
        truncated: { search: false, issues: false, comments: false },
      },
    })
  );
}

function makeData() {
  const firstScene = { id: "00_first", file: "data/s/first/scenes/00_first.py", title: "Первый" };
  const secondScene = { id: "01_second", file: "data/s/first/scenes/01_second.py", title: "Второй" };
  const thirdScene = { id: "00_third", file: "data/s/second/scenes/00_third.py", title: "Третий" };
  const conspectFirst = { id: "first", dir: "data/s/first", scenes: [firstScene, secondScene] };
  const conspectSecond = { id: "second", dir: "data/s/second", scenes: [thirdScene] };
  const subject = { id: "s", dir: "data/s", conspectuses: [conspectFirst, conspectSecond] };
  return {
    subject: subject,
    conspectFirst: conspectFirst,
    conspectSecond: conspectSecond,
    firstScene: firstScene,
    secondScene: secondScene,
    thirdScene: thirdScene,
  };
}

function makeReader(storage) {
  const fetches = [];
  const reader = comments.createCachedCountReader(CONFIG, {
    storage: storage,
    now: function () {
      return NOW;
    },
    fetchImpl: function (url) {
      fetches.push(String(url));
      throw new Error("счётчики не должны ходить в сеть");
    },
  });
  return { reader: reader, fetches: fetches };
}

test("issueCount: считает верхние Issues, а не ответы; пустой результат — 0", () => {
  assert.equal(
    comments.issueCount({
      issues: [
        { number: 1, comments: [{ id: 1 }, { id: 2 }, { id: 3 }] },
        { number: 2, comments: [] },
      ],
    }),
    2
  );
  assert.equal(comments.issueCount({ issues: [] }), 0);
  assert.equal(comments.issueCount(null), null);
  assert.equal(comments.issueCount({}), null);
  assert.equal(comments.issueCount({ issues: "нет" }), null);
});

test("sumCounts: null вместо неполной или пустой суммы", () => {
  assert.equal(comments.sumCounts([2, 0, 3]), 5);
  assert.equal(comments.sumCounts([0]), 0);
  assert.equal(comments.sumCounts([2, null, 3]), null);
  assert.equal(comments.sumCounts([2, undefined]), null);
  assert.equal(comments.sumCounts([]), null);
  assert.equal(comments.sumCounts(null), null);
});

test("reader: без кеша счётчиков нет, с кешем — число и ноль без сети", () => {
  const data = makeData();
  const storage = makeStorage();
  const made = makeReader(storage);

  assert.equal(made.reader.count(data.subject, data.conspectFirst, data.firstScene), null);
  assert.equal(made.reader.total(data.subject, [data.conspectFirst]), null);
  assert.equal(made.reader.totalAll([data.subject]), null);

  // Кеш есть только у одного фрагмента: неполный агрегат не показываем.
  seed(storage, "scene:s/first/00_first", data.firstScene.file, 3);
  assert.equal(made.reader.count(data.subject, data.conspectFirst, data.firstScene), 3);
  assert.equal(made.reader.total(data.subject, [data.conspectFirst]), null);
  assert.equal(made.reader.totalAll([data.subject]), null);

  // Второй фрагмент с пустым результатом дополняет агрегат: 3 + 0 = 3.
  seed(storage, "scene:s/first/01_second", data.secondScene.file, 0);
  assert.equal(made.reader.count(data.subject, data.conspectFirst, data.secondScene), 0);
  assert.equal(made.reader.total(data.subject, [data.conspectFirst]), 3);
  assert.equal(made.reader.total(data.subject, [data.conspectSecond]), null);

  seed(storage, "scene:s/second/00_third", data.thirdScene.file, 2);
  assert.equal(made.reader.totalAll([data.subject]), 5);
  assert.equal(made.reader.total(data.subject, data.subject.conspectuses), 5);

  // Ни одного сетевого запроса за всё время.
  assert.deepEqual(made.fetches, []);
});

test("reader: локальные черновики не дают счётчик и не блокируют агрегат", () => {
  const data = makeData();
  const storage = makeStorage();
  const made = makeReader(storage);
  seed(storage, "scene:s/first/00_first", data.firstScene.file, 4);

  const localScene = { id: "local-1", file: "data/s/first/scenes/99_local.py", local: true };
  const localConspect = { id: "local-2", dir: "data/s/local-2", local: true, scenes: [] };
  const localSubject = { id: "local-3", local: true, conspectuses: [] };

  assert.equal(made.reader.count(data.subject, data.conspectFirst, localScene), null);
  assert.equal(made.reader.count(data.subject, localConspect, data.firstScene), null);
  assert.equal(made.reader.count(localSubject, data.conspectFirst, data.firstScene), null);

  // Черновик в конспекте не мешает сумме реальных фрагментов.
  const mixedScenes = [data.firstScene, localScene];
  assert.equal(
    made.reader.total(data.subject, [{ id: "first", dir: "data/s/first", scenes: mixedScenes }]),
    4
  );
  // Конспект только из черновиков и локальный предмет агрегата не дают.
  assert.equal(made.reader.total(data.subject, [localConspect]), null);
  assert.equal(made.reader.total(localSubject, [data.conspectFirst]), null);
});

test("reader: ключ кеша привязан к исходным page_id и файлу сцены", () => {
  const data = makeData();
  const storage = makeStorage();
  const made = makeReader(storage);
  // Локальная перестановка меняет effective id (префикс), но не page_id.
  const scene = Object.assign({}, data.firstScene, { _orderPrefix: "07_" });
  seed(storage, "scene:s/first/00_first", data.firstScene.file, 2);
  assert.equal(made.reader.count(data.subject, data.conspectFirst, scene), 2);
  // Кеш по другому файлу/странице этому фрагменту не подходит.
  assert.equal(
    made.reader.count(data.subject, data.conspectFirst, Object.assign({}, scene, { id: "01_other" })),
    null
  );
});

test("reader: прошлое значение читается и после TTL, но виджет всё равно обновит кеш", async () => {
  const data = makeData();
  const storage = makeStorage();
  const made = makeReader(storage);
  const expiredAt = NOW - TTL - 60 * 1000;
  seed(storage, "scene:s/first/00_first", data.firstScene.file, 1, expiredAt);

  // TTL не прячет число: счётчику нечем обновить запись без сети.
  assert.equal(made.reader.count(data.subject, data.conspectFirst, data.firstScene), 1);

  // Обычное правило виджета не изменилось: устаревшая запись не отдаётся
  // как кеш и удаляется при чтении.
  const client = comments.createCommentsClient({
    owner: CONFIG.owner,
    repo: CONFIG.repo,
    commentsLabel: CONFIG.commentsLabel,
    cacheTtlMs: TTL,
    now: function () {
      return NOW;
    },
    storage: storage,
    fetchImpl: async function () {
      return {
        status: 200,
        ok: true,
        headers: {},
        json: async function () {
          return { total_count: 0, incomplete_results: false, items: [] };
        },
        text: async function () {
          return "{}";
        },
      };
    },
  });
  const context = { pageId: "scene:s/first/00_first", sceneFile: data.firstScene.file };
  assert.equal(client.peekCache(context), null);
  assert.deepEqual(made.fetches, []);
});

test("reader: без настроек репозитория счётчики просто отсутствуют", () => {
  const data = makeData();
  const reader = comments.createCachedCountReader({}, { storage: makeStorage() });
  assert.equal(reader.count(data.subject, data.conspectFirst, data.firstScene), null);
  assert.equal(reader.totalAll([data.subject]), null);
});

test("app.js: счётчики стоят во всех пяти местах и не ходят в сеть", () => {
  const app = readSite("app.js");

  function body(name) {
    const marker = "function " + name + "(";
    const start = app.indexOf(marker);
    assert.notEqual(start, -1, "в app.js нет " + marker);
    const end = app.indexOf("\n  function ", start + marker.length);
    return app.slice(start, end === -1 ? app.length : end);
  }

  // 1. Главная: счётчик в общей полосе .stats, после фрагментов.
  const home = body("renderHome");
  assert.ok(home.indexOf("plural(counts.scenes") < home.indexOf("renderCommentsStat()"));
  assert.match(home, /renderMetaComments\(cachedSubjectComments\(subject\)\)/);
  assert.match(home, /class="card-meta"><span class="card-meta-text"/);

  // 2. Страница предмета: счётчик конспекта в той же строке, что и статус.
  const subject = body("renderSubject");
  assert.match(subject, /STATUS_LABELS\[effectiveStatus\(conspect\)\]/);
  assert.match(subject, /renderMetaComments\(cachedConspectComments\(subject, conspect\)\)/);

  // 3. Страница конспекта: счётчик фрагмента в строке с путём.
  const conspect = body("renderConspect");
  assert.match(conspect, /scene-meta-path/);
  assert.match(conspect, /renderMetaComments\(cachedSceneComments\(subject, conspect, scene\)\)/);

  // 4. Страница фрагмента: маленькая плашка сразу правее «фрагмент X из Y».
  const scene = body("renderScene");
  assert.ok(scene.indexOf("badge-position") !== -1);
  assert.ok(scene.indexOf("badge-position") < scene.indexOf("renderSceneCommentsBadge(cachedSceneComments"));
  assert.match(scene, /renderSceneCommentsBadge\(cachedSceneComments\(subject, conspect, scene\)\)/);

  // Общая полоса — тот же .stat с подписью и склонением.
  const stat = body("renderCommentsStat");
  assert.match(stat, /class="stat stat-comments"/);
  assert.match(stat, /plural\(total, "комментарий", "комментария", "комментариев"\)/);

  // Счётчики читают только кеш: ни запросов, ни прямого доступа к хранилищу.
  for (const name of ["commentsCounts", "cachedSceneComments", "cachedConspectComments", "cachedSubjectComments", "cachedAllComments"]) {
    const source = body(name);
    assert.equal(/\bfetch\s*\(/.test(source), false, name + " не должен вызывать fetch");
    assert.equal(/sessionStorage|localStorage/.test(source), false, name + " не должен читать хранилище сам");
  }
});

test("style.css: правый край счётчика задан flex-правилом, а не text-align", () => {
  const css = readSite("style.css");
  assert.match(css, /\.card \.card-meta \{[^}]*display: flex;/);
  assert.match(css, /\.meta-comments \{[^}]*margin-left: auto;/);
  assert.match(css, /\.meta-comments \{[^}]*flex: 0 0 auto;/);
  assert.match(css, /\.meta-comments \{[^}]*white-space: nowrap;/);
});
