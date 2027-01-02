"use strict";

// Общие заготовки тестов уведомлений: VM-песочница приложения с
// localStorage, фейковый виджет комментариев и IntersectionObserver.

const { loadAppParts } = require("./app-source.js");

function makeStorage(initial) {
  const data = Object.assign({}, initial || {});
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = String(value);
    },
    removeItem(key) {
      delete data[key];
    },
    raw(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
  };
}

function makeSandbox(options) {
  const settings = options || {};
  const storage = settings.storage || makeStorage(settings.initialStorage);
  const timers = settings.timers || null;
  const sandbox = loadAppParts({
    localStorage: storage,
    setTimeout: timers ? timers.setTimeout : function () { return 1; },
    clearTimeout: timers ? timers.clearTimeout : function () {},
  });
  return { sandbox, A: sandbox.LEARNING_APP, storage, timers };
}

// Управляемые таймеры: тест сам решает, когда истекла подсветка.
function makeTimers() {
  const pending = [];
  const cleared = [];
  let nextId = 1;
  return {
    setTimeout(callback, delay) {
      const id = nextId++;
      pending.push({ id, callback, delay });
      return id;
    },
    clearTimeout(id) {
      cleared.push(id);
      const index = pending.findIndex(function (timer) { return timer.id === id; });
      if (index !== -1) {
        pending.splice(index, 1);
      }
    },
    runAll() {
      const timers = pending.splice(0);
      timers.forEach(function (timer) { timer.callback(); });
    },
    pending,
    cleared,
  };
}

function makeData() {
  return {
    subjects: [
      {
        id: "math",
        title: "Математика",
        dir: "data/math",
        conspectuses: [
          {
            id: "limits",
            title: "Пределы",
            dir: "data/math/limits",
            scenes: [
              {
                id: "00_intro",
                file: "data/math/limits/scenes/00_intro.py",
                title: "Введение",
                summary: "",
                narration: "",
                code: "",
              },
              {
                id: "01_limit",
                file: "data/math/limits/scenes/01_limit.py",
                title: "Предел",
                summary: "",
                narration: "",
                code: "",
              },
            ],
          },
        ],
      },
    ],
  };
}

function makeNotification(id, extra) {
  return Object.assign(
    {
      id,
      kind: "issue",
      issueNumber: 5,
      commentId: null,
      pageId: "scene:math/limits/00_intro",
      sceneFile: "data/math/limits/scenes/00_intro.py",
      title: "Issue five",
      author: "user5",
      authorUrl: "https://github.com/user5",
      avatarUrl: "",
      createdAt: "2027-01-01T10:00:00Z",
      updatedAt: "2027-01-01T10:00:00Z",
      url: "https://github.com/study-commons/Scenebook/issues/5",
      text: "Текст комментария.",
    },
    extra || {}
  );
}

function makeObserverNode(id) {
  return {
    _id: id,
    getAttribute(name) {
      return name === "data-notification-id" ? this._id : null;
    },
    getBoundingClientRect() {
      return { top: 10, bottom: 30, left: 10, right: 200, width: 190, height: 20 };
    },
  };
}

// Узел-цель уведомления для проверок подсветки: classList и пересчёт стилей
// есть, но DOM не нужен. classNames — начальные классы (например,
// comment-issue-body у якоря).
function makeHighlightNode(id, classNames) {
  const classes = Array.isArray(classNames) ? classNames.slice() : [];
  return {
    _id: id,
    _classes: classes,
    _scrollCalls: [],
    offsetWidth: 10,
    classList: {
      add(name) {
        if (classes.indexOf(name) === -1) {
          classes.push(name);
        }
      },
      remove(name) {
        const index = classes.indexOf(name);
        if (index !== -1) {
          classes.splice(index, 1);
        }
      },
      contains(name) {
        return classes.indexOf(name) !== -1;
      },
    },
    getAttribute(name) {
      return name === "data-notification-id" ? this._id : null;
    },
    getBoundingClientRect() {
      return { top: 10, bottom: 30, left: 10, right: 200, width: 190, height: 20 };
    },
    scrollIntoView(options) {
      this._scrollCalls.push(options);
    },
  };
}

function makeFakeObserverClass() {
  const instances = [];
  class FakeIntersectionObserver {
    constructor(callback, options) {
      this.callback = callback;
      this.options = options;
      this.observed = [];
      this.disconnected = false;
      instances.push(this);
    }
    observe(node) {
      this.observed.push(node);
    }
    disconnect() {
      this.disconnected = true;
    }
    trigger(entries) {
      this.callback(entries);
    }
  }
  return { FakeIntersectionObserver, instances };
}

function installWidget(sandbox, ids) {
  const nodes = ids.map(makeObserverNode);
  const widget = {
    querySelectorAll(selector) {
      return selector === "[data-notification-id]" ? nodes : [];
    },
    contains(node) {
      return nodes.indexOf(node) !== -1;
    },
  };
  sandbox.document = {
    documentElement: { clientWidth: 800, clientHeight: 600 },
    getElementById(id) {
      return id === "comments-widget" ? widget : null;
    },
  };
  sandbox.innerWidth = 800;
  sandbox.innerHeight = 600;
  sandbox.location = { hash: "#/subject/math/limits/00_intro" };
  return { widget, nodes };
}

// Объекты из VM имеют чужой Object.prototype: для deepEqual приводим их к
// обычным JSON-значениям этой области.
function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

module.exports = {
  makeStorage,
  makeSandbox,
  makeTimers,
  makeData,
  makeNotification,
  makeObserverNode,
  makeHighlightNode,
  makeFakeObserverClass,
  installWidget,
  plain,
};
