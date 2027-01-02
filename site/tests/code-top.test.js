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

function rulesFor(css, selector) {
  return topLevelRules(css).filter((rule) => rule.selectors.includes(selector));
}

function ruleFor(css, selector) {
  return rulesFor(css, selector)[0] || null;
}

test("код сцены начинается сверху и занимает всю ширину; кнопки — непрозрачный оверлей", () => {
  const css = readLinkedStyles();

  // Код стартует с обычного верхнего padding .code-scroll и не получает
  // бокового резерва: скролл-вьюпорт занимает всю внутреннюю ширину блока.
  const scroll = ruleFor(css, ".code-scroll");
  assert.ok(scroll, "нет правила .code-scroll");
  assert.match(scroll.body, /(?:^|[\s;])padding:\s*0\.75rem 0\s*;/,
    ".code-scroll должен сохранить padding 0.75rem 0");
  assert.doesNotMatch(scroll.body, /padding-(?:left|right)\s*:/);
  assert.doesNotMatch(scroll.body, /(?:^|[\s;])(?:width|margin-left|margin-right)\s*:/);

  // Ни база, ни состояния (has-copy, правка, fullscreen) не возвращают
  // верхнюю полосу или боковой padding, который сужал бы .code-scroll.
  for (const selector of [
    ".code-block",
    ".code-block.has-copy",
    ".code-block.is-editing",
    ".code-block.is-fullscreen",
  ]) {
    for (const rule of rulesFor(css, selector)) {
      assert.doesNotMatch(
        rule.body,
        /(?:^|[\s;])padding(?:-(?:top|right|bottom|left))?\s*:/,
        selector + " не должен задавать padding, сдвигающий код или сужающий скролл"
      );
    }
  }

  // Fullscreen-переопределение .code-scroll тоже не сужает поле кода.
  for (const rule of rulesFor(css, ".code-block.is-fullscreen .code-scroll")) {
    assert.doesNotMatch(
      rule.body,
      /(?:^|[\s;])(?:padding(?:-(?:left|right))?|width|margin-left|margin-right)\s*:/
    );
  }

  // Кнопки остаются абсолютным оверлеем правого верхнего угла. Он лежит
  // поверх кода, а непрозрачный фон не даёт тексту под ним просвечивать.
  const actions = ruleFor(css, ".code-actions");
  assert.ok(actions, "нет правила .code-actions");
  assert.match(actions.body, /position:\s*absolute\s*;/);
  assert.match(actions.body, /top:\s*0\.25rem\s*;/);
  assert.match(actions.body, /right:\s*0\.5rem\s*;/);
  assert.match(actions.body, /z-index:\s*3\s*;/);
  assert.match(actions.body, /(?:^|[\s;])background:\s*var\(--code-bg\)\s*;/);
  assert.doesNotMatch(actions.body, /background[^;]*\b(?:transparent|none)\b/);
  assert.match(actions.body, /border:\s*1px solid var\(--line\)\s*;/);
  assert.match(actions.body, /border-radius:\s*8px\s*;/);

  // Фон оверлея действительно непрозрачный: --code-bg в обеих темах — hex
  // из шести цифр, а не rgba()/transparent.
  const codeBg = [...css.matchAll(/--code-bg:\s*([^;]+);/g)].map((match) => match[1].trim());
  assert.ok(codeBg.length >= 2, "ожидались светлое и тёмное значения --code-bg");
  for (const value of codeBg) {
    assert.match(value, /^#[0-9a-f]{6}$/i, "--code-bg должен быть непрозрачным");
  }
});
