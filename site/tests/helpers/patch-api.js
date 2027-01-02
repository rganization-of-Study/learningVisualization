"use strict";

// Загружает части патч-генератора и агрегатор в порядке <script> из
// site/index.html — в отдельном vm-контексте без CommonJS, как в браузере.
// window === globalThis: агрегатор и части пишут в window.LEARNING_PATCH*
// (Comments-тесты используют тот же приём). Каждый вызов даёт свежий контекст.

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

// {aggregator, parts} — части patch/ в том же порядке, что и в index.html.
function patchSources() {
  const sources = scriptSources(readSite("index.html"));
  const aggregator = sources.indexOf("patch.js");
  if (aggregator === -1) {
    throw new Error("index.html: не найдено подключение patch.js");
  }
  return {
    aggregator: "patch.js",
    parts: sources.slice(0, aggregator).filter(function (name) {
      return name.indexOf("patch/") === 0;
    }),
  };
}

function loadPatchSandbox(options) {
  const sandbox = {};
  Object.keys(options || {}).forEach(function (key) {
    sandbox[key] = options[key];
  });
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  const sources = patchSources();
  for (const name of sources.parts) {
    vm.runInContext(readSite(name), sandbox, { filename: "site/" + name });
  }
  vm.runInContext(readSite(sources.aggregator), sandbox, {
    filename: "site/" + sources.aggregator,
  });
  return sandbox;
}

function loadPatchApi(options) {
  return loadPatchSandbox(options).window.LEARNING_PATCH;
}

module.exports = {
  SITE: SITE,
  readSite: readSite,
  scriptSources: scriptSources,
  patchSources: patchSources,
  loadPatchSandbox: loadPatchSandbox,
  loadPatchApi: loadPatchApi,
};
