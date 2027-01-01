"use strict";

// Общие фикстуры тестов копирования кода в комментариях: минимальный
// фейковый DOM код-блока, контейнер с обработчиками и асинхронные тики.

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

function emptyResult() {
  return {
    issues: [],
    truncated: { search: false, issues: false, comments: false },
    fetchedAt: "2027-01-01T12:00:00Z",
    cached: false,
  };
}

function tick() {
  return new Promise(function (resolve) {
    setImmediate(resolve);
  });
}

function wait(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

function makeIssue(overrides) {
  return Object.assign(
    {
      number: 5,
      title: "Верхний комментарий",
      url: "https://github.com/o/r/issues/5",
      author: "alice",
      authorUrl: "https://github.com/alice",
      avatarUrl: "",
      createdAt: "2026-12-20T10:00:00Z",
      updatedAt: "2026-12-20T10:00:00Z",
      state: "open",
      labels: [{ name: "comment", color: "ededed", description: "" }],
      text: "",
      reactions: {},
      comments: [],
      commentsTruncated: false,
    },
    overrides || {}
  );
}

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

function fakeClassList(names) {
  const values = new Set(names || []);
  return {
    contains: function (name) {
      return values.has(name);
    },
    toggle: function (name, force) {
      const next = force === undefined ? !values.has(name) : !!force;
      if (next) {
        values.add(name);
      } else {
        values.delete(name);
      }
      return next;
    },
  };
}

// Минимальный фейковый DOM одного кодового блока: mount ищет обёртку по
// классу, код и live-region — через querySelector, а состояние меняет на
// самой кнопке. Этого достаточно, чтобы проверить обработчик без браузера.
function makeCodeBlock(text) {
  const attributes = {
    "data-comments-action": "copy-code",
    "aria-label": "Скопировать код",
    title: "Скопировать код",
  };
  const button = {
    parentNode: null,
    classList: fakeClassList(["icon-button", "copy-button", "comment-code-copy"]),
    getAttribute: function (name) {
      return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    },
    setAttribute: function (name, value) {
      attributes[name] = String(value);
    },
    attributes: attributes,
  };
  const code = { nodeName: "CODE", textContent: text, childNodes: [] };
  const status = {
    nodeName: "SPAN",
    textContent: "",
    childNodes: [],
    getAttribute: function (name) {
      return name === "data-comments-code-status" ? "" : null;
    },
  };
  const pre = { nodeName: "PRE", childNodes: [code] };
  const block = {
    nodeName: "DIV",
    className: "comment-code-block",
    childNodes: [button, status, pre],
    querySelector: function (selector) {
      if (selector === "code") {
        return code;
      }
      if (selector === "[data-comments-code-status]") {
        return status;
      }
      return null;
    },
  };
  button.parentNode = block;
  return { block: block, button: button, code: code, status: status };
}

function clickCode(container, dom) {
  let prevented = false;
  container.listeners.click({
    target: dom.button,
    preventDefault: function () {
      prevented = true;
    },
  });
  return prevented;
}

module.exports = {
  CONTEXT,
  clickCode,
  emptyResult,
  makeCodeBlock,
  makeContainer,
  makeIssue,
  tick,
  wait,
};
