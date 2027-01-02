"use strict";

// Загружает classic-script части site/app/ в порядке <script> из index.html.
// Части пишут в window.LEARNING_APP; bootstrap app.js в Node/VM без DOM
// молча выходит. window === globalThis, как в браузере; каждый вызов даёт
// свежий контекст, поэтому состояние тестов не протекает между вызовами.

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SITE = path.resolve(__dirname, "..", "..");

function readSite(name) {
  return fs.readFileSync(path.join(SITE, name), "utf8");
}

function scriptSources(html) {
  const sources = [];
  const scriptRe = /<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/g;
  let match;
  while ((match = scriptRe.exec(html))) {
    sources.push(match[1]);
  }
  return sources;
}

// {bootstrap, parts}: части app/ в том же порядке, что и в index.html.
function appSources() {
  const sources = scriptSources(readSite("index.html"));
  const bootstrap = sources.indexOf("app.js");
  if (bootstrap === -1) {
    throw new Error("index.html: не найдено подключение app.js");
  }
  return {
    bootstrap: "app.js",
    parts: sources.slice(0, bootstrap).filter(function (name) {
      return name.indexOf("app/") === 0;
    }),
  };
}

// Исходник всех app-частей и bootstrap в порядке загрузки. Тесты, которые
// раньше искали подстроки в одном app.js, читают этот текст.
function readAppSource() {
  const sources = appSources();
  return sources.parts.concat([sources.bootstrap]).map(readSite).join("\n");
}

function loadAppParts(options) {
  const sandbox = {};
  Object.keys(options || {}).forEach(function (key) {
    sandbox[key] = options[key];
  });
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  // python-highlight.js (токенизатор редактора) подключён в index.html до
  // app-частей; app/code-highlight.js зовёт его через
  // window.LEARNING_PYTHON_HIGHLIGHT. Повторяем эту зависимость в VM, иначе
  // A.highlightPython вернёт текст. Комментарии используют отдельный
  // highlight.js и в этот helper не входят.
  vm.runInContext(readSite("python-highlight.js"), sandbox, {
    filename: "site/python-highlight.js",
  });
  for (const name of appSources().parts) {
    vm.runInContext(readSite(name), sandbox, { filename: "site/" + name });
  }
  return sandbox;
}

function loadAppSource(options) {
  const sandbox = loadAppParts(options);
  vm.runInContext(readSite(appSources().bootstrap), sandbox, {
    filename: "site/" + appSources().bootstrap,
  });
  return sandbox;
}

module.exports = {
  SITE: SITE,
  readSite: readSite,
  scriptSources: scriptSources,
  appSources: appSources,
  readAppSource: readAppSource,
  loadAppParts: loadAppParts,
  loadAppSource: loadAppSource,
};
