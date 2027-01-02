"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { readLinkedStyles } = require("./helpers/site-styles");

// Разбирает только правила верхнего уровня: вложенные правила @media для
// проверок ниже не нужны, а селектор с запятой должен находиться целиком.
function topLevelRules(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [];
  let depth = 0;
  let start = 0;
  let selectorEnd = -1;
  for (let index = 0; index < css.length; index += 1) {
    const character = css[index];
    if (character === "{") {
      if (depth === 0) selectorEnd = index;
      depth += 1;
    } else if (character === "}") {
      depth -= 1;
      if (depth === 0 && selectorEnd !== -1) {
        const selector = css.slice(start, selectorEnd).trim();
        rules.push({
          selectors: selector.split(",").map((part) => part.trim()),
          body: css.slice(selectorEnd + 1, index),
        });
        start = index + 1;
        selectorEnd = -1;
      }
    }
  }
  return rules.filter((rule) => !rule.selectors.some((part) => part.startsWith("@")));
}

function ruleFor(css, selector) {
  return topLevelRules(css).find((rule) => rule.selectors.includes(selector)) || null;
}

function remValue(body, property) {
  const escaped = property.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp("(?:^|[\\s;])" + escaped + ":\\s*([0-9.]+)rem\\s*;").exec(body);
  return match ? Number(match[1]) : null;
}

test("код сцены начинается сверху: кнопки — оверлей в правом резерве", () => {
  const css = readLinkedStyles();

  // Верхняя полоса высотой с кнопки убрана: код стартует с обычного
  // padding-top .code-scroll, а не с отдельного отступа под кнопки.
  const scroll = ruleFor(css, ".code-scroll");
  assert.ok(scroll, "нет правила .code-scroll");
  const scrollPadding = /(?:^|[\s;])padding:\s*0\.75rem 0\s*;/.exec(scroll.body);
  assert.ok(scrollPadding, ".code-scroll должен сохранить padding 0.75rem 0");

  const hasCopy = ruleFor(css, ".code-block.has-copy");
  assert.ok(hasCopy, "нет правила .code-block.has-copy");
  assert.doesNotMatch(hasCopy.body, /(?:^|[\s;])padding-top\s*:/);
  assert.doesNotMatch(hasCopy.body, /(?:^|[\s;])padding\s*:/);
  assert.ok(remValue(hasCopy.body, "padding-right") >= 3.75);

  // Пустой блок в правке тоже показывает кнопку fullscreen, поэтому резерв
  // действует и для .is-editing.
  const editing = ruleFor(css, ".code-block.is-editing");
  assert.ok(editing, "нет правила .code-block.is-editing");
  assert.ok(remValue(editing.body, "padding-right") >= 3.75);

  // Полный экран больше не добавляет свой верхний padding: используется тот
  // же верхний край, а кнопки остаются в правом резерве.
  const fullscreen = ruleFor(css, ".code-block.is-fullscreen");
  assert.ok(fullscreen, "нет правила .code-block.is-fullscreen");
  assert.doesNotMatch(fullscreen.body, /(?:^|[\s;])padding-top\s*:/);
  assert.doesNotMatch(fullscreen.body, /(?:^|[\s;])padding\s*:/);

  // Кнопки остаются абсолютным оверлеем правого верхнего угла, а правый
  // резерв покрывает ширину двух кнопок, gap и right-отступ.
  const actions = ruleFor(css, ".code-actions");
  assert.ok(actions, "нет правила .code-actions");
  assert.match(actions.body, /position:\s*absolute\s*;/);
  assert.match(actions.body, /top:\s*0\.25rem\s*;/);
  assert.match(actions.body, /right:\s*0\.5rem\s*;/);

  const iconButton = ruleFor(css, ".icon-button");
  assert.ok(iconButton, "нет правила .icon-button");
  const buttonWidth = remValue(iconButton.body, "width");
  const gap = remValue(actions.body, "gap");
  const right = remValue(actions.body, "right");
  const reserve = remValue(hasCopy.body, "padding-right");
  assert.ok(
    reserve >= buttonWidth * 2 + gap + right,
    "padding-right блока должен вмещать две кнопки, gap и right-отступ"
  );
});
