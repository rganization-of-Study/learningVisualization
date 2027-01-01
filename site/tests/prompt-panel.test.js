"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const SITE = path.resolve(__dirname, "..");

function readSite(name) {
  return fs.readFileSync(path.join(SITE, name), "utf8");
}

// Возвращает первое правило с точным селектором (вместе с фигурными скобками).
function cssRule(css, selector) {
  const marker = selector + " {";
  const start = css.indexOf(marker);
  assert.notEqual(start, -1, "в style.css нет правила " + selector);
  const end = css.indexOf("}", start);
  assert.notEqual(end, -1, "не закрыта скобка у " + selector);
  return css.slice(start, end + 1);
}

test("промпт вынесен из потока в скрытую модальную панель на подложке", () => {
  const app = readSite("app.js");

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
  assert.equal((app.match(/html \+= renderPromptTools\(subject, conspect, scene\);/g) || []).length, 1);
  assert.doesNotMatch(
    app,
    /html \+= renderPromptTools\(subject, conspect, scene\);\s*\n\s*html \+= renderNarration\(scene\);/
  );
  const sceneStart = app.indexOf("function renderScene(subject, conspect, scene) {");
  assert.ok(sceneStart !== -1);
  const narrationIndex = app.indexOf("html += renderNarration(scene);", sceneStart);
  const promptIndex = app.indexOf("html += renderPromptTools(subject, conspect, scene);", sceneStart);
  assert.ok(narrationIndex !== -1 && promptIndex !== -1);
  assert.ok(promptIndex > narrationIndex, "панель должна рендериться после потока страницы");
  assert.match(app, /html \+= renderPromptTools\(subject, conspect, scene\);\s*\n\s*return html;/);

  // Панель по-прежнему монтируется на каждый рендер фрагмента.
  assert.match(app, /attachPromptTools\(subject, conspect, scene\);/);
});

test("кнопка AI — inline SVG в строке #scene-title справа", () => {
  const app = readSite("app.js");

  const sceneStart = app.indexOf("function renderScene(subject, conspect, scene) {");
  const rowIndex = app.indexOf('<div class="scene-title-row">', sceneStart);
  const titleIndex = app.indexOf('id="scene-title"', rowIndex);
  const toggleIndex = app.indexOf("renderPromptToggle()", titleIndex);
  assert.ok(rowIndex > sceneStart && titleIndex > rowIndex && toggleIndex > titleIndex);
  assert.match(
    app,
    /html \+= '<div class="scene-title-row">';[\s\S]{0,1200}?id="scene-title"[\s\S]{0,700}?html \+= renderPromptToggle\(\);[\s\S]{0,80}?html \+= "<\/div>";/
  );

  assert.match(
    app,
    /function renderPromptToggle\(\) \{[\s\S]*?class="icon-button scene-ai-toggle" id="scene-ai-toggle"[\s\S]*?aria-controls="prompt-panel" aria-expanded="false"/
  );
  assert.match(app, /aria-label="' \+ esc\(PROMPT_PANEL_OPEN_LABEL\) \+ '"/);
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
    /function syncPromptPanelToggle\(button, active\) \{[\s\S]*?button\.classList\.toggle\("is-active", active\);[\s\S]*?button\.setAttribute\("aria-expanded", active \? "true" : "false"\);[\s\S]*?active \? PROMPT_PANEL_CLOSE_LABEL : PROMPT_PANEL_OPEN_LABEL/
  );
});

test("подложка центрирует панель, размер фиксирован, скроллится только тело", () => {
  const css = readSite("style.css");
  const app = readSite("app.js");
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

  // Явные width/height самой панели: ни auto, ни привязки к содержимому,
  // ни собственного fixed-позиционирования — место задаёт только подложка.
  assert.match(panel, /display:\s*flex;/);
  assert.match(panel, /flex-direction:\s*column;/);
  assert.match(panel, /width:\s*min\(34rem, calc\(100vw - 2rem\)\);/);
  assert.match(panel, /height:\s*min\(38rem, calc\(100vh - 2rem\)\);/);
  assert.match(panel, /max-width:\s*calc\(100vw - 2rem\);/);
  assert.match(panel, /max-height:\s*calc\(100vh - 2rem\);/);
  assert.doesNotMatch(panel, /(?:^|[;\s])(?:min-|max-)?(?:height|width):\s*auto\s*;/);
  assert.doesNotMatch(panel, /position:\s*(?:fixed|absolute)\s*;/);
  assert.match(panel, /overflow:\s*hidden;/);

  // Динамического позиционирования по кнопке и resize-слушателя больше нет.
  assert.doesNotMatch(css, /--prompt-panel-top/);
  assert.doesNotMatch(app, /--prompt-panel-top|positionPromptPanel|onPromptPanelResize/);
  assert.doesNotMatch(app, /addEventListener\("resize", onPromptPanel/);

  // Шапка не участвует в прокрутке, h2 и крестик выровнены по центру строки.
  assert.match(head, /display:\s*flex;/);
  assert.match(head, /align-items:\s*center;/);
  assert.match(head, /flex:\s*0 0 auto;/);
  assert.match(head, /padding:\s*0\.75rem var\(--prompt-panel-pad\);/);
  assert.match(css, /\.prompt-panel-head h2 \{[^}]*flex:\s*1 1 auto;[^}]*min-width:\s*0;/);
  assert.match(css, /\.icon-button\.prompt-panel-close \{[^}]*flex:\s*0 0 auto;[^}]*margin-left:\s*auto;/);

  // Шапка и тело используют одну горизонтальную сетку; тело — единственный
  // вертикальный скроллер с обязательным min-height: 0 во flex-колонке.
  assert.match(body, /display:\s*flex;/);
  assert.match(body, /flex-direction:\s*column;/);
  assert.match(body, /gap:\s*0\.75rem;/);
  assert.match(body, /flex:\s*1 1 auto;/);
  assert.match(body, /min-height:\s*0;/);
  assert.match(body, /padding:\s*1rem var\(--prompt-panel-pad\);/);
  assert.match(body, /overflow-y:\s*auto;/);
  assert.match(body, /overflow-x:\s*hidden;/);
  assert.match(body, /scrollbar-gutter:\s*stable;/);

  // Поле пожелания — на всю ширину, группа label+textarea отделена от
  // остальных блоков общим gap; статус слева, кнопка копирования справа.
  const field = cssRule(css, ".prompt-wish-field");
  assert.match(field, /display:\s*flex;/);
  assert.match(field, /flex-direction:\s*column;/);
  assert.match(field, /gap:\s*0\.25rem;/);
  assert.match(cssRule(css, ".prompt-wish"), /width:\s*100%;/);
  assert.match(cssRule(css, ".prompt-preview"), /width:\s*100%;/);
  assert.match(cssRule(css, ".prompt-panel-body .narration-actions"), /justify-content:\s*flex-end;/);
  assert.match(cssRule(css, ".prompt-panel-body #prompt-status"), /flex:\s*1 1 12rem;[^}]*min-width:\s*0;/);
  assert.match(cssRule(css, ".prompt-panel-body #copy-prompt"), /flex:\s*0 1 auto;[^}]*margin-left:\s*auto;/);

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

  // Firefox-список общих скроллбаров — тело панели добавлено туда же;
  // Chromium подхватывает его общим ::-webkit-scrollbar.
  assert.match(
    css,
    /@supports \(-moz-appearance: none\) \{[\s\S]*?\.prompt-panel-body,[\s\S]*?scrollbar-width: thin;/
  );

  // Строка заголовка не даёт длинному h1 распереть колонку.
  const titleRow = cssRule(css, ".scene-title-row");
  assert.match(titleRow, /display:\s*flex;/);
  assert.match(titleRow, /justify-content:\s*space-between;/);
  assert.match(css, /\.scene-title-row #scene-title \{\s*flex: 0 1 auto;\s*min-width: 0;\s*\}/);
  assert.match(css, /\.icon-button\.scene-ai-toggle \{[^}]*flex: 0 0 auto;/);
});

test("поля, предпросмотр, статус и копирование сохранены внутри панели", () => {
  const app = readSite("app.js");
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
  assert.match(markup, /class="icon-button prompt-panel-close" id="prompt-panel-close" ' \+\s*'aria-label="' \+ esc\(PROMPT_PANEL_CLOSE_LABEL\) \+ '"/);

  // Живой предпросмотр и копирование не изменились.
  assert.match(app, /function attachPromptTools\(subject, conspect, scene\) \{\s*attachPromptPanel\(\);/);
  assert.match(app, /preview\.textContent = buildScenePrompt\(subject, conspect, scene, wishInput\.value\);/);
  assert.match(app, /wishInput\.addEventListener\("input", refreshPreview\);/);
  assert.match(app, /copyTextToClipboard\(\s*prompt,\s*function \(\) \{/);
  assert.match(app, /var details = document\.querySelector\("\.prompt-preview"\);\s*if \(details\) \{\s*details\.open = true;/);
  assert.match(app, /status\.textContent = "Промпт скопирован — вставьте его в нейросеть\.";/);
  assert.match(app, /status\.textContent = "Браузер не дал доступ к буферу — текст открыт ниже, скопируйте вручную\.";/);
});

test("модальная панель закрывается, держит focus trap и снимает слушатели", () => {
  const app = readSite("app.js");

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

  // Все глобальные слушатели (keydown/pointerdown/click) снимаются и при
  // закрытии, и при смене маршрута; resize-слушателя больше нет.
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
  assert.doesNotMatch(addBlock, /resize/);
  assert.doesNotMatch(removeBlock, /resize/);

  assert.match(
    app,
    /function resetPromptPanel\(\) \{[\s\S]*?removePromptPanelDocumentListeners\(\);[\s\S]*?promptPanelUnlockPageScroll\(\);[\s\S]*?promptPanelState = null;/
  );
  assert.match(
    app,
    /destroyCommentsWidget\(\);\s*resetCodeFullscreen\(\);\s*resetPromptPanel\(\);\s*resetCommentCounters\(\);/
  );
});
