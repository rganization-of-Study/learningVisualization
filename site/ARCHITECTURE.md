# Архитектура сайта Scenebook

Этот файл — источник истины по устройству `site/`: загрузке, модулям,
контрактам, браузерному состоянию, панели коммита и известному техническому
долгу. **Перед изменением сайта прочитайте его целиком.** Общие правила
репозитория и форматы учебных материалов остаются в `AI_PROMPT.md`,
`data/README.md` и `tools/README.md`.

Сайт полностью статический: HTML, CSS и classic-script JavaScript; сборка
сайта не использует сборщик, транспиляцию, внешние CDN и npm-зависимости.
Единственная сторонняя JS-библиотека — заранее собранный локальный
highlight.js для комментариев (`site/vendor/`, §6); его сборка описана в
`site/vendor/README.md`. Сайт можно открыть как `site/index.html` напрямую
или через GitHub Pages. Серверных запросов сайт не делает; единственная
сеть — публичное GET-чтение GitHub Issues для комментариев и
`raw.githubusercontent.com` при сборке патча.

## Оглавление

1. [Карта файлов и порядок загрузки](#1-карта-файлов-и-порядок-загрузки)
2. [Конфиг, идентичность и namespace](#2-конфиг-идентичность-и-namespace)
3. [Данные и локальные правки](#3-данные-и-локальные-правки)
4. [Маршруты, рендер и история действий](#4-маршруты-рендер-и-история-действий)
5. [Модули `site/app/`](#5-модули-siteapp)
6. [Комментарии из GitHub Issues](#6-комментарии-из-github-issues)
7. [Патч и панель коммита](#7-патч-и-панель-коммита)
8. [Редактор кода и полосы diff](#8-редактор-кода-и-полосы-diff)
9. [Панель промпта](#9-панель-промпта)
10. [CSS, вёрстка и оформление](#10-css-вёрстка-и-оформление)
11. [Тесты и helpers](#11-тесты-и-helpers)
12. [Известный технический долг и ловушки](#12-известный-технический-долг-и-ловушки)

---

## 1. Карта файлов и порядок загрузки

```text
site/
  index.html          единственный HTML; манифест CSS и classic-script частей
  config.js           window.SITE_CONFIG: версия, имя, namespace, репозиторий, комментарии
  identity.js         UMD: имя сайта, ключи хранилища, миграция, подпись патча
  data.js             window.LEARNING_DATA; генерируется tools/build_site.py
  scene-order.js      UMD: сравнение текущего и исходного порядка фрагментов
  code-diff.js        UMD: построчный diff для полос редактора
  python-highlight.js UMD: regexp-токенизатор Python для редактора (не комментариев)
  vendor/             highlight.js 11.13.0: highlight.min.js, лицензия, README (см. §6)
  patch.js             UMD-агрегатор: window.LEARNING_PATCH
  patch/              19 UMD-частей патч-генератора
  comments.js         UMD-агрегатор: window.LEARNING_COMMENTS
  comments/           17 UMD-частей чтения GitHub Issues
  app.js              финальный bootstrap (54 строки)
  app/                59 classic-script частей; все пишут в window.LEARNING_APP
  styles/             20 CSS-модулей; порядок задают <link> в index.html
  tests/              Node-тесты node:test и helpers/
  CHANGELOG.md        история версий сайта
  ARCHITECTURE.md     этот документ
```

`site/tests/helpers/` содержит `app-source.js`, `site-styles.js`,
`patch-api.js`, `client-fixtures.js`, `comment-code-fixtures.js`,
`notification-fixtures.js` и `notifications-fixtures.js` (см. §11).
`site/styles/` и `site/app/*.js` не являются самостоятельными точками входа:
их всегда подключает `index.html`. Отдельные `style.css`, `client.js` или
монолитный `app.js` вернуть нельзя — структурные тесты проверяют, что все
части с диска подключены ровно один раз и в ожидаемом порядке.

### Порядок подключения

`index.html` — единственный манифест. В `<head>` сначала идут 20
`<link rel="stylesheet">`, затем `config.js`, `identity.js` и inline-скрипт
темы. Этот скрипт читает `data-theme` и `data-code-style` до первой отрисовки
и не должен удаляться: он предотвращает мигание. `identity.js` обязан идти
после `config.js` и до inline-скрипта, потому что миграция namespace должна
завершиться до чтения ключей темы.

В конце `<body>`, строго в этом порядке:

```text
data.js
19 частей patch/ → patch.js
vendor/highlight.min.js
17 частей comments/ → comments.js
scene-order.js
code-diff.js
python-highlight.js
59 частей app/ → app.js
```

`vendor/highlight.min.js` — локальный highlight.js 11.13.0 (194 языка,
BSD-3-Clause) с UMD-экспортом `window.hljs` и CommonJS для Node. Его читает
`comments/markdown-blocks.js`, поэтому он идёт до частей `comments/`.
Подробности и лицензия — `site/vendor/README.md` и
`site/vendor/highlight.js.LICENSE.txt`.

`python-highlight.js` — UMD-токенизатор Python (`window.LEARNING_PYTHON_HIGHLIGHT`)
только для редактора сцены: его читает `app/code-highlight.js`. Комментарии
его больше не используют; он подключается после `code-diff.js` и до частей
`app/`.

`app.js` — последний classic script. Он не объявляет новых API: только
запускает страницу после загрузки частей. Если `document` недоступен
(Node/VM), bootstrap создаёт/находит `LEARNING_APP` и молча выходит. В
браузере он:

1. применяет бренд и версию в подвале;
2. без `window.LEARNING_DATA` рисует сообщение «Данные не собраны» и выходит;
3. сохраняет исходные данные в `historyBaseData`;
4. применяет тему и стиль кода, вешает переключение темы, ресайзеры,
   перетаскивание, подсказки, горячие клавиши истории, панель коммита и
   уведомления (`attachNotifications()` — кнопка и панель в шапке);
5. на `storage` из другой вкладки очищает `storeCache` и планирует пересчёт
   панели коммита, а также перерисовывает бейдж и панель уведомлений
   (`syncNotificationsView()`) — данные при этом не перезагружаются;
6. на `hashchange` вызывает `render()` и прокручивает страницу наверх;
7. вызывает `rehydrate()` — единый порядок «черновики → порядок → скрытые →
   `render()`», который затем повторяется после отмены и повтора.

`require("../app.js")` из Node-тестов безопасен: без DOM он ничего не
инициализирует и возвращает `{}`. Но `require` отдельной части из `site/app/`
без `window` не предусмотрен — части заканчиваются на `})(window)`. Для
проверок без DOM используется VM-helper `loadAppParts()`, который сам
подставляет `window === globalThis`.

### Конвенции модулей

- **`site/app/*.js` — classic IIFE, не UMD.** Файл начинается с `(function
  (root) {`, объявляет `var A = root.LEARNING_APP = root.LEARNING_APP || {};`
  и заканчивается `})(window);`. Он объявляет функции/константы и
  экспортирует их в общий `LEARNING_APP`; `import`/`export` запрещены.
  Порядок частей — это порядок зависимостей: часть может читать уже
  загруженные ключи `A`. Новую часть добавляют в `site/app/`, в
  `index.html` и в список `PARTS` теста `site/tests/app-modules.test.js`.
- **`site/comments/*.js` и `site/patch/*.js` — UMD.** В браузере часть
  кладёт фабрику в `window.LEARNING_COMMENTS_PARTS` или
  `window.LEARNING_PATCH_PARTS` под своим именем; агрегатор проверяет
  `REQUIRED`, бросает понятную ошибку о недостающей части и только затем
  отдаёт `window.LEARNING_COMMENTS` / `window.LEARNING_PATCH`. В Node
  агрегатор сам делает `require` каждой части. Новую часть добавляют в
  `index.html` (до агрегатора), в namespace/агрегатор (имя части и
  `REQUIRED`, а для Node — в объект `require`) и в структурный тест
  `comments-modules.test.js` или `patch-modules.test.js`. Порядок в
  `index.html` — такой же контракт, как для `app/`; часть читает предыдущие
  части из namespace.
- **Порядок `comments/` → `comments.js`, `patch/` → `patch.js`,
  `app/` → `app.js` — контракт.** `index.html` содержит и манифест, и
  презентацию; чтобы узнать, где искать функцию, смотрите карту модулей в §5,
  а не ищите всё в `app.js`.
- **Граф вызовов `A.fn` может содержать циклы.** Части не импортируют друг
  друга; ссылки идут через `A`, разрешаются в момент вызова и могут
  образовывать циклы (например, рендер ↔ действия). Это осознанный
  компромисс classic-скриптов, а не циклы загрузки. Загрузочные зависимости
  всё равно должны идти сверху вниз по `index.html`.
- **`LEARNING_APP` — большой общий namespace (сейчас 639 enumerable
  ключей, из них 148 accessor'ов).** Изменяемое состояние владельца
  публикуется через `Object.defineProperty` с `get`/`set`, а не копируется в
  API. Нельзя один раз прочитать `var x = A.someState` и дальше считать это
  актуальным значением или мутировать прочитанное, не вызвав владельца:
  копия останется старой, а общий объект может измениться в другом месте.
  Новое состояние также публикуйте accessor'ом; тест `app-modules.test.js`
  проверяет, что все объявленные функции и `var` попали в namespace.
- **DOM-ссылки ленивые.** `A.contentEl` и `A.sidebarEl` — getter'ы, которые
  при первом обращении вызывают `ensureDomRoots()`; `window.commentsWidget`
  тоже живёт в состоянии. Части можно загружать в VM без DOM, но чтение этих
  ссылок до появления DOM вернёт `null`. Не кешируйте их на уровне модуля.
- Все JS/CSS/HTML-файлы `site/`, кроме `data.js`, должны быть меньше 500
  строк; это проверяет `app-modules.test.js` (CSS — ещё и `styles.test.js`).
  Ограничение не распространяется на документацию и `CHANGELOG.md`.
  Текущие «горячие» по размеру файлы — `tests/counts.test.js` (489 строк),
  `app/notifications.js` (478), `app/notifications-view.js` (470),
  `tests/notifications-feed.test.js` (435) и `tests/commit-drafts.test.js`
  (411): перед ростом их нужно разрезать (подробнее в §12).

---

## 2. Конфиг, идентичность и namespace

`site/config.js` задаёт `window.SITE_CONFIG`. Это публичные настройки, без
токенов, OAuth и Worker:

| Поле | Значение и смысл |
| --- | --- |
| `version` | `1.1.2`; версия только сайта |
| `brand` | `Scenebook`; заголовок вкладки, шапка, подвал, промпт, подпись патча |
| `storagePrefix` | `scenebook`; префикс ключей `localStorage`/`sessionStorage` |
| `legacyStoragePrefixes` | `["learningVisualization"]` — только исторические имена для миграции |
| `owner`, `repo`, `branch` | `study-commons`, `Scenebook`, `main`; ссылки на исходники и GitHub API |
| `commentsLabel` | `comment` — общая метка Issue-комментариев |
| `comments.cacheTtlMs` | TTL кеша комментариев (сейчас 300000 мс) |
| `comments.searchPageLimit` | лимит страниц поиска (2) |
| `comments.commentsPageLimit` | лимит страниц ответов/комментариев (2) |
| `comments.indexPageLimit` | лимит страниц общего индекса счётчиков (5) |
| `comments.notificationsPageLimit` | лимит страниц repository-wide списка комментариев для ленты уведомлений (3) |
| `comments.issuesLimit` | лимит обрабатываемых Issues (10) |
| `comments.perPage` | размер страницы GitHub API (100) |

`comments.notificationsPageLimit` считается отдельно от `indexPageLimit`:
индекс даёт верхние комментарии (по одной Issue на комментарий), а лента
догружает ответы из `GET /repos/<owner>/<repo>/issues/comments` — это другой
endpoint со своей пагинацией. При исчерпании лимита лента помечается
неполной (см. §6).

`site/identity.js` (UMD, доступен в Node) — единственный код, который знает
про имя и namespace. Он экспортирует `brand`, `storagePrefix`, `storageKey`,
`legacyPrefixes`, `remapStorageKey`, `remapHistoryValue`, `migrateStorage`,
`migrateStorages`, `applyBrand`, `pageTitle`, `patchIdentity`.

- `storageKey(config, suffix)` даёт `<prefix>.<suffix>`; ключи темы и кода
  читаются с ним ещё в inline-скрипте `<head>`.
- `patchIdentity(config)` возвращает `{name, email, fileNamePrefix}`: имя —
  бренд (или prefix), e-mail — `noreply@<slug>.local`, префикс имени файла —
  безопасный slug. Эти значения передаются в `formatPatch`, а не зашиты в
  патч-генераторе.
- `pageTitle(config, text)` — `"<text> — <brand>"`; пустой текст даёт просто
  бренд.
- `applyBrand(document, config)` обновляет все `[data-site-brand]`.
- При загрузке в браузере `identity.js` сам вызывает `migrateStorages()`.
  `migrateStorage(storage, config)` переносит ключи старых namespace'ов в
  текущий в обоих хранилищах: существующий новый ключ не перезаписывается
  (попадает в `skipped`); старый ключ удаляется только после успешной записи
  и обратного чтения (`failed` оставляет старый ключ). Для
  `actionHistory`/`actionRedo` ключи внутри снимков `changes[].key` тоже
  переводятся (`remapHistoryValue`). `migrateStorage` возвращает
  `{migrated, skipped, failed}`.
- **Наследие:** миграция универсальна — копирует *все* ключи старого
  префикса, а не только известные текущему коду. Если старый формат кеша
  комментариев или другой устаревший ключ больше не читается, его копия под
  новым namespace остаётся мусором. Это не повод чистить его в миграции без
  отдельной задачи; не считайте наличие ключа доказательством, что он
  используется.

### Ключи `localStorage`

Все ключи ниже имеют вид `<storagePrefix>.<suffix>`; `storageKey()` и
`currentStorageKey()` в `app/env.js` добавляют/переводят префикс. Короткие
имена далее — суффиксы.

| Суффикс | Формат и смысл |
| --- | --- |
| `statusOverrides` | `{ "<conspect.dir>": "<status>" }` |
| `narrationEdits` | `{ "<scene.file>": "<текст озвучки>" }` |
| `sceneMetaEdits` | `{ "<scene.file>": { title?, summary?, id? } }`; `id` — slug без числового префикса |
| `codeEdits` | `{ "<scene.file>": "<код>" }`; пустая строка — полноценная правка |
| `conspectMetaEdits` | `{ "<conspect.dir>": { title?, description? } }` |
| `conspectTagEdits` | `{ "<conspect.dir>": ["тег", ...] }` |
| `subjectMetaEdits` | `{ "<subject.dir>": { title?, description? } }` |
| `localScenes` | `{ "<conspect.dir>": [ {id, file, class, title, summary, narration, code, local:true}, ... ] }` |
| `localSubjects` | `{ "<id>": {id, title, description} }` |
| `localConspects` | `{ "data/<subjectId>/<local-N>": {subjectId, id, title, description} }` |
| `removedScenes` | `{ "<conspect.dir>": ["<scene.file>", ...] }` |
| `removedSubjects` | `{ "<subject.dir>": true }` |
| `sceneOrder` | `{ "<conspect.dir>": ["<scene.file>", ...] }` — порядок видимых сцен |
| `actionHistory`, `actionRedo` | массивы записей истории; `{time, action, object, href, ref, changes}` и изменения `before`/`after` по сырым строкам |
| `theme` | `light` \| `dark` |
| `sidebarWidth` | число px (180–480, по умолчанию 280) |
| `layoutWidth` | число px (720–1800, по умолчанию 1200; 860 — узкий порог) |
| `commitPanelSize` | `{width, height}` в px; применяется с клампом по вьюпорту |
| `codeStyle` | `classic` \| `soft` \| `contrast` |
| `notificationState` | `{read: {"<id>": true}, dismissed: {"<id>": true}}`; UI-состояние просмотра уведомлений |

`notificationState` — не данные и не правка конспекта: это отметки «просмотрено
на странице фрагмента» и «скрыто в панели». Ключ входит в
`HISTORY_IGNORED_KEYS` (`app/state.js`), поэтому не попадает в снимок истории,
не отменяется и не входит в патч. Значения нормализуются
(`normalizeNotificationState`): остаются только пары `id: true`, всё
остальное отбрасывается; сами множества не чистятся и растут (см. §12.12).

Значения читаются через `A.readStore()` (`app/storage.js`): парсинг
JSON-объекта, при ошибке/отсутствии — `{}`. `writeStore()` сериализует,
инвалидирует кеш ключа и планирует синхронизацию панели коммита;
`removeStoreKey()` удаляет ключ и тоже инвалидирует. `readStore` возвращает
**общий объект из `storeCache`**, а не копию: мутация результата без записи
меняет только память до следующей записи/инвалидации. `storeCache` также
очищается на `storage`-событии и при миграции namespace.

`sceneOrder` хранит только видимые файлы. Скрытые фрагменты живут в
`removedScenes`, а их объекты — в рантайм-`removedSceneCache` (не
сериализуется). Для скрытых предметов аналогично: `removedSubjects` —
`dir: true`, а объекты с конспектами — в `removedSubjectCache`. После
перезагрузки кэши собираются из данных заново; записи для исчезнувших
файлов/предметов отбрасываются.

Кеш комментариев — **не** `localStorage`, а `sessionStorage`:
`<prefix>.comments.v1:<owner>/<repo>:<commentsLabel>` для страницы,
`<prefix>.comments.index.v1:<owner>/<repo>:<commentsLabel>` для индекса
счётчиков и `<prefix>.notifications.v1:<owner>/<repo>:<commentsLabel>` для
ленты уведомлений. Он не входит в историю действий и описан в §6.

Индекс теперь несёт не только счётчики, но и компактные дескрипторы Issue
(`items`: `id`, `issueNumber`, `pageId`, `sceneFile`, `title`, автор, даты,
URL, текст) — из них лента берёт верхние комментарии без дополнительных
запросов. Запись ленты — `{storedAt, complete, indexComplete,
commentsComplete, items}`. Чтение индекса намеренно не требует `items`
(`isIndexEntry` проверяет только `storedAt`/`pageIds`/`files`/`pairs`),
поэтому старые записи кеша остаются валидными; лента в этом случае делает
один `fresh`-запрос индекса, иначе верхние комментарии взять неоткуда.

---

## 3. Данные и локальные правки

`site/data.js` генерируется `python tools/build_site.py` из `data/`; вручную
его не редактируют. Он выставляет `window.LEARNING_DATA`:

```js
{
  schema: 1,
  subjects: [{
    id, dir, title, description,
    conspectuses: [{
      id, dir, title, description, status, tags,
      scenes: [{ id, file, class, title, summary, narration, code }]
    }]
  }]
}
```

`subject.dir` — `data/<subject.id>`; `conspect.dir` — `data/<subject.id>/<conspect.id>`;
`scene.file` — путь `data/<subject.id>/<conspect.id>/scenes/<scene.id>.py`.
`status` — `draft` (по умолчанию), `review`, `published`, `archived`.
Исходные данные до слияния localStorage сохраняются строкой
`A.historyBaseData` (JSON) и используются для отмены и для `patch.plan`.

Сайт никогда не пишет в `data/` и не меняет `data.js` во время работы:
любая правка живёт в браузере. Для предмета, конспекта или фрагмента
эффективные значения собираются из исходных данных и локальных правок:

- статус — `statusOverrides[conspect.dir]`, иначе `conspect.status`;
- заголовок/описание предмета и конспекта — `subjectMetaEdits` /
  `conspectMetaEdits`, иначе исходные поля; теги — `conspectTagEdits`;
- заголовок/краткое описание/озвучка фрагмента — `sceneMetaEdits` /
  `narrationEdits`;
- id фрагмента — `effectiveScenePrefix()` + `effectiveSceneSlug()`: префикс
  берётся из локального порядка (`_orderPrefix`), slug — из
  `sceneMetaEdits.id`, иначе из исходного id;
- код — `codeEdits[scene.file]`, иначе `scene.code`; у локального черновика
  код хранится прямо в объекте сцены, а не в `codeEdits`.

`A.hasSceneLocalEdits`, `A.hasConspectLocalEdits`, `A.hasSubjectLocalEdits`
управляют метками «изменён». Проверка кода идёт через `!== null`, а не через
truthy: `getCodeEdit()` возвращает строку, в том числе `""`, и `null` при
отсутствии правки. У локального черновика `local: true`; по нему же
отличаются черновики от реальных объектов и скрывается ссылка на исходники.

### Черновики, скрытие и сброс

- «Добавить предмет» на главной и «Добавить конспект» на странице предмета
  не открывают форму: они сразу создают и открывают черновик «Новый предмет»
  или «Новый конспект». Название и описание правятся на месте, как у
  реальных объектов.
- Локальный предмет получает `local: true`, `conspectuses: []`, id
  `local-N`; локальный конспект — `local: true`, `status: "draft"`,
  `tags: []`, `scenes: []`, `dir` вида `data/<subjectId>/<local-N>`.
  Локальный черновик фрагмента получает следующий свободный числовой
  префикс и slug `draft` (при коллизии — `draft2`, …), `class: "Scene"`,
  пустой код и `local: true`.
- `mergeLocalSubjects → mergeLocalConspects → mergeLocalScenes →
  applyAllSceneOrders → applyRemovedScenes → applyRemovedSubjects` — порядок
  `rehydrate()`; его нельзя менять произвольно: черновики фрагментов ищут
  конспект по `dir`, а скрытые предметы убираются последними. Новый источник
  `localStorage` подключайте в этот порядок и в `rehydrate()` осознанно.
- Сбросы: «Вернуть оригинал» для названия/описания, «Вернуть теги»,
  «Вернуть порядок», сброс статуса, «Вернуть» в секциях «Скрытые фрагменты»
  и «Скрытые предметы», «Удалить конспект» у черновика, удаление локального
  предмета, очистка истории на `#/history`. Они меняют только браузер.
- Скрытие реального фрагмента/предмета не удаляет файлы: запись
  добавляется в `removedScenes`/`removedSubjects`; страница отвечает
  «скрыт локально», а вернуть объект можно из соответствующей секции.
  Локальный предмет удаляется вместе со всеми данными внутри его `dir`.
- Удаление черновика конспекта чистит не только `localConspects`: в
  `cleanConspectLocalData()` перечислены ключи его сцен и метаданные.
  Удаление локального предмета чистят `cleanLocalSubjectData()`. Новый
  локальный ключ с тем же префиксом может попасть в снимок истории
  автоматически, но подпись, явное перечисление очистки и маршрутную
  валидность нужно добавлять руками (см. §4).

### Действие и история

Новое локальное действие с данными оборачивайте в
`performAction(meta, fn)` из `app/history-actions.js`: до и после `fn`
снимаются сырые значения ключей, в историю попадает только разница. Одна
запись = одно действие. `HISTORY_DATA_KEYS` и `HISTORY_KEY_LABELS`
(`app/history-state.js`) задают известные ключи и подписи. Любой ключ с
префиксом namespace, не входящий в `HISTORY_IGNORED_KEYS`, попадает в
снимок автоматически через `currentActionKeys()`. Поэтому новый ключ
становится отменяемым без правки списка, но подпись, очистку при удалении и
`routeIsValid()` всё равно нужно продумать.

`historyBaseData` — исходные данные до слияния. `rehydrate()` начинается с
`JSON.parse(historyBaseData)`, затем повторяет порядок слияний выше и
вызывает `render()`; так отмена не накапливает производные `_baseOrder` и
`_orderPrefix`. В историю **не** входят тема, ширины, стиль кода и
`commitPanelSize` (`HISTORY_IGNORED_KEYS`). История и redo —
`actionHistory`/`actionRedo`, лимиты — 100/50 записей и 400 KiB на историю.
`trimActionList()` оставляет минимум одну запись. Отменяется только
последняя запись; произвольной отмены из середины списка нет. `Ctrl+Z` и
`Ctrl+Shift+Z` перехватываются вне полей ввода/`contenteditable`; в полях
работает нативная отмена. Очистка истории на `#/history` сама в историю не
попадает.

---

## 4. Маршруты, рендер и история действий

Маршруты — hash-строки; `A.parseHash()` и `A.parseHashString()` находятся в
`app/utils.js`, а ветвление — в `app/router.js`:

| Hash | Страница |
| --- | --- |
| `#/` | главная: предметы, счётчики, локальные черновики |
| `#/history` | история действий |
| `#/subject/<s>` | предмет |
| `#/subject/<s>/<c>` | конспект |
| `#/subject/<s>/<c>/<scene>` | фрагмент |
| `#/subject/local-N` | локальный предмет |
| `#/subject/<s>/local-N` | локальный конспект; у его сцен id тоже локальные |

В начале `renderRoute()` (`app/router.js`) делаются `hideLongHint()`,
`destroyCommentsWidget()`, `resetCodeFullscreen()`, `resetPromptPanel()`,
`resetCommentCounters()`, `resetNotificationsForRoute()`, сброс
`activeDragContext`, затем выбор ветки. `render()` — обёртка, которая после
`renderRoute()` вызывает `syncCommitButton()`. `attachPromptTools()`,
`attachNarrationTools()`, `attachSceneCode()`, `attachSceneMetaEditing()`,
`attachSceneIdEditing()`, `attachCopyPath()` и монтирование комментариев
выполняются только на странице реального/локального фрагмента.
`hashchange` в `app.js` вызывает `render()` и `window.scrollTo(0, 0)`.

`resetNotificationsForRoute()` (`app/notifications.js`) снимает наблюдатель
видимости, отменяет подсветку, закрывает открытую панель без возврата
фокуса и отбрасывает pending-цель, если её hash больше не совпадает с
текущим маршрутом. Так переход по ссылке не оставляет за собой ни
устаревшего `IntersectionObserver` на удалённых узлах, ни отложенной цели
прокрутки. Сама лента и `notificationState` переживают смену маршрута:
панель — глобальный элемент шапки, а не часть страницы.

`routeIsValid()` (история) считает валидными главную, историю, предмет,
конспект, сцену, локальные маршруты и некоторые страницы скрытых объектов.
Новый маршрут нужно добавить и сюда, и в `renderRoute()`.

Комментарии и счётчики монтируются/обновляются только через
`app/comments-integration.js`: `renderRoute()` сначала разрушает старый
виджет, затем страница фрагмента вызывает `mountCommentsWidget()`. Виджет
не монтируется на главной, страницах предмета/конспекта и у локальных
черновиков. Жизненный цикл уведомлений встроен в те же точки:
`destroyCommentsWidget()` вызывает `resetNotificationsObserver()` (якоря
исчезают вместе с виджетом), а `handleCommentsUpdate(result, error, fresh)`
первым делом зовёт `handleNotificationsAfterCommentsUpdate(result, error,
fresh)`: она прокручивает к pending-цели, заново создаёт
`IntersectionObserver` по якорям свежей разметки (при ошибке — снимает
наблюдатель) и при `fresh` перезагружает ленту. Поэтому «Обновить» на
странице фрагмента обновляет и панель уведомлений, а новая отрисовка
виджета заново определяет видимость и read-отметки.

---

## 5. Модули `site/app/`

Все 59 частей лежат в `site/app/` в порядке из `index.html`. Таблица — карта
ответственности; конкретные export-имена ищите в исходнике и в `A`.
Части не трогают DOM при загрузке.

### Окружение, состояние, хранилище

| Файл | Ответственность |
| --- | --- |
| `env.js` | `config`, `identity`, `data`, `contentEl`/`sidebarEl` (ленивые getter'ы), `contentEl`-корни, `storageKey`, `currentStorageKey`, `siteBrand`, `STORAGE_PREFIX`, `PATCH_IDENTITY` |
| `state.js` | все ключи и лимиты: тема, ширины, панель коммита, статус, правки, черновики, история; accessor'ы |
| `history-state.js` | `HISTORY_DATA_KEYS`, `HISTORY_KEY_LABELS`, `historyBaseData`, кэши истории, regex id, иконка «изменён» |
| `theme.js` | `applyTheme`, `attachThemeToggle`, `applySiteBrand`, `updateVersionFooter` |
| `storage.js` | `readStore`/`writeStore`/`removeStoreKey`, `storeCache`, `invalidateStoreKey`, `clearStoreCache` |
| `status-meta.js` | эффективные статус, метаданные и теги конспекта/предмета; `storeConspectMeta`, `storeSubjectMeta`, `storeConspectTags`; рендер контрола статуса |
| `content-edits.js` | озвучка, код, метаданные сцены; `getCodeEdit`, `effectiveSceneCode`, `storeSceneCode`, `storeLocalSceneCode`, эффективные id/путь сцены |
| `scene-order-store.js` | чтение/запись `sceneOrder`, `savedSceneOrder`, `hasSceneOrder`, `appendSceneOrderFile`, `removeSceneOrderFile` |
| `scene-order.js` | `captureBaseOrder`, `applySceneOrder`, `applyAllSceneOrders`, `padScenePrefix`; расстановка `_baseOrder`/`_orderPrefix` |
| `scene-meta-edit.js` | `hasSceneMetaEdit`, `storeSceneMeta` — запись правок title/summary/id сцены |
| `hidden.js` | `removedScenes`/`removedSubjects`, `applyRemovedScenes`, `applyRemovedSubjects`, `hideScene`, `restoreRemovedScene`, `hideSubject`, `deleteLocalSubject`, `restoreRemovedSubject` |

### Локальные черновики, порядок и добавление

| Файл | Ответственность |
| --- | --- |
| `local-scenes.js` | `readLocalScenes`, `writeLocalScenesStore`, `normalizeDraftScene`, `createLocalDraft`, `storeLocalDraft`, `mergeLocalScenes`, генерация id черновика |
| `local-subjects.js` | `readLocalSubjects`, `writeLocalSubjectsStore`, `normalizeLocalSubject`, `createLocalSubject`, `storeLocalSubject` |
| `local-conspects.js` | `mergeLocalSubjects` (вливает локальные предметы), `readLocalConspects`, `writeLocalConspectsStore`, `normalizeLocalConspect`, `createLocalConspect`, `storeLocalConspect`, `mergeLocalConspects` |
| `local-cleanup.js` | `cleanConspectLocalData`, `cleanLocalSubjectData`, `deleteLocalConspect`, `deleteLocalDraft`; удаление ключей, относящихся к объекту |
| `add-remove.js` | обработчики «Добавить …», удаления, восстановления фрагментов/предметов/черновиков |
| `scene-drag.js` | состояние и расчёт перетаскивания, `moveSceneFile`, `commitSceneDrop`, drop-индикаторы |
| `scene-drag-bind.js` | `attachSceneDragging`, `attachSceneOrderReset` — DOM-обработчики drag-and-drop и сброса |

### Рендер страниц и правка контента

| Файл | Ответственность |
| --- | --- |
| `render-navigation.js` | сайдбар, хлебные крошки, счётчики, «Добавить предмет», «Скрытые предметы» |
| `render-home.js` | главная |
| `render-subject.js` | страница предмета; `renderBadges`, подсказки метаданных конспекта/предмета, скрытые фрагменты |
| `render-conspect.js` | страница конспекта |
| `render-scene.js` | страница фрагмента и страницы «удалён/скрыт локально», `renderNotFound` |
| `inline-edit.js` | `renderSceneMetaHint`, `renderSceneIdRow`, `setSceneHash`, общий `attachInlineTextEditing` |
| `meta-edit.js` | `attachConspectMetaEditing`, `attachSubjectMetaEditing` |
| `tags.js` | inline-редактирование тегов, `activeTagText`, `beginTagEditing`, `attachConspectTagEditing`, `reindexTagWrappers` |
| `scene-meta-edit-scene.js` | `attachSceneMetaEditing`, `attachSceneIdEditing`, `attachCopyPath` |
| `comments-integration.js` | счётчики, индекс, `mountCommentsWidget`, `destroyCommentsWidget`, `ensureCommentsIndex`, `refreshCommentCounters`, регистрация счётчиков (см. §6) |

### Уведомления о комментариях

Три части подключены после `render-conspect.js` и до
`comments-integration.js`: контроллер панели вызывает функции виджета
комментариев и должен загрузиться раньше интеграции. Все три — classic IIFE,
как остальные `app/`-части (см. §6 про контракты и поведение).

| Файл | Ответственность |
| --- | --- |
| `notifications-state.js` | `notificationState`: нормализация, `readNotificationState`/`writeNotificationState`, `notificationIsRead`/`notificationIsDismissed`/`notificationIsUnread`, `visibleNotificationItems`, `notificationUnreadCount`, `markNotificationRead`, `dismissNotification`; разбор `page_id` и поиск фрагмента (`parseNotificationPageId`, `findNotificationSceneByPageId`, `findNotificationSceneByFile`, `resolveNotificationTarget`); `notificationsReaderClient`, `findNotificationItem`, `notificationErrorText` |
| `notifications-view.js` | чистая разметка панели (`renderNotificationsBody`, `notificationItemHtml`, превью `NOTIFICATION_PREVIEW_LIMIT`, `notificationDateTimeText`), подписи кнопки, `findNotificationAnchor`, `notificationHighlightTarget`, `scrollToPendingNotification`, подсветка `is-notification-target` (`NOTIFICATION_HIGHLIGHT_MS`), наблюдатель видимости `observeCommentNotifications` и `resetNotificationsObserver`, fallback `notificationsElementInViewport` |
| `notifications.js` | состояние панели (`notificationsOpen`, `notificationsFeed`, `notificationsStatus`, `notificationsError`, `notificationsPending`), `attachNotifications`, `loadNotifications`, `renderNotificationsPanel`/`syncNotificationsView`, `openNotificationsPanel`/`closeNotificationsPanel`, Esc и клик вне, фокус после перерисовки, `resetNotificationsForRoute`, `handleNotificationsAfterCommentsUpdate` |

### Промпт, озвучка, раскладка и утилиты

| Файл | Ответственность |
| --- | --- |
| `prompt-build.js` | `buildScenePrompt`, `fencedCode`, `legacyCopyText`, `copyTextToClipboard`; `renderPromptToggle`, `renderPromptTools`, `attachPromptTools`; константы и SVG панели |
| `prompt-panel.js` | состояние и модальная логика панели: `openPromptPanel`, `closePromptPanel`, `resetPromptPanel`, focus trap, scroll lock, `fitPromptWishHeight`, resize |
| `narration.js` | `renderNarration`, `setNarrationText`, `attachNarrationEditing`, `attachNarrationTools` |
| `layout.js` | sidebar/layout width, перетаскивание, `updateLayoutLineX`, `applySidebarWidth`, `attachSidebarResize`, `attachLayoutResize` |
| `utils.js` | `esc`, `plural`, URL-хелперы, `parseHash*`, `findSubject/Conspect/Scene`, `subjectHref`/`conspectHref`/`sceneHref`, `nextScenePrefix`, `_localEdits`-предикаты |
| `long-hints.js` | одна подсказка на документ по `data-longhint`: показ, позиционирование, touch, `attachLongHints`; снимает нативный `title` у цели и уступает `title` вложенного контрола |

### Код, редактор и diff

| Файл | Ответственность |
| --- | --- |
| `code-highlight.js` | обёртка редактора над `site/python-highlight.js` (`highlightPython`, `highlightPythonToken`, `highlightedCodeHtml`, `isPythonCall`, accessor'ы `PY_*`), стили `classic`/`soft`/`contrast`, `effectiveCodeStyle`, `renderCodeStyleSwitch`, `renderCodeLocalNotice`, `codeMarksHtml` |
| `code-render.js` | разметка `renderSceneCode`, иконки и `renderCopyIconButton`, кнопка fullscreen, `codeLineStart`, `insertCodeNewline` |
| `code-fullscreen.js` | `enterCodeFullscreen`, `exitCodeFullscreen`, `resetCodeFullscreen`, `onCodeFullscreenKeydown`, `indentCodeSelection`, измерение скроллбара |
| `code-editor.js` | `attachSceneCode`, `attachCodeEditing`, `isCodeScrollbarHit`; textarea поверх подсвеченного `<pre>`, сохранение/отмена |
| `code-diff` (`site/code-diff.js`) | UMD `window.LEARNING_CODE_DIFF`: `diffLines`; подключается отдельным скриптом до `app.js` (§8) |
| `scene-order` (`site/scene-order.js`) | UMD `window.LEARNING_SCENE_ORDER`: `baseFiles(scenes)`, `orderChanged(scenes)`; сравнивает текущий порядок с `_baseOrder` |

### Подсказки, история, коммит, роутер

| Файл | Ответственность |
| --- | --- |
| `history-store.js` | сырые снимки, `currentActionKeys`, diff, подписи изменений, `actionRef*`, `normalizeActionRecord` |
| `history-records.js` | чтение/запись списков и кэшей истории, `trimActionList`, лимиты и очистка redo |
| `history-actions.js` | `recordAction`, `performAction`, `applyActionChanges`, `undoLastAction`, `redoLastAction`, `rehydrate`, `routeIsValid`, `nearestValidHash` |
| `history-ui.js` | `renderHistory`, `attachHistoryActions`, тост, `attachHistoryShortcuts`, `editableTarget` |
| `commit-state.js` | всё состояние панели, лимиты темы/раздела, `commitEl`, `commitPanelBounds`, `COMMIT_SCOPE_TOPS` |
| `commit-panel-size.js` | `commitPanelDefaultSize`, чтение/запись/кламп `commitPanelSize`, `commitPresentation` |
| `commit-plan.js` | `commitInput` → `buildCommitPlan` → `syncCommitButton`, `commitPlanInfo`, `scheduleCommitSync` |
| `commit-diff.js` | `commitDiffHtml`, построчная подсветка diff (.py/.json/.js) |
| `commit-selection.js` | `commitDependencies`, выбор файлов, каскад родителей, `commitSelectableFiles`, `commitSelectionCount`, `commitBindFileCheckboxes` |
| `commit-files.js` | разметка строки файла `commitFileHtml` |
| `commit-scroll.js` | `commitScrollSurface`, сохранение/восстановление прокрутки и фокуса, `commitRenderFiles` |
| `commit-summary.js` | `commitSummaryHtml`, `renderCommitExcluded`, `renderCommitWarnings`, лимит темы |
| `commit-subject.js` | тип/раздел/сообщение темы, `commitSubjectState`, `commitNormalizeScope`, `commitScopeFromPaths`, автораздел, IME |
| `commit-refresh.js` | `runCommitRefresh`: полный план → подмножество → `build` → diff; ошибки/пустые состояния |
| `commit-dialog.js` | `openCommitPanel`, `closeCommitPanel`, `commitFocusable`, `onCommitKeydown`, scroll lock, фокус |
| `commit-download.js` | `commitNow`, скачивание `.patch`, `copyCommitCommand` |
| `commit-bind.js` | `attachCommitPanel`: init разметки, обработчики, restore размера/выбора |
| `router.js` | `renderRoute`, `render` |

---

## 6. Комментарии из GitHub Issues

В `data/` комментариев нет. Источник — публичные Issues репозитория с
общей меткой `commentsLabel` (`comment`): один верхний комментарий — одна
Issue, ответы — её комментарии. Сайт только читает GitHub REST API **без
токена, без входа** и только GET-запросами; форм записи, OAuth, Worker,
сессии, CSRF и секретов нет. Кнопка «Оставить комментарий в GitHub Issues»
открывает готовую форму новой Issue на GitHub (заголовок «Конспект /
Фрагмент» без `[comment]`, предзаполненное тело старого формата и метка),
но сайт ничего не отправляет.

### Модули и публичный API

`site/comments.js` — UMD-агрегатор, подключается после всех частей и до
`app.js`; в браузере отдаёт `window.LEARNING_COMMENTS`, в Node
`require("./comments.js")`. Он проверяет 17 частей в порядке:
`constants → text → markdown → markdown-blocks → issues → urls → github →
client-cache → client-index → client-scene → client-notifications → client →
html → clipboard → index-reader → notifications-reader → mount`. В браузере
части собираются в
`window.LEARNING_COMMENTS_PARTS` (ключи `constants`, `text`, `markdown`,
`markdownBlocks`, `issues`, `urls`, `github`, `clientCache`, `clientIndex`,
`clientScene`, `clientNotifications`, `client`, `html`, `clipboard`,
`indexReader`, `notificationsReader`, `mount`), в Node агрегатор
`require`-ит их сам. Части не трогают DOM при загрузке; `fetch`, `storage`,
часы и `root` передаются параметрами. `client-notifications.js` идёт до
`client.js`, потому что клиент собирает ленту наравне с кешем и индексом;
`notifications-reader.js` идёт после `client.js`, потому что использует его
общий клиент.

Fenced-подсветка в части не дублируется: `markdown-blocks.js` получает
`window.hljs` (в Node — `require("../vendor/highlight.min.js")`). Локальный
highlight.js 11.13.0 (194 языка, BSD-3-Clause) подключается в `index.html`
до `comments/constants.js`; в Node тот же файл работает как CommonJS-модуль.
`python-highlight.js` остался только у редактора сцены. Это проверяют
`comments-modules.test.js` и `integration.test.js`.

Публичный объект: `version`, константы (`COMMENT_LABEL_DEFAULT`,
`DEFAULT_CACHE_TTL_MS`, `COMMENT_PLACEHOLDER`, `REACTION_TYPES`),
`escapeHtml`, `sanitizeUrl`, `safeHttpUrl`, `renderMarkdown`,
`renderInline`, `copyTextToClipboard`, `scenePageId`, `pageIdForScene`,
`issueNotificationId`, `commentNotificationId`, `notificationAnchorId`,
`parseIssueBody`, `labelNames`, `hasCommentLabel`, `issueTags`,
`issueMatchesScene`, `issueCount`, `sumCounts`, `normalizeReactions`,
`normalizeIssue`, `normalizeComment`, `formatDateTime`, `isEdited`,
`buildSearchQuery`, `buildNewIssueUrl`, `allIssuesUrl`,
`createSceneContext`, `createCommentsClient`, `createCommentIndexReader`,
`createNotificationsReader`, `viewHtml`, `mount`. `createCommentsClient`
собирает транспорт (`github.js`), кеш страницы (`client-cache.js`), общий
индекс (`client-index.js`), загрузчик одной страницы (`client-scene.js`),
ленту уведомлений (`client-notifications.js`) и html/clipboard в
`client.js`; наружу он отдаёт `loadNotificationFeed`/`readNotificationFeed`
рядом с прежними `loadCommentIndex`/`readCommentIndex`.
`createNotificationsReader(config, extra)` (в `notifications-reader.js`) —
тонкая обёртка над общим клиентом на конфиг: `{read, load({fresh, signal})}`,
где `read()` берёт запись из кеша без сети, а `load()` идёт по правилам
TTL/fresh. Если модуль комментариев недоступен, обёртка возвращает `null`
из `read()` и `Promise.resolve(null)` из `load()`.

### Привязка Issue к фрагменту

- Метка `commentsLabel` + строка `**Фрагмент:**` в теле, сравниваемая с
  `scene.file` (старый формат обязателен), **или** скрытый маркер
  `learning-comments:page_id=...`.
- `page_id` — `scene:<subject.id>/<conspect.id>/<scene.id>` из исходных id,
  не из `effectiveSceneId`; локальные перестановки и переименования его не
  меняют. `pageIdForScene`/`scenePageId`/`createSceneContext` —
  единственные места его построения.
- Поиск — только точечный GitHub Search API по репозиторию, метке,
  `is:issue` и пути файла `in:body`; детали и комментарии листаются по
  `Link rel=next` с лимитами. Обходить все Issues репозитория нельзя.
  Проверка метки и пути на клиенте обязательна (`issueMatchesScene`).
- Служебные строки `**Фрагмент:**`, `**Конспект:**`, `**Страница:**` не
  показываются. Тегами выводятся все метки Issue, кроме служебной
  `comment`; у ответов тегов нет. Реакции берутся из summary-полей
  (восемь типов + total_count).
- Виджет монтируется только на странице реального фрагмента — не на
  главной, предмете, конспекте и не у локальных черновиков. `renderRoute()`
  обязан вызывать `destroyCommentsWidget()` до отрисовки нового маршрута, а
  `mountCommentsWidget()` — после. `commentsAllowed()` инкапсулирует это
  условие.

### Сеть, кеш и состояния

- Анонимные лимиты GitHub: поиск — 10 запросов/мин, остальные — 60/час.
  Поэтому лимиты страниц — в `config.comments`, ответы кешируются в
  `sessionStorage` с TTL, «Обновить» идёт с `fresh: true` и обходит кеш.
- Кеш страницы: память + `sessionStorage`, ключ
  `<prefix>.comments.v1:<owner>/<repo>:<label>...`; TTL общий. Ошибки
  сети и HTTP не кешируются и дают отдельное состояние с «Повторить»;
  403/429 с `x-ratelimit-reset`/`Retry-After` показывают время повтора.
- При обрезке поиска, Issues или ответов показывается честное
  предупреждение. Лимиты: `searchPageLimit`, `commentsPageLimit`,
  `issuesLimit`, `perPage`.
- `mount(root, context, options)` рисует загрузку/skeleton, затем
  `viewHtml`; обрабатывает «Обновить», «Повторить», `onUpdate`; `destroy()`
  отменяет устаревший ответ и снимает обработчики. `context` создаёт
  `createSceneContext`; виджет не перерисовывает себя при копировании кода.

### Markdown и безопасность

- Пользовательские строки экранируются. Markdown комментариев — только
  безопасное подмножество в `comments/markdown.js` и
  `comments/markdown-blocks.js`: абзацы, переносы, bold/italic/code/del,
  ссылки, списки, цитаты, заголовки, fences. Raw HTML экранируется.
- Разрешены только `http(s)`, `mailto` и `#якорь`; `javascript:`,
  `data:`, `vbscript:` запрещены. Внешние ссылки получают безопасные
  атрибуты (`target`, `rel`). Поля GitHub (автор, заголовок, тела, теги,
  URL) нельзя вставлять в `innerHTML`/атрибуты без экранирования.
- `viewHtml` показывает карточки Issue и ответов, теги, реакции, закрытость,
  состояния загрузки/пустоты/ошибки/rate limit и предупреждения обрезки.
  Сырой HTML комментариев в DOM не попадает.

### Fenced-блоки и копирование

Fenced-блоки комментариев и ответов рендерит `renderCodeBlock` из
`comments/markdown-blocks.js`: обёртка `.comment-code-block` с `<pre><code>`
и кнопкой `.icon-button.copy-button.comment-code-copy` в правом верхнем углу
(вне `<pre>`). У кнопки `data-comments-action="copy-code"` без `id`,
статические SVG main/alt и скрытый `[data-comments-code-status]
role="status"`. `<pre>` занимает всю ширину `.comment-code-block`: ни
верхнего, ни бокового padding-резерва под кнопку нет, верхний padding
остаётся обычным `0.75rem` из `.comment-md pre`. Кнопка
`.comment-code-copy` — абсолютный оверлей в правом верхнем углу
(`top: 0.25rem; right: 0.5rem; z-index: 2`) поверх `<pre>`; у неё
непрозрачный фон `var(--code-bg)` и контур `box-shadow: 0 0 0 1px
var(--line)`, поэтому текст, оказавшийся под кнопкой, не читается сквозь
неё. При hover/focus фон меняется на `var(--card-bg)`. Это осознанный
компромисс: длинная строка может уйти под кнопку, но скрыта непрозрачным
фоном; внутреннего скролла у `<pre>` нет. Inline code кнопки не получает.

Язык берётся из info string fence (`renderBlocks` передаёт `fence[2]` в
`renderCodeBlock`): первый токен после ``` приводится к нижнему регистру и
ищется через `hljs.getLanguage`; работают все 194 языка highlight.js и их
алиасы (`js`, `ts`, `sh`, `c++`, `c#`, `html` → xml, …), а `python3`/`py3`
дополнительно отображаются на Python. Явная метка всегда важнее
автоопределения. Пустая или неизвестная метка не ломает рендер:
`highlightAuto(code, AUTO_LANGUAGES)` перебирает 14 популярных языков, а при
отсутствии результата, исключении или без загруженной библиотеки
возвращается `escapeHtml(code)`. Метка языка служит только ключом и в
разметку не выводится.

Подсветка возвращает `hljs.highlight(...).value` с фиксированными классами
`hljs-*` и вложенными span'ами highlight.js; `CODE_EOL_MARK` не добавляется.
highlight.js экранирует текст, поэтому XSS из кода и info string не проходит.
`code.textContent` совпадает с прежним содержимым `<code>` (Markdown до
разбора fence уже нормализует переводы строк и раскрывает ведущие табы).
Цвета `.comment-md .hljs-*` заданы в `comment-content.css` через переменные
`--tok-*` из `tokens.css`, поэтому работают `data-theme` и `data-code-style`;
`.tok-*` в `code.css` остаются палитрой редактора.

Внутреннего скролла у `.comment-code-block > pre` нет:
`max-height: none; overflow: visible` перекрывают глобальные
`pre { max-height: 560px; overflow: auto }` и
`.comment-md pre { overflow-x: auto }`; `code` получает
`white-space: pre-wrap; overflow-wrap: anywhere`. Блок растёт по
содержимому: длинные строки и 40+ строк не дают `scrollHeight`/`scrollWidth`
больше `client` и горизонтального overflow страницы; текст и отступы в DOM
те же (копирование — `code.textContent`). Обычные `pre` (предпросмотр
промпта и т.п.) сохраняют свои ограничения высоты/скролла.

`mount` делегированным click обрабатывает `copy-code`, берёт
`code.textContent` из DOM (не из HTML-атрибутов) и копирует цепочкой
`navigator.clipboard.writeText` → legacy textarea/`execCommand` → `prompt`.
Состояние успеха — `.is-copied`, изменения `aria-label`/`title`/status на
1500 мс; таймеры очищаются при render/destroy. `mount` принимает
`copyText`/`clipboard`/`copyFeedbackMs`; `copyTextToClipboard` (и
`legacyCopy`/`promptCopy` в его options) экспортирован. Виджет при
копировании не перерисовывается. Постоянные тесты —
`comment-code-copy.test.js`, `comment-code-css.test.js`,
`comment-code-highlight.test.js`.

### Общий индекс счётчиков

`renderCommentsStat`, `renderMetaComments`, `renderSceneCommentsBadge` и
другие счётчики берут числа из **общего индекса** репозитория
(`createCommentIndexReader` в `comments/index-reader.js`, публично через
`comments.js`): `count()` для фрагмента, `total()`/`totalAll()` для
агрегатов. Индекс строится одним поисковым запросом по метке
(`is:issue label:<commentsLabel>`, по 100 Issues на страницу, лимит
`comments.indexPageLimit`) и не запрашивает детали и ответы; один верхний
комментарий — одна Issue, поэтому ответы в счётчик не входят (`issueCount`).
Кеш индекса — отдельный ключ
`<prefix>.comments.index.v1:<owner>/<repo>:<label>...` в `sessionStorage` с
общим TTL.

Страницы со счётчиками один раз за загрузку запрашивают индекс
(`ensureCommentsIndex`), дальше числа берутся из кеша и обновляются на
месте (`refreshCommentCounters`) без перерисовки маршрута; «Обновить» на
странице фрагмента обновляет и индекс (`fresh`), результат виджета сразу
правит плашку. Полный индекс знает и нули, поэтому агрегаты считаются по
всем реальным фрагментам. При обрезке по страницам числа не показываются
(`sumCounts`/`indexedCount` дают `null`), ложный 0 не ставится и при ошибке
сети. Локальные черновики в сумму не входят и не блокируют её; ключи —
исходные `page_id`/`scene.file`. Индекс грузится один раз за загрузку
страницы; упавший запрос оставляет прошлый кеш или не даёт чисел до
перезагрузки/«Обновить» на странице фрагмента.

### Уведомления о комментариях

Уведомление — это комментарий или ответ, ещё не прочитанный и не скрытый в
этом браузере. Данных в `data/` нет: лента собирается из тех же публичных
Issues, что и виджет, без токена и без записи.

**Источник.** Верхние комментарии берутся из `items` общего индекса
(компактные дескрипторы Issue, см. §2), ответы — отдельным
repository-wide запросом `GET /repos/<owner>/<repo>/issues/comments` с
`per_page=100`, `page=1..N`, `sort=created&direction=desc`; лимит страниц —
`config.comments.notificationsPageLimit` (сейчас 3). Из общего списка
комментариев остаются только те, чей `issue_url` оканчивается на
`/issues/<number>` и чей номер есть в индексе: PR, чужие Issue и служебные
URL отбрасываются. Ответ наследует `pageId`/`sceneFile`/`title` родителя.
Сортировка — новые первыми (`createdAt`, при равенстве — `id`), поэтому
лента детерминирована. Запись кеша:
`{storedAt, complete, indexComplete, commentsComplete, items}`;
`complete = indexComplete && commentsComplete`. Кеш — память +
`sessionStorage` под ключом
`<prefix>.notifications.v1:<owner>/<repo>:<commentsLabel>`, TTL общий с
комментариями; `fresh` обходит кеш, ошибка не затирает прошлую запись,
параллельные не-fresh вызовы делят один запрос.

**Идентификаторы и якоря.** `issue:<number>` — верхний комментарий,
`comment:<id>` — ответ (`issueNotificationId`/`commentNotificationId`).
DOM-якоря: `comment-issue-<number>` — на
`<div class="comment-issue-body" data-notification-id="issue:<number>">`, и
`comment-<id>` — на
`<li class="comment-answer" id="comment-<id>" data-notification-id="comment:<id>">`.
Обёртка Issue охватывает только сам верхний комментарий: блок ответов
лежит вне её, поэтому показ ответа не отмечает Issue прочитанным.
Визуальная цель подсветки шире якоря: для `issue:<number>` класс получает
ближайшая карточка `.comment-issue` (вместе с `.comment-answers`), а для
`comment:<id>` — сама строка `.comment-answer`.

**Поведение UI.** Кнопка `#notifications-toggle` — иконка без видимой
подписи между `#commit-toggle` и `#theme-toggle`, видна всегда (в разметке
нет `hidden`); при ненулевом числе непрочитанных на ней точка
`#notifications-toggle-dot`. Панель `#notifications-panel` — немодальный
dropdown в `.header-tools` (`position: absolute`, `z-index: 60`), не
диалог поверх страницы: `role="dialog"`, `tabindex="-1"`, `hidden`,
`aria-expanded` на кнопке. В панели есть шапка с ручным «Обновить», а тело
`#notifications-body` показывает загрузку, пустое состояние, ошибку с
«Повторить», предупреждение о неполной ленте и список. Список — все
не скрытые уведомления, включая прочитанные; у непрочитанных точка.
Строка списка — сама плашка: hover-заливка `--accent-soft` лежит на `<li>`,
поэтому занимает всю ширину панели (`.notifications-list` вытянут
отрицательным `margin` на горизонтальный padding тела,
`--notifications-pad-x`), а кнопка скрытия — абсолютный оверлей внутри
строки (`top/right`, `z-index: 1`), а не отдельная колонка справа. Место под
неё резервирует правый padding ссылки (2.5rem), поэтому текст не уходит под
крестик. Левый padding ссылки —
`calc(var(--notifications-pad-x) + 1.5rem)` (на ≤560px `+ 1.35rem`): он
компенсирует вынос списка, поэтому текст и точка
(`left: calc(var(--notifications-pad-x) + 0.45rem)`, на ≤560px `+ 0.35rem`)
остаются на прежних местах, а между точкой и текстом сохраняется зазор
0.55rem.
Недоступная строка (`.notification-item.is-unavailable`, класс
ставит `notificationItemHtml`) плашку не получает. В разметке крестик идёт
после ссылки, поэтому Tab идёт «уведомление → скрыть», а
`aria-label="Скрыть уведомление"` не менялся. Esc и клик вне закрывают
панель, но фокус возвращается на кнопку только по Esc (и по повторному
клику); после перерисовки фокус восстанавливается по
`data-notification-action`/`data-notification-id`.

**Read и dismiss.** Состояние — `notificationState` в `localStorage`
(`{read, dismissed}`), не данные и не история (§2). Read ставится **только**
когда якорь реально виден во вьюпорте на странице фрагмента:
`observeCommentNotifications` создаёт `IntersectionObserver` (`threshold 0`)
по `[data-notification-id]` после готовой отрисовки виджета; без
`IntersectionObserver` — разовая проверка `getBoundingClientRect`. Клик по
уведомлению и открытие панели read не ставят. Скрытые не считаются
непрочитанными; прочитанное остаётся в панели, пока его не скроют.

**Переход к комментарию.** Клик открывает сцену по `pageId` (исходный
`scene.id`; локальные перестановки и переименование id его не ломают) или
по legacy `sceneFile`; тот же hash не перезагружает страницу. Цель
запоминается в `notificationsPending` и прокручивается
`scrollIntoView({block: "center", behavior: "auto"})` после загрузки
виджета. Прокручивается якорь верхнего комментария (его верх); после
успешной прокрутки — короткая подсветка `is-notification-target` на 1400 мс
(`NOTIFICATION_HIGHLIGHT_MS`; CSS `@keyframes notification-target-highlight`
1.4s, при `prefers-reduced-motion` — статичная). Подсвечивается визуальная
цель, а не обязательно якорь: `notificationHighlightTarget` берёт ближайшую
`.comment-issue` для `.comment-issue-body` (с безопасным fallback на сам
якорь, если `closest` нет) и оставляет строку `.comment-answer` как есть.
Поэтому кольцо и заливка идут по периметру всей карточки с ответами; радиус
берётся у цели (`var(--radius)` у карточки, 8px у ответа), а фон
`.comment-answer` на время подсветки прозрачен, иначе `--bg` строк перекрыл бы
заливку карточки. Меняются только `background-color` и `box-shadow`, поэтому
вёрстка не прыгает. Класс и таймер снимаются, при смене маршрута подсветка
очищается; read подсветка не ставит.

**Модули.** `app/notifications-state.js` — состояние и разрешение цели,
`notifications-view.js` — разметка, наблюдатель, прокрутка и подсветка,
`notifications.js` — контроллер панели, загрузка, фокус и обработчики
(карта — §5).

---

## 7. Патч и панель коммита

### 7.1 Патч-генератор

`site/patch.js` — UMD-агрегатор (в браузере `window.LEARNING_PATCH`, в Node
`require("./patch.js")`); не зависит от DOM и `app.js`. 19 частей в порядке
`index.html`: `constants → text → python → scene → scene-edit → json → diff →
edits → order → plan-context → plan-subjects → plan-conspects → plan-scenes →
plan-files → plan-excluded → plan → build → format → status`. В Node
агрегатор `require`-ит части сам, в браузере они собираются в
`window.LEARNING_PATCH_PARTS` (ключи `constants`, `text`, `python`, `scene`,
`sceneEdit`, `json`, `diff`, `edits`, `order`, `planContext`, `planSubjects`,
`planConspects`, `planScenes`, `planFiles`, `planExcluded`, `plan`, `build`,
`format`, `status`). Публичные ключи: `plan`, `build`, `formatPatch`,
`fileName`, `statusLabel`, `countLabel`, `commitPlanState`, `commitTypes`,
`subjectLimit`, `scopeLimit`, `formatSubject`, `normalizeScope`,
`subjectPrefix`, `sceneInfo`.

Вход `plan(input)` — `{base:{schema,subjects}, edits, excluded, config}`:
`base` — исходные данные до localStorage; `edits` — сырые сторы правок
(`subjectMeta`, `conspectMeta`, `conspectTags`, `status`, `sceneMeta`,
`narration`, `code`, `sceneOrder`, `localScenes`, `localSubjects`,
`localConspects`); `excluded` — только локальные решения (`removedScenes`,
`removedSubjects`, `presentation`); `config` — `{owner, repo, branch}`.
`plan()` синхронен и без сети. Цепочка вызовов: `plan` → `build` →
`formatPatch`; `build` асинхронно подтягивает исходные JSON из ветки и
пересобирает `site/data.js`.

- **`plan(input, {include})` фильтрует `edits` по путям до слияния.** Поэтому
  `plan.subjects` (payload для `site/data.js`) и `formatPatch` получают
  только выбранное подмножество правок, а не отфильтрованный готовый отчёт.
  `site/data.js` всегда пересобирается из выбранных правок и входит в патч;
  его чекбокс включён и заблокирован. `include === undefined` — весь план.
- Патч меняет `data/**/*.json`, `scenes/NN_*.py` (код, `SCENE_META` и
  переименования при перестановке) и пересобранный `site/data.js`. Скрытие,
  локальные предметы/черновики сверх патча, удаление, оформление, тема,
  ширины, стиль кода и прочие локальные решения в файлы не входят; их
  показывает блок «Не войдут в патч» (`plan.excluded`). `excluded.kind ===
  "presentation"` не считается локальной правкой данных для кнопки.
- `plan.subjects` и `plan.files` — payload/список файлов; `plan.skipped` —
  текстовые причины пропусков. `commitPlanState(plan)` возвращает
  `{files, localOnly, skipped, visible}`, где `visible = files + localOnly +
  skipped > 0`; `localOnly` — элементы `excluded`, кроме
  `kind: "presentation"`. Кнопка коммита видна и при пропущенных
  черновиках; при отсутствии файлов «Коммит» disabled.
- Новый локальный предмет/конспект требует непустое эффективное
  `description`, иначе skip (зеркало `check_data.py`). Локальный конспект
  принимает любой kebab-case `subjectId`, а не только `local-N`; сцена
  пропущенного родительского конспекта получает отдельное сообщение
  «родительский конспект пропущен (см. причину выше)», а не «конспект не
  найден». В `aria-label` кнопки — «файлов в плане — N» по `plan.files`
  (без `site/data.js`, который добавляется при сборке).
- Порядок фрагментов (`edits.sceneOrder`, список `file`) `plan` применяет
  так же, как `app/scene-order.js`: сортирует сцены и черновики, назначает префиксы по
  позициям и создаёт файлы со `status: "renamed"` (`from` — старый путь).
  `build`/`filePatch` пишут `rename from/to`; чистое переименование — с
  `similarity index 100%`, изменённое — с hunks. Переименования
  заблокированы в панели: по одному чекбоксом не снять, порядок
  сбрасывается кнопкой «Сбросить». `filterEdits` держит порядок и правки
  сцен такого конспекта целиком. Коммит перестановки меняет id и пути,
  поэтому старые hash-ссылки и привязка Issue к путям могут перестать
  совпадать; `plan` добавляет предупреждение. `README` и Issue патч не
  обновляет.
- **Тема коммита** — одна неразрывная строка `<тип>(<раздел>): <сообщение>`
  по Conventional Commits. Доступны `feat`, `fix`, `docs`, `style`,
  `refactor`, `perf`, `chore` — список `commitTypes` объявлен в
  `patch/constants.js` (публично через `patch.js`), а `fillCommitTypes` в `app/commit-subject.js` строит
  `<option>` из него. `test`, `build`, `ci`, `revert` отсутствуют: панель
  не создаёт тестов/сборки/CI/истории git. Тип `style`/`refactor`/`perf`
  возможен, потому что патч умеет менять код сцен. При добавлении типа
  сначала проверьте, что генератор умеет менять соответствующие файлы.
- `formatSubject(type, title, scope)` — третий аргумент необязателен:
  `formatSubject(type, title)` даёт прежнюю тему без раздела;
  `formatPatch(report, {type, title, scope, description})` передаёт `scope`
  в `formatSubject`. `normalizeScope`: без `(`, `)` и `:`, пробелы →
  дефисы, края обрезаны, длина до 20 code points (`scopeLimit`), обрезка до
  финальной зачистки дефисов, идемпотентна, не оставляет дефис на границе
  лимита и не рвёт суррогатную пару эмодзи. `maxlength` поля при
  инициализации берётся из `scopeLimit`. `commitNormalizeScope` в
  `app/commit-subject.js` — запасной вариант, обязан вести себя так же.
  Пустой раздел убирает скобки целиком (`fix: …`, не `fix(): …`); пустое
  несфокусированное поле имеет ширину 3ch (в фокусе — 7ch), скобки остаются
  скрытыми. Автораздел подставляется только по верхней папке `data` —
  единственным файлам, которые сейчас создаёт патч; `site/data.js` не
  учитывается, несколько верхних папок → раздела нет. Заготовки
  `commitScopeFromPaths`/`COMMIT_SCOPE_TOPS` для `site`, `tools`, `.github`
  → `ci` и корневых `*.md` → `docs` сохранены для будущего расширения, но
  эти пути в патч не попадают: такие разделы вводят вручную. Пока раздел не
  правили вручную (`commitScopeTouched`), он следует за выбором файлов.
  Любая IME-композиция (`compositionstart`/`compositionend` до
  нормализации) сразу помечает раздел ручным, иначе Android/Gboard и
  китайская/японская раскладки теряют ввод при пересчёте; простой
  blur/change без ввода `touched` не ставит.
- Лимит **темы** — 72 символа (`subjectLimit`): панель считает длину итоговой
  темы, блокирует «Коммит», показывает счётчик с единицей измерения
  («N символов из 72») и нейтральную подсказку «Сократите тему.» (она не
  утверждает, что виновато сообщение). `formatPatch` сам бросает ошибку
  «тема коммита длиннее 72 символов», если тему собрали в обход панели.
  У select типа короткое имя `aria-label="Тип коммита"`; не дублируйте в
  нём текст option и подпись под строкой. `#commit-scope` связан с
  пояснением через `aria-describedby`.
- В `@media (forced-colors: active)` select остаётся
  `position: absolute; inset: 0; width: 100%` внутри контейнера 9.6ch, а
  нарисованный код скрыт (`visibility: hidden`): `position: static; width:
  auto` растягивает select на полный текст option и перекрывает раздел,
  двоеточие и сообщение. Визуально тема разделена на три части-поля
  `.commit-subject-part` (тип, раздел, сообщение) с одинаковыми padding и
  line-height; у каждой своя тонкая линия снизу, появляется на hover и
  становится акцентной в `:focus-within`. Кольцо `:focus-visible` снято
  только у её контролов (в `forced-colors` им возвращается системная
  рамка). Не возвращайте общую границу строки `.commit-subject`,
  `margin-inline-end` у типа (зазор задаёт `gap` строки) и прямоугольный
  outline. Кегль раздела выровнен с кеглем строки, поэтому
  `.commit-subject-scope-ghost` и мобильные правила обязаны наследовать тот
  же размер. При переполнении лимита предупреждающий цвет получают линии
  всех частей и счётчик, а не строка.
- Вертикальный ритм панели — одна 4-px сетка: на `.commit-dialog` заданы
  локальные `--commit-space-xs/sm/md/lg` (4/8/12/16px), зазоры берутся из
  них. Верх панели — 16px (как нижний padding подвала), шапка → hint — 8px,
  hint → форма — 16px, строка темы → note — 8px → meta — 4px, label — 8px
  сверху и 4px до textarea, summary — 16px сверху и 8px снизу,
  файлы/блоки/итог — 8–12px, подвал — 12px сверху и 16px снизу. Не
  возвращайте дробные значения вроде 0.85rem и не привязывайте отступы к
  содержимому: от них зависит, что панель не прыгает при загрузке плана,
  отчёта и diff'ов. Новые зазоры панели добавляйте через эти переменные.
- `formatPatch` собирает mailbox-файл для `git am`: автора, e-mail и
  префикс имени файла передаёт вызывающий код из `PATCH_IDENTITY`;
  `fileName` использует дату. Патч скачивается файлом; локальные правки в
  браузере не очищаются. Применяется `git am`.

### 7.2 Разметка, прокрутка и состояние панели

Панель — нативный dialog-подобный слой без библиотек: `.commit-backdrop` на
весь экран, `.commit-dialog` с `role="dialog" aria-modal="true"
aria-labelledby=... aria-describedby=... tabindex="-1"`. В `index.html`
разметка статична; динамический контент (`commitRenderFiles`,
`commitSummaryHtml`, `renderCommitExcluded`, `renderCommitWarnings`)
перерисовывает `app/commit-*.js`.

- Diff'ы рендерятся построчно (`commitRenderFiles` и `commitDiffHtml`):
  добавления/удаления подсвечены, заголовки файла и хунков оформлены
  отдельно, внутри строк работает подсветка по расширению (`.py` —
  `highlightPython`, `.json`/`.js` — свои токенизаторы на классах
  `.tok-*`). `esc`/`textContent` сохраняют `file.patch` символ в символ,
  поэтому переводы строк лежат в невидимых `span.commit-diff-eol`, а не в
  разметке строк.
- Размер панели фиксирован и не зависит от содержимого: у `.commit-dialog`
  явные `width: min(780px, calc(100vw - 2rem))`,
  `height: min(720px, calc(100vh - 2rem))`, `min-width: min(420px, ...)`,
  `min-height: min(320px, ...)`, `max-width/max-height: ... - 2rem`,
  `resize: both`. Загрузка плана/отчёта/diff'ов, раскрытие файлов и
  чекбоксы не меняют размер. Пользователь тянет нижний правый угол;
  flex-центрирование подложки удерживает панель по центру. Не возвращайте
  `height: auto`. Короткое содержимое прижимается к низу растяжкой
  `.commit-footer-gap` (или `margin-top: auto` у подвала), длинное —
  `position: sticky; bottom: 0`. На ≤560px: `resize: none`, `width: 100%`,
  `height: auto`, `min-width: 0`, `min-height: 100%`, `max-width/max-height:
  none`; inline-размер снимает JS, прокручивается `.commit-backdrop`.
- Подвал (`.commit-footer`) обязан закрывать padding-box панели:
  горизонтальный padding диалога задан `--commit-pad-x` (1.25rem, на
  ≤560px — 1rem), у подвала те же значения в `padding-inline` и
  `margin-inline: calc(-1 * var(--commit-pad-x))`. Дальше padding-box
  подвал не растягивайте: за ним gutter скроллбара (`scrollbar-gutter:
  stable` + `::-webkit-scrollbar`), иначе `scrollWidth` превысит
  `clientWidth` и появится горизонтальная прокрутка. Не возвращайте
  подвалу `margin-inline: 0` и не переносите padding диалога в магические
  числа.
- Размер хранится в `commitPanelSize` (`{width, height}` px), зажимается под
  вьюпорт при применении и восстанавливается при открытии; битое значение
  сбрасывается. Клик по подложке закрывает панель, только если pointerdown
  начался на ней: после перетаскивания ручки mouseup оказывается вне
  диалога, и click с `target === backdrop` не должен закрывать панель;
  программный `.click()` с `detail === 0` закрывает. Прокрутка у панели
  одна, её поверхность зависит от ширины окна: на десктопе скроллится сам
  `.commit-dialog` (`overflow-y: auto`), на мобильном — `.commit-backdrop`;
  шапка, форма, список файлов, итоги и подвал идут одним потоком, sticky
  подвал липнет только там, где скроллится сам диалог. У `.commit-files`
  своего скролла нет (ни `max-height`, ни `overflow`, ни
  `scrollbar-gutter`).
- Любая перерисовка списка (`commitRenderFiles` в `commit-scroll.js`)
  сохраняет позицию: до `innerHTML` запоминается файл у верхней границы
  фактической прокручиваемой поверхности и смещение, после — тот же
  `[data-path]` и `scrollTop`; так же сохраняется фокус (путь `data-path` и
  вид: чекбокс или `summary`) и возвращается с `preventScroll`, а если
  пользователь ушёл из списка, фокус не перехватывается. `summary` входит в
  `commitFocusable()`, иначе Tab с заголовка файла уводит на
  `#commit-close` и сбрасывает прокрутку. При возврате вид фокуса
  пересчитывается по фактически выбранному элементу: после fallback с
  `summary` на чекбокс `kind` должен стать `checkbox`. Ветка ошибки сборки
  плана тоже вызывает `commitRenderFiles`: иначе в списке остаются diff'ы
  прошлого отчёта.
- Остальные прокручиваемые контейнеры панели — `.commit-backdrop`,
  `pre.commit-diff`, `.commit-textarea` — входят в общий стиль скроллбаров
  (Chromium — `::-webkit-scrollbar`, Firefox — `scrollbar-width`/
  `scrollbar-color`), у diff'а зарезервировано место под ползунок.
  `overscroll-behavior` разведён по ширине окна: на десктопе `contain` у
  `.commit-dialog` (он скроллер), на мобильном (≤560px) у диалога `auto`, а
  `contain` — у `.commit-backdrop`, иначе `contain` оборвал бы цепочку
  жестов и прокручивается страница под панелью. У diff'а
  `overscroll-behavior: auto`, чтобы колесо у края переходило на общую
  прокрутку панели.
- Блокировка прокрутки фона (`body.commit-panel-open`) не должна сдвигать
  страницу: ширину исчезающего скроллбара `commitScrollbarWidth()` в `app/commit-dialog.js` измеряет до блокировки
  и компенсирует правым отступом через `--commit-scrollbar-w`; фокус при
  закрытии возвращается с `preventScroll: true`.
- Файлы патча выбираются чекбоксами: `plan(input, {include})` фильтрует
  `edits` по путям до слияния; `site/data.js` всегда выбран и заблокирован.
  Новые черновики зависят от родителей: снятие нового
  `conspect.json`/`subject.json` выключает новых детей, включение ребёнка
  включает новых родителей; путь, пропущенный планом, перестаёт быть
  выбранным и попадает в `skipped`. `commitDependencies` (в
  `app/commit-selection.js`) и построение путей `localScenes` в
  `patch/plan-scenes.js` дублируют правила родительских путей
  (`/scenes/*.py` → `conspect.json` → `subject.json`): при смене схемы
  править в двух местах.
- `plan.subjects`/`commitReport` кешируются. Выбор файлов живёт только в
  открытой панели: закрытие и повторное открытие снова включает все файлы;
  изменения из другой вкладки не подхватываются, пока панель открыта.
  Панель не кеширует исходные JSON: каждое переключение чекбоксов после
  паузы заново запрашивает изменённые файлы с
  `raw.githubusercontent.com`; при недоступности сети предупреждение о
  пересборке из `site/data.js` повторяется.

### 7.3 Проверки и тесты патча

Постоянные Node-тесты: `patch-modules.test.js` (порядок, namespace,
агрегатор, публичные ключи, версии, `sceneInfo`), `commit-drafts.test.js`
(минимальные черновики, пропуски, описания, каскад родителей),
`commit-local.test.js` (перестановки, выбор файлов, видимость кнопки).
Строка темы и её границы (IME, forced-colors, пустой раздел, paste, undo,
идемпотентность `normalizeScope`) постоянными тестами не покрыты; вёрстка и
интерактив панели проверяются временными headless-харнессами (CDP/BiDi),
которые удаляются. QA панели запускайте только на полном checkout: без
`data/` `build_site.py --check` сообщает «site/data.js устарел», а
`check_data.py` — «в data/ пока нет ни одного предмета», это ложные ошибки.

---

## 8. Редактор кода и полосы diff

### 8.1 Редактор

`app/code-render.js` строит разметку `.code-block` (`id="scene-code"`):
`pre.code-view` с подсвеченным `<code>`, слой номеров/полос, прозрачная
textarea поверх. `app/code-editor.js` вешает `attachSceneCode`; `A.contentEditable`
не используется. Действия — общие иконочные кнопки `.icon-button` /
`.icon-button-icon` (main/alt — обычная и успех/свёрнуто), разметку
копирования строит `renderCopyIconButton(id, label)`. Иконка копирования
заменила текстовую кнопку фрагмента. После успеха кнопка получает
`.is-copied`, показывает галочку и меняет `aria-label`/`title`/status
(`role="status"`), возврат — через 1500 мс. Кнопка озвучки
`#narration-copy` остаётся **текстовой** и в это правило не входит.
`#code-copy` лежит внутри `.code-block` с `data-longhint`, но сохраняет
собственный нативный `title`: `longHintFrom` не показывает подсказку предка
для контрола с `title`, поэтому у кнопки остаётся ровно одна нативная
подсказка.

- Кнопки действий `.code-actions` — абсолютный оверлей поверх правого
  верхнего угла кода (`top: 0.25rem; right: 0.5rem; z-index: 3`), а не шапка
  над ним и не правая колонка. `.code-block.has-copy`,
  `.code-block.is-editing` и `.code-block.is-fullscreen` не задают padding:
  `.code-scroll` занимает всю внутреннюю ширину `.code-block`, поэтому
  горизонтальный/вертикальный скроллбар стоит у правого края блока, а gutter
  и номера строк не сдвигаются. У `.code-actions` непрозрачный фон
  `var(--code-bg)`, рамка `var(--line)`, радиус 8px и padding 0.125rem:
  длинная строка может оказаться под кнопками, но сквозь фон не читается;
  это осознанный компромисс вместо бокового резерва. `.code-scroll`
  сохраняет верхний padding `0.75rem`; fullscreen больше не добавляет
  `padding-top: 2.25rem`. Постоянные проверки — `tests/code-top.test.js`.
- Между gutter и первой колонкой кода зарезервирован зазор 2rem под будущие
  элементы сворачивания функций. Его задают локальная переменная
  `--code-content-gap: 2rem` и `padding-left` у `.code-main`; идущий в потоке
  `.code-view` сдвигается вместе с content-box предка, а абсолютный
  `.code-input` не наследует padding и обязан повторить тот же
  `padding-left: var(--code-content-gap)`, иначе каретка и выделение уедут
  относительно `<pre>`. Padding `.code-lines`, координаты номеров и полос
  diff не меняются. Зазор отнимает 32px у видимой ширины кода на всех
  ширинах (включая 560px) и учитывается в горизонтальной прокрутке
  `.code-scroll`. Статическая проверка — `tests/code-gutter.test.js`.
- «На весь экран» — CSS-разворачивание `.code-block.is-fullscreen`, а не
  Fullscreen API. Кнопка `.code-fullscreen` (иконка + `aria-pressed`)
  показывается и у любого `.code-block.has-copy` (есть код), и при
  `.is-editing`; это единое правило для реальных и локальных фрагментов. В
  полном экране первый Escape сворачивает редактор, второй — отменяет
  правку.
- `body.code-fullscreen-open` блокирует прокрутку страницы, а
  `--code-scrollbar-w` (измеряется `codeFullscreenScrollbarWidth()` в
  `app/code-fullscreen.js`) компенсирует исчезающий скроллбар;
  `resetCodeFullscreen()` вызывается в `renderRoute()`. Выход возвращает
  актуальные каретку и прокрутку (не позицию входа).
- В полноэкранном режиме mousedown по пустой области блока (padding, gutter,
  место под строками) фокусирует textarea и ставит каретку в конец; кнопки и
  попадание в скроллбар (`isCodeScrollbarHit()` в `app/code-editor.js`)
  пропускаются, вне fullscreen обработчик не вмешивается. Focus trap и
  `role="dialog"` у fullscreen нет.
- `Tab`/`Shift+Tab` в textarea перехвачены для отступа (4 пробела; при
  выделении нескольких строк — отступ/снятие у всех). `Ctrl+Enter` или
  клик вне — сохранить, `Escape` — отменить. `role="button"` на
  `.code-block` содержит вложенные `button` и textarea.
- Подсветка Python редактора — самописный regexp-токенизатор, не парсер:
  `UPPER_CASE` и имя перед `(` выделяются эвристикой. Токенизатор живёт в
  `site/python-highlight.js` (`window.LEARNING_PYTHON_HIGHLIGHT`; в Node —
  `require`), а `app/code-highlight.js` делегирует ему `highlightPythonToken`,
  `highlightPython`, `highlightedCodeHtml` и `isPythonCall`. Публичный API
  `LEARNING_APP` сохранён: `PY_KEYWORDS`, `PY_TOKEN_RE`, `PY_CONST_RE`,
  `CODE_EOL_MARK` остались accessor'ами и читают/меняют свойства этого
  модуля. Вся подсветка редактора пересчитывается на каждый ввод без
  debounce. Три стиля (`classic`, `soft`, `contrast`) задаются атрибутом
  `data-code-style` на `<html>` и переключателем `renderCodeStyleSwitch`;
  предпросмотр промпта и прочие `pre` не подсвечиваются. Fenced-блоки
  комментариев теперь подсвечивает отдельный highlight.js (§6) классами
  `hljs-*`; он тоже следует `data-code-style`, но своего переключателя у
  комментариев нет.
- В конец подсвеченного кода редактора при завершающем переводе строки
  добавляется невидимый U+200B (`CODE_EOL_MARK`), чтобы `<pre>` и textarea
  показывали одинаковое число строк. Он попадает в `textContent` блока и при
  ручном выделении/копировании; кнопка копирования кода (`#code-copy`) его не
  содержит, поэтому ручное копирование может отличаться. Комментарии этот
  маркер не добавляют: там копирование берёт `code.textContent` как есть.
- Редактор — прозрачная textarea поверх подсвеченного `<pre>`: совпадение
  шрифта, `line-height`, отступов и масштаба критично, иначе каретка и текст
  разъедутся. У textarea `overflow: hidden`, поэтому каретка за пределами
  видимой области может не прокручивать `.code-scroll`.
- После сохранения кода `render()` отложен на 60 мс (как у озвучки), а
  классы блока в этом окне правятся вручную: краткое неконсистентное
  состояние DOM. Кнопки стиля подсветки отменяют `mousedown` через
  `preventDefault`, чтобы не сработало blur-сохранение.
- Пустой код хранится как правка `codeEdits[file] === ""`, поэтому её надо
  проверять через `!== null`, а не truthy; проверка продублирована в
  `effectiveSceneCode` и `renderCodeLocalNotice` — замена на truthy сломает
  пустой код и уведомление.
- `renderSceneCode` собирает текст подсказки и `aria-label` двумя ветками
  («есть код» / «нет кода»); при правке формулировок их легко
  рассинхронизировать. `renderCodeLocalNotice` показывает, что репозиторий
  хранит исходный код. Локальный черновик хранит код в `scene.code`, у него
  нет отдельной базы для полос diff.

### 8.2 Полосы изменённых строк

`site/code-diff.js` — UMD-модуль `window.LEARNING_CODE_DIFF` (в Node —
`require`), подключён в `index.html` до `app.js` (это проверяет
integration-тест). `diffLines(baseText, currentText)` возвращает
`{lineCount, lines, runs, deletedAt, changed}`: нормализует CRLF/CR к LF,
идёт Myers diff по общему префиксу и суффиксу с пределом
`MAX_EDIT_DISTANCE = 800`; при превышении изменившийся кусок целиком
помечается как changed без попытки выравнивания. База полос — `scene.code`
из репозитория, а не последняя локальная правка; у локального черновика
базы нет (`storeLocalSceneCode` мутирует `scene.code`), поэтому полосы у
него не показываются.

- Полоса added/modified рисуется в gutter абсолютным слоем `.code-marks`
  (`.code-mark.is-added/is-modified`): 4px у правого края gutter (`right: 0`)
  в правом padding 0.5rem, правее номеров строк. Сам gutter, его padding и
  `.code-numbers` при этом не меняются, поэтому нумерация не сдвигается; при
  корневом шрифте 16px между текстом номера и полосой остаётся 4px.
  Базовый `.code-mark` задаёт `right: 0` и не задаёт `left`. Deleted — 2px
  по всей ширине gutter: `.code-mark.is-deleted` явно задаёт `left: 0;
  right: 0; width: auto`, иначе после смены базовой стороны маркер схлопнулся
  бы. Высота и смещение считаются как
  `calc(var(--code-line-height) * 1em * N)`: межфайловый контракт
  `--code-line-height` (`site/styles/tokens.css` ↔ `codeMarksHtml` в
  `site/app/code-highlight.js`) меняйте только вместе с `line-height`/`font-size`
  кода, иначе полосы разъедутся с номерами.
- Padding `.code-lines` не увеличивался: зазор 2rem до кода создан слева у
  `.code-main` (`--code-content-gap`, §8.1), поэтому номера, gutter и полоса
  остались на прежних местах, а текст кода начинается правее.
- Полосы только визуальные: gutter лежит в `aria-hidden="true"` и ничего не
  озвучивает. Геометрию полос (сторона, толщина, padding gutter, отсутствие
  сдвигов у `.code-numbers`) статически закрепляет `tests/code-gutter.test.js`.
- `codeMarksHtml` и `codeLineNumbers` находятся в `app/code-highlight.js`;
  `codeLineStart`/`insertCodeNewline` — в `app/code-render.js`.
  Пересчёт идёт на каждый ввод без debounce. При отсутствии или сбое
  `code-diff.js` полосы молча не появляются; при удалении всего кода gutter
  скрывается и маркер удаления не виден; deleted-маркер 2px рисуется по всей
  ширине gutter.

---

## 9. Панель промпта

Промпт для нейросети живёт в отдельной модальной панели по центру экрана,
а не в потоке страницы. `renderPromptTools` (`app/prompt-build.js`)
возвращает `div.prompt-backdrop[hidden]` с вложенным `aside.prompt-panel`
(`role="dialog"`, `aria-modal="true"`, `aria-labelledby`, тоже `hidden`), а
не inline `.prompt-tools`; `renderScene` добавляет панель в конец разметки,
а кнопку `#scene-ai-toggle` (`icon-button scene-ai-toggle`, inline SVG
«искры») — в `.scene-title-row` справа от `h1#scene-title`. Логика
открытия/закрытия — `app/prompt-panel.js`.

- Подложка `position: fixed; inset: 0; z-index: 990` (ниже `.long-hint` 1000
  и панели коммита 1002) — flex-центрирование по обеим осям с
  `padding: 1rem` и тёмной полупрозрачной заливкой. Ширина панели —
  `width: min(34rem, 100%)` при `max-width: 100%`, высота адаптивная:
  `height: auto`, а предел задаёт только вьюпорт —
  `max-height: calc(100vh - 2rem)` (ниже то же с `100dvh`), без постоянного
  rem-предела вроде прежних 38rem. Короткое содержимое не оставляет пустого
  места; раскрытый предпросмотр на обычном десктопе (1280×900, 1280×720)
  помещается целиком без прокрутки тела, а на низком вьюпорте (1280×500)
  панель упирается в его высоту. На ≤560px поля подложки и панели меньше.
  Панель не позиционируется сама — место задаёт подложка.
- Правило `.prompt-backdrop[hidden], .prompt-panel[hidden] {
  display: none }` обязано побеждать `display: flex`, иначе скрытая панель
  останется на экране. Единственный вертикальный скроллер самой панели —
  `.prompt-panel-body` (`display: flex; flex-direction: column; gap:
  0.75rem; flex: 0 1 auto; min-height: 0; overflow-y: auto;
  scrollbar-gutter: auto`; шапка — `flex: 0 0 auto`), он же в
  Firefox-списке общих скроллбаров из `base.css`. `scrollbar-gutter: auto`
  выбран намеренно: `stable` постоянно сужал бы тело, даже когда скролла
  нет, и правый край содержимого не совпадал бы с шапкой. При реальном
  переполнении полоса появляется и сужает содержимое на свою ширину.
  В Chromium/WebKit общий `::-webkit-scrollbar` — 10px с
  прозрачной рамкой 2px и `background-clip: content-box`; в Firefox —
  `scrollbar-width: thin` и `scrollbar-color`. Шапка (h2 слева + иконочная
  кнопка закрытия справа, `align-items: center`) и тело используют общий
  `--prompt-panel-pad`; `.prompt-wish-field` держит label над textarea,
  строка `.narration-actions` — статус слева и кнопку копирования справа,
  `details.prompt-preview` — на всю ширину. Поле `#prompt-wish`,
  предпросмотр `#prompt-preview`, статус `#prompt-status` и кнопка
  `#copy-prompt` сохраняют id и прежнюю логику.
- Текстовое поле растёт по строкам: `fitPromptWishHeight(input)` на
  `input`, при открытии и на `resize` окна сбрасывает `height` в `auto` и
  ставит `scrollHeight` плюс толщину рамки; собственного `max-height` у
  поля нет, `resize: none`, `overflow-y: auto` — лишь страховка. Высоту
  панели ограничивает только её `max-height`, поэтому прокручивается тело.
  `onPromptPanelResize()` в открытом состоянии пересчитывает высоту
  textarea, чтобы при переносе строк скроллбар оставался только у тела.
- Состояние (пожелание, раскрытый предпросмотр) переживает закрытие и
  повторное открытие, но не `renderRoute`/`render`: разметка пересоздаётся,
  `resetPromptPanel()` вызывается в `renderRoute()`. Состояние держится в
  `promptPanelState`; document-слушатели (keydown/pointerdown/click) и
  window-resize для пересчёта textarea добавляются только на время открытия
  и снимаются при закрытии/сбросе; динамического позиционирования по
  кнопке нет. Открытие фокусирует `#prompt-wish` и блокирует прокрутку фона
  (`body.prompt-panel-open` + компенсация `--prompt-scrollbar-w`).
- Escape, крестик, toggle и клик по подложке возвращают фокус на кнопку.
  Клик по подложке закрывает, только если pointerdown начался именно на
  `.prompt-backdrop` (клик после выделения текста из панели её не
  закрывает); программный click с `detail === 0` тоже закрывает.
  Tab/Shift+Tab зациклены в пределах панели (`promptPanelFocusable`),
  модальность заявлена `aria-modal="true"`. Обработчики и focus trap — в
  `app/prompt-panel.js`, сборка текста — `buildScenePrompt()` в
  `app/prompt-build.js` (проект, путь, метаданные, озвучка, текущий код,
  правила, задача и формат ответа; у локального черновика — сообщение, что
  исходника ещё нет). Копирование — `copyTextToClipboard`, при отказе
  буфера раскрывается предпросмотр.
- `PROMPT_PANEL_CLOSE_ICON_SVG` и `PROMPT_PANEL_X_SVG` дублируют одну
  X-иконку (у закрывающей кнопки — alt-класс). AI-кнопка использует
  `icon-button scene-ai-toggle` и inline SVG «искры». У `#scene-ai-toggle`
  нет нативного `title`: доступное имя и состояние дают
  `aria-label`/`aria-expanded`, а подсказку — только `data-longhint`, который
  `syncPromptPanelToggle` меняет при открытии и закрытии. Панель — не
  единственный overlay: при смене маршрута всё сбрасывается.

---

## 10. CSS, вёрстка и оформление

### 10.1 Порядок CSS-модулей

`index.html` подключает 20 отдельных `<link rel="stylesheet">` **в этом
порядке**; это порядок каскада, а не просто список файлов:

```text
tokens, base, layout, page, badges, scenes, scene-details, narration, code,
code-editor, comments, comment-content, notifications, history, responsive,
overlays, commit-panel, commit-subject, commit-changes, commit-footer
```

(полные пути — `styles/<имя>.css`). `site/tests/styles.test.js` жёстко
фиксирует порядок, требует, чтобы все CSS-файлы с диска были подключены
ровно один раз, запрещает `style.css`, `@import`, несбалансированные
скобки и модули ≥500 строк. `tests/helpers/site-styles.js` собирает CSS в
порядке `<link>` из `index.html`; новые проверки должны читать его, а не
хардкодить другой список.

Модули — **непрерывные срезы** исходного каскада, поэтому тематических
границ у них нет: общие правила лежат неожиданно. Примеры: `.button` и
`.button-ghost` — в `code-editor.css`; `.icon-button` — в `code.css`;
панель промпта — в `narration.css`; `pre`/`.tok-*`/`.code-block` — в
`code.css`; футер, версия, тосты и радиальная смена темы — в `history.css`;
мобильные `.commit-dialog`/`.commit-subject` и `z-index` `.site-toast` — в
`commit-footer.css`; закреплённые метки и long-hint — в `overlays.css`;
`overflow-wrap`-группа — в `history.css`; кнопка, точка, панель и подсветка
уведомлений — в `notifications.css`. Не переставляйте модули «по смыслу» без
проверки каскада и теста. Если добавляете scroll-контейнер, включите его в
Firefox-список общих скроллбаров в `base.css` (иначе системный широкий
скроллбар, как было у панели коммита до 0.10.4); список там хрупок
(`@supports (-moz-appearance: none)`) — `.notifications-body` уже в нём.

Медиа-границы 860 и 560 продублированы между CSS и JS:
`LAYOUT_NARROW = 860` (`app/state.js`) ↔ `responsive.css`; на 860 скрыты
маркеры и sidebar становится колонкой. `COMMIT_PANEL_MOBILE = 560`
(`app/state.js`) ↔ `responsive.css`/`commit-footer.css`/`narration.css`/
`comment-content.css`; ещё 720 (только CSS, скрытие tagline) и 32px inset
`COMMIT_PANEL_INSET` ↔ padding подложки. При правке брейкпоинта ищите и
CSS, и JS.

Краткая карта модулей:

| Модуль | Что содержит |
| --- | --- |
| `tokens.css` | `:root`-переменные, тёмная тема, стили кода `soft`/`contrast`, `--scrollbar-thumb*`, `--code-line-height` |
| `base.css` | `box-sizing`, `.visually-hidden`, html font-size, общие scrollbar-правила и Firefox-список, body/a/code |
| `layout.css` | шапка, бренд, tagline, `.theme-toggle`, `.header-tools`, сетка `.layout`, sidebar/resizer, дерево навигации |
| `page.css` | h1/h2, inline-edit, заголовок сцены, breadcrumbs, page-head, hero, stats, карточки и сетки, meta-comments |
| `badges.css` | статусы, локальные метки, теги (редактирование), `.add-scene-row` |
| `scenes.css` | status-control, `.scene-list`/`.scene-item`, перетаскивание, drop-маркеры |
| `scene-details.css` | section-head/source-head, id-row, draft/danger actions, removed scenes |
| `narration.css` | озвучка, локальные подсказки, prompt-панель целиком (см. §9) |
| `code.css` | `pre`, `.tok-*`, `.code-block`, `.icon-button*`, fullscreen-каркас, `.code-scroll` |
| `code-editor.css` | типографика textarea/pre, gutter, `.code-marks`, fullscreen-правила, `.button*`, `.code-style` |
| `comments.css` | виджет: шапка, состояния, карточки, скелетоны, ответы |
| `comment-content.css` | `.comment-md`, fenced-блоки, `.hljs-*`, реакции, ссылки, CTA, мобильная подстройка |
| `notifications.css` | кнопка-колокольчик и точка непрочитанных, панель-дропдаун, список и его состояния, плашка строки на всю ширину панели и крестик-оверлей, подсветка `is-notification-target` (вся карточка Issue или строка ответа, прозрачный фон ответов), `≤560`, `prefers-reduced-motion` |
| `history.css` | overflow-wrap-группа, футер/версия, история, тост, notice, view-transition темы |
| `responsive.css` | `@media` 860/720/560: layout, header, history |
| `overlays.css` | `.card-pinned*`, `.badge-pinned`, `.long-hint` |
| `commit-panel.css` | кнопка коммита, backdrop, dialog, шапка, форма, textarea, ввод |
| `commit-subject.css` | трёхчастная строка темы, forced-colors, ширина type/scope/message |
| `commit-changes.css` | summary, select-all, файлы, diff, excluded/warnings/result |
| `commit-footer.css` | footer-gap/footer, кнопки, focus-visible диалога, mobile-правила диалога и темы, z-index тоста |

### 10.2 Тема, размеры и общие правила

- Тема — атрибут `data-theme` на `<html>`, кнопка `#theme-toggle` в шапке,
  выбор в `localStorage` под ключом `theme` (через `storageKey(config, ...)`).
  Радиальная анимация — View Transitions API
  (`document.startViewTransition`), точка/радиус передаются через
  `--theme-x/--theme-y/--theme-r`; в `history.css` есть
  `@media (prefers-reduced-motion: reduce)`. Inline-скрипт в `<head>`
  ставит `data-theme` и `data-code-style` до отрисовки — не удаляйте его.
- `A.applyTheme`, `A.applyCodeStyle` и `A.attachThemeToggle` — в
  `app/theme.js`; `readStoredCodeStyle`/`applyCodeStyle` — в
  `app/code-highlight.js`. Ключи читаются через `identity.storageKey`, а не
  захардкоженным именем.
- Ширина сайдбара: 180–480px, default 280; общая ширина `.layout`:
  720–1800px, default 1200, на ≤860px маркеры скрыты. `sidebarWidth`,
  `layoutWidth`. Перетаскивание сохраняет значения; `updateLayoutLineX`
  считает координату fixed-линии для resizer'ов. `layoutWidth` на окнах
  шире 860 временно зажимается до `innerWidth - 48`, но сохранённое
  значение не меняется (см. долг).
- Панель коммита: default 780×720, min 420×320, inset 32px, mobile 560.
  `commitPanelDefaultSize()` в `app/commit-panel-size.js` обязан совпадать с
  CSS; иначе закрытие запишет CSS-размер как выбор пользователя.
- Уведомления — не модальный слой: `.header-tools` получил
  `position: relative`, а `.notifications-panel` позиционируется от него
  (`position: absolute; top: calc(100% + 0.5rem); right: 0`) с `z-index: 60`
  — ниже панели коммита (1002) и long-hint (1000). Поэтому панель не
  перекрывает подсказки и диалоги и не блокирует прокрутку фона
  (`body`-класса и scroll lock у неё нет). Ширина —
  `min(26rem, calc(100vw - 2rem))`, высота ограничена
  `min(34rem, calc(100vh - 6rem))`; единственный скроллер —
  `.notifications-body` (`overflow-y: auto; overscroll-behavior: contain`),
  он же в Firefox-списке `base.css`. На ≤560px отступы и предел высоты
  меньше. Точка непрочитанных абсолютна и не меняет размер кнопки. Плашка
  строки — на всю ширину панели: `.notifications-body` задаёт
  `--notifications-pad-x` (0.75rem, на ≤560px 0.5rem), `.notifications-list`
  вытягивается на неё `margin: 0 calc(-1 * var(--notifications-pad-x))`, а
  hover-фон живёт на `.notification-item:not(.is-unavailable):hover`. Кнопка
  скрытия — абсолютный оверлей внутри строки; правый padding
  `.notification-open` (2.5rem) резервирует под неё место, а левый —
  `calc(var(--notifications-pad-x) + 1.5rem)` — возвращает текст на прежнее
  место (точка стоит на `calc(var(--notifications-pad-x) + 0.45rem)`).
  Геометрия панели от этого не зависит, поэтому скачков вёрстки нет.
- Общая группа переноса длинных слов (`overflow-wrap: anywhere`) — в
  `history.css`: `.scene-item`, `.breadcrumbs`, `.scene-nav`, `.comments`,
  `.comment-md`, `.comment-byline`, `.comment-title`, `.comment-tag`,
  `.comment-head`, `.card`, `.removed-scenes`, `.history-item`,
  `.notifications-panel`. Новый контейнер с пользовательскими
  заголовками/описаниями/путями добавьте в неё, иначе длинное слово без
  пробелов даст горизонтальный скролл. Ссылки дерева навигации
  (`.nav-* > a`) в группу не входят намеренно: они обрезаются с
  многоточием. Chrome задаёт `[contenteditable]` собственный
  `overflow-wrap: break-word`; явный `anywhere` для редактируемых текстов —
  не дубль.
- Обычные `pre` (предпросмотр промпта, код-оригинал) имеют `max-height:
  560px; overflow: auto`; комментарии перекрывают это только для
  `.comment-code-block > pre` и переносят строки. Ширина `#prompt-preview`
  держится на `pre { overflow: auto }` — не убирайте общее правило и не
  расширяйте перекрытие комментариев на предпросмотр.
- У `.comment-code-block > pre` не переопределяются ни `padding-top`, ни
  `padding-right`: остаётся `padding: 0.75rem 1rem` из `.comment-md pre`,
  `<pre>` занимает всю ширину обёртки. Кнопка копирования — непрозрачный
  оверлей поверх правого верхнего угла. У блока сцены тот же принцип:
  `.code-scroll` имеет `padding: 0.75rem 0` и полную внутреннюю ширину,
  `.code-actions` — непрозрачный оверлей с фоном `var(--code-bg)`. Не
  возвращайте верхнюю или боковую полосу под кнопки ни там, ни там. Слева у
  блока сцены зарезервирован
  `--code-content-gap: 2rem` (`padding-left` `.code-main`, повторённый в
  `.code-input`); к комментариям он не относится.
- Токены редактора `.tok-*` — глобальные правила `code.css` (не под
  `.code-block`), цвета — переменные `--tok-*` из `tokens.css`. Fenced-блоки
  комментариев используют отдельные классы `hljs-*`; правила
  `.comment-md .hljs-*` лежат в `comment-content.css` и для основных групп
  ссылаются на те же `--tok-*`. Поэтому тема и `data-code-style` меняют и
  комментарии. `.comment-md pre code` цвет не задаёт, а `white-space:
  pre-wrap` наследуется span'ами.
- Длинные подсказки — `data-longhint`, один `.long-hint` (z-index 1000,
  `pointer-events: none`) в `overlays.css`; логика в `app/long-hints.js`.
  Инвариант: у элемента с `data-longhint` не должно быть нативного `title` —
  иначе браузерный tooltip появится вместе с `.long-hint`. `longHintFrom`
  страхует инвариант в рантайме: снимает `title` у цели с `data-longhint`;
  если же `title` есть у вложенного контрола (например, `#code-copy` внутри
  `.code-block`), подсказка предка не показывается и остаётся только
  нативная. Тексты состояний переключателей живут в `data-longhint`, поэтому
  обновление подсказки при открытии/закрытии и fullscreen не ломается.
  На touch после показа подсказки первый click гасится (capture,
  preventDefault/stopPropagation), чтобы долгое нажатие не открывало
  фрагмент; нужен второй тап. `positionLongHint` считает позицию синхронно
  в момент показа; при поздней загрузке шрифта подсказка может сместиться.
  Нативные `title` в дереве навигации заменены JS-подсказкой — без JS
  полный текст обрезанной подписи недоступен (сайт без JS и так не
  работает).

---

## 11. Тесты и helpers

Тесты — `site/tests/*.test.js` на встроенном `node:test`, без внешних
зависимостей. Запуск из корня: `node --test` (в Node 20+; в PATH может не
быть, тогда полный путь к `node.exe`), либо `npm test` (в `package.json`
это `node --test`). CI (`.github/workflows/ci.yml`) выполняет
`python tools/check_data.py`, `python tools/build_site.py --check` и
`npm test` на Node 20; `.github/workflows/pages.yml` собирает и публикует
сайт. Сейчас 205 тестов.

Структурные тесты:

- `app-modules.test.js` — точный порядок 59 частей перед `app.js`, все
  `app/*.js` достижимы и наоборот, IIFE/`"use strict"`/namespace, синтаксис
  `vm.Script`, `/site` <500 строк, загрузка без DOM, каждый объявленный
  `function`/`var` есть в `LEARNING_APP`, getter-состояние, безопасность
  `require("../app.js")`, наличие `python-highlight.js` и
  `vendor/highlight.min.js` до app-частей;
- `comments-modules.test.js` — порядок 17 частей, все файлы с диска, лимит
  строк, точный публичный API, Node и браузерный режимы без DOM,
  `vendor/highlight.min.js` до частей `comments/` и подсветка через
  глобальный `hljs`;
- `patch-modules.test.js` — порядок 19 частей, все файлы с диска, лимит
  строк, публичный API/константы/типы, ошибка о недостающей части,
  `formatSubject`/`normalizeScope`/`sceneInfo`/`fileName`;
- `styles.test.js` — порядок 20 CSS-модулей, все CSS с диска, `<500` строк,
  без `@import`, целые правила, CSS-контракт счётчика комментариев;
- `integration.test.js` — синтаксис и порядок скриптов, `config.js`,
  согласованность версии с `package.json`/`comments.js`/`CHANGELOG`,
  `vendor/highlight.min.js` до `comments.js`, `python-highlight.js` до
  `app.js`, отсутствие старой системы comments.json и старых счётчиков в
  `data.js`.

Функциональные тесты покрывают: `identity` (миграция, бренд, ключи,
подпись патча), `code-diff`, `code-copy`, `code-fullscreen`, `code-gutter`,
`code-top`, `comment-code-copy/css/highlight`, `issue`, `markdown`, `mount`,
`view`, `cta`,
`client-cache`, `client-requests`, `counts`, `page`, `prompt-panel`,
`long-hints`, `scene-order`, `commit-drafts`, `commit-local`,
`notifications-feed`, `notifications-index`, `notifications`,
`notification-highlight`, `notification-plate`. Многие UI-проверки —
статический regex по исходникам/DOM-строкам, а не запуск браузера.

Уведомления покрыты пятью файлами: `notifications-feed.test.js` (лента из
`items` индекса и repository-wide комментариев, фильтр чужих Issue,
сортировка и поля, TTL/fresh/ошибки/AbortError, дедупликация параллельных
запросов, лимит страниц и `commentsComplete`, неполный индекс, точные id и
якоря, `viewHtml` с `data-notification-id` и экранированием, обёртка Issue
без ответов), `notifications-index.test.js` (дескрипторы `items` индекса,
старая запись без `items` → fresh-перезапрос, `createNotificationsReader` и
лимит из конфига), `notifications.test.js` (read/dismiss/unread, нормализация
и ключ вне истории, разметка пункта и панели, разрешение цели по `page_id` и
legacy `sceneFile`, IntersectionObserver и fallback, «клик не ставит read»,
`scrollIntoView`, интеграция с шапкой/bootstrap/роутером),
`notification-plate.test.js` (CSS плашки: полная ширина панели, крестик-
оверлей, недоступная строка без плашки, зазор точки и текста, правила ≤560px)
и `notification-highlight.test.js` (таймер и повторный запуск, снятие при
смене маршрута, подсветка всей карточки `.comment-issue` для `issue:N` и
строки `.comment-answer` для `comment:<id>`, неизменность якорей и read,
CSS `@keyframes`/reduced-motion). Реальные браузерные
сценарии (настоящая сеть, пять уведомлений, панель и подсветка) проверялись
временным CDP-харнессом, который в репозиторий не входит.

Helpers:

- `tests/helpers/app-source.js` — `readSite`, `scriptSources` (извлекает
  `<script src>` из `index.html` в порядке документа), `appSources`
  (`{bootstrap:"app.js", parts:[...]}`), `readAppSource` (части +
  bootstrap), `loadAppParts` (VM-контекст без DOM, `window === globalThis`,
  сначала выполняет `python-highlight.js` редактора, затем части по порядку),
  `loadAppSource` (плюс bootstrap). Каждый вызов даёт свежий контекст; тесты
  не тащат состояние друг из друга. Им пользуются `app-modules`,
  `integration` и большинство UI-тестов.
- `tests/helpers/site-styles.js` — `stylesheetHrefs`, `stylesheetFiles`,
  `readLinkedStyles`; читает `<link rel=stylesheet>` из `index.html`,
  отклоняет внешние/выходящие за `site/` ссылки, склеивает модули ровно с
  пустой строкой между файлами.
- `tests/helpers/patch-api.js` — `patchSources`, `loadPatchSandbox`,
  `loadPatchApi`: VM-загрузка частей и агрегатора в браузерном режиме без
  CommonJS, свежий контекст.
- `tests/helpers/client-fixtures.js` — `makeStorage`, фейковый fetch,
  контекст страницы и результат комментариев для `client-*`, `mount`,
  `counts`; `tests/helpers/comment-code-fixtures.js` — минимальный фейковый
  DOM fenced-блока, контейнер с обработчиками, тики.
- `tests/helpers/notification-fixtures.js` — фейковый GitHub и клиент для
  слоя данных: Issue/ответы, страницы поиска и repository-wide комментариев,
  `makeStorage`, опции ленты и готовый `createCommentsClient` (им пользуются
  `notifications-feed`, `notifications-index`).
- `tests/helpers/notifications-fixtures.js` — VM-песочница приложения
  (`loadAppParts` + `localStorage`, часы/таймеры), фейковый виджет
  комментариев с якорями и `IntersectionObserver` (им пользуются
  `notifications`, `notification-highlight`).

**Почему helpers, а не копипаста:** структурные тесты хрупки, если каждый
заново парсит `index.html` или вручную перечисляет модули; helper — единый
источник порядка. Предпочитайте проверять реальный API через
`loadAppParts`/`loadPatchApi`/фикстуры, а не новые regex по тексту. Но
текущий набор UI-тестов всё равно в основном статический (§12).

---

## 12. Известный технический долг и ловушки

Это уже известные места, а не задачи. Не исправляйте их попутно, только по
отдельной просьбе — иначе diff расползётся. Пункты — предупреждения
будущим агентам; если берётесь, проверяйте актуальность по коду.

### 12.1 Модульная структура, namespace и версия

- **Порядок classic-скриптов — контракт.** Новую часть `app/` добавляют в
  `site/app/`, `index.html` и `PARTS` в `app-modules.test.js`; часть без
  подключения не загрузится, а лишний файл на диске ломает структурный
  тест. Для `comments/`/`patch/` нужно ещё имя в namespace, `REQUIRED` и
  Node-`require` агрегатора. `app`-части не UMD; `comments`/`patch` — UMD.
- **`LEARNING_APP` экспортирует 639 ключей.** Изменяемое состояние
  доступно через enumerable getter/setter; копировать мутабельные значения
  (`var x = A.someState`) нельзя, иначе получите устаревший снимок. Ленивые
  DOM-getter'ы нельзя вызывать до появления DOM. Рантайм-граф вызовов
  `A.fn` имеет циклы — это осознанный компромисс, а не циклы загрузки.
- **Версия дублируется** в `package.json`, `site/config.js` и
  `site/comments.js` (агрегатор, поле `version`); `integration.test.js`
  синхронизирует их и требует запись текущей версии в `CHANGELOG.md`. При
  смене версии правьте все три места и журнал. Когда-нибудь стоит вынести
  версию в один источник, но текущие тесты ждут именно этих полей.
- **Наследие namespace:** `legacyStoragePrefixes` содержит
  `learningVisualization`; миграция копирует все старые ключи. Старые ключи
  кеша комментариев/других исчезнувших форматов могут скопироваться под
  новый namespace и остаться мусором — они не читаются. Это не ошибка
  миграции, а её универсальность.
- **`<title>` на главной** статически содержит подзаголовок («Scenebook —
  открытые видео-конспекты»), а `setTitle("")` возвращает просто бренд.
  Историческая несогласованность: при гидратации заголовок главной
  меняется. Не считайте статический `<title>` эталоном.
- **Версия в подвале** (`#site-version`) показывает `v<version>` ссылкой на
  `site/CHANGELOG.md`, если заданы owner/repo/branch; при отсутствии
  конфига — просто текст. `updateVersionFooter` в `theme.js`. Ссылка на
  CHANGELOG — не ссылка на релиз GitHub.
- **`plan-scenes.js` — 372 строки**, `tests/counts.test.js` — 489; лимит
  теста <500. Перед добавлением кода в них разрезайте: новые проверки
  счётчиков выносите в отдельный тест/хелпер, сцены — на отдельные фазы.
- **Хрупкие source-regex тесты.** Большинство UI-фич (fullscreen, gutter,
  AI-панель, копирование в комментариях, счётчики) проверяется статическими
  regex/DOM-строками по исходникам, а не запуском браузера. Поэтому и
  существуют helpers: не дублируйте парсинг `index.html` и не переставляйте
  код, не обновив regex. Для нового поведения по возможности используйте
  `loadAppParts`/`loadPatchApi` и реальные функции.

### 12.2 CSS-каскад и вёрстка

- **Порядок CSS-модулей — контракт каскада**, закреплён
  `tests/styles.test.js`. Границы модулей — непрерывные срезы исходного
  файла, поэтому общие правила лежат в неожиданных местах (`.button` — в
  `code-editor.css`, `.icon-button` — в `code.css`, панель промпта — в
  `narration.css`). Не переставляйте модули без причины и проверки
  каскада. Медиа-границы 860/560 дублируются в CSS и JS (см. §10).
- Нет страничного скоупа: правила страницы фрагмента цепляются за id и
  классы (`#scene-title`, `.source-head`), часть классов общая с другими
  страницами. У страницы предмета своего класса тоже нет:
  `#subject-title`, `#subject-description` и `.subject-danger-row`
  цепляются к глобальным селекторам. Класс страницы на контейнере контента
  упростил бы CSS.
- Вертикальный ритм частично задан «соседними» правилами: у flex-обёрток
  (`.source-head`) `margin` заголовка не схлопывается наружу, поэтому зазоры
  пришлось задавать контейнеру. Глобальный `h1` использует
  `--space-heading`, но часть отступов всё ещё литералы (`.add-scene-row`
  1.25rem, `.subject-danger-row` 2rem) вместо переменных.
- `.section-head h2` фактически перекрыт `.source-head h2 { margin: 0 }` —
  правило-кандидат на удаление после проверки. Часть отступов опирается на
  браузерные `margin` у `<p>`: CSS-reset нет, поэтому исторически
  появлялись ручные подгонки (`.scene-edit-hint`).
- `.site-version` использует `!important` — хрупко к смене шрифтов.
- Группа `overflow-wrap: anywhere` в `history.css` — ручной список. Новый
  контейнер с заголовками/описаниями/комментариями/путями нужно добавить в
  неё. Chrome задаёт `[contenteditable]` свой `overflow-wrap: break-word`;
  явный `anywhere` для редактируемых текстов — не дубль. Ссылки навигации
  `.nav-*` намеренно не входят — они обрезаются с «…».
- `#prompt-preview` держится на `pre { overflow: auto }`: убери общее
  правило — вернётся горизонтальный скролл. Это про обычные `pre`;
  `.comment-code-block > pre` в комментариях перекрывает общее правило
  (`max-height: none; overflow: visible`) и переносит строки — не
  расширяйте это перекрытие на предпросмотр.
- Нет постоянной проверки вёрстки на переполнение (`scrollWidth`) и на
  смещение текста при входе в правку: сейчас это проверяется временными
  харнессами, которые удаляются.
- `<input>` id фрагмента не переносит длинное значение по природе
  элемента: поле прокручивает его внутри, а при сохранённом длинном id
  растягивается на всю колонку.
- `.scene-list { margin: 1.25rem 0 }` перекрывает зазор после `h2` на
  странице конспекта: между «Фрагменты» и списком 20px вместо 12px
  (`--space-heading`). `.subject-danger-row` использует литерал 2rem вместо
  `var(--space-section)`, у `.removed-scenes` свой вертикальный ритм
  (`margin: 1.25rem 0`), не привязанный к переменным. Отдельного класса
  страницы у предмета нет; зазор сетки конспектов задаёт `.subject-grid`,
  а `#subject-title`/`#subject-description` остаются глобальными id.
- `.card-pinned-draft` резервирует 10.25rem под «черновик в браузере»: на
  карточке шириной 260px под текст остаётся около 76px, длинные названия
  ломаются на узкой сетке. Закреплённые метки держатся на магических
  отступах: `.card-pinned` — 5.75rem, `.card-pinned-draft` — 10.25rem; при
  смене формулировки/локализации пересчитывать вручную.
- `.badge-pinned` в списке фрагментов не имеет собственных CSS-правил:
  положение задают `.scene-head` и `.scene-badges`, а класс нужен только для
  единообразия с карточками — не считайте его рабочим селектором.
- `.page-head-link` держится на магическом
  `max-width: calc(100% - 8rem)`: на 320–360px ссылка переносится на 2–3
  строки, а при общей ширине 720px и панели 480px — до 6–7, оставаясь
  справа в первой строке. `align-items: flex-start` в `.page-head` (вместо
  `baseline`) даёт расхождение базовых линий крошек и ссылки примерно на
  1.8px; всплывёт при смене шрифта/размера ссылки.
- В навигации `.nav-home` не получает `.active`; ссылки «История действий» и
  «Все предметы» стоят вне `<ul>`, а счётчик истории помечен
  `aria-hidden="true"` — скринридер не озвучивает число записей.
- `.theme-toggle` в шапке — flex-элемент с `flex-shrink: 1` по умолчанию
  (собственного `flex: 0 0 auto` нет, в отличие от `.brand`): на ширине
  около 600px tagline забирает место, кнопка сжимается примерно с 36.8 до
  28px. Видимая линия маркеров общей ширины (`.layout-resizer::after`)
  привязана к центру вьюпорта, а зона захвата занимает всю высоту
  `.layout`: на длинной странице они не совпадают. При `position: fixed`
  координату X линии считает JS (`updateLayoutLineX`,
  `--layout-line-x`), а не CSS-проценты.
- Общая ширина страницы (`layoutWidth`) хранится в пикселях. На окнах шире
  860px она временно зажимается до `innerWidth - 48`, поэтому при
  уменьшении окна сохранённое значение остаётся прежним, а видимая ширина
  меньше; после увеличения восстанавливается. На ≤860px маркеры скрыты, и
  `.layout` занимает всю ширину. При перетаскивании маркера в зажатом
  состоянии в `localStorage` попадает уже зажатое значение.
- `.scene-meta` (путь фрагмента) переносится только благодаря
  унаследованному `overflow-wrap: anywhere` от `.scene-item`; при выносе из
  плашки длинный путь снова распрёт колонку.
- Firefox-список общих скроллбаров в `base.css` — ручной список селекторов
  в `@supports (-moz-appearance: none)`: новый прокручиваемый контейнер
  нужно добавлять туда же. Сам тест движка через `-moz-appearance` хрупок
  — стоит заменить на
  `@supports (scrollbar-width: thin) and (not selector(::-webkit-scrollbar))`,
  когда появится отдельная задача. У `.commit-textarea` нет
  `overscroll-behavior: contain`.
- `scrollbar-width: thin` в Firefox и 10px `::-webkit-scrollbar` в
  Chromium/WebKit дают разную ширину, поэтому любая геометрия на gutter
  различается по движкам (см. §12.7, §12.9).
### 12.3 Локальные данные, черновики и скрытые объекты

- `readStore` кеширует разобранные значения и возвращает общий объект, а не
  копию. `writeStore` и `removeStoreKey` инвалидируют только переданный
  ключ, `storage`-событие — весь кеш. Прямая запись в `localStorage` в обход
  этих функций оставит кеш устаревшим, если ключ читается через `readStore`;
  `applyActionChanges` после прямых `setItem`/`removeItem` сам вызывает
  `invalidateStoreKey`. Не мутируйте объект из `readStore` без последующей
  записи — иначе изменение останется только в памяти.
- `storeConspectMeta` почти дословно повторяет `storeSceneMeta`, а
  `renderConspectMetaHint` — `renderSceneMetaHint`; три обработчика сброса
  (метаданные фрагмента/конспекта/теги) устроены одинаково. С появлением
  `storeSubjectMeta`, `renderSubjectMetaHint` и `attachSubjectMetaEditing`
  это уже третья почти дословная копия логики; напрашивается общий helper
  хранилища, подсказки и сброса.
- Правка тегов держится на модульных `activeTagText`/`suppressTagRender` и
  ручном пересчёте `data-tag-index` (`reindexTagWrappers` в `app/tags.js`):
  обход отложенного `setTimeout(render, 60)`, хрупкий при добавлении новых
  действий. Новый тег при создании не получает `role`, `tabindex` и
  `aria-label`, в отличие от уже отрисованных плашек: клавиатурой к нему не
  перейти.
- `onEmpty` в общем inline-редакторе означает разное: у конспекта пустой
  ввод сбрасывает правку к данным из `data.js`, у фрагмента — просто
  отменяет ввод. У предмета пустой ввод тоже сбрасывает правку к `data.js`,
  так что несогласованность затрагивает и предметы. Поведение стоит
  унифицировать или описать в интерфейсе.
- Сброс `storeSceneMeta`, `storeConspectMeta` и `statusOverrides` оставляет
  в `localStorage` пустой `{}`, а теги удаляют ключ целиком (`writeTagStore`)
  — очистка несогласована. `subjectMetaEdits` ведёт себя как первые три:
  сброс оставляет `{}` вместо удаления ключа.
- `localScenes`/`localSubjects`/`localConspects` не синхронизируются между
  вкладками: вкладка перезаписывает ключ целиком при создании/удалении,
  чужие изменения видны только после перезагрузки. То же у
  `removedScenes`, `removedSubjects`, `sceneOrder` (и локального порядка);
  `storage`-событие только чистит кеш чтения и пересчитывает кнопку
  коммита, данные не перезагружает.
- При коллизии id `mergeLocalScenes()` выдаёт черновику новый id и путь уже
  после того, как `sceneOrder` был сохранён со старым `file`: запись в
  списке порядка становится «мёртвой» и просто игнорируется при сортировке,
  очистки устаревших записей нет. `mergeLocalConspects` и
  `mergeLocalSubjects` при коллизии тоже выдают новый `local-N` и сразу
  перезаписывают ключ: старые hash-ссылки перестают открывать объект, а
  `localScenes`/`sceneOrder`/`removedScenes` и правки по старому `dir`
  остаются сиротами.
- Правки заголовка/описания черновика конспекта живут не в
  `localConspects`, а в `conspectMetaEdits` по ключу `dir`: `storeLocalConspect`
  пишет в `localConspects` только при создании, поэтому источник правды
  раздвоен, а удаление чистит оба места. У локального предмета так же:
  `localSubjects` хранит значения на момент создания, правки — в
  `subjectMetaEdits`.
- `hasSubjectLocalEdits` считает любой черновик конспекта правкой предмета
  (`conspect.local`), поэтому карточка реального предмета на главной
  получает «изменён», хотя внутри только черновик конспекта, который сам
  помечен «черновик в браузере».
- Очистка при удалении разрослась и дублируется: `cleanConspectLocalData`
  и `cleanLocalSubjectData` (обе в `app/local-cleanup.js`) перечисляют почти
  одни и те же ключи (`localScenes`, `sceneOrder`, `removedScenes`,
  `conspectMetaEdits`, `conspectTagEdits`, `statusOverrides`,
  `narrationEdits`, `codeEdits`, `sceneMetaEdits`), а у предмета ещё
  `localConspects` и `subjectMetaEdits`. Новый ключ легко добавить только в
  одну функцию; нужен тест-список ключей, проверяющий оба пути очистки.
- `mergeLocalScenes()` перезаписывает `localScenes` в `localStorage` при
  каждой загрузке страницы (нормализация), даже если ничего не изменилось, —
  лишняя запись. `applyRemovedScenes()` и `applyRemovedSubjects()` при
  каждой загрузке с непустым стором заново нормализуют и перезаписывают
  ключ; тот же паттерн у `mergeLocalSubjects`/`mergeLocalConspects`.
- `nextScenePrefix()` считает только видимые фрагменты (`conspect.scenes`
  после скрытия), поэтому новый черновик может получить тот же числовой
  префикс, что и скрытый. После возврата `applySceneOrder()` при
  сохранённом порядке перенумеровывает id, и старые ссылки перестают
  совпадать. При 100 и более фрагментах `nextScenePrefix()` вернёт
  трёхзначный префикс, а `tools/check_data.py` допускает ровно две цифры.
- Кэш скрытых фрагментов — рантайм-переменная `removedSceneCache`,
  привязанная к `scene.file`; в `removedScenes` хранятся только пути. После
  перезагрузки объекты собираются заново из `data.js`, а если файл
  переименован/удалён из данных, запись молча отбрасывается и восстановить
  фрагмент из интерфейса нельзя.
- Для реального фрагмента тоже используется класс `.draft-actions` (рядом с
  кнопкой «Удалить фрагмент»), хотя по имени он относится только к
  черновику; общий `.scene-actions` был бы понятнее.
- Удаление черновика и скрытие реального фрагмента используют нативный
  `window.confirm` без своего диалога и корзины: подтверждение стирает
  черновик, а реальный фрагмент скрывается только в этом браузере. Тот же
  `window.confirm` — при очистке истории (`attachHistoryActions`) и
  скрытии/удалении предмета; единого диалога нет, а очистка истории сама в
  историю не попадает и не отменяется.
- Жизненный цикл черновика (создание, коллизия id, удаление последнего с
  очисткой ключа, вёрстка на 420px) проверяется временными headless-
  харнессами; постоянных UI-тестов нет. `removed-scenes` переиспользует
  класс и разметку `.removed-scene`, хотя по имени они относятся к
  фрагментам; сценарий проверяется временными `_tmp`-харнессами.
- Предметы: `attachAddSubject` сразу создаёт черновик «Новый предмет» и
  уводит на его страницу без подтверждения — случайное нажатие уже меняет
  `localSubjects` и историю. `restoreRemovedSubject` возвращает предмет по
  алфавиту, исходный индекс не хранится, поэтому позиция после возврата
  может отличаться. `mergeLocalSubjects` при коллизии выдаёт новый id и
  ломает прямые hash-ссылки. `writeLocalSubjectsStore` не валидирует
  содержимое, `normalizeLocalSubject` при загрузке оставляет только `id`,
  `title`, `description`: новые метаданные пропадут, пока не добавлены в
  whitelist. `hideSubject`/`deleteLocalSubject` вызывают `setSceneHash`
  (`history.replaceState`): после скрытия/удаления «Назад» не возвращает на
  страницу. `attachRestoreRemovedSubjects` читает `removedSubjectCache`
  напрямую и не проверяет актуальность DOM: кнопка из устаревшей разметки
  молча ничего не сделает.

### 12.4 Порядок фрагментов

- Перетаскивание меняет порядок локально: числовые префиксы id и пути
  пересчитываются в браузере, файлы в `data/` не переименовываются до
  коммита. После пересборки `data.js` в другой вкладке/на другом устройстве
  порядок снова исходный, пока перестановка не закоммичена. После
  перенумерации старые прямые hash-ссылки ведут на другой фрагмент: id —
  часть маршрута. Постоянных ссылок на переставленные фрагменты нет.
- Порядок меняется только мышью (нативный HTML5 Drag and Drop): клавиатурного
  или доступного альтернативного перемещения нет; номера пересчитываются,
  но не анонсируются вспомогательным технологиям. `sceneOrder`
  перезаписывается целиком при каждом перетаскивании и сбросе; изменения из
  другой вкладки видны только после перезагрузки.
- После локальной перенумерации (до коммита) ссылка «Открыть на GitHub»
  строится по текущему пути с новым префиксом, а файлы в `data/` остаются со
  старыми: ссылка ведёт на несуществующий путь. Коммит перестановки
  переименовывает файлы (`rename`), но старые hash-ссылки и привязка Issue
  к `scene.file`/`page_id` после этого перестают находиться; патч не
  обновляет Issue и `README.md` (таблица «Структура» с путями остаётся
  старой). Панель предупреждает об этом.
- Переименования порядка в панели заблокированы и входят в патч группой:
  снять их по одному чекбоксом нельзя (только «Сбросить»). `filterEdits`
  для конспекта с порядком игнорирует выбор отдельных правок сцен — иначе
  переименование и правка метаданных могли бы разойтись.
- `sceneOrder` хранит только видимые файлы, а `plan` сортирует все сцены из
  `data.js`, включая скрытые локально: при перестановке с скрытым
  фрагментом он уходит в конец и тоже переименовывается. Сценарий не
  проверялся отдельно.
- Порядок хранится в `sceneOrder` (список `file`), а `_baseOrder` и
  `_orderPrefix` — рантайм-поля прямо на объектах сцен, не часть данных. В
  `localScenes` они не попадают только потому, что черновик сохраняется до
  вызова `applySceneOrder`, а при загрузке записи нормализуются; связка
  держится на порядке вызовов и хрупка. Метка «изменён» и подсказка о
  порядке сравнивают текущий порядок с `_baseOrder` (`site/scene-order.js`),
  поэтому без заполненного `_baseOrder` перестановка молча считается
  отсутствующей.
- `_orderPrefix` скрытого фрагмента устаревает, пока он скрыт: видимые
  перетаскиваются, `moveSceneFile()` перезаписывает `sceneOrder` без него.
  При возврате фрагмент вставляется по старому `_orderPrefix`, а
  `applySceneOrder()` меняет префиксы — старая прямая hash-ссылка может
  перестать открывать его. После возврата при сохранённом порядке старые
  ссылки ломаются и из-за перенумерации.
### 12.5 История действий

- `performAction` не транзакционен: `render()`, `setSceneHash` и
  `window.scrollTo` стоят внутри обёртки, поэтому исключение после записи в
  `localStorage`, но до `recordAction`, оставит данные без записи истории и
  без отмены.
- `performAction` на каждое действие читает все ключи namespace сырыми
  строками (`snapshotActionStores`), хотя «грязных» ключей нет; при больших
  `localScenes` и `codeEdits` это заметное копирование на каждую правку.
  `trimActionList` оставляет минимум одну запись даже при превышении
  `HISTORY_MAX_BYTES`: одна очень большая правка кода может выйти за лимит.
- Запись истории хранит `href` и `object` на момент действия: после
  переименования, скрытия или удаления ссылка записи может вести на другую
  или несуществующую страницу. `actionRefHref` пересчитывает адрес только
  при наличии `ref`, а сохранённый `href` рендерится как есть. Отменяется
  только последняя запись (`undoLastAction`); произвольная отмена из
  середины не поддерживается — решение осознанное.
- `routeIsValid` считает валидным адрес скрытого предмета только без
  конспекта и фрагмента (`!parts[2] && findRemovedSubject(...)`), хотя
  `render()` рисует страницу скрытого предмета и на вложенном маршруте;
  после отмены с такого адреса уводит на `#/`.
- Очистка названия или описания предмета, которое не правилось (`onEmpty`
  вызывает `storeSubjectMeta` с пустой строкой), создаёт запись-пустышку в
  истории: `writeStore` записывает `subjectMetaEdits: {}`, изменение
  попадает в снимок, хотя правки не было. `subject-create` и
  `conspect-create` в истории хранят `href` на `#/subject/local-N` или
  `#/subject/<s>/local-N`, которых после отмены уже нет; это безопасно только
  потому, что redo-записи не рендерятся.
- Ctrl+Z-перехват считает редактируемыми все `[contenteditable]`, включая
  `contenteditable="false"`, поэтому в таком блоке отмена не сработает;
  будущие кастомные редакторы без `contenteditable` в селектор
  `editableTarget` не попадут. `deleteLocalConspect` уводит на страницу
  предмета через `setSceneHash` (`history.replaceState`): после удаления
  черновика кнопка «Назад» не возвращает на его страницу — та же проблема,
  что у скрытия/удаления предмета.
- `rehydrate()` полностью пересобирает `data.subjects` из `historyBaseData`
  и заново вызывает `mergeLocalSubjects`, `mergeLocalConspects`,
  `mergeLocalScenes`, `applyAllSceneOrders`, `applyRemovedScenes`,
  `applyRemovedSubjects` на каждую отмену. Порядок вызовов и снимок
  `historyBaseData` (до merge) хрупки: новый источник данных легко забыть
  подключить, и он не переживёт отмену.
- `localSubjects` и `removedSubjects` (как и остальные локальные ключи) не
  синхронизируются между вкладками: каждая перезаписывает ключ целиком.
- Сквозного теста на связку «история ↔ очистка при удалении» нет:
  `conspect-create`, `conspect-delete` и `subject-delete` меняют сразу до
  девяти ключей, и пропущенный ключ в `cleanConspectLocalData` или
  `cleanLocalSubjectData` обнаруживается только вручную после отмены и
  повтора.

### 12.6 Панель коммита

- Нативная ручка `resize: both` недоступна с клавиатуры; двойного клика и
  кнопки сброса размера нет — вернуть 780×720 можно только перетаскиванием.
  Панель центрируется flex-ом, поэтому при перетаскивании угла ручка
  отстаёт от курсора примерно на половину дельты: край движется вдвое
  медленнее.
- Отпускание указателя над подложкой после resize — штатный сценарий,
  поэтому клик по backdrop требует `pointerdown` на самой подложке и особый
  случай `detail === 0` для программного `.click()`. Это не костыль: без
  проверки панель закрывается при отпускании ручки и ломает программное
  закрытие.
- Размер, минимум, отступ и брейкпоинт (780×720, 420×320, 32px, 560px)
  продублированы в CSS и в `app/state.js`/`app/commit-panel-size.js`.
  `commitPanelDefaultSize()` обязан совпадать с CSS: иначе закрытие панели
  запишет CSS-размер как «выбор пользователя». При правке CSS
  синхронизируйте константы. `commitPanelSize` в приватном режиме или при
  ошибке `setItem` применяется, но после закрытия теряется. Значения из
  хранилища не проверяются на минимум/максимум — их клампят только при
  применении.
- Блок «Не войдут в патч» не перерисовывается сразу после первой записи
  `commitPanelSize`: он обновляется только при следующем открытии или
  пересчёте. Текст «Оформление» в `patch/plan-excluded.js` перечисляет тему,
  ширины и стиль кода, но не размер/высоту панели коммита.
- `.commit-diff` сохраняет собственный вертикальный скролл (`max-height:
  320px; overflow: auto`) — осознанное исключение из правила «одна
  прокручиваемая поверхность». Колесо у края diff'а переходит на общую
  прокрутку, но буквально правило не выполняется; при строгом понимании
  `max-height` надо убрать.
- Автораздел (`commitScopeFromPaths`/`COMMIT_SCOPE_TOPS`) содержит ветки
  `site`, `tools`, `.github` → `ci` и корневые `*.md` → `docs`, недостижимые
  из текущего патча: план даёт только `data/**` и `site/data.js`. Ветки
  оставлены под будущее расширение; такие разделы вводят вручную.
- `commitSubjectState` получает нормализованное сообщение через
  `formatSubject("", rawTitle)`: публичного `patchSubject` нет, проверка на
  пустоту зависит от семантики «вызов без типа». Значение по умолчанию или
  обязательный аргумент тихо сломают счётчик и «Коммит».
- Лимиты продублированы: `SUBJECT_LIMIT`/`COMMIT_SUBJECT_LIMIT` (72),
  `SCOPE_LIMIT`/`COMMIT_SCOPE_LIMIT` (20), `maxlength="20"` в
  `index.html`. `scopeLimit` экспортируется, но app читает его только для
  `maxlength`, а запасной `commitNormalizeScope` режет по собственной
  `COMMIT_SCOPE_LIMIT`. `normalizeScope` считает 20 code points, а нативный
  `maxlength` и счётчик темы — UTF-16 units: на эмодзи границы расходятся,
  поле принимает меньше 20 видимых символов, чем обещает лимит.
- Фокус-интент понимает только чекбокс и `summary`: новый фокусируемый
  элемент в строке файла молча потеряет фокус после перерисовки. У якоря
  прокрутки нет fallback, если `data-path` исчез (достижимо для
  синтетической строки `site/data.js`), а `commitScrollSurface()` определяет
  поверхность по переполнению и не делит брейкпоинт с
  `COMMIT_PANEL_MOBILE`.
- Проверка панели на снимке без `data/` даёт ложные ошибки:
  `build_site.py --check` сообщает «site/data.js устарел», а
  `check_data.py` — «в data/ пока нет ни одного предмета». QA панели —
  только на полном checkout.
- На узком desktop-окне или в headless панель на ≤560px занимает ширину
  content-box подложки (например, 390px при окне 400px) из-за классического
  10px скроллбара; на реальном мобильном с overlay-скроллбарами будет
  400px. Это не регрессия, но учитывайте в проверках.
- Кнопка коммита переиспользует класс `.theme-toggle` ради высоты, рамки и
  радиуса: общего класса кнопок шапки (`.header-button`) нет, поэтому
  правка кнопки темы задевает и кнопку коммита. У неё видимая подпись,
  `aria-label` и `data-longhint` заданы порознь; нативного `title` нет
  намеренно: раньше динамические тексты состояний жили в нём, теперь
  состояние озвучивает только `aria-label`. Начальный текст `data-longhint`
  в `index.html` статический, а `aria-label` перезаписывается из
  `syncCommitButton` по состояниям — формулировки легко рассинхронизировать,
  их стоит вынести в константы.
- Подсветка diff'а построчная: многострочные строки Python и шаблонные
  литералы/блочные комментарии JS токенизируются по одной строке, поэтому
  продолжение конструкции остаётся без цвета; JSON и JS разбираются
  regexp-токенизаторами, а не парсером; строка без маркера `+`/`-`/пробел
  (битый diff) выводится без знака, а пустая строка вне формата `patch.js`
  имеет нулевую высоту.
- В `forced-colors` нативный select показывает текст option, обрезанный по
  ширине контейнера типа (9.6ch): полная подпись видна только в раскрытом
  списке и в note под строкой. Это осознанный компромисс. Широкое правило
  `.commit-dialog :focus-visible` рисует прямоугольную рамку всем
  фокусируемым элементам панели; инлайн-редакторы вынуждены перебивать его
  селектором с большей специфичностью
  (`.commit-dialog .commit-subject :focus-visible { outline: 0 }` с возвратом
  системной рамки в `forced-colors`). Новый инлайн-редактор без такого
  переопределения получит рамку. `.commit-subject-scope` и
  `.commit-subject-message` исторически несут `outline: none`, но оно не
  перебивало правило диалога из-за специфичности: объявления избыточны и
  вводят в заблуждение.
- На ≤560px у `.commit-dialog` остаётся собственный
  `scrollbar-gutter: stable`, хотя прокручивается `.commit-backdrop`:
  мобильная панель теряет ещё 10px ширины (помимо полосы подложки), и
  верхняя граница подвала не доходит 10px до правого края. Лечится
  `scrollbar-gutter: auto` в мобильном блоке, но это меняет ширину мобильной
  панели. Горизонтальные отступы асимметричны: справа 20px padding + 10px
  gutter = 30px против 20px слева; выравнивание требует зашитого числа,
  равного ширине ползунка. Ширина 10px задана только в
  `::-webkit-scrollbar`; в Firefox `scrollbar-width: thin` даёт другую
  ширину.
- Сброс `margin-bottom` висит на структурном селекторе
  `.commit-files > .commit-file:last-child`: если в конец списка добавят узел
  не-файла, вернётся двойной зазор 8 + 12px. Вертикальный ритм панели задан
  локальными `--commit-space-*`; новый блок со своими литералами снова
  разъедет ритм. Внутренние padding контролов осознанно вне 4-px сетки
  (`.commit-input` 7.2/9.6px, `.commit-subject-part` 4.8/5.6px при
  line-height 22.8px): они задают высоту и зону попадания, менять их —
  отдельной задачей.
- Запись CHANGELOG 0.10.17 (и общая формулировка 0.10.16) упоминает
  удалённый в 0.10.19 селектор `.commit-subject:focus-within`; историю не
  переписывали — при чтении старых релизов это стоит помнить.
- QA-ограничение: headless Chrome не даёт вьюпорт уже ~504px, поэтому
  мобильные 400px проверяются только через media-query ≤560; `forced-colors`
  проверялся эмуляцией медиа-блока, а не реальным контрастным режимом ОС.
  Временный харнесс `_tmp_panel_check.py` (gitignored) считал
  `footerPaddingExposed*` до внутренней кромки рамки, а не до padding-box,
  и включает gutter ползунка; корректные метрики —
  `footerPaddingBoxExposed*`. Файл в репозиторий не входит.
- `plan.skipped` — массив текстовых строк без `kind`/`dir`: потребитель не
  может отнести пропуск к файлу/черновику, не разбирая текст.
  `skippedConspects` — локальное множество `dir` с текстовой отсылкой
  «см. причину выше»: каскад причин (предмет → конспект → сцена) показывает
  только первую, а если фильтрация `include` уберёт конспект, сцена снова
  скажет «не найден». `aria-label` «файлов в плане — N» считает
  `plan.files` и не включает `site/data.js`. Валидация `description` и
  kebab-case `subjectId` исправлена, но `plan` и `check_data.py` исторически
  могут расходиться (например, проверкой уникальности префиксов); общего
  валидатора нет.
- Вёрстка и интерактив панели коммита по-прежнему проверяются временными
  headless-харнессами (CDP/BiDi); постоянные Node-тесты есть
  (`commit-drafts.test.js`, `commit-local.test.js`), но строка темы и её
  границы (IME, forced-colors, пустой раздел, paste, undo, идемпотентность
  `normalizeScope`) ими не покрыты. Постоянные Node-тесты также покрывают
  безопасный Markdown, GitHub-клиент и виджет комментариев.
- Заготовки автораздела, лимиты и дубли переменных — см. выше; при правке
  CSS/лимитов проверяйте обе стороны контракта.

### 12.7 Комментарии и счётчики

- Браузерной проверки виджета комментариев с реальным GitHub нет: Node-тесты
  используют поддельный fetch и фейковый DOM, поэтому сеть/CORS, вёрстку на
  390px и реальные Issue стоит периодически проверять вручную.
- Счётчики держатся на общем индексе с лимитом `indexPageLimit × perPage`
  Issues: при переполнении индекс считается неполным, и числа не показываются
  совсем (частичную сумму сайт не выводит осознанно). Индекс грузится один
  раз за загрузку страницы; если запрос упал, числа остаются из прошлого
  кеша или не появляются до перезагрузки или «Обновить» на странице
  фрагмента.
- `counts.test.js` — 489 строк и проверяет и чистые функции, и app-счётчики,
  и клиент; новые проверки счётчиков выносите в отдельный файл/хелпер, а не
  в этот (лимит <500).
- Счётчики пяти мест на страницах регистрируются через
  `registerSubjectCardCounters`, `registerConspectCardCounters`,
  `registerSceneRowCounters`, `registerSceneBadgeCounter`,
  `registerCommentsStatCounter`; локальные черновики в суммы не входят.
  При добавлении места счётчика не забудьте регистрацию и обновление при
  `refreshCommentCounters`, иначе число не появится.
- Кеш комментариев привязан к namespace через `storageKey("comments.v1:...")`;
  миграция старого namespace копирует и старые ключи кеша. Если формат
  ключа/версия меняются, старые записи могут остаться мусором и не читаться.
- `comment-code-block` перекрывает общие `pre`-правила и переносит строки —
  это намеренно; не распространяйте перекрытие на остальные `pre`.
  Копирование комментария берёт `code.textContent`: подсветка добавляет
  только `span.hljs-*` и текст не меняет (без U+200B), но номера строк или
  другие служебные символы внутри `<code>` попадут в копию. Markdown до
  разбора fence по-прежнему нормализует переводы строк и раскрывает ведущие
  табы — это не подсветка. Для кнопки комментария `forced-colors` отдельно не
  проверялся.
- Fenced-подсветка идёт через локальный highlight.js 11.13.0 (194 языка,
  BSD-3-Clause): `site/vendor/highlight.min.js` — 1 118 433 байта minified
  (≈325 КБ gzip), 14 строк, плюс `highlight.js.LICENSE.txt` и README;
  атрибуция — в корневом `NOTICE`. Бандл собран вне репозитория через
  esbuild; обновление highlight.js требует пересборки и обновления
  лицензии/README и теста с числом языков. Подсветка синхронная, без кеша:
  `renderMarkdown` заново вызывает highlight.js на каждом рендере
  комментария. Для пустой/неизвестной метки `highlightAuto` перебирает
  только 14 популярных языков: на коротких блоках возможна неверная
  автоидентификация (например, TypeScript/Java/Rust может определиться как
  CSS/TypeScript), явная метка надёжнее. Неизвестная метка не откатывается к
  тексту, если автоопределение что-то нашло; безопасный `escapeHtml`
  остаётся при отсутствии результата, сбое или без библиотеки.

### 12.8 Редактор кода, diff и подсветка

- Полный экран — CSS-разворачивание без `role="dialog"`, focus trap и
  `inert`: фон остаётся доступен клавиатуре и скринридеру. Tab в textarea
  перехвачен для отступа, поэтому во время правки до кнопки полного экрана с
  клавиатуры не добраться. `aria-pressed` сочетается с меняющимся
  `aria-label` и `data-longhint` — нестандартная пара для переключателя.
- mousedown по пустой области в fullscreen проверялся в Chromium, touch —
  нет. Каретка ставится в конец текста, а не в строку под указателем.
  `isCodeScrollbarHit` рассчитан на классические скроллбары; overlay-
  скроллбары и touch-жесты не учтены.
- Видимость `.code-fullscreen` завязана на `.has-copy`, который одновременно
  даёт кнопку копирования; `.is-editing` нужен для пустого блока: смена
  семантики класса легко сломает одно из двух. Кнопки — непрозрачный оверлей
  поверх правого верхнего угла, а не боковой резерв: ширина `.code-scroll` и
  положение скроллбара не страдают, но текст, попавший под оверлей, скрыт
  фоном. В коде сцены его можно вывести из-под кнопок горизонтальной
  прокруткой, в комментариях (без внутреннего скролла) — нельзя; это
  осознанный компромисс. Непрозрачность держится на `var(--code-bg)` (hex в
  обеих темах) и фоне `:hover`; полупрозрачный фон снова покажет текст.
  Размеры оверлея (кнопки 1.5rem, padding 0.125rem, right 0.5rem) — литералы:
  менять их нужно вместе с `.icon-button`. На узком вьюпорте поле кода больше
  не теряет 64px. Фактические координаты первой строки, ширина `.code-scroll`
  и hit-test кнопок проверялись временным CDP-харнессом; постоянного
  браузерного замера нет. `resetCodeFullscreen()` закрывает fullscreen при
  любом `renderRoute()`, а `codeFullscreenScrollbarWidth()` дублирует
  `commitScrollbarWidth()`.
- Зазор 2rem перед кодом (`--code-content-gap` в `.code-main`) — резерв под
  будущие элементы сворачивания функций; самих элементов пока нет. Это
  литерал: на узком вьюпорте он отнимает у видимой области кода 32px, а
  длинные строки увеличивают `scrollWidth` `.code-scroll` на 32px.
  `.code-input` повторяет `padding-left` через ту же переменную, потому что
  абсолютный элемент не наследует padding `.code-main`; постоянный тест
  `code-gutter.test.js` проверяет это статически, без браузерного замера.
- База полос у локального черновика — изменяемый `scene.code`: после
  сохранения черновика полосы пропадают. Полосы лежат в `aria-hidden`
  gutter и скринридеру недоступны; Myers `MAX_EDIT_DISTANCE = 800` при
  огромной замене помечает весь кусок, diff пересчитывается на каждый ввод
  без debounce. При отсутствии или сбое `code-diff.js` полосы молча не
  появляются, при удалении всего кода gutter скрывается и маркер удаления не
  виден, deleted-маркер 2px рисуется по всей ширине gutter. Added/modified —
  4px у правого края gutter, правее номеров; `.code-mark` не задаёт `left`,
  поэтому `.code-mark.is-deleted` обязан явно задавать `left: 0; right: 0;
  width: auto`. Нумерация не сдвигается: padding и ширина `.code-lines`/
  `.code-numbers` остаются прежними. Зазор 4px существует при корневом шрифте
  16px: правый padding равен 0.5rem, а ширина полосы фиксированная (4px), так
  что при смене корневого размера зазор изменится. Высота и смещение полос
  привязаны к `--code-line-height` тем же `calc(... * 1em * N)`, что у строк и
  textarea; менять их нужно вместе. Правило проверяется статически в
  `code-gutter.test.js`; фактические прямоугольники — временным
  headless-Chrome харнессом.
- Подсветка редактора — regexp, не парсер (`site/python-highlight.js`):
  `UPPER_CASE` и имя перед `(` — эвристика. Fenced-блоки комментариев
  используют отдельный highlight.js (§6, §12.7), а не этот токенизатор. Вся
  подсветка и полосы редактора пересчитываются на каждый ввод. U+200B в конце
  подсвеченного кода редактора попадает в `textContent` при ручном копировании;
  кнопка копирования его не содержит.
- Textarea с `overflow: hidden` может не прокручивать `.code-scroll` за
  кареткой. `role="button"` на `.code-block` содержит вложенные `button` и
  textarea. `Tab` не покидает textarea; выйти можно `Ctrl+Enter`, `Escape`
  или мышью.
- После сохранения кода `render()` отложен на 60 мс, классы блока правятся
  вручную в этом окне; кнопки стиля отменяют `mousedown`, чтобы не сработало
  blur-сохранение. Переключатель стилей и подсветка рендерятся только на
  странице фрагмента (`renderSceneCode`); другие блоки кода не следуют
  стилю.
- `renderSceneCode` содержит две ветки текста подсказки/`aria-label` —
  «есть код» и «нет кода»; при правке
  формулировок их легко рассинхронизировать. Стоит вынести в константы.
- После `render()` по `setTimeout(render, 60)` фокус уходит на `body`:
  клавиатурный пользователь теряет место после сохранения правки. После
  локальной перенумерации ссылка «Открыть на GitHub» ведёт на
  несуществующий путь (см. §12.4).

### 12.9 Панель промпта

- Состояние пожелания живёт в DOM и теряется при любом `renderRoute`/
  `render`; закрытие и повторное открытие его сохраняют. Модальность
  держится на `aria-modal="true"`, focus trap по Tab и подложке; фон не
  получает `inert`/`aria-hidden` и остаётся в DOM, поэтому виртуальный
  курсор некоторых скринридеров может до него доходить.
  `promptPanelFocusable` повторяет `commitFocusable`; общего helper'а нет.
- Прокрутка фона блокируется `body.prompt-panel-open` с компенсацией
  `--prompt-scrollbar-w` — это третья копия замера ширины скроллбара после
  `codeFullscreenScrollbarWidth` и `commitScrollbarWidth`. Одновременно
  открытые панель коммита и панель промпта не предусмотрены: блокировки
  независимы.
- `scrollbar-gutter` у `.prompt-panel-body` — `auto`, а не `stable`:
  постоянный gutter сужал бы тело (в Chromium/WebKit — на 10px, в Firefox у
  `thin` своя ширина) даже без переполнения, и правый край содержимого не
  совпадал бы с шапкой. Когда тело реально прокручивается, полоса
  появляется и сужает содержимое на свою ширину — скачок ширины при
  переходе через порог переполнения осознанно принят как плата за полную
  ширину без скролла. При вьюпорте ниже 2rem `calc(100vh - 2rem)`
  отрицателен: `max-height` отбрасывается и панель может выйти за экран —
  теоретический предел. `onPromptPanelResize()` в открытом состоянии
  пересчитывает высоту textarea, чтобы при переносе строк скроллбар
  оставался только у тела.
- Иконка X/SVG продублирована (`PROMPT_PANEL_CLOSE_ICON_SVG` и
  `PROMPT_PANEL_X_SVG`); AI-кнопка использует
  `icon-button scene-ai-toggle` и inline SVG «искры». Панель — не
  единственный overlay: её `z-index: 990` ниже long-hint и панели коммита;
  при смене маршрута всё сбрасывается.
- Document-слушатели добавляются только на время открытия; при смене
  маршрута `resetPromptPanel()` снимает их. Новый обработчик не вешайте
  глобально навсегда.

### 12.10 Копирование и подсказки

- SVG, подписи и задержка 1500 мс продублированы между `app/` (сейчас
  `prompt-build.js`/`code-render.js`) и `comments/constants.js` (копирование
  — `comments/clipboard.js`), сигнатуры `copyTextToClipboard` разные. У
  каждого кодового блока свой `role="status"`, touch-target кнопок —
  24×24px. Копирование комментария берёт `code.textContent`: подсветка уже
  использует только `span.hljs-*` и текст не меняет; номера строк или другие
  служебные символы в `<code>` попадут в копию. Тестовые точки: `mount` принимает
  `copyText`/`clipboard`/`copyFeedbackMs`; `copyTextToClipboard` —
  `clipboard`/`legacyCopy`/`promptCopy`. `forced-colors` для кнопки
  комментария не проверялся. Повторные клики копирования в app-кнопках
  могут создавать несколько таймеров (у комментариев таймер
  перезапускается).
- Действия в подсказках кода и озвучки повторяются в `data-longhint` и в
  `aria-label` тех же элементов (в `aria-label` — короткая версия); при
  правке формулировки их легко рассинхронизировать.
- У элементов с `data-longhint` не должно быть `title`: это проверяет
  `long-hints.test.js` (разметка в исходниках и рантайм-инвариант
  `longHintFrom`), а `syncPromptPanelToggle`/`syncCodeFullscreenButton`
  обновляют только `data-longhint` и `aria-label`. Вне этого правила
  `#code-copy`, `#copy-path`, `.narration-copy` и кнопки копирования
  комментариев намеренно остаются с нативным `title` без `data-longhint`:
  у `#code-copy` предок с `data-longhint`, но вложенный `title` подавляет
  его подсказку. Статический скан `long-hints.test.js` склеивает строковые
  литералы и ищет атрибуты регулярным выражением, а не разбирает HTML:
  динамическую разметку или `title`, выставленный через DOM-свойство, он
  может не увидеть (для пяти файлов есть отдельная проверка на `.title =`).
- `positionLongHint` считает позицию синхронно в момент показа: если шрифт
  загрузился позже и размеры изменились, подсказка окажется смещена; на
  `resize` она только скрывается. На touch после показа первый click
  гасится — переход требует второго тапа.
- Нативный `title` в дереве навигации заменён JS-подсказкой; при
  отключённом JS полный текст обрезанной подписи недоступен (сайт без JS и
  так не работает), но при правках навигации это стоит помнить.

### 12.11 Тесты, QA и мелочи

- Браузерных UI-тестов и замеров вёрстки нет: переполнение (`scrollWidth`),
  смещение текста при входе в правку, `.page-head` и жизненный цикл
  черновиков проверялись временными headless-харнессами, которые потом
  удалялись. Большинство постоянных тестов новых UI-фич (fullscreen,
  gutter, AI-панель, копирование в комментариях) — статические проверки
  regex по исходникам, а не запуск браузера. `counts.test.js` и
  `prompt-panel.test.js` тоже в основном regex.
- `site/index.html` подключает SVG-фавикон `assets/icons/favicon.svg`, но
  `favicon.ico` в `site/` нет: браузеры без поддержки SVG-фавиконов могут
  запрашивать `/favicon.ico` и получать 404.
- `confirm` для удаления/скрытия/очистки истории — нативный, без своего
  диалога и корзины (см. §12.3). Очистка истории не входит в историю.
- `site/CHANGELOG.md` — история сайта, не учебных материалов. Версия сайта
  показывается в подвале; при смене версии синхронизируйте три места и
  запись в журнале (§12.1). Записи старых версий могут ссылаться на уже
  удалённые селекторы — историю не переписывают.
- Помните: сайт обновляется в интернете только после push и деплоя; не
  обещайте «сайт обновлён», если видео не рендерилось, а коммит не
  отправлен. Все браузерные правки живут только в `localStorage`/
  `sessionStorage` конкретного браузера.

### 12.12 Уведомления

- **Лента ограничена пагинацией GitHub.** `indexPageLimit` режет верхние
  комментарии, `notificationsPageLimit` — repository-wide список ответов.
  При `complete === false` панель честно предупреждает, но старые
  уведомления не догружаются: отдельной «показать ещё»/догрузки нет.
  Realtime и поллинга тоже нет — лента обновляется по TTL, при открытии
  панели, по кнопке «Обновить» и по `fresh`-обновлению комментариев.
- **Fallback без `IntersectionObserver`** — разовая проверка
  `getBoundingClientRect` в момент отрисовки. Последующий скролл она не
  отслеживает, поэтому комментарий, до которого долистали, может остаться
  непрочитанным до следующей перерисовки виджета.
- **Неразрешённая цель** (скрытый, удалённый или несуществующий фрагмент)
  показывается неактивной строкой «Фрагмент недоступен» и остаётся
  непрочитанной до скрытия вручную — объяснения и ссылки на Issue в этом
  состоянии нет. Pending-цель, чей hash совпадает с текущим, ждёт
  следующего обновления виджета; при уходе с маршрута
  `resetNotificationsForRoute` её очищает.
- **Модифицированные клики** (Ctrl/Cmd/Shift/Alt) отданы браузеру: новая
  вкладка открывает тот же hash, но `notificationsPending` живёт только в
  исходной странице, поэтому автопрокрутки и подсветки там не будет.
- **`read`/`dismissed` не чистятся** и растут вместе с числом
  комментариев; ограничений на размер нет. Read привязан только к id
  комментария, поэтому отредактированный после прочтения комментарий снова
  unread не становится.
- **Длительность подсветки продублирована**: `NOTIFICATION_HIGHLIGHT_MS =
  1400` в `app/notifications-view.js` и `1.4s` в
  `styles/notifications.css` (плюс комментарий в CSS) — менять вместе.
- **Мелкая семантика.** У кнопки `aria-haspopup="true"`, а у панели
  `role="dialog"` — сочетание спорное (ожидается `dialog`), QA отметил как
  не блокер. `commentsLabel` в опциях `createNotificationFeed` фактически
  не используется: метка уже применена при построении `index.items`.
- **Ошибка не стирает прошлую ленту:** при неудачном обновлении старая
  запись остаётся на экране, а сообщение об ошибке с «Повторить»
  показывается над ней.
- **Полная ширина плашки держится на переменной и литералах.**
  `--notifications-pad-x` объявлена на `.notifications-body` и продублирована
  в мобильном блоке ≤560px; горизонтальный padding тела записан только через
  неё, а `.notifications-list` компенсирует её отрицательным `margin`. Если
  задать padding тела мимо переменной, по бокам плашки снова появятся поля.
  Отступы крестика (`right: 0.5rem`) и правый padding ссылки (`2.5rem`) —
  литералы: при смене размера кнопки (1.75rem) или её позиции текст снова
  уйдёт под кнопку. «Вся ширина» — это ширина padding-box тела, поэтому при
  появлении классического скроллбара плашка заканчивается у его левого края.
  Левый padding ссылки и `left` точки — два независимых `calc` от одной
  переменной: текст стоит на `+ 1.5rem`, точка — на `+ 0.45rem` при ширине
  0.5rem, зазор 0.55rem. Меняя любой из отступов, проверяйте, что текст не
  наезжает на точку (на ≤560px — `+ 1.35rem` и `+ 0.35rem`).
- **Недоступная строка требует двух классов.** `notificationItemHtml` пишет
  `is-unavailable` и на `<li>` (отключает hover-плашку через
  `:not(.is-unavailable)`), и на `.notification-open` (цвет и `cursor`).
  Забыть один из них при новой ветке разметки легко; `:has()` не
  используется намеренно. Плашка показывается только по hover: фокус с
  клавиатуры (`:focus-within`) её не подсвечивает, как и до 1.1.1.
- **Подсветка карточки — компенсация фонов ответов.** Якорь видимости и
  визуальная цель разведены: у `issue:N` подсвечивается `.comment-issue`, но
  прокрутка по-прежнему идёт к `.comment-issue-body`. У высокой карточки с
  ответами кольцо уходит за вьюпорт (виден только его видимый участок), а
  фон `.comment-answer` на время подсветки принудительно прозрачен; вложенные
  блоки кода сохраняют `--code-bg`. Кольцо — `box-shadow`, поэтому предок с
  `overflow: hidden` (сейчас таких у `.comments` нет) обрежет его по краям.
  Радиусы заданы отдельно у карточки (`var(--radius)`) и ответа (8px): при
  смене радиусов синхронизируйте оба правила, иначе кольцо разойдётся с
  рамкой. `closest()` — современный DOM API; без него (или в VM-песочнице)
  подсветка безопасно остаётся на самом якоре.
