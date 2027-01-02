"use strict";

// CSS панели уведомлений: плашка строки занимает всю ширину панели, крестик —
// абсолютный оверлей внутри строки, недоступная строка плашку не получает.

const test = require("node:test");
const assert = require("node:assert/strict");

const { readSite } = require("./helpers/app-source.js");

// Тело первого простого правила с точным селектором: проверки смотрят на
// свойства конкретного правила, а не на текст файла целиком.
function cssRuleBody(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(escaped + "\\s*\\{([^}]*)\\}").exec(css);
  return match ? match[1] : "";
}

test("CSS: плашка строки — на всю ширину панели, крестик — оверлей внутри строки", () => {
  const css = readSite("styles/notifications.css");

  // Горизонтальный padding тела вынесен в переменную, а список вытянут на неё
  // отрицательным margin: плашка строки доходит до краёв панели.
  const body = cssRuleBody(css, ".notifications-body");
  assert.match(body, /--notifications-pad-x:\s*0\.75rem/);
  assert.match(body, /padding:\s*0\.5rem var\(--notifications-pad-x\) 0\.75rem/);
  assert.match(
    cssRuleBody(css, ".notifications-list"),
    /margin:\s*0 calc\(-1 \* var\(--notifications-pad-x\)\)/
  );

  // Плашка — фон строки целиком, а не ссылки: она занимает всю ширину и не
  // гаснет, когда указатель уходит на крестик.
  assert.match(
    cssRuleBody(css, ".notification-item:not(.is-unavailable):hover"),
    /background:\s*var\(--accent-soft\)/
  );
  assert.doesNotMatch(
    cssRuleBody(css, ".notification-open:hover"),
    /background/,
    "у ссылки не должно быть собственной плашки: до краёв панели она не дотянется"
  );
  assert.equal(/\.notification-open\.is-unavailable:hover/.test(css), false,
    "недоступную строку отсекает :not(.is-unavailable) на hover строки");

  // Крестик не участвует в раскладке: абсолютный оверлей; место под него
  // резервирует правый padding ссылки, поэтому текст не уходит под кнопку.
  const dismiss = cssRuleBody(css, ".notification-dismiss");
  assert.match(dismiss, /position:\s*absolute/);
  assert.match(dismiss, /right:\s*0\.5rem/);
  assert.doesNotMatch(dismiss, /margin:[^;]*\bauto/, "кнопка больше не отдельная колонка");

  const open = cssRuleBody(css, ".notification-open");
  assert.match(
    open,
    /padding:\s*0\.65rem 2\.5rem 0\.65rem calc\(var\(--notifications-pad-x\) \+ 1\.5rem\)/,
    "левый padding компенсирует вынос списка на padding тела"
  );
  const rightPad = Number(/padding:\s*0\.65rem ([\d.]+)rem/.exec(open)[1]);
  assert.ok(rightPad >= 1.75 + 0.5,
    "правый padding ссылки вмещает крестик (1.75rem) и его отступ справа");

  // Точка и текст сдвигаются от одной переменной: текст не должен наезжать на
  // точку (её ширина 0.5rem), как было до выноса списка.
  const dot = cssRuleBody(css, ".notification-dot");
  assert.match(dot, /left:\s*calc\(var\(--notifications-pad-x\) \+ 0\.45rem\)/);
  const textInset = Number(/\+ ([\d.]+)rem\)/.exec(open)[1]);
  const dotInset = Number(/\+ ([\d.]+)rem\)/.exec(dot)[1]);
  const dotWidth = Number(/width:\s*([\d.]+)rem/.exec(dot)[1]);
  assert.ok(textInset - dotInset - dotWidth >= 0.4,
    "между точкой и текстом остаётся зазор, а не наложение");
});

test("CSS ≤560px: плашка по-прежнему во всю ширину, переменная та же", () => {
  const css = readSite("styles/notifications.css");
  const mobileStart = css.indexOf("@media (max-width: 560px)");
  assert.ok(mobileStart !== -1, "должен быть мобильный блок ≤560px");
  const mobile = css.slice(mobileStart);
  assert.match(mobile, /\.notifications-body \{[\s\S]*?--notifications-pad-x:\s*0\.5rem/);
  assert.match(
    mobile,
    /\.notifications-body \{[\s\S]*?padding:\s*0\.35rem var\(--notifications-pad-x\) 0\.5rem/
  );
  assert.match(
    mobile,
    /\.notification-open \{[\s\S]*?padding-left:\s*calc\(var\(--notifications-pad-x\) \+ 1\.35rem\)/
  );
  assert.match(
    mobile,
    /\.notification-dot \{[\s\S]*?left:\s*calc\(var\(--notifications-pad-x\) \+ 0\.35rem\)/
  );
  const mobileOpen = /padding-left:\s*calc\(var\(--notifications-pad-x\) \+ ([\d.]+)rem\)/.exec(mobile);
  const mobileDot = /(?:^|\s)left:\s*calc\(var\(--notifications-pad-x\) \+ ([\d.]+)rem\)/.exec(mobile);
  assert.ok(
    Number(mobileOpen[1]) - Number(mobileDot[1]) - 0.5 >= 0.4,
    "на ≤560px текст тоже не наезжает на точку"
  );
  assert.equal(mobile.includes(".notifications-list"), false,
    "минус padding берётся из переменной, дублировать список на мобильном не нужно");
});
