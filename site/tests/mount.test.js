"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const comments = require("../comments.js");

const CONTEXT = {
  isScene: true,
  owner: "o",
  repo: "r",
  commentsLabel: "comment",
  pageId: "scene:s/c/00_x",
  sceneFile: "data/s/c/scenes/00_x.py",
  subjectTitle: "Предмет",
  conspectTitle: "Конспект",
  sceneTitle: "Фрагмент",
  pageUrl: "https://example.test/#/subject/s/c/00_x",
};

function makeContainer() {
  const listeners = {};
  return {
    innerHTML: "",
    listeners: listeners,
    addEventListener: function (type, listener) {
      listeners[type] = listener;
    },
    removeEventListener: function (type, listener) {
      if (listeners[type] === listener) {
        delete listeners[type];
      }
    },
  };
}

function emptyResult(cached) {
  return {
    issues: [],
    truncated: { search: false, issues: false, comments: false },
    fetchedAt: "2027-01-01T12:00:00Z",
    cached: Boolean(cached),
  };
}

function tick() {
  return new Promise(function (resolve) {
    setImmediate(resolve);
  });
}

test("mount: рендерит состояние загрузки и затем пустой список; Обновить идёт с fresh", async () => {
  const container = makeContainer();
  const calls = [];
  const client = {
    getSceneComments: function (context, options) {
      calls.push({ context: context, options: options });
      return Promise.resolve(emptyResult(options && options.fresh));
    },
  };

  const widget = comments.mount(container, { context: CONTEXT, client: client });
  assert.match(container.innerHTML, /Загружаем комментарии…/);
  await tick();
  assert.match(container.innerHTML, /Комментариев пока нет/);
  assert.equal(calls.length, 1);
  assert.equal(Boolean(calls[0].options.fresh), false);

  // Кнопка «Обновить» должна запросить GitHub с обходом кеша.
  assert.equal(typeof container.listeners.click, "function");
  const button = {
    getAttribute: function (name) {
      return name === "data-comments-action" ? "refresh" : null;
    },
    parentNode: container,
  };
  let prevented = false;
  container.listeners.click({
    target: button,
    preventDefault: function () {
      prevented = true;
    },
  });
  assert.equal(prevented, true);
  assert.match(container.innerHTML, /Загружаем комментарии…/);
  await tick();
  assert.equal(calls.length, 2);
  assert.equal(calls[1].options.fresh, true);
  assert.match(container.innerHTML, /Комментариев пока нет/);

  widget.destroy();
  assert.equal(container.innerHTML, "");
  assert.equal(container.listeners.click, undefined);
});

test("mount: destroy отменяет устаревший ответ и не трогает DOM", async () => {
  const container = makeContainer();
  let resolveRequest;
  let observedOptions = null;
  const client = {
    getSceneComments: function (context, options) {
      observedOptions = options;
      return new Promise(function (resolve) {
        resolveRequest = resolve;
      });
    },
  };

  const widget = comments.mount(container, { context: CONTEXT, client: client });
  assert.ok(observedOptions.signal, "ожидается AbortSignal для отмены запроса");
  assert.equal(observedOptions.signal.aborted, false);
  widget.destroy();
  assert.equal(observedOptions.signal.aborted, true);
  assert.equal(container.innerHTML, "");

  resolveRequest(emptyResult(false));
  await tick();
  assert.equal(container.innerHTML, "");
});

test("mount: локальный черновик и не-фрагмент не монтируются и не запрашивают GitHub", () => {
  const container = makeContainer();
  let calls = 0;
  const client = {
    getSceneComments: function () {
      calls += 1;
      return Promise.resolve(emptyResult(false));
    },
  };

  const localWidget = comments.mount(container, {
    context: Object.assign({}, CONTEXT, { local: true }),
    client: client,
  });
  localWidget.destroy();
  assert.equal(calls, 0);
  assert.equal(container.innerHTML, "");

  const noContextWidget = comments.mount(container, { client: client });
  noContextWidget.destroy();
  assert.equal(calls, 0);
  assert.equal(container.innerHTML, "");
});

test("mount: onUpdate сообщает результат загрузки и обновления, ошибка — null", async () => {
  const updates = [];
  const container = makeContainer();
  let fail = false;
  const client = {
    getSceneComments: function () {
      return fail
        ? Promise.reject(Object.assign(new Error("offline"), { kind: "network" }))
        : Promise.resolve(emptyResult(false));
    },
  };
  const widget = comments.mount(container, {
    context: CONTEXT,
    client: client,
    onUpdate: function (result, error, fresh) {
      updates.push({ count: result ? result.issues.length : null, error: error || null, fresh: fresh });
    },
  });

  await tick();
  assert.deepEqual(updates, [{ count: 0, error: null, fresh: false }]);
  assert.match(container.innerHTML, /Комментариев пока нет/);

  // «Обновить» с ошибкой: наружу уходит null, а в разметке — состояние ошибки,
  // поэтому страница сохраняет прошлое значение, а не ставит ложный 0.
  fail = true;
  container.listeners.click({
    target: {
      getAttribute: function (name) {
        return name === "data-comments-action" ? "refresh" : null;
      },
      parentNode: container,
    },
    preventDefault: function () {},
  });
  await tick();
  assert.equal(updates.length, 2);
  assert.equal(updates[1].count, null);
  assert.equal(updates[1].error.kind, "network");
  assert.equal(updates[1].fresh, true);

  widget.destroy();
});
