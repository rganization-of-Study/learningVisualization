# Инструменты

Скрипты автоматизации проекта. Все запускаются из корня репозитория.
Для проверки данных и сборки сайта достаточно Python 3.10+ без зависимостей.

| Скрипт | Назначение |
| --- | --- |
| [`check_data.py`](check_data.py) | проверяет структуру `data/`: имена, JSON, `SCENE_META`, сцены, комментарии |
| [`build_site.py`](build_site.py) | собирает `site/data.js` из `data/`; с `--check` проверяет актуальность |
| [`ingest_comment.py`](ingest_comment.py) | переносит issue с меткой `comment` в `comments.json` (вызывается workflow) |
| [`render_conspect.py`](render_conspect.py) | рендерит фрагменты через Manim и склеивает их FFmpeg |
| [`new_conspect.py`](new_conspect.py) | создаёт заготовку конспекта с титульной сценой |

## Проверка данных

```bash
python tools/check_data.py
```

Код возврата `1`, если есть ошибки. Предупреждения (например, нет
`README.md` у конспекта) не блокируют работу. Скрипт не запускает Manim:
сцены разбираются статически, поэтому проверка быстрая и работает без
LaTeX.

## Сборка сайта

```bash
python tools/build_site.py          # обновить site/data.js
python tools/build_site.py --check  # убедиться, что файл актуален
```

Если после правки данных `--check` падает, запустите сборку без флага
и закоммитьте `site/data.js` вместе с изменением.

## Перенос комментария из issue

Скрипт вызывается workflow `.github/workflows/comments.yml` и разбирает тело
issue, созданного кнопкой «Оставить комментарий» на сайте: путь фрагмента
берётся из строки `**Фрагмент:**`, текст — из всего, что ниже маркера
`<!-- Опишите комментарий ниже этой строки -->`. Путь проверяется по маске
`data/<предмет>/<конспект>/scenes/NN_slug.py` и по наличию файла, поэтому
тело issue не может указать на файл вне `data/` и не может испортить чужой
конспект.

```bash
python tools/ingest_comment.py --body-file issue.md --author user \
    --date 2026-12-29 --issue https://github.com/o/r/issues/12 --dry-run
```

Без `--dry-run` скрипт записывает `comments.json` (UTF-8, LF, отступ 2).
Повторный запуск обновляет запись с той же ссылкой на issue, а не добавляет
дубль. Итог — одна из строк `added`, `updated`, `unchanged`, `invalid`;
для workflow те же значения пишутся в `GITHUB_OUTPUT`. Код возврата `0` —
обработано (в том числе «переносить нечего»), `1` — некорректный
`comments.json`.

## Рендер конспекта

```bash
python tools/render_conspect.py mathematics/limits-introduction
python tools/render_conspect.py mathematics/limits-introduction --quality h
python tools/render_conspect.py mathematics/limits-introduction --scene 01_sequence,02_definition
python tools/render_conspect.py mathematics/limits-introduction --no-concat
python tools/render_conspect.py mathematics/limits-introduction --dry-run
```

| Флаг | Значение |
| --- | --- |
| `--quality {l,m,h,k}` | качество Manim, по умолчанию `l` |
| `--scene ID[,ID]` | только выбранные фрагменты |
| `--output PATH` | путь итогового файла |
| `--no-concat` | не склеивать фрагменты |
| `--dry-run` | показать команды без запуска |

Скрипт нужно запускать тем Python, в котором установлен Manim. Временные
файлы и результат складываются в `build/` (в git не попадает).

## Новый конспект

```bash
python tools/new_conspect.py mathematics derivative-basics \
    --title "Производная: введение" \
    --description "Что такое производная и зачем она нужна."
```

Создаются `conspect.json`, `comments.json`, `README.md` и
`scenes/00_title.py`. Для нового предмета добавьте `--subject-title` и
`--subject-description`. Флаг `--dry-run` покажет список файлов,
`--force` разрешит перезапись.
