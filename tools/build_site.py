#!/usr/bin/env python3
"""Сборка данных для статического сайта: site/data.js.

Сайт не читает файлы из data/ напрямую (браузер не умеет открывать
локальные файлы при открытии index.html через file://). Поэтому все
метаданные, исходники фрагментов и комментарии складываются в один
JavaScript-файл, который подключается к index.html.

Использование:
    python tools/build_site.py            # пересобрать site/data.js
    python tools/build_site.py --check    # проверить, что файл актуален
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

TOOLS_DIR = Path(__file__).resolve().parent
ROOT = TOOLS_DIR.parent
SITE_DIR = ROOT / "site"
OUTPUT = SITE_DIR / "data.js"

sys.path.insert(0, str(TOOLS_DIR))
import check_data  # noqa: E402  (путь к модулю добавляется выше)

HEADER = (
    "// Сгенерировано tools/build_site.py. Не редактируйте этот файл вручную:\n"
    "// измените данные в data/ и выполните `python tools/build_site.py`.\n"
)


def build_payload(subjects: list[dict]) -> dict:
    """Превращает модель data/ в данные для сайта."""
    return {
        "schema": 1,
        "subjects": [
            {
                "id": subject["id"],
                "dir": subject["dir"],
                "title": subject["title"],
                "description": subject["description"],
                "conspectuses": [
                    {
                        "id": conspect["id"],
                        "dir": conspect["dir"],
                        "title": conspect["title"],
                        "description": conspect["description"],
                        "status": conspect["status"],
                        "tags": conspect["tags"],
                        "scenes": [
                            {
                                "id": scene["id"],
                                "file": scene["file"],
                                "class": scene["class"],
                                "title": scene["title"],
                                "summary": scene["summary"],
                                "narration": scene["narration"],
                                "code": scene["code"],
                                "comments": scene["comments"],
                            }
                            for scene in conspect["scenes"]
                        ],
                    }
                    for conspect in subject["conspectuses"]
                ],
            }
            for subject in subjects
        ],
    }


def render_js(payload: dict) -> str:
    body = json.dumps(payload, ensure_ascii=False, indent=2)
    return f"{HEADER}window.LEARNING_DATA = {body};\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Собрать site/data.js из папки data/."
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="не записывать файл, а проверить, что он актуален",
    )
    args = parser.parse_args(argv)

    subjects, report = check_data.load_data()
    for warning in report.warnings:
        print(f"WARN  {warning}")
    if report.errors:
        for error in report.errors:
            print(f"ERROR {error}")
        print("\nСайт не собран: сначала исправьте ошибки в data/.")
        return 1

    payload = build_payload(subjects)
    content = render_js(payload)

    if args.check:
        if not OUTPUT.is_file():
            print("ERROR site/data.js отсутствует — выполните tools/build_site.py.")
            return 1
        current = OUTPUT.read_text(encoding="utf-8")
        if current != content:
            print(
                "ERROR site/data.js устарел — выполните `python tools/build_site.py` "
                "и закоммитьте изменения."
            )
            return 1
        print("OK: site/data.js актуален.")
        return 0

    SITE_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(content, encoding="utf-8", newline="\n")

    conspect_count = sum(len(subject["conspectuses"]) for subject in subjects)
    scene_count = sum(
        len(conspect["scenes"])
        for subject in subjects
        for conspect in subject["conspectuses"]
    )
    print(
        f"OK: site/data.js обновлён — предметов: {len(subjects)}, "
        f"конспектов: {conspect_count}, фрагментов: {scene_count}."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())

