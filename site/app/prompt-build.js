(function (root) {
  "use strict";

  var A = root.LEARNING_APP = root.LEARNING_APP || {};
  function legacyCopyText(text) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (error) {
      ok = false;
    }
    document.body.removeChild(area);
    return ok;
  }

  function copyTextToClipboard(text, onDone, onFail) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(onDone, function () {
        if (legacyCopyText(text)) {
          onDone();
        } else if (onFail) {
          onFail();
        }
      });
    } else if (legacyCopyText(text)) {
      onDone();
    } else if (onFail) {
      onFail();
    }
  }

  function fencedCode(text) {
    var fence = "```";
    while (text.indexOf(fence) !== -1) {
      fence += "`";
    }
    return fence + "\n" + String(text).replace(/\s+$/, "") + "\n" + fence;
  }

  function buildScenePrompt(subject, conspect, scene, wish) {
    var narration = A.getNarrationEdit(scene) || scene.narration || "";
    var local = A.isLocalScene(scene);
    var source = A.effectiveSceneCode(scene);
    var defaultTask = local
      ? "Составь фрагмент с нуля: одна сцена Manim, словарь `SCENE_META` с `title`, `summary` и `narration`, без побочных эффектов на уровне модуля."
      : "Допишите здесь пожелание к правке. Если пожелания нет — предложи улучшения фрагмента и объясни их.";
    var task = wish && wish.trim() ? wish.trim() : defaultTask;

    var locationLines = [
      "- Репозиторий: " + A.repoHomeUrl(),
      "- Предмет: " + A.effectiveSubjectTitle(subject) + " (`" + subject.dir + "`)",
      "- Конспект: " + A.effectiveConspectTitle(conspect) + " (`" + conspect.dir + "`)",
      "- Фрагмент: " + A.sceneTitle(scene) + " — `" + A.scenePath(conspect, scene) + "`",
      "- Класс сцены: `" + (scene.class || "Scene") + "`",
      "- Краткое описание: " + (A.sceneSummary(scene) || "не задано"),
      "- Текст озвучки: " + (narration || "не задан"),
    ];
    if (local) {
      locationLines.push(
        "- Статус: локальный черновик в браузере, файла в репозитории ещё нет"
      );
    }

    var lines = [
      "# Контекст для работы с фрагментом видео-конспекта",
      "",
      "Ты — ИИ-ассистент проекта **" + A.siteBrand() + "**: открытая база учебных",
      "видео-конспектов на Manim. Один конспект разбит на независимые фрагменты,",
      "каждый фрагмент — отдельный Python-файл с одной сценой Manim.",
      "",
      "## Где находится фрагмент",
      "",
    ]
      .concat(locationLines)
      .concat([
        "",
        "## Текущий исходник фрагмента",
        "",
        local && !source.trim()
          ? "Исходника ещё нет: файл не создан в репозитории, фрагмент нужно составить с нуля."
          : fencedCode(source),
        "",
        "## Правила правки",
        "",
        "1. Меняй только этот файл — остальные фрагменты независимы.",
        "2. Сохрани ровно один класс-наследник `Scene` и словарь `SCENE_META`",
        "   с литеральными строками (`title`, `summary`, `narration`).",
        "3. Если меняется смысл фрагмента — обнови `summary` и `narration`.",
        "4. Кириллица выводится через `Text`/`Markdown`, формулы — `MathTex`.",
        "5. Никаких побочных эффектов на уровне модуля, сетевых запросов и",
        "   абсолютных путей: сцена должна оставаться самодостаточной.",
        "6. Не переименовывай файл и id фрагмента, не меняй порядок сцен.",
        "7. Стиль: UTF-8, LF, 4 пробела, осмысленные имена объектов.",
        "8. Не утверждай, что видео отрендерено, если рендер не запускался.",
        "",
        "## Проверки после правки",
        "",
        fencedCode("python tools/check_data.py\npython tools/build_site.py"),
        "",
        "## Задача",
        "",
        task,
        "",
        "## Формат ответа",
        "",
        "1. Кратко: что и почему изменено.",
        "2. Полный код файла после правки.",
        "3. Какие проверки запущены и с каким результатом.",
        "",
      ]);
    return lines.join("\n");
  }

  // Панель промпта — модальный диалог по центру экрана. Подложка
  // .prompt-backdrop занимает весь вьюпорт и центрирует .prompt-panel по
  // обеим осям; по умолчанию подложка и панель скрыты атрибутом hidden.
  // Кнопка в строке заголовка — единственный видимый вход в неё, поэтому
  // весь прежний блок .prompt-tools (пожелание, статус, копирование и
  // предпросмотр) переехал сюда целиком, без изменения id и логики.
  var PROMPT_PANEL_OPEN_LABEL = "Открыть панель промпта для нейросети";
  var PROMPT_PANEL_CLOSE_LABEL = "Закрыть панель промпта для нейросети";
  var PROMPT_PANEL_OPEN_HINT =
    "Открыть панель с промптом для нейросети. Escape закрывает панель и возвращает фокус на кнопку.";
  var PROMPT_PANEL_CLOSE_HINT =
    "Закрыть панель промпта для нейросети. Escape тоже закрывает её.";
  var PROMPT_PANEL_ICON_SVG =
    '<svg class="icon-button-icon icon-button-icon-main" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M10 3.5l1.6 4.4 4.4 1.6-4.4 1.6L10 15.5l-1.6-4.4L4 9.5l4.4-1.6z"/><path d="M18.5 14v5"/><path d="M16 16.5h5"/><path d="M5.5 17v3"/><path d="M4 18.5h3"/></svg>';
  var PROMPT_PANEL_CLOSE_ICON_SVG =
    '<svg class="icon-button-icon icon-button-icon-alt" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
  var PROMPT_PANEL_X_SVG =
    '<svg class="icon-button-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

  function renderPromptToggle() {
    return (
      '<button type="button" class="icon-button scene-ai-toggle" id="scene-ai-toggle" ' +
      'aria-controls="prompt-panel" aria-expanded="false" ' +
      'aria-label="' + A.esc(PROMPT_PANEL_OPEN_LABEL) + '" ' +
      'title="' + A.esc(PROMPT_PANEL_OPEN_LABEL) + '" ' +
      'data-longhint="' + A.esc(PROMPT_PANEL_OPEN_HINT) + '">' +
      PROMPT_PANEL_ICON_SVG +
      PROMPT_PANEL_CLOSE_ICON_SVG +
      "</button>"
    );
  }

  function renderPromptTools(subject, conspect, scene) {
    var hint = A.isLocalScene(scene)
      ? "Копирует контекст черновика: проект, путь, метаданные, озвучку и правила. Без пожелания в блоке «Задача» будет просьба составить фрагмент с нуля."
      : "Копирует контекст фрагмента: проект, путь, метаданные, озвучку и текущий код; внизу промпта — блок «Задача» с вашим пожеланием.";
    return (
      '<div class="prompt-backdrop" id="prompt-backdrop" hidden>' +
      '<aside class="prompt-panel" id="prompt-panel" role="dialog" aria-modal="true" ' +
      'aria-labelledby="prompt-panel-title" hidden>' +
      '<div class="prompt-panel-head">' +
      '<h2 id="prompt-panel-title">Промпт для нейросети</h2>' +
      '<button type="button" class="icon-button prompt-panel-close" id="prompt-panel-close" ' +
      'aria-label="' + A.esc(PROMPT_PANEL_CLOSE_LABEL) + '" title="Закрыть">' +
      PROMPT_PANEL_X_SVG +
      "</button>" +
      "</div>" +
      '<div class="prompt-panel-body">' +
      '<div class="prompt-wish-field">' +
      '<label class="prompt-wish-label" for="prompt-wish">Пожелание к правке (необязательно)</label>' +
      '<textarea id="prompt-wish" class="prompt-wish" rows="2" placeholder="Например: сделай подписи крупнее и добавь пример с расходящейся последовательностью"></textarea>' +
      "</div>" +
      '<p class="narration-actions">' +
      '<span id="prompt-status" class="hint" role="status"></span>' +
      '<button type="button" class="button" id="copy-prompt" data-longhint="' + A.esc(hint) +
      '">Скопировать промпт для нейросети</button>' +
      "</p>" +
      '<details class="prompt-preview"><summary>Показать текст промпта</summary><pre><code id="prompt-preview"></code></pre></details>' +
      "</div>" +
      "</aside>" +
      "</div>"
    );
  }

  function attachPromptTools(subject, conspect, scene) {
    A.attachPromptPanel();
    var copyButton = document.getElementById("copy-prompt");
    var wishInput = document.getElementById("prompt-wish");
    var preview = document.getElementById("prompt-preview");
    var status = document.getElementById("prompt-status");
    if (!copyButton || !wishInput || !preview) {
      return;
    }

    function refreshPreview() {
      preview.textContent = buildScenePrompt(subject, conspect, scene, wishInput.value);
    }

    refreshPreview();
    wishInput.addEventListener("input", refreshPreview);
    wishInput.addEventListener("input", function () {
      A.fitPromptWishHeight(wishInput);
    });

    copyButton.addEventListener("click", function () {
      var prompt = buildScenePrompt(subject, conspect, scene, wishInput.value);
      copyTextToClipboard(
        prompt,
        function () {
          if (status) {
            status.textContent = "Промпт скопирован — вставьте его в нейросеть.";
          }
          var original = copyButton.textContent;
          copyButton.textContent = "Скопировано";
          window.setTimeout(function () {
            copyButton.textContent = original;
          }, 1500);
        },
        function () {
          if (status) {
            status.textContent = "Браузер не дал доступ к буферу — текст открыт ниже, скопируйте вручную.";
          }
          var details = document.querySelector(".prompt-preview");
          if (details) {
            details.open = true;
          }
        }
      );
    });
  }

  // --- exports ---
  A.legacyCopyText = legacyCopyText;
  A.copyTextToClipboard = copyTextToClipboard;
  A.fencedCode = fencedCode;
  A.buildScenePrompt = buildScenePrompt;
  Object.defineProperty(A, "PROMPT_PANEL_OPEN_LABEL", {
    enumerable: true,
    get: function () { return PROMPT_PANEL_OPEN_LABEL; },
    set: function (value) { PROMPT_PANEL_OPEN_LABEL = value; },
  });
  Object.defineProperty(A, "PROMPT_PANEL_CLOSE_LABEL", {
    enumerable: true,
    get: function () { return PROMPT_PANEL_CLOSE_LABEL; },
    set: function (value) { PROMPT_PANEL_CLOSE_LABEL = value; },
  });
  Object.defineProperty(A, "PROMPT_PANEL_OPEN_HINT", {
    enumerable: true,
    get: function () { return PROMPT_PANEL_OPEN_HINT; },
    set: function (value) { PROMPT_PANEL_OPEN_HINT = value; },
  });
  Object.defineProperty(A, "PROMPT_PANEL_CLOSE_HINT", {
    enumerable: true,
    get: function () { return PROMPT_PANEL_CLOSE_HINT; },
    set: function (value) { PROMPT_PANEL_CLOSE_HINT = value; },
  });
  Object.defineProperty(A, "PROMPT_PANEL_ICON_SVG", {
    enumerable: true,
    get: function () { return PROMPT_PANEL_ICON_SVG; },
    set: function (value) { PROMPT_PANEL_ICON_SVG = value; },
  });
  Object.defineProperty(A, "PROMPT_PANEL_CLOSE_ICON_SVG", {
    enumerable: true,
    get: function () { return PROMPT_PANEL_CLOSE_ICON_SVG; },
    set: function (value) { PROMPT_PANEL_CLOSE_ICON_SVG = value; },
  });
  Object.defineProperty(A, "PROMPT_PANEL_X_SVG", {
    enumerable: true,
    get: function () { return PROMPT_PANEL_X_SVG; },
    set: function (value) { PROMPT_PANEL_X_SVG = value; },
  });
  A.renderPromptToggle = renderPromptToggle;
  A.renderPromptTools = renderPromptTools;
  A.attachPromptTools = attachPromptTools;
})(window);
