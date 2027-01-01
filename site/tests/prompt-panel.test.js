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

test("промпт вынесен из потока в скрытую панель, а не в inline-секцию", () => {
  const app = readSite("app.js");

  // Старая section.prompt-tools из разметки удалена: её id и класса больше нет.
  assert.doesNotMatch(app, /<section class="prompt-tools"/);
  assert.doesNotMatch(app, /id="prompt-tools"/);

  // Вместо неё — aside с role=dialog, доступным именем и hidden по умолчанию.
  assert.match(
    app,
    /<aside class="prompt-panel" id="prompt-panel" role="dialog" aria-modal="false" ' \+\s*'aria-labelledby="prompt-panel-title" hidden>'/
  );
  assert.match(app, /<div class="prompt-panel-body">/);
  assert.match(app, /<h2 id="prompt-panel-title">Промпт для нейросети<\/h2>/);

  // В renderScene панель больше не стоит между бейджами и озвучкой: она
  // вызывается один раз в конце, уже после nav соседних фрагментов. В поток
  // её не пускает position: fixed, поэтому порядок в DOM не важен для вёрстки.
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

  // Панель по-прежнему монтируется на каждого рендер фрагмента.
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

test("панель фиксированного размера, скроллится только её тело", () => {
  const css = readSite("style.css");
  const panel = cssRule(css, ".prompt-panel");
  const body = cssRule(css, ".prompt-panel-body");
  const head = cssRule(css, ".prompt-panel-head");

  assert.match(panel, /position:\s*fixed;/);
  assert.match(panel, /display:\s*flex;/);
  assert.match(panel, /flex-direction:\s*column;/);
  // Явные width/height: ни auto, ни привязки к содержимому.
  assert.match(panel, /width:\s*min\(26rem, calc\(100vw - 2rem\)\);/);
  assert.match(panel, /height:\s*min\(38rem, calc\(100vh - var\(--prompt-panel-top\) - 1rem\)\);/);
  assert.doesNotMatch(panel, /(?:^|[;\s])(?:min-|max-)?height:\s*auto\s*;/);
  assert.match(panel, /overflow:\s*hidden;/);

  // Шапка не участвует в прокрутке (flex: 0 0 auto), тело — единственный
  // вертикальный скроллер с обязательным min-height: 0 во flex-колонке.
  assert.match(head, /flex:\s*0 0 auto;/);
  assert.match(body, /flex:\s*1 1 auto;/);
  assert.match(body, /min-height:\s*0;/);
  assert.match(body, /overflow-y:\s*auto;/);
  assert.match(body, /overflow-x:\s*hidden;/);

  // hidden обязан побеждать display: flex, иначе панель будет видна сразу.
  assert.match(css, /\.prompt-panel\[hidden\] \{\s*display: none;\s*\}/);

  // Панель ниже коммита/подсказки (чтобы не перекрывать их), но выше контента.
  const zIndex = Number(/z-index:\s*(\d+);/.exec(panel)[1]);
  const commitZIndex = Number(/z-index:\s*(\d+);/.exec(cssRule(css, ".commit-backdrop"))[1]);
  const hintZIndex = Number(/z-index:\s*(\d+);/.exec(cssRule(css, ".long-hint"))[1]);
  assert.ok(Number.isFinite(zIndex));
  assert.ok(zIndex < commitZIndex, "панель промпта должна быть ниже панели коммита");
  assert.ok(zIndex < hintZIndex, "панель промпта должна быть ниже подсказки");
  assert.ok(zIndex > 100, "панель должна быть поверх обычного контента");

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
  assert.ok(markup.indexOf('class="prompt-panel-body"') < markup.indexOf('id="prompt-wish"'));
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

test("панель закрывается, возвращает фокус и снимает глобальные слушатели", () => {
  const app = readSite("app.js");

  assert.match(
    app,
    /toggle\.addEventListener\("click", function \(\) \{\s*if \(promptPanelState && promptPanelState\.open\) \{\s*closePromptPanel\(\{ focus: true \}\);\s*\} else \{\s*openPromptPanel\(\);\s*\}\s*\}\);/
  );
  assert.match(
    app,
    /closeButton\.addEventListener\("click", function \(\) \{\s*closePromptPanel\(\{ focus: true \}\);\s*\}\);/
  );
  assert.match(
    app,
    /function onPromptPanelKeydown\(event\) \{[\s\S]*?event\.key !== "Escape"[\s\S]*?event\.preventDefault\(\);\s*closePromptPanel\(\{ focus: true \}\);/
  );
  assert.match(
    app,
    /function onPromptPanelPointerDown\(event\) \{[\s\S]*?closePromptPanel\(\{ focus: false \}\);\s*\}/
  );
  assert.match(
    app,
    /function onPromptPanelClick\(event\) \{[\s\S]*?event\.detail !== 0 \|\|[\s\S]*?closePromptPanel\(\{ focus: false \}\);\s*\}/
  );

  // Открытие показывает панель, опускает её под кнопку заголовка и уводит
  // фокус в textarea; закрытие прячет и возвращает фокус на переключатель.
  assert.match(app, /state\.open = true;\s*positionPromptPanel\(\);\s*state\.panel\.hidden = false;/);
  assert.match(app, /state\.panel\.hidden = true;\s*syncPromptPanelToggle\(state\.toggle, false\);\s*removePromptPanelDocumentListeners\(\);\s*if \(options && options\.focus[\s\S]*?state\.toggle\.focus\(\{ preventScroll: true \}\);/);
  assert.match(app, /var wishInput = document\.getElementById\("prompt-wish"\);\s*if \(wishInput\) \{\s*wishInput\.focus\(\{ preventScroll: true \}\);/);
  assert.match(app, /var top = Math\.max\(16, Math\.round\(rect\.bottom \+ 8\)\);/);
  assert.match(app, /state\.panel\.style\.setProperty\("--prompt-panel-top", top \+ "px"\);/);

  // Все глобальные слушатели снимаются и при закрытии, и при смене маршрута.
  assert.match(
    app,
    /function removePromptPanelDocumentListeners\(\) \{[\s\S]*?document\.removeEventListener\("keydown", onPromptPanelKeydown, false\);[\s\S]*?document\.removeEventListener\("pointerdown", onPromptPanelPointerDown, false\);[\s\S]*?document\.removeEventListener\("click", onPromptPanelClick, false\);[\s\S]*?window\.removeEventListener\("resize", onPromptPanelResize, false\);/
  );
  assert.match(
    app,
    /function resetPromptPanel\(\) \{[\s\S]*?removePromptPanelDocumentListeners\(\);[\s\S]*?promptPanelState = null;/
  );
  assert.match(
    app,
    /destroyCommentsWidget\(\);\s*resetCodeFullscreen\(\);\s*resetPromptPanel\(\);\s*resetCommentCounters\(\);/
  );
});
