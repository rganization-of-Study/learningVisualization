"use strict";

// Собирает CSS сайта в порядке подключения. Единственный источник правды —
// <link rel="stylesheet"> в site/index.html: тесты читают те же файлы и в том
// же порядке, что и браузер, поэтому забытый или переставленный модуль виден
// как ошибка теста.

const fs = require("node:fs");
const path = require("node:path");

const SITE_DIR = path.resolve(__dirname, "..", "..");
const INDEX_FILE = path.join(SITE_DIR, "index.html");

function readAttributes(tag) {
  const attributes = {};
  const body = tag.replace(/^<link\b/i, "").replace(/\/?>$/, "");
  const attributeRe = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = attributeRe.exec(body))) {
    attributes[match[1].toLowerCase()] = match[2] || match[3] || match[4] || "";
  }
  return attributes;
}

// Возвращает href всех таблиц стилей из переданного HTML строго в порядке
// документа. Поддерживает любое расположение атрибутов и оба вида кавычек.
function stylesheetHrefs(html) {
  const source = html === undefined ? fs.readFileSync(INDEX_FILE, "utf8") : html;
  const hrefs = [];
  const linkRe = /<link\b[^>]*>/gi;
  let match;
  while ((match = linkRe.exec(source))) {
    const attributes = readAttributes(match[0]);
    const rel = attributes.rel;
    if (!rel || !rel.toLowerCase().split(/\s+/).includes("stylesheet")) {
      continue;
    }
    if (!attributes.href) {
      throw new Error("link rel=\"stylesheet\" без href: " + match[0]);
    }
    hrefs.push(attributes.href);
  }
  return hrefs;
}

// Локальный href -> абсолютный путь внутри site/. Внешние ссылки и выход за
// пределы site/ отклоняются: стили сайта должны работать без сети.
function resolveStyleFile(href) {
  const clean = href.split(/[?#]/)[0];
  if (/^[a-z][a-z0-9+.-]*:/i.test(clean) || clean.startsWith("//")) {
    throw new Error("таблица стилей должна быть локальной: " + href);
  }
  const file = path.resolve(SITE_DIR, decodeURIComponent(clean));
  const relative = path.relative(SITE_DIR, file);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("таблица стилей вне site/: " + href);
  }
  return file;
}

// Абсолютные пути подключённых файлов в порядке каскада.
function stylesheetFiles(html) {
  return stylesheetHrefs(html).map(resolveStyleFile);
}

// Текст всех подключённых модулей: между файлами ровно та пустая строка,
// которая была между тематическими блоками исходного монолитного файла.
function readLinkedStyles(html) {
  return stylesheetFiles(html)
    .map(function (file) {
      return fs.readFileSync(file, "utf8").replace(/\s+$/, "");
    })
    .join("\n\n") + "\n";
}

module.exports = {
  SITE_DIR,
  INDEX_FILE,
  stylesheetHrefs,
  stylesheetFiles,
  readLinkedStyles,
};
