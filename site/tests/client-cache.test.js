"use strict";

// Кеш клиента комментариев: память и storage с TTL, fresh, peekCache
// и явная очистка. Сетевые сценарии — в client-requests.test.js.

const test = require("node:test");
const assert = require("node:assert/strict");
const comments = require("../comments.js");
const {
  BASE,
  CONTEXT,
  makeClient,
  makeGitHubFetch,
  makeStorage,
} = require("./helpers/client-fixtures");

test("клиент: кеш в памяти и storage с TTL, fresh обходит кеш", async () => {
  let current = BASE;
  const storage = makeStorage();
  const first = makeClient({ storage: storage, now: function () { return current; } });

  const freshResult = await first.client.getSceneComments(CONTEXT);
  assert.equal(Boolean(freshResult.cached), false);
  assert.equal(first.calls.length, 7);

  const cachedResult = await first.client.getSceneComments(CONTEXT);
  assert.equal(cachedResult.cached, true);
  assert.equal(first.calls.length, 7);
  assert.deepEqual(cachedResult.issues.map(function (item) { return item.number; }), [5, 9]);

  const refreshed = await first.client.getSceneComments(CONTEXT, { fresh: true });
  assert.equal(Boolean(refreshed.cached), false);
  assert.equal(first.calls.length, 14);

  const cachedAgain = await first.client.getSceneComments(CONTEXT);
  assert.equal(cachedAgain.cached, true);
  assert.equal(first.calls.length, 14);

  // Второй клиент с тем же storage получает данные без сетевых запросов.
  const harness2 = makeGitHubFetch();
  const secondClient = comments.createCommentsClient({
    owner: "o",
    repo: "r",
    commentsLabel: "comment",
    fetchImpl: harness2.fetchImpl,
    storage: storage,
    now: function () { return current; },
  });
  const fromStorage = await secondClient.getSceneComments(CONTEXT);
  assert.equal(fromStorage.cached, true);
  assert.equal(harness2.calls.length, 0);

  // После TTL кеш не отдаётся и выполняется новый сетевой запрос.
  current += comments.DEFAULT_CACHE_TTL_MS + 1;
  const expired = await secondClient.getSceneComments(CONTEXT);
  assert.equal(Boolean(expired.cached), false);
  assert.equal(harness2.calls.length, 7);
});

test("клиент: peekCache читает кеш без сети, clearCache чистит память и storage", async () => {
  const storage = makeStorage();
  const made = makeClient({ storage: storage, storagePrefix: "scenebook" });
  assert.equal(made.client.peekCache(CONTEXT), null);

  const result = await made.client.getSceneComments(CONTEXT);
  assert.equal(Boolean(result.cached), false);
  assert.equal(made.calls.length, 7);

  const peeked = made.client.peekCache(CONTEXT);
  assert.equal(peeked.cached, true);
  assert.deepEqual(peeked.issues.map(function (item) { return item.number; }), [5, 9]);
  assert.equal(made.calls.length, 7);
  assert.ok(storage.keys().length > 0, "после загрузки в storage есть запись");
  assert.ok(storage.keys().every(function (key) {
    return key.indexOf("scenebook.comments.v1:") === 0;
  }));

  made.client.clearCache();
  assert.equal(made.client.peekCache(CONTEXT), null);
  assert.equal(storage.keys().length, 0, "clearCache удаляет записи своего кеша");

  const reloaded = await made.client.getSceneComments(CONTEXT);
  assert.equal(Boolean(reloaded.cached), false);
  assert.equal(made.calls.length, 14);
});

test("клиент: loadSceneComments идёт в сеть мимо кеша и не заполняет его", async () => {
  const made = makeClient();
  const direct = await made.client.loadSceneComments(CONTEXT);
  assert.equal(Boolean(direct.cached), false);
  assert.equal(made.calls.length, 7);
  assert.equal(made.client.peekCache(CONTEXT), null);

  const cached = await made.client.getSceneComments(CONTEXT);
  assert.equal(Boolean(cached.cached), false);
  assert.equal(made.calls.length, 14);
});
