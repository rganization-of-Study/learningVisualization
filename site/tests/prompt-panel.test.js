"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const SITE = path.resolve(__dirname, "..");
const { readLinkedStyles } = require("./helpers/site-styles");
const { readAppSource } = require("./helpers/app-source.js");

function readSite(name) {
  return fs.readFileSync(path.join(SITE, name), "utf8");
}

// Возвращает первое правило с точным селектором (вместе с фигурными скобками).
function cssRule(css, selector) {
  const marker = selector + " {";
  const start = css.indexOf(marker);
  assert.notEqual(start, -1, "в подключённых стилях нет правила " + selector);
  const end = css.indexOf("}", start);
  assert.notEqual(end, -1, "не закрыта скобка у " + selector);
  return css.slice(start, end + 1);
}

test("промпт вынесен из потока в скрытую модальную панель на подложке", () => {
  const app = readAppSource();

  // Старая section.prompt-tools из разметки удалена: её id и класса больше нет.
  assert.doesNotMatch(app, /<section class="prompt-tools"/);
  assert.doesNotMatch(app, /id="prompt-tools"/);

  // Подложка на весь экран, внутри — модальный dialog с доступным именем.
  const backdropIndex = app.indexOf('<div class="prompt-backdrop" id="prompt-backdrop" hidden>');
  const panelIndex = app.indexOf(
    '<aside class="prompt-panel" id="prompt-panel" role="dialog" aria-modal="true" '
  );
  assert.ok(backdropIndex !== -1, "нет скрытой .prompt-backdrop");
  assert.ok(panelIndex > backdropIndex, "aside.prompt-panel должен лежать внутри подложки");
  assert.match(
    app,
    /'aria-labelledby="prompt-panel-title" hidden>' \+/
  );
  assert.doesNotMatch(app, /aria-modal="false"/);
  assert.match(app, /<div class="prompt-panel-body">/);
  assert.match(app, /<div class="prompt-wish-field">/);
  assert.match(app, /<h2 id="prompt-panel-title">Промпт для нейросети<\/h2>/);

  // В renderScene панель не стоит между бейджами и озвучкой: она вызывается
  // один раз в конце. В поток её не пускает подложка с position: fixed.
  assert.equal((app.match(/html \+= A\.renderPromptTools\(subject, conspect, scene\);/g) || []).length, 1);
  assert.doesNotMatch(
    app,
    /html \+= A\.renderPromptTools\(subject, conspect, scene\);\s*\n\s*html \+= A\.renderNarration\(scene\);/
  );
  const sceneStart = app.indexOf("function renderScene(subject, conspect, scene) {");
  assert.ok(sceneStart !== -1);
  const narrationIndex = app.indexOf("html += A.renderNarration(scene);", sceneStart);
  const promptIndex = app.indexOf("html += A.renderPromptTools(subject, conspect, scene);", sceneStart);
  assert.ok(narrationIndex !== -1 && promptIndex !== -1);
  assert.ok(promptIndex > narrationIndex, "панель должна рендериться после потока страницы");
  assert.match(app, /html \+= A\.renderPromptTools\(subject, conspect, scene\);\s*\n\s*return html;/);

  // Панель по-прежнему монтируется на каждый рендер фрагмента.
  assert.match(app, /attachPromptTools\(subject, conspect, scene\);/);
});

test("кнопка AI — inline SVG в строке #scene-title справа", () => {
  const app = readAppSource();

  const sceneStart = app.indexOf("function renderScene(subject, conspect, scene) {");
  const rowIndex = app.indexOf('<div class="scene-title-row">', sceneStart);
  const titleIndex = app.indexOf('id="scene-title"', rowIndex);
  const toggleIndex = app.indexOf("renderPromptToggle()", titleIndex);
  assert.ok(rowIndex > sceneStart && titleIndex > rowIndex && toggleIndex > titleIndex);
  assert.match(
    app,
    /html \+= '<div class="scene-title-row">';[\s\S]{0,1200}?id="scene-title"[\s\S]{0,700}?html \+= A\.renderPromptToggle\(\);[\s\S]{0,80}?html \+= "<\/div>";/
  );

  assert.match(
    app,
    /function renderPromptToggle\(\) \{[\s\S]*?class="icon-button scene-ai-toggle" id="scene-ai-toggle"[\s\S]*?aria-controls="prompt-panel" aria-expanded="false"/
  );
  assert.match(app, /aria-label="' \+ A\.esc\(PROMPT_PANEL_OPEN_LABEL\) \+ '"/);
  assert.match(app, /PROMPT_PANEL_OPEN_LABEL = "Открыть панель промпта для нейросети"/);
  assert.match(app, /PROMPT_PANEL_CLOSE_LABEL = "Закрыть панель промпта для нейросети"/);

  // Иконка — штриховой SVG (как code-fullscreen), а не эмодзи/текст.
  assert.match(
    app,
    /var PROMPT_PANEL_ICON_SVG =\s*'<svg class="icon-button-icon icon-button-icon-main"[^']*fill="none"[^']*stroke="currentColor"[^']*aria-hidden="true" focusable="false"[^']*<path /
  );
  assert.match(app, /PROMPT_PANEL_ICON_SVG =\s*'<svg [^']*viewBox="0 0 24 24"/);
  assert.match(app, /PROMPT_PANEL_CLOSE_ICON_SVG =\s*'<svg class="icon-button-icon icon-button-icon-alt"/);
  assert.match(app, /PROMPT_PANEL_X_SVG =\s*'<svg class="icon-button-icon"/);

  // Состояние кнопки: общий .is-active, aria-expanded и смена подписи.
  assert.match(
    app,
    /function syncPromptPanelToggle\(button, active\) \{[\s\S]*?button\.classList\.toggle\("is-active", active\);[\s\S]*?button\.setAttribute\("aria-expanded", active \? "true" : "false"\);[\s\S]*?active \? A\.PROMPT_PANEL_CLOSE_LABEL : A\.PROMPT_PANEL_OPEN_LABEL/
  );
});

test("подложка центрирует панель, высота подстраивается под содержимое и ограничена вьюпортом", () => {
  const css = readLinkedStyles();
  const app = readAppSource();
  const backdrop = cssRule(css, ".prompt-backdrop");
  const panel = cssRule(css, ".prompt-panel");
  const body = cssRule(css, ".prompt-panel-body");
  const head = cssRule(css, ".prompt-panel-head");

  // Подложка занимает весь вьюпорт и центрирует панель по обеим осям.
  assert.match(backdrop, /position:\s*fixed;/);
  assert.match(backdrop, /inset:\s*0;/);
  assert.match(backdrop, /display:\s*flex;/);
  assert.match(backdrop, /align-items:\s*center;/);
  assert.match(backdrop, /justify-content:\s*center;/);
  assert.match(backdrop, /padding:\s*1rem;/);
  assert.match(backdrop, /background:\s*rgba\(15, 23, 42, 0\.55\);/);
  assert.match(backdrop, /overflow:\s*hidden;/);

  // Ширина ограничена, а высота — auto: панель заканчивается по содержимому.
  // Предел задаёт только вьюпорт минус поля подложки: постоянного rem-предела
  // нет, поэтому раскрытый предпросмотр на десктопе не прокручивает тело.
  assert.match(panel, /display:\s*flex;/);
  assert.match(panel, /flex-direction:\s*column;/);
  assert.match(panel, /width:\s*min\(34rem, 100%\);/);
  assert.match(panel, /height:\s*auto;/);
  assert.match(panel, /max-width:\s*100%;/);
  assert.match(panel, /max-height:\s*calc\(100vh - 2rem\);/);
  assert.match(panel, /max-height:\s*calc\(100dvh - 2rem\);/);
  assert.doesNotMatch(panel, /max-height:[^;]*38rem/);
  assert.doesNotMatch(panel, /max-height:\s*min\(/);
  assert.doesNotMatch(panel, /[\s;]height:\s*min\(/);
  assert.doesNotMatch(panel, /position:\s*(?:fixed|absolute)\s*;/);
  assert.match(panel, /overflow:\s*hidden;/);

  // Динамического позиционирования по кнопке больше нет. Resize-слушатель
  // остался только для пересчёта высоты textarea и панель не двигает.
  assert.doesNotMatch(css, /--prompt-panel-top/);
  assert.doesNotMatch(app, /--prompt-panel-top|positionPromptPanel/);
  assert.match(
    app,
    /function onPromptPanelResize\(\) \{\s*fitPromptWishHeight\(document\.getElementById\("prompt-wish"\)\);\s*\}/
  );

  // Шапка не участвует в прокрутке, h2 и крестик выровнены по центру строки.
  assert.match(head, /display:\s*flex;/);
  assert.match(head, /align-items:\s*center;/);
  assert.match(head, /flex:\s*0 0 auto;/);
  assert.match(head, /padding:\s*0\.75rem var\(--prompt-panel-pad\);/);
  assert.match(panel, /--prompt-panel-pad:\s*1\.25rem;/);
  assert.match(css, /\.prompt-panel-head h2 \{[^}]*flex:\s*1 1 auto;[^}]*min-width:\s*0;/);
  assert.match(css, /\.icon-button\.prompt-panel-close \{[^}]*flex:\s*0 0 auto;[^}]*margin-left:\s*auto;/);

  // Шапка и тело используют одну горизонтальную сетку; тело — единственный
  // вертикальный скроллер с обязательным min-height: 0 во flex-колонке.
  assert.match(body, /display:\s*flex;/);
  assert.match(body, /flex-direction:\s*column;/);
  assert.match(body, /gap:\s*0\.75rem;/);
  // flex-grow: 0 — короткое содержимое не растягивается на всю панель;
  // сжиматься (flex-shrink: 1) тело может только когда упёрлось в max-height.
  assert.match(body, /flex:\s*0 1 auto;/);
  assert.doesNotMatch(body, /flex:\s*1 1 auto;/);
  assert.match(body, /min-height:\s*0;/);
  assert.match(body, /padding:\s*1rem var\(--prompt-panel-pad\);/);
  assert.match(body, /overflow-y:\s*auto;/);
  assert.match(body, /overflow-x:\s*hidden;/);
  // Gutter не резервируется постоянно: без переполнения тело не уже шапки.
  assert.match(body, /scrollbar-gutter:\s*auto;/);
  assert.doesNotMatch(body, /scrollbar-gutter:\s*stable;/);

  // Поле пожелания — на всю ширину, группа label+textarea отделена от
  // остальных блоков общим gap; статус слева, кнопка копирования справа.
  const field = cssRule(css, ".prompt-wish-field");
  assert.match(field, /display:\s*flex;/);
  assert.match(field, /flex-direction:\s*column;/);
  assert.match(field, /gap:\s*0\.25rem;/);
  const wish = cssRule(css, ".prompt-wish");
  assert.match(wish, /width:\s*100%;/);
  // Пожелание растёт по строкам (высоту ведёт fitPromptWishHeight) без
  // собственного предела: иначе поле показывало бы второй скроллбар рядом
  // с телом панели. overflow-y оставлен страховкой на случай сбоя скрипта.
  assert.doesNotMatch(wish, /max-height:/);
  assert.match(wish, /overflow-y:\s*auto;/);
  assert.match(wish, /resize:\s*none;/);
  assert.match(cssRule(css, ".prompt-preview"), /width:\s*100%;/);
  assert.match(cssRule(css, ".prompt-panel-body .narration-actions"), /justify-content:\s*flex-end;/);
  assert.match(cssRule(css, ".prompt-panel-body #prompt-status"), /flex:\s*1 1 12rem;[^}]*min-width:\s*0;/);
  assert.match(cssRule(css, ".prompt-panel-body #copy-prompt"), /flex:\s*0 1 auto;[^}]*margin-left:\s*auto;/);

  // На узком экране панель занимает доступную ширину подложки, а поля
  // уменьшаются до 1rem, чтобы заголовок, textarea и кнопка не выезжали.
  assert.match(
    css,
    /@media \(max-width: 560px\) \{\s*\.prompt-backdrop \{\s*padding: 0\.75rem;\s*\}\s*\.prompt-panel \{\s*--prompt-panel-pad: 1rem;\s*\}\s*\}/
  );

  // hidden обязан побеждать display: flex у подложки и панели.
  assert.match(
    css,
    /\.prompt-backdrop\[hidden\],\s*\.prompt-panel\[hidden\] \{\s*display: none;\s*\}/
  );

  // Подложка ниже коммита/подсказки, но выше контента.
  const zIndex = Number(/z-index:\s*(\d+);/.exec(backdrop)[1]);
  const commitZIndex = Number(/z-index:\s*(\d+);/.exec(cssRule(css, ".commit-backdrop"))[1]);
  const hintZIndex = Number(/z-index:\s*(\d+);/.exec(cssRule(css, ".long-hint"))[1]);
  assert.ok(Number.isFinite(zIndex));
  assert.ok(zIndex < commitZIndex, "подложка промпта должна быть ниже панели коммита");
  assert.ok(zIndex < hintZIndex, "подложка промпта должна быть ниже подсказки");
  assert.ok(zIndex > 100, "подложка должна быть поверх обычного контента");

  // Пока диалог открыт, страница не прокручивается; ширина исчезающего
  // скроллбара компенсируется, чтобы центрированная страница не сдвигалась.
  const bodyLock = cssRule(css, "body.prompt-panel-open");
  assert.match(bodyLock, /overflow:\s*hidden;/);
  assert.match(bodyLock, /padding-right:\s*var\(--prompt-scrollbar-w, 0px\);/);

  // Строка заголовка не даёт длинному h1 распереть колонку.
  const titleRow = cssRule(css, ".scene-title-row");
  assert.match(titleRow, /display:\s*flex;/);
  assert.match(titleRow, /justify-content:\s*space-between;/);
  assert.match(css, /\.scene-title-row #scene-title \{\s*flex: 0 1 auto;\s*min-width: 0;\s*\}/);
  assert.match(css, /\.icon-button\.scene-ai-toggle \{[^}]*flex: 0 0 auto;/);
});

test("скроллбар панели тонкий, тематический и остаётся видимым в Firefox и Chromium/WebKit", () => {
  const css = readLinkedStyles();
  const body = cssRule(css, ".prompt-panel-body");

  // Тематические переменные заданы для светлой и тёмной темы, поэтому
  // ползунок не сливается с фоном, как прежний --line.
  const light = cssRule(css, ":root");
  const dark = cssRule(css, ':root[data-theme="dark"]');
  assert.match(light, /--scrollbar-thumb:\s*#[0-9a-f]{6};/i);
  assert.match(light, /--scrollbar-thumb-hover:\s*#[0-9a-f]{6};/i);
  assert.match(dark, /--scrollbar-thumb:\s*#[0-9a-f]{6};/i);
  assert.match(dark, /--scrollbar-thumb-hover:\s*#[0-9a-f]{6};/i);
  const lightThumb = /--scrollbar-thumb:\s*(#[0-9a-f]{6})/i.exec(light);
  const darkThumb = /--scrollbar-thumb:\s*(#[0-9a-f]{6})/i.exec(dark);
  assert.ok(lightThumb && darkThumb);
  assert.notEqual(lightThumb[1].toLowerCase(), darkThumb[1].toLowerCase(),
    "в тёмной теме ползунок должен быть своим цветом");

  // Firefox: тело панели в общем списке; thin не отключает полосу, а
  // scrollbar-color берёт тот же тематический цвет, что и WebKit.
  assert.match(
    css,
    /@supports \(-moz-appearance: none\) \{[\s\S]*?\.prompt-panel-body,[\s\S]*?scrollbar-width:\s*thin;\s*scrollbar-color:\s*var\(--scrollbar-thumb\) transparent;/
  );

  // Chromium/WebKit: 10px дорожки, 2px прозрачной рамки и background-clip
  // дают видимый ползунок 6px, не перекрывающий текст. Полоса не скрыта.
  const bar = cssRule(css, "::-webkit-scrollbar");
  assert.match(bar, /width:\s*10px;/);
  assert.match(bar, /height:\s*10px;/);
  assert.match(cssRule(css, "::-webkit-scrollbar-track"), /background:\s*transparent;/);
  const thumb = cssRule(css, "::-webkit-scrollbar-thumb");
  assert.match(thumb, /border:\s*2px solid transparent;/);
  assert.match(thumb, /background-color:\s*var\(--scrollbar-thumb\);/);
  assert.match(thumb, /background-clip:\s*content-box;/);
  assert.match(
    cssRule(css, "::-webkit-scrollbar-thumb:hover"),
    /background-color:\s*var\(--scrollbar-thumb-hover\);/
  );
  assert.match(cssRule(css, "::-webkit-scrollbar-corner"), /background:\s*transparent;/);

  // Полоса не отключена и не превращена в overlay. Gutter: auto не резервирует
  // место без скролла; при реальном переполнении видимая полоса сужает тело
  // на свою ширину.
  assert.doesNotMatch(css, /scrollbar-width:\s*none;/);
  assert.doesNotMatch(css, /overflow(?:-y)?:\s*overlay;/);
  assert.doesNotMatch(thumb, /display:\s*none|width:\s*0/);
  assert.match(body, /overflow-y:\s*auto;/);
  assert.match(body, /scrollbar-gutter:\s*auto;/);
  assert.doesNotMatch(body, /scrollbar-gutter:\s*stable;/);
});

test("поля, предпросмотр, статус и копирование сохранены внутри панели", () => {
  const app = readAppSource();
  const start = app.indexOf("function renderPromptTools(subject, conspect, scene) {");
  const end = app.indexOf("function attachPromptTools(subject, conspect, scene) {");
  assert.ok(start !== -1 && end > start);
  const markup = app.slice(start, end);

  for (const id of ["prompt-wish", "prompt-preview", "copy-prompt", "prompt-status", "prompt-panel-close"]) {
    assert.ok(markup.includes('id="' + id + '"'), "в панели нет #" + id);
  }
  assert.match(markup, /class="prompt-preview"><summary>Показать текст промпта<\/summary><pre><code id="prompt-preview"><\/code><\/pre><\/details>/);
  assert.match(markup, /<span id="prompt-status" class="hint" role="status"><\/span>/);
  assert.match(markup, /<label class="prompt-wish-label" for="prompt-wish">/);
  assert.ok(markup.indexOf('class="prompt-panel-body"') < markup.indexOf('class="prompt-wish-field"'));
  assert.ok(markup.indexOf('class="prompt-wish-field"') < markup.indexOf('id="prompt-wish"'));
  assert.ok(markup.indexOf('id="prompt-wish"') < markup.indexOf('id="prompt-preview"'));
  assert.match(markup, /class="icon-button prompt-panel-close" id="prompt-panel-close" ' \+\s*'aria-label="' \+ A\.esc\(PROMPT_PANEL_CLOSE_LABEL\) \+ '"/);

  // Живой предпросмотр и копирование не изменились.
  assert.match(app, /function attachPromptTools\(subject, conspect, scene\) \{\s*A\.attachPromptPanel\(\);/);
  assert.match(app, /preview\.textContent = buildScenePrompt\(subject, conspect, scene, wishInput\.value\);/);
  assert.match(app, /wishInput\.addEventListener\("input", refreshPreview\);/);
  // Пожелание растёт по строкам: перед замером высота сбрасывается, к
  // scrollHeight прибавляется рамка border-box, иначе поле всегда скроллится.
  assert.match(
    app,
    /wishInput\.addEventListener\("input", function \(\) \{\s*A\.fitPromptWishHeight\(wishInput\);\s*\}\);/
  );
  assert.match(
    app,
    /function fitPromptWishHeight\(input\) \{[\s\S]*?if \(!input \|\| !input\.getClientRects\(\)\.length\) \{\s*return;\s*\}\s*input\.style\.height = "auto";[\s\S]*?var border = input\.offsetHeight - input\.clientHeight;\s*input\.style\.height = input\.scrollHeight \+ border \+ "px";/
  );
  assert.match(app, /copyTextToClipboard\(\s*prompt,\s*function \(\) \{/);
  assert.match(app, /var details = document\.querySelector\("\.prompt-preview"\);\s*if \(details\) \{\s*details\.open = true;/);
  assert.match(app, /status\.textContent = "Промпт скопирован — вставьте его в нейросеть\.";/);
  assert.match(app, /status\.textContent = "Браузер не дал доступ к буферу — текст открыт ниже, скопируйте вручную\.";/);
});

test("модальная панель закрывается, держит focus trap и снимает слушатели", () => {
  const app = readAppSource();

  assert.match(
    app,
    /toggle\.addEventListener\("click", function \(\) \{\s*if \(promptPanelState && promptPanelState\.open\) \{\s*closePromptPanel\(\{ focus: true \}\);\s*\} else \{\s*openPromptPanel\(\);\s*\}\s*\}\);/
  );
  assert.match(
    app,
    /closeButton\.addEventListener\("click", function \(\) \{\s*closePromptPanel\(\{ focus: true \}\);\s*\}\);/
  );

  // Escape закрывает и возвращает фокус; Tab/Shift+Tab зацикливают фокус
  // внутри панели (первый/последний фокусируемый элемент).
  assert.match(
    app,
    /function onPromptPanelKeydown\(event\) \{[\s\S]*?event\.key === "Escape"[\s\S]*?event\.preventDefault\(\);\s*closePromptPanel\(\{ focus: true \}\);\s*return;[\s\S]*?event\.key !== "Tab"/
  );
  assert.match(app, /function promptPanelFocusable\(\) \{[\s\S]*?querySelectorAll\([\s\S]*?summary,[\s\S]*?getClientRects/);
  assert.match(
    app,
    /if \(event\.shiftKey\) \{\s*if \(!inside \|\| active === first\) \{\s*event\.preventDefault\(\);\s*last\.focus\(\);/
  );
  assert.match(
    app,
    /if \(!inside \|\| active === last\) \{\s*event\.preventDefault\(\);\s*first\.focus\(\);/
  );

  // Клик по подложке закрывает только после pointerdown именно на ней:
  // конец выделения текста из панели (detail > 0) её не закрывает.
  assert.match(
    app,
    /function onPromptPanelPointerDown\(event\) \{[\s\S]*?promptPanelState\.backdropPressed = event\.target === promptPanelState\.backdrop;/
  );
  assert.match(
    app,
    /function onPromptPanelClick\(event\) \{[\s\S]*?var pressedOnBackdrop = state\.backdropPressed;[\s\S]*?if \(event\.target !== state\.backdrop\) \{\s*return;\s*\}[\s\S]*?if \(event\.detail !== 0 && !pressedOnBackdrop\) \{\s*return;\s*\}[\s\S]*?closePromptPanel\(\{ focus: true \}\);/
  );

  // Открытие показывает подложку и панель, блокирует прокрутку фона и
  // уводит фокус в textarea; закрытие прячет всё и возвращает фокус.
  assert.match(
    app,
    /state\.open = true;\s*state\.backdropPressed = false;\s*promptPanelLockPageScroll\(\);\s*state\.backdrop\.hidden = false;\s*state\.panel\.hidden = false;\s*syncPromptPanelToggle\(state\.toggle, true\);\s*addPromptPanelDocumentListeners\(\);/
  );
  assert.match(app, /var wishInput = document\.getElementById\("prompt-wish"\);\s*if \(wishInput\) \{\s*wishInput\.focus\(\{ preventScroll: true \}\);/);
  assert.match(
    app,
    /var wishInput = document\.getElementById\("prompt-wish"\);\s*if \(wishInput\) \{\s*wishInput\.focus\(\{ preventScroll: true \}\);\s*fitPromptWishHeight\(wishInput\);/
  );
  assert.match(
    app,
    /state\.backdrop\.hidden = true;\s*state\.panel\.hidden = true;\s*syncPromptPanelToggle\(state\.toggle, false\);\s*removePromptPanelDocumentListeners\(\);\s*promptPanelUnlockPageScroll\(\);\s*if \(options && options\.focus[\s\S]*?state\.toggle\.focus\(\{ preventScroll: true \}\)/
  );

  assert.match(
    app,
    /function promptPanelLockPageScroll\(\) \{[\s\S]*?setProperty\(\s*"--prompt-scrollbar-w",[\s\S]*?document\.body\.classList\.add\("prompt-panel-open"\);/
  );
  assert.match(
    app,
    /function promptPanelUnlockPageScroll\(\) \{[\s\S]*?document\.body\.classList\.remove\("prompt-panel-open"\);[\s\S]*?removeProperty\("--prompt-scrollbar-w"\);/
  );

  // Все глобальные слушатели (keydown/pointerdown/click и resize для
  // пересчёта textarea) снимаются и при закрытии, и при смене маршрута.
  const addStart = app.indexOf("function addPromptPanelDocumentListeners() {");
  const removeStart = app.indexOf("function removePromptPanelDocumentListeners() {");
  const openStart = app.indexOf("function openPromptPanel() {");
  assert.ok(addStart !== -1 && removeStart > addStart && openStart > removeStart);
  const addBlock = app.slice(addStart, removeStart);
  const removeBlock = app.slice(removeStart, openStart);
  assert.match(addBlock, /document\.addEventListener\("keydown", onPromptPanelKeydown, false\);/);
  assert.match(addBlock, /document\.addEventListener\("pointerdown", onPromptPanelPointerDown, false\);/);
  assert.match(addBlock, /document\.addEventListener\("click", onPromptPanelClick, false\);/);
  assert.match(removeBlock, /document\.removeEventListener\("keydown", onPromptPanelKeydown, false\);/);
  assert.match(removeBlock, /document\.removeEventListener\("pointerdown", onPromptPanelPointerDown, false\);/);
  assert.match(removeBlock, /document\.removeEventListener\("click", onPromptPanelClick, false\);/);
  assert.match(addBlock, /window\.addEventListener\("resize", onPromptPanelResize, false\);/);
  assert.match(removeBlock, /window\.removeEventListener\("resize", onPromptPanelResize, false\);/);
  assert.doesNotMatch(addBlock, /positionPromptPanel|--prompt-panel-top/);
  assert.doesNotMatch(removeBlock, /positionPromptPanel|--prompt-panel-top/);

  assert.match(
    app,
    /function resetPromptPanel\(\) \{[\s\S]*?removePromptPanelDocumentListeners\(\);[\s\S]*?promptPanelUnlockPageScroll\(\);[\s\S]*?promptPanelState = null;/
  );
  assert.match(
    app,
    /A\.destroyCommentsWidget\(\);\s*A\.resetCodeFullscreen\(\);\s*A\.resetPromptPanel\(\);\s*A\.resetCommentCounters\(\);/
  );
});
