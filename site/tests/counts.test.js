"use strict";

// Счётчики комментариев: общий индекс репозитория строится одним поисковым
// запросом, только верхние Issues, кеш с TTL; агрегаты — по полному индексу.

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
    indexPageLimit: 5,
    issuesLimit: 10,
    perPage: 100,
  },
};

function readSite(name) {
  return fs.readFileSync(path.join(SITE, name), "utf8");
}

function makeStorage() {
  const values = new Map();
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

function issueBody(sceneFile, pageId) {
  const lines = ["**Фрагмент:** `" + sceneFile + "`", "**Конспект:** Конспект", "", "Текст комментария."];
  if (pageId) {
    lines.push("<!-- learning-comments:page_id=" + pageId + " -->");
  }
  return lines.join("\n");
}

function indexIssue(number, sceneFile, pageId, labels) {
  return {
    number: number,
    title: "[comment] Тема " + number,
    body: issueBody(sceneFile, pageId),
    labels: (labels || ["comment"]).map(function (name) {
      return { name: name, color: "ededed" };
    }),
    state: "open",
    html_url: "https://github.com/o/r/issues/" + number,
    user: { login: "user" + number },
    created_at: "2026-01-01T10:00:00Z",
    updated_at: "2026-01-01T10:00:00Z",
    comments: 0,
    reactions: {},
  };
}

// Одна страница поиска: items и, если нужно, Link rel=next.
function searchPage(items, nextPage) {
  const page = { items: items };
  if (nextPage) {
    page.link =
      '<https://api.github.com/search/issues?q=x&per_page=100&page=' + nextPage + '>; rel="next"';
  }
  return page;
}

function makeIndexFetch(pages) {
  const calls = [];
  async function fetchImpl(url) {
    calls.push(String(url));
    const parsed = new URL(url);
    if (parsed.pathname !== "/search/issues") {
      throw new Error("неожиданный запрос: " + url);
    }
    const number = Number(parsed.searchParams.get("page") || "1");
    const page = pages[number - 1] || { items: [] };
    return {
      status: 200,
      ok: true,
      headers: page.link ? { link: page.link } : {},
      json: async function () {
        return {
          total_count: page.items.length,
          incomplete_results: false,
          items: page.items,
        };
      },
      text: async function () {
        return "{}";
      },
    };
  }
  return { fetchImpl: fetchImpl, calls: calls };
}

function makeClient(options) {
  const settings = Object.assign(
    {
      owner: "o",
      repo: "r",
      commentsLabel: "comment",
      perPage: 100,
      indexPageLimit: 5,
      cacheTtlMs: TTL,
      storage: makeStorage(),
      now: function () {
        return NOW;
      },
    },
    options || {}
  );
  if (!settings.fetchImpl) {
    settings.fetchImpl = function () {
      throw new Error("сеть в этом тесте не нужна");
    };
  }
  return comments.createCommentsClient(settings);
}

function makeReader(storage) {
  const fetches = [];
  const reader = comments.createCommentIndexReader(CONFIG, {
    storage: storage,
    now: function () {
      return NOW;
    },
    fetchImpl: function (url) {
      fetches.push(String(url));
      throw new Error("счётчики не должны ходить в сеть при чтении");
    },
  });
  return { reader: reader, fetches: fetches };
}

const SCENE_A = "data/s/first/scenes/00_first.py";
const SCENE_B = "data/s/first/scenes/01_second.py";
const SCENE_C = "data/s/second/scenes/00_third.py";
const PAGE_A = "scene:s/first/00_first";
const PAGE_B = "scene:s/first/01_second";
const PAGE_C = "scene:s/second/00_third";

function makeData() {
  const firstScene = { id: "00_first", file: SCENE_A, title: "Первый" };
  const secondScene = { id: "01_second", file: SCENE_B, title: "Второй" };
  const thirdScene = { id: "00_third", file: SCENE_C, title: "Третий" };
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

function indexIssues() {
  return [
    // Оба ключа: считается один раз (pageIds + files − pairs).
    indexIssue(1, SCENE_A, PAGE_A),
    indexIssue(2, SCENE_A, PAGE_A),
    // Старый формат: только путь.
    indexIssue(3, SCENE_B, ""),
    // Переименованный фрагмент: путь старый, page_id прежний.
    indexIssue(4, "data/s/second/scenes/00_old.py", PAGE_C),
    // Без привязки к фрагменту — в индекс не входит.
    Object.assign(indexIssue(5, "", ""), { body: "Просто комментарий без привязки." }),
    // Не Issue / не та метка — не входят.
    Object.assign(indexIssue(6, SCENE_B, PAGE_B), { pull_request: { url: "x" } }),
    indexIssue(7, SCENE_B, PAGE_B, ["bug"]),
  ];
}

async function seedIndex(storage, extra) {
  const harness = makeIndexFetch([searchPage(indexIssues())]);
  const client = makeClient(Object.assign({ storage: storage, fetchImpl: harness.fetchImpl }, extra || {}));
  const entry = await client.loadCommentIndex();
  return { entry: entry, calls: harness.calls };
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

test("индекс: один поисковый запрос даёт счётчики всех фрагментов", async () => {
  const storage = makeStorage();
  const seeded = await seedIndex(storage);
  const client = makeClient({ storage: storage });

  // Ровно один запрос, только Search API: детали и ответы не запрашивались.
  assert.equal(seeded.calls.length, 1);
  assert.equal(seeded.calls[0].indexOf("/search/issues") !== -1, true);
  assert.equal(seeded.entry.complete, true);
  assert.equal(seeded.entry.total, 4);

  assert.equal(client.indexedCount(PAGE_A, SCENE_A), 2);
  assert.equal(client.indexedCount(PAGE_B, SCENE_B), 1);
  assert.equal(client.indexedCount(PAGE_C, SCENE_C), 1);
  // Полный индекс знает и нули.
  assert.equal(client.indexedCount("scene:s/other/00_x", "data/s/other/scenes/00_x.py"), 0);
});

test("индекс: новый клиент читает кеш без сети, TTL и fresh работают как раньше", async () => {
  let current = NOW;
  const storage = makeStorage();
  const harness = makeIndexFetch([searchPage(indexIssues())]);
  const client = makeClient({
    storage: storage,
    fetchImpl: harness.fetchImpl,
    now: function () {
      return current;
    },
  });
  await client.loadCommentIndex();
  assert.equal(harness.calls.length, 1);

  // Второй клиент с тем же хранилищем не делает запросов.
  const second = makeClient({
    storage: storage,
    fetchImpl: function () {
      throw new Error("не должен вызываться");
    },
    now: function () {
      return current;
    },
  });
  assert.ok(second.readCommentIndex());
  assert.equal(second.indexedCount(PAGE_A, SCENE_A), 2);
  assert.equal(harness.calls.length, 1);

  // В пределах TTL кеш отдаётся без запроса.
  await client.loadCommentIndex();
  assert.equal(harness.calls.length, 1);

  // После TTL — новый запрос; fresh обходит кеш.
  current += TTL + 1;
  await client.loadCommentIndex();
  assert.equal(harness.calls.length, 2);
  await client.loadCommentIndex({ fresh: true });
  assert.equal(harness.calls.length, 3);
});

test("индекс: обрезка по страницам — неполный индекс, счётчики скрыты", async () => {
  const storage = makeStorage();
  const harness = makeIndexFetch([searchPage(indexIssues(), 2)]);
  const client = makeClient({ storage: storage, fetchImpl: harness.fetchImpl, indexPageLimit: 1 });
  const entry = await client.loadCommentIndex();

  assert.equal(entry.complete, false);
  assert.equal(client.indexedCount(PAGE_A, SCENE_A), null);
});

test("индекс: ошибка сети не затирает прошлый кеш и не даёт ложный 0", async () => {
  let current = NOW;
  let fail = false;
  const storage = makeStorage();
  const harness = makeIndexFetch([searchPage(indexIssues())]);
  const client = makeClient({
    storage: storage,
    fetchImpl: function (url, init) {
      if (fail) {
        throw new TypeError("offline");
      }
      return harness.fetchImpl(url, init);
    },
    now: function () {
      return current;
    },
  });
  await client.loadCommentIndex();
  assert.equal(client.indexedCount(PAGE_A, SCENE_A), 2);

  fail = true;
  current += TTL + 1;
  await assert.rejects(client.loadCommentIndex(), function (error) {
    assert.equal(error.kind, "network");
    return true;
  });
  assert.ok(client.readCommentIndex());
  assert.equal(client.indexedCount(PAGE_A, SCENE_A), 2);
});

test("индекс: incomplete_results от Search API — неполный индекс", async () => {
  const storage = makeStorage();
  const client = makeClient({
    storage: storage,
    fetchImpl: async function () {
      return {
        status: 200,
        ok: true,
        headers: {},
        json: async function () {
          return { total_count: 4, incomplete_results: true, items: indexIssues() };
        },
        text: async function () {
          return "{}";
        },
      };
    },
  });
  const entry = await client.loadCommentIndex();
  assert.equal(entry.complete, false);
  assert.equal(client.indexedCount(PAGE_A, SCENE_A), null);
});

test("reader: count и агрегаты по полному индексу; пустой индекс — нули", async () => {
  const data = makeData();
  const storage = makeStorage();
  await seedIndex(storage);
  const made = makeReader(storage);

  assert.equal(made.reader.count(data.subject, data.conspectFirst, data.firstScene), 2);
  assert.equal(made.reader.count(data.subject, data.conspectFirst, data.secondScene), 1);
  assert.equal(made.reader.count(data.subject, data.conspectSecond, data.thirdScene), 1);
  assert.equal(made.reader.total(data.subject, [data.conspectFirst]), 3);
  assert.equal(made.reader.total(data.subject, data.subject.conspectuses), 4);
  assert.equal(made.reader.totalAll([data.subject]), 4);
  assert.deepEqual(made.fetches, []);

  // Пустой индекс (в репозитории нет комментариев) — валидные нули.
  const emptyStorage = makeStorage();
  const emptyHarness = makeIndexFetch([searchPage([])]);
  await makeClient({ storage: emptyStorage, fetchImpl: emptyHarness.fetchImpl }).loadCommentIndex();
  const empty = makeReader(emptyStorage);
  assert.equal(empty.reader.count(data.subject, data.conspectFirst, data.firstScene), 0);
  assert.equal(empty.reader.total(data.subject, [data.conspectFirst]), 0);
  assert.equal(empty.reader.totalAll([data.subject]), 0);
});

test("reader: без индекса и при неполном индексе числа нет, а не 0", async () => {
  const data = makeData();
  const storage = makeStorage();
  const made = makeReader(storage);

  assert.equal(made.reader.count(data.subject, data.conspectFirst, data.firstScene), null);
  assert.equal(made.reader.total(data.subject, [data.conspectFirst]), null);
  assert.equal(made.reader.totalAll([data.subject]), null);

  const harness = makeIndexFetch([searchPage(indexIssues(), 2)]);
  await makeClient({ storage: storage, fetchImpl: harness.fetchImpl, indexPageLimit: 1 }).loadCommentIndex();
  assert.equal(made.reader.count(data.subject, data.conspectFirst, data.firstScene), null);
  assert.equal(made.reader.totalAll([data.subject]), null);
});

test("reader: локальные черновики не дают счётчик и не блокируют агрегат", async () => {
  const data = makeData();
  const storage = makeStorage();
  await seedIndex(storage);
  const made = makeReader(storage);

  const localScene = { id: "local-1", file: "data/s/first/scenes/99_local.py", local: true };
  const localConspect = { id: "local-2", dir: "data/s/local-2", local: true, scenes: [] };
  const localSubject = { id: "local-3", local: true, conspectuses: [] };

  assert.equal(made.reader.count(data.subject, data.conspectFirst, localScene), null);
  assert.equal(made.reader.count(data.subject, localConspect, data.firstScene), null);
  assert.equal(made.reader.count(localSubject, data.conspectFirst, data.firstScene), null);

  assert.equal(
    made.reader.total(data.subject, [{ id: "first", dir: "data/s/first", scenes: [data.firstScene, localScene] }]),
    2
  );
  assert.equal(made.reader.total(data.subject, [localConspect]), null);
  assert.equal(made.reader.total(localSubject, [data.conspectFirst]), null);
});

test("reader: ключ индекса — исходные page_id и файл, а не effective id", async () => {
  const data = makeData();
  const storage = makeStorage();
  await seedIndex(storage);
  const made = makeReader(storage);

  // Локальная перестановка меняет префикс (effective id), но не page_id.
  const scene = Object.assign({}, data.firstScene, { _orderPrefix: "07_" });
  assert.equal(made.reader.count(data.subject, data.conspectFirst, scene), 2);
  // Другой id и файл — другой фрагмент, для него комментариев нет.
  assert.equal(
    made.reader.count(
      data.subject,
      data.conspectFirst,
      Object.assign({}, scene, { id: "01_other", file: "data/s/first/scenes/01_other.py" })
    ),
    0
  );
});

test("reader: без настроек репозитория счётчики просто отсутствуют", () => {
  const data = makeData();
  const reader = comments.createCommentIndexReader({}, { storage: makeStorage() });
  assert.equal(reader.read(), null);
  assert.equal(reader.count(data.subject, data.conspectFirst, data.firstScene), null);
  assert.equal(reader.totalAll([data.subject]), null);
});

test("app.js: счётчики стоят во всех пяти местах и читают только индекс", () => {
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
  assert.match(home, /data-comments-subject=/);

  // 2. Страница предмета: счётчик конспекта в той же строке, что и статус.
  const subject = body("renderSubject");
  assert.match(subject, /STATUS_LABELS\[effectiveStatus\(conspect\)\]/);
  assert.match(subject, /renderMetaComments\(cachedConspectComments\(subject, conspect\)\)/);
  assert.match(subject, /data-comments-conspect=/);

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
  assert.match(stat, /class="stat stat-comments" id="stats-comments"/);
  assert.match(stat, /plural\(total, "комментарий", "комментария", "комментариев"\)/);

  // Счётчики читают только индекс: ни запросов, ни прямого доступа к хранилищу.
  for (const name of ["commentsCounts", "cachedSceneComments", "cachedConspectComments", "cachedSubjectComments", "cachedAllComments"]) {
    const source = body(name);
    assert.equal(/\bfetch\s*\(/.test(source), false, name + " не должен вызывать fetch");
    assert.equal(/sessionStorage|localStorage/.test(source), false, name + " не должен читать хранилище сам");
  }
  assert.match(body("commentsCounts"), /createCommentIndexReader/);

  // Индекс запрашивается один раз за загрузку страницы со счётчиками и
  // обновляется на месте после ответа; на странице фрагмента — плашкой.
  const route = body("renderRoute");
  assert.equal((route.match(/ensureCommentsIndex\(\)/g) || []).length, 3);
  assert.match(route, /registerSceneBadgeCounter\(subject, conspect, scene\)/);
  assert.match(app, /resetCommentCounters\(\);/);
  assert.match(app, /function refreshCommentCounters\(\)/);
  assert.match(app, /function reloadCommentsIndex\(fresh\)/);
  assert.match(app, /onUpdate: function \(result, error, fresh\) \{/);
  assert.equal(/createCachedCountReader/.test(readSite("comments.js") + app), false);
});

test("style.css: правый край счётчика задан flex-правилом, а не text-align", () => {
  const css = readSite("style.css");
  assert.match(css, /\.card \.card-meta \{[^}]*display: flex;/);
  assert.match(css, /\.meta-comments \{[^}]*margin-left: auto;/);
  assert.match(css, /\.meta-comments \{[^}]*flex: 0 0 auto;/);
  assert.match(css, /\.meta-comments \{[^}]*white-space: nowrap;/);
});
