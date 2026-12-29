#!/usr/bin/env python3
"""Создание заготовки нового видео-конспекта.

Пример:
    python tools/new_conspect.py mathematics derivative-basics \
        --title "Производная: введение" \
        --description "Что такое производная и зачем она нужна."

Если предмет ещё не существует, укажите его название и описание:
    python tools/new_conspect.py physics optics-basics \
        --title "Оптика: введение" \
        --description "Свет, линзы и отражение." \
        --subject-title "Физика" \
        --subject-description "Механика, оптика, электричество."
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

TOOLS_DIR = Path(__file__).resolve().parent
ROOT = TOOLS_DIR.parent
DATA_DIR = ROOT / "data"

sys.path.insert(0, str(TOOLS_DIR))
import check_data  # noqa: E402

KEBAB_RE = check_data.KEBAB_RE

SCENE_TEMPLATE = '''"""Фрагмент 00: титульный экран."""

from manim import *

SCENE_META = {
    "title": "Титульный экран",
    "summary": "Название конспекта и подзаголовок.",
    "narration": %NARRATION%,
}


class Title(Scene):
    def construct(self):
        title = Text(%TITLE%, font_size=56)
        subtitle = Text(%SUBJECT%, font_size=28, color=GREY_B)
        line = Line(LEFT * 4, RIGHT * 4, color=BLUE)

        self.play(Write(title))
        self.play(Create(line))
        self.play(FadeIn(subtitle, shift=UP * 0.3))
        self.wait(2)
        self.play(FadeOut(VGroup(title, subtitle, line)))
'''

README_TEMPLATE = """# %TITLE%

%DESCRIPTION%

## Структура

| № | Файл | О чём |
| --- | --- | --- |
| 00 | [`scenes/00_title.py`](scenes/00_title.py) | Титульный экран |

## План озвучки

1. TODO: что говорим в первом фрагменте.

## Источники

- TODO: учебник, статья или курс, по которым готовится конспект.

## Сборка

```bash
python tools/render_conspect.py %SUBJECT%/%CONSPECT%
```
"""


def _write(path: Path, content: str, force: bool) -> None:
    if path.exists() and not force:
        raise SystemExit(f"ERROR файл уже существует: {check_data._label(path)}")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8", newline="\n")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Создать папку нового конспекта с заготовкой титульной сцены."
    )
    parser.add_argument("path", help="предмет/конспект, например mathematics/derivative-basics")
    parser.add_argument("--title", required=True, help="название конспекта")
    parser.add_argument("--description", required=True, help="описание конспекта")
    parser.add_argument("--subject-title", help="название предмета, если он новый")
    parser.add_argument("--subject-description", help="описание предмета, если он новый")
    parser.add_argument(
        "--data-dir",
        type=Path,
        default=DATA_DIR,
        help="папка с данными (по умолчанию data/)",
    )
    parser.add_argument("--force", action="store_true", help="перезаписать существующие файлы")
    parser.add_argument("--dry-run", action="store_true", help="только показать план")
    args = parser.parse_args(argv)

    parts = [part for part in args.path.replace("\\", "/").split("/") if part]
    if len(parts) != 2:
        print("ERROR путь должен иметь вид <subject>/<conspect>, например mathematics/derivative-basics")
        return 1
    subject_id, conspect_id = parts
    for value, label in ((subject_id, "предмет"), (conspect_id, "конспект")):
        if not KEBAB_RE.match(value):
            print(f"ERROR id {label}а должен быть в kebab-case: «{value}»")
            return 1

    if not args.title.strip() or not args.description.strip():
        print("ERROR --title и --description не должны быть пустыми")
        return 1

    data_dir = args.data_dir.resolve()
    subject_dir = data_dir / subject_id
    conspect_dir = subject_dir / conspect_id
    subject_meta_path = subject_dir / "subject.json"

    if not subject_meta_path.is_file():
        if not args.subject_title or not args.subject_description:
            print(
                f"ERROR предмет «{subject_id}» ещё не существует: укажите "
                "--subject-title и --subject-description."
            )
            return 1

    subject_title = (args.subject_title or "").strip()
    subject_description = (args.subject_description or "").strip()
    if subject_meta_path.is_file():
        try:
            existing_subject = json.loads(
                subject_meta_path.read_text(encoding="utf-8-sig")
            )
            subject_title = str(existing_subject.get("title") or subject_id)
        except (OSError, ValueError):
            subject_title = subject_id

    scene_source = (
        SCENE_TEMPLATE.replace("%TITLE%", json.dumps(args.title, ensure_ascii=False))
        .replace("%SUBJECT%", json.dumps(subject_title or subject_id, ensure_ascii=False))
        .replace(
            "%NARRATION%",
            json.dumps(
                f"Вводный фрагмент конспекта «{args.title}».",
                ensure_ascii=False,
            ),
        )
    )
    conspect_meta = json.dumps(
        {
            "title": args.title,
            "description": args.description,
            "status": "draft",
            "tags": [],
        },
        ensure_ascii=False,
        indent=2,
    )
    files = {
        conspect_dir / "conspect.json": conspect_meta + "\n",
        conspect_dir / "comments.json": "{}\n",
        conspect_dir / "README.md": (
            README_TEMPLATE.replace("%TITLE%", args.title)
            .replace("%DESCRIPTION%", args.description)
            .replace("%SUBJECT%", subject_id)
            .replace("%CONSPECT%", conspect_id)
        ),
        conspect_dir / "scenes" / "00_title.py": scene_source,
    }
    if not subject_meta_path.is_file():
        files[subject_meta_path] = (
            json.dumps(
                {"title": subject_title, "description": subject_description},
                ensure_ascii=False,
                indent=2,
            )
            + "\n"
        )

    if args.dry_run:
        for path in files:
            print(f"create {check_data._label(path)}")
        return 0

    for path, content in files.items():
        _write(path, content, args.force)

    subjects, report = check_data.load_data(data_dir)
    for warning in report.warnings:
        print(f"WARN  {warning}")
    for error in report.errors:
        print(f"ERROR {error}")

    print(f"OK: создан конспект {check_data._label(conspect_dir)}")
    print("Следующие шаги:")
    print("  1. Добавьте фрагменты в scenes/ по образцу 00_title.py.")
    print("  2. Заполните план и источники в README.md конспекта.")
    print("  3. Запустите python tools/check_data.py и python tools/build_site.py.")
    if report.errors:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
