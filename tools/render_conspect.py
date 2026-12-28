#!/usr/bin/env python3
"""Сборка видео из фрагментов одного конспекта.

Каждый фрагмент рендерится отдельно (Manim), затем готовые mp4 склеиваются
в один ролик через FFmpeg. Скрипт запускается в том же Python-окружении,
в котором установлен Manim.

Примеры:
    python tools/render_conspect.py mathematics/limits-introduction
    python tools/render_conspect.py mathematics/limits-introduction --quality h
    python tools/render_conspect.py mathematics/limits-introduction --scene 02_definition
    python tools/render_conspect.py mathematics/limits-introduction --dry-run
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
from importlib.util import find_spec
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

TOOLS_DIR = Path(__file__).resolve().parent
ROOT = TOOLS_DIR.parent
BUILD_DIR = ROOT / "build"

sys.path.insert(0, str(TOOLS_DIR))
import check_data  # noqa: E402

QUALITIES = {
    "l": "480p15",
    "m": "720p30",
    "h": "1080p60",
    "k": "2160p60",
}


def resolve_conspect(argument: str) -> Path | None:
    """Находит папку конспекта по пути вида mathematics/limits-introduction."""
    raw = Path(argument)
    candidates = (
        [raw]
        if raw.is_absolute()
        else [ROOT / raw, ROOT / "data" / raw]
    )
    for candidate in candidates:
        if (candidate / "conspect.json").is_file():
            return candidate.resolve()
    return None


def find_conspect_in_model(subjects: list[dict], conspect_dir: Path) -> tuple[dict, dict] | None:
    label = check_data._label(conspect_dir)
    for subject in subjects:
        for conspect in subject["conspectuses"]:
            if conspect["dir"] == label:
                return subject, conspect
    return None


def scene_command(scene: dict, quality: str, media_dir: Path) -> list[str]:
    return [
        sys.executable,
        "-m",
        "manim",
        "render",
        f"-q{quality}",
        "--format",
        "mp4",
        "--progress_bar",
        "none",
        "--media_dir",
        str(media_dir),
        str(ROOT / scene["file"]),
        scene["class"],
    ]


def concat_command(list_file: Path, output: Path) -> list[str]:
    return [
        "ffmpeg",
        "-y",
        "-loglevel",
        "error",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        str(list_file),
        "-c",
        "copy",
        str(output),
    ]


def run(command: list[str], description: str) -> None:
    print(f"$ {description}")
    result = subprocess.run(command, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if result.returncode != 0:
        tail = (result.stderr or result.stdout or "").strip().splitlines()[-12:]
        print("\n".join(tail))
        raise SystemExit(f"Команда завершилась с ошибкой (код {result.returncode}).")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Отрендерить фрагменты конспекта и склеить их в один ролик."
    )
    parser.add_argument(
        "conspect",
        help="путь к конспекту: mathematics/limits-introduction",
    )
    parser.add_argument(
        "--quality",
        choices=sorted(QUALITIES),
        default="l",
        help="качество рендера: l, m, h, k (по умолчанию l)",
    )
    parser.add_argument(
        "--scene",
        action="append",
        default=[],
        metavar="ID",
        help="рендерить только указанные фрагменты (id или id через запятую)",
    )
    parser.add_argument(
        "--output",
        type=Path,
        help="итоговый mp4 (по умолчанию build/<предмет>/<конспект>.mp4)",
    )
    parser.add_argument(
        "--no-concat",
        action="store_true",
        help="только отрендерить фрагменты, не склеивать",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="показать команды, ничего не запускать",
    )
    args = parser.parse_args(argv)

    conspect_dir = resolve_conspect(args.conspect)
    if conspect_dir is None:
        print(
            f"ERROR не найден конспект «{args.conspect}»: нужен путь к папке "
            "с conspect.json, например mathematics/limits-introduction."
        )
        return 1

    subjects, report = check_data.load_data()
    for warning in report.warnings:
        print(f"WARN  {warning}")
    if report.errors:
        for error in report.errors:
            print(f"ERROR {error}")
        print("\nРендер отменён: сначала исправьте данные (tools/check_data.py).")
        return 1

    found = find_conspect_in_model(subjects, conspect_dir)
    if found is None:
        print(f"ERROR конспект «{check_data._label(conspect_dir)}» не найден в data/.")
        return 1
    subject, conspect = found

    scenes = conspect["scenes"]
    if args.scene:
        wanted = {
            part.strip()
            for chunk in args.scene
            for part in chunk.split(",")
            if part.strip()
        }
        known = {scene["id"] for scene in scenes}
        unknown = sorted(wanted - known)
        if unknown:
            print(f"ERROR неизвестные фрагменты: {', '.join(unknown)}")
            print(f"Доступны: {', '.join(sorted(known))}")
            return 1
        scenes = [scene for scene in scenes if scene["id"] in wanted]

    work_dir = BUILD_DIR / subject["id"] / conspect["id"]
    media_dir = work_dir / "media"
    output = args.output or (BUILD_DIR / subject["id"] / f"{conspect['id']}.mp4")

    print(
        f"Конспект: {conspect['title']} ({len(scenes)} "
        f"{check_data._plural(len(scenes), 'фрагмент', 'фрагмента', 'фрагментов')}, "
        f"качество {args.quality} = {QUALITIES[args.quality]})"
    )

    if not args.dry_run:
        missing = [
            module
            for module in ("manim",)
            if find_spec(module) is None
        ]
        if missing:
            print(
                "ERROR Manim не установлен в этом Python-окружении. "
                "Установите его: pip install manim"
            )
            return 1
        if not args.no_concat and shutil.which("ffmpeg") is None:
            print(
                "WARN  FFmpeg не найден: фрагменты будут отрендерены, "
                "но не склеены."
            )
            args.no_concat = True

    rendered: list[Path] = []
    for scene in scenes:
        command = scene_command(scene, args.quality, media_dir)
        expected = (
            media_dir
            / "videos"
            / Path(scene["file"]).stem
            / QUALITIES[args.quality]
            / f"{scene['class']}.mp4"
        )
        if args.dry_run:
            print("$ " + " ".join(command))
            print(f"  -> {expected.relative_to(ROOT).as_posix()}")
            rendered.append(expected)
            continue

        print(f"\n[{scene['id']}] {scene['title']}")
        run(command, f"manim {scene['id']}")
        if not expected.is_file():
            matches = sorted(media_dir.glob(f"**/{scene['class']}.mp4"))
            if not matches:
                print(f"ERROR Manim не создал файл для фрагмента {scene['id']}.")
                return 1
            expected = matches[-1]
        rendered.append(expected)

    if args.no_concat or len(rendered) < 2:
        if args.no_concat:
            print("\nГотовые фрагменты:")
            for part in rendered:
                print(f"  {part.relative_to(ROOT).as_posix()}")
        elif len(rendered) == 1:
            if args.dry_run:
                print(f"\nИтоговый файл: {output.relative_to(ROOT).as_posix()}")
            else:
                output.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(rendered[0], output)
                print(f"\nOK: {output.relative_to(ROOT).as_posix()}")
        return 0

    if not args.dry_run:
        output.parent.mkdir(parents=True, exist_ok=True)
    list_file = work_dir / "concat.txt"
    lines = [f"file '{part.as_posix()}'" for part in rendered]
    if args.dry_run:
        print("\nКонкатенация:")
        print("$ ffmpeg -y -f concat -safe 0 -i " + str(list_file) + " -c copy " + str(output))
        return 0

    list_file.write_text("\n".join(lines) + "\n", encoding="utf-8")
    run(concat_command(list_file, output), "ffmpeg concat")
    if not output.is_file():
        print("ERROR FFmpeg не создал итоговый файл.")
        return 1
    print(f"\nOK: {output.relative_to(ROOT).as_posix()}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
