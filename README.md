# learningVisualization

Открытая база учебных видео-конспектов, собранных из отдельных Manim-сцен.
Каждый фрагмент конспекта — самостоятельный файл, который можно поправить
вручную или поручить нейросети, не пересобирая весь ролик.

Проект ведёт организация
[rganization-of-Study](https://github.com/rganization-of-Study).

## Что уже есть

Проект только начинается. Сейчас в репозитории:

- структура хранения конспектов `data/` — предмет → конспект → фрагменты;
- один учебный пример: «Предел последовательности: введение» (4 фрагмента);
- инструменты проверки данных, генерации сайта, рендера видео и создания
  заготовки конспекта;
- статический сайт для навигации по предметам и фрагментам с комментариями;
- автоматический перенос issue с меткой `comment` в `comments.json`
  конспекта через pull request;
- правила для контрибьютеров и промпт для ИИ-ассистентов.

Конспекты добавляются членами организации постепенно.

## Структура репозитория

```text
learningVisualization/
├── data/                          # все исходники видео-конспектов
│   ├── README.md                  # формат данных (важно перед правками)
│   └── mathematics/
│       ├── subject.json
│       └── limits-introduction/
│           ├── conspect.json
│           ├── comments.json
│           ├── README.md          # план, источники, заметки
│           └── scenes/
│               ├── 00_title.py
│               ├── 01_sequence.py
│               ├── 02_definition.py
│               └── 03_example.py
├── tools/                         # скрипты автоматизации
│   ├── check_data.py
│   ├── build_site.py
│   ├── render_conspect.py
│   └── new_conspect.py
├── site/                          # статический сайт навигации
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   ├── config.js
│   └── data.js                    # генерируется tools/build_site.py
├── .github/workflows/             # проверка данных, сайт и перенос комментариев
├── CONTRIBUTING.md                # правила для контрибьютеров
├── AI_PROMPT.md                   # контекст и правила для ИИ
└── README.md
```

### Как устроен конспект

Один видео-конспект — один ролик, разбитый на фрагменты по 15–90 секунд.
Каждому фрагменту соответствует один файл в `scenes/` с ровно одной сценой
Manim и словарём `SCENE_META` (заголовок, краткое описание, текст озвучки).
Порядок задаётся числовым префиксом имени файла.

Подробный формат полей, правила именования и шаблон сцены —
в [`data/README.md`](data/README.md).

## Быстрый старт

Для просмотра сайта, проверки данных и правки текста достаточно Python 3.10+
без сторонних библиотек. Manim, LaTeX и FFmpeg нужны только для рендера видео.

### Посмотреть сайт

```bash
# вариант 1: открыть файл напрямую
site/index.html

# вариант 2: локальный сервер (если браузер ограничивает file://)
python -m http.server 8000 --directory site
# затем http://localhost:8000
```

### Изменить фрагмент

1. Откройте нужный файл, например
   [`data/mathematics/limits-introduction/scenes/02_definition.py`](data/mathematics/limits-introduction/scenes/02_definition.py).
2. Меняйте только этот фрагмент: остальные сцены не зависят от него.
3. Проверьте данные и пересоберите сайт:

```bash
python tools/check_data.py
python tools/build_site.py
```

4. При необходимости отрендерите конспект (см. ниже).

### Собрать видео

Нужны Manim Community 0.18+, FFmpeg и LaTeX (для сцен с `MathTex`).

```bash
pip install manim
python tools/render_conspect.py mathematics/limits-introduction
```

Результат: `build/mathematics/limits-introduction.mp4` (папка `build/`
в git не попадает). Полезные варианты:

```bash
python tools/render_conspect.py mathematics/limits-introduction --quality h
python tools/render_conspect.py mathematics/limits-introduction --scene 02_definition
python tools/render_conspect.py mathematics/limits-introduction --dry-run
```

### Добавить конспект

```bash
python tools/new_conspect.py mathematics derivative-basics \
    --title "Производная: введение" \
    --description "Что такое производная и зачем она нужна."
```

Если предмета ещё нет, добавьте `--subject-title` и
`--subject-description`. Затем наполните `scenes/`, выполните проверку и
пересборку сайта.

### Проверить работы перед PR

```bash
python tools/check_data.py
python tools/build_site.py --check
```

## Требования

| Что | Версия | Зачем |
| --- | --- | --- |
| Python | 3.10+ | проверка данных, сайт, инструменты |
| Manim Community | 0.18+ | рендер фрагментов |
| FFmpeg | любая актуальная | склейка фрагментов в ролик |
| LaTeX (MiKTeX / TeX Live / MacTeX) | любая актуальная | сцены с формулами `MathTex` |

## Сайт и комментарии

Сайт полностью статический: `site/data.js` собирается из `data/` скриптом
`tools/build_site.py` и коммитится в репозиторий. Поэтому сайт работает
и при открытии `index.html` напрямую, и на GitHub Pages.

На странице каждого фрагмента есть комментарии. Сами комментарии хранятся
в `comments.json` конспекта, а кнопка «Оставить комментарий» открывает issue
в GitHub с уже заполненным контекстом. Когда issue получает метку `comment`,
workflow [`.github/workflows/comments.yml`](.github/workflows/comments.yml)
переносит текст в `comments.json`, пересобирает `site/data.js` и открывает
pull request. Подробности — в [`CONTRIBUTING.md`](CONTRIBUTING.md).

Оформление — светлая и тёмная темы. Кнопка в шапке переключает их
радиальной волной: новый фон раскрывается кругом от точки нажатия
(View Transitions API; без его поддержки тема меняется мгновенно).
Выбор сохраняется в браузере, при первом визите учитывается системная тема.

Ширину страницы задают маркеры на левой и правой границе контейнера: в покое
они невидимы и появляются при наведении, фокусе или перетаскивании. Ширина
меняется перетаскиванием и сохраняется в браузере, выравнивание контейнера
по центру при этом сохраняется.

Фрагменты конспекта можно перетаскивать в дереве навигации и в списке
карточек: порядок синхронизируется между обоими списками, а числовые
префиксы id и пути пересчитываются локально. Файлы в репозитории не
переименовываются, поэтому вернуть исходный порядок можно кнопкой
«Вернуть порядок».

Публикация сайта настроена через GitHub Actions
(`.github/workflows/pages.yml`). После первого запуска включите Pages:
**Settings → Pages → Source: GitHub Actions**. Адрес сайта —
<https://rganization-of-study.github.io/learningVisualization/>.

## Документация

| Документ | Для кого |
| --- | --- |
| [`data/README.md`](data/README.md) | формат конспектов и фрагментов |
| [`tools/README.md`](tools/README.md) | инструменты и их команды |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | правила веток, коммитов, PR и ревью |
| [`AI_PROMPT.md`](AI_PROMPT.md) | контекст и правила для ИИ-ассистентов |

## Участие

Материалы и инструменты принимаются через pull request. Коротко: отдельная
ветка, один осмысленный коммит на функцию, зелёные проверки CI, заполненный
`SCENE_META` и обновлённый `site/data.js`. Полные правила —
в [`CONTRIBUTING.md`](CONTRIBUTING.md).
