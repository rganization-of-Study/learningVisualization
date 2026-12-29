#!/usr/bin/env python3
"""Переносит issue с меткой comment в comments.json конспекта.

Вызывается из workflow .github/workflows/comments.yml на события opened,
labeled и closed. Тело issue разбирается по шаблону, который формирует
кнопка «Оставить комментарий» на сайте:

    **Фрагмент:** `data/mathematics/limits-introduction/scenes/02_definition.py`
    **Конспект:** Предел последовательности: введение (Математика)
    **Страница:** ...
    <!-- Опишите комментарий ниже этой строки -->

Всё, что ниже маркера, становится полем text. Путь фрагмента проверяется
регулярным выражением и существованием файла, поэтому тело issue не может
указать на файл вне data/ и не может испортить чужой конспект.

Использование в workflow (входные данные — переменные окружения):

    ISSUE_BODY='...' ISSUE_AUTHOR=user ISSUE_DATE=2026-12-29T10:00:00Z \
    ISSUE_URL=https://github.com/o/r/issues/1 python tools/ingest_comment.py

Локальная проверка без сети и без записи:

    python tools/ingest_comment.py --body-file issue.md --author user \
        --date 2026-12-29 --issue https://github.com/o/r/issues/1 --dry-run

Результат пишется в GITHUB_OUTPUT: result (added, updated, unchanged,
invalid), reason (одна строка по-русски), scene_id, comments_file.
Коды возврата: 0 — обработано (в том числе «переносить нечего»),
1 — повреждены данные репозитория (некорректный comments.json).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from datetime import date, datetime, timezone
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parent.parent

KEBAB = r"[a-z0-9]+(?:-[a-z0-9]+)*"
SCENE_STEM = r"\d{2}_[a-z0-9]+(?:_[a-z0-9]+)*"
SCENE_PATH_RE = re.compile(rf"^data/{KEBAB}/{KEBAB}/scenes/({SCENE_STEM})\.py$")
FRAGMENT_RE = re.compile(r"^\*\*Фрагмент:\*\*\s*`([^`]+)`\s*$", re.MULTILINE)
HEADER_RE = re.compile(r"^\*\*(?:Фрагмент|Конспект|Страница):\*\*")
HTML_COMMENT_RE = re.compile(r"<!--.*?-->", re.DOTALL)
LOGIN_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$")

MARKER = "<!-- Опишите комментарий ниже этой строки -->"


def _env(name: str) -> str:
    """Читает переменную окружения, обрезая пробелы и переводы строк."""
    return (os.environ.get(name) or "").strip()


def _emit(**fields: str) -> None:
    """Пишет значения для последующих шагов workflow в GITHUB_OUTPUT."""
    output = _env("GITHUB_OUTPUT")
    if not output:
        return
    with open(output, "a", encoding="utf-8", newline="\n") as handle:
        for key, value in fields.items():
            # Значение должно остаться одной строкой: формат GITHUB_OUTPUT
            # не допускает переводов строки без heredoc-синтаксиса.
            handle.write(f"{key}={' '.join(str(value).split())}\n")


def _finish(result: str, reason: str, **extra: str) -> int:
    """Печатает итог, отдаёт его workflow и завершает работу успешно."""
    print(f"{result}: {reason}")
    _emit(result=result, reason=reason, **extra)
    return 0


def _fail(reason: str, **extra: str) -> int:
    """Сообщает об ошибке в данных репозитория и завершает работу с кодом 1."""
    print(f"ERROR {reason}", file=sys.stderr)
    _emit(result="invalid", reason=reason, **extra)
    return 1


def _parse_date(raw: str) -> date | None:
    """Разбирает дату из ISO-строки GitHub (YYYY-MM-DDTHH:MM:SSZ)."""
    match = re.match(r"\d{4}-\d{2}-\d{2}", raw.strip())
    if not match:
        return None
    try:
        return date.fromisoformat(match.group(0))
    except ValueError:
        return None


def _extract_text(body: str) -> str:
    """Возвращает текст комментария: всё, что ниже маркера в теле issue."""
    if MARKER in body:
        raw = body.split(MARKER, 1)[1]
    else:
        # Запасной вариант: шаблон могли поправить и маркер потерялся.
        kept: list[str] = []
        after_header = False
        for line in body.splitlines():
            if HEADER_RE.match(line):
                after_header = True
                continue
            if after_header:
                kept.append(line)
        raw = "\n".join(kept) if after_header else body
    return HTML_COMMENT_RE.sub("", raw).strip()


def _load_comments(path: Path) -> tuple[dict, str] | None:
    """Читает comments.json; None, если файл есть, но испорчен."""
    if not path.is_file():
        return {}, ""
    raw = path.read_text(encoding="utf-8-sig")
    if not raw.strip():
        return {}, ""
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        print(f"ERROR {path.name}: некорректный JSON ({exc})", file=sys.stderr)
        return None
    if not isinstance(data, dict):
        print(f"ERROR {path.name}: ожидается JSON-объект", file=sys.stderr)
        return None
    return data, raw


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Перенести issue с меткой comment в comments.json конспекта.",
    )
    parser.add_argument("--body-file", type=Path, help="файл с телом issue")
    parser.add_argument("--author", help="GitHub-логин автора")
    parser.add_argument("--date", help="дата комментария (ISO или ГГГГ-ММ-ДД)")
    parser.add_argument("--issue", help="ссылка на issue")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="показать JSON, но не записывать файл",
    )
    args = parser.parse_args(argv)

    if args.body_file:
        body = args.body_file.read_text(encoding="utf-8-sig")
    else:
        body = os.environ.get("ISSUE_BODY", "")
    body = body.replace("\r\n", "\n").replace("\r", "\n")

    author = (args.author or _env("ISSUE_AUTHOR")).strip()
    if not LOGIN_RE.match(author):
        return _finish(
            "invalid",
            "не удалось определить автора issue — нужен GitHub-логин автора",
        )

    issue_url = (args.issue or _env("ISSUE_URL")).strip()
    if not issue_url.startswith("https://github.com/"):
        return _finish(
            "invalid",
            "не удалось определить ссылку на issue — нужен адрес вида "
            "https://github.com/...",
        )

    comment_date = (
        _parse_date(args.date or _env("ISSUE_DATE"))
        or datetime.now(timezone.utc).date()
    )

    fragment = FRAGMENT_RE.search(body)
    if not fragment:
        return _finish(
            "invalid",
            "в теле issue нет строки «**Фрагмент:** `...`» — не удаётся "
            "понять, к какому фрагменту относится комментарий",
        )
    relative = fragment.group(1).strip()
    if not SCENE_PATH_RE.match(relative):
        return _finish(
            "invalid",
            f"недопустимый путь фрагмента «{relative}» — ожидается вид "
            "data/<предмет>/<конспект>/scenes/NN_slug.py",
        )

    scene_path = ROOT / relative
    if not scene_path.is_file():
        return _finish(
            "invalid",
            f"файла {relative} нет в репозитории — возможно, фрагмент "
            "переименован или удалён",
        )
    scene_id = scene_path.stem
    comments_path = scene_path.parent.parent / "comments.json"
    comments_rel = comments_path.relative_to(ROOT).as_posix()

    text = _extract_text(body)
    if not text:
        return _finish(
            "invalid",
            "в issue нет текста комментария — напишите его ниже маркера "
            "и обновите метку comment",
        )

    loaded = _load_comments(comments_path)
    if loaded is None:
        return _fail(
            f"{comments_rel}: некорректный JSON, комментарий не перенесён",
            scene_id=scene_id,
            comments_file=comments_rel,
        )
    data, _ = loaded

    entry = {
        "author": author,
        "date": comment_date.isoformat(),
        "text": text,
        "issue": issue_url,
    }

    found: tuple[str, int] | None = None
    for scene_key, entries in data.items():
        if not isinstance(entries, list):
            continue
        for index, item in enumerate(entries):
            if isinstance(item, dict) and item.get("issue") == issue_url:
                found = (scene_key, index)
                break
        if found:
            break

    if found:
        scene_key, index = found
        if scene_key != scene_id:
            return _finish(
                "invalid",
                f"комментарий с этой ссылкой уже записан к фрагменту "
                f"«{scene_key}»; удалите старую запись вручную",
                scene_id=scene_id,
                comments_file=comments_rel,
            )
        if data[scene_key][index] == entry:
            return _finish(
                "unchanged",
                f"комментарий к «{scene_id}» уже записан, изменений нет",
                scene_id=scene_id,
                comments_file=comments_rel,
            )
        data[scene_key][index] = entry
        result, message = "updated", f"обновлён комментарий к «{scene_id}»"
    else:
        data.setdefault(scene_id, [])
        if not isinstance(data[scene_id], list):
            return _fail(
                f"{comments_rel}: «{scene_id}» должен быть списком комментариев",
                scene_id=scene_id,
                comments_file=comments_rel,
            )
        data[scene_id].append(entry)
        result, message = "added", f"добавлен комментарий к «{scene_id}»"

    payload = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    if args.dry_run:
        print(payload, end="")
    else:
        comments_path.write_text(payload, encoding="utf-8", newline="\n")

    return _finish(result, message, scene_id=scene_id, comments_file=comments_rel)


if __name__ == "__main__":
    sys.exit(main())
