#!/usr/bin/env python3
"""Проверка структуры и метаданных папки data/.

Скрипт не запускает Manim: сцены разбираются статически (модуль ast),
поэтому проверка работает на любой машине с Python 3.10+.

Код возврата: 0 - всё в порядке (возможны предупреждения), 1 - есть ошибки.
"""

from __future__ import annotations

import argparse
import ast
import json
import re
import sys
from datetime import date
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"

KEBAB_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
SCENE_FILE_RE = re.compile(r"^(\d{2})_[a-z0-9]+(?:_[a-z0-9]+)*\.py$")
STATUSES = ("draft", "review", "published", "archived")
SCENE_BASES = {
    "Scene",
    "ThreeDScene",
    "MovingCameraScene",
    "ZoomedScene",
    "VectorScene",
    "LinearTransformationScene",
}

SUBJECT_KEYS = {"title", "description"}
CONSPECT_KEYS = {"title", "description", "status", "tags"}
SCENE_META_KEYS = {"title", "summary", "narration"}
COMMENT_KEYS = {"author", "date", "text", "issue"}


class Report:
    """Набор ошибок и предупреждений проверки."""

    def __init__(self) -> None:
        self.errors: list[str] = []
        self.warnings: list[str] = []

    def error(self, message: str) -> None:
        self.errors.append(message)

    def warn(self, message: str) -> None:
        self.warnings.append(message)


def _label(path: Path, root: Path = ROOT) -> str:
    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return path.as_posix()


def _load_json(path: Path, report: Report) -> dict | None:
    """Читает JSON-объект, сообщая об ошибках через report."""
    try:
        text = path.read_text(encoding="utf-8-sig")
    except OSError as exc:
        report.error(f"{_label(path)}: не удалось прочитать файл ({exc})")
        return None
    except UnicodeDecodeError:
        report.error(f"{_label(path)}: файл должен быть в кодировке UTF-8")
        return None

    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        report.error(
            f"{_label(path)}:{exc.lineno}:{exc.colno}: некорректный JSON ({exc.msg})"
        )
        return None

    if not isinstance(data, dict):
        report.error(f"{_label(path)}: ожидается JSON-объект")
        return None
    return data


def _check_unknown_keys(
    data: dict, allowed: set[str], label: str, report: Report
) -> None:
    for key in sorted(set(data) - allowed):
        report.warn(f"{label}: неизвестное поле «{key}» будет проигнорировано")


def _require_text(
    data: dict, key: str, label: str, report: Report, *, required: bool = True
) -> str | None:
    value = data.get(key)
    if value is None:
        if required:
            report.error(f"{label}: отсутствует поле «{key}»")
        return None
    if not isinstance(value, str) or not value.strip():
        report.error(f"{label}: поле «{key}» должно быть непустой строкой")
        return None
    return value.strip()


def _is_scene_class(node: ast.ClassDef) -> bool:
    for base in node.bases:
        if isinstance(base, ast.Name) and base.id in SCENE_BASES:
            return True
        if isinstance(base, ast.Attribute) and base.attr in SCENE_BASES:
            return True
    return False


def _find_scene_meta(tree: ast.Module) -> dict | None:
    for node in tree.body:
        if not isinstance(node, ast.Assign):
            continue
        names = [
            target.id for target in node.targets if isinstance(target, ast.Name)
        ]
        if "SCENE_META" in names:
            try:
                value = ast.literal_eval(node.value)
            except (ValueError, SyntaxError):
                return None
            return value if isinstance(value, dict) else None
    return None


def _parse_scene(path: Path, report: Report) -> dict | None:
    label = _label(path)
    try:
        source = path.read_text(encoding="utf-8-sig")
    except (OSError, UnicodeDecodeError) as exc:
        report.error(f"{label}: не удалось прочитать файл ({exc})")
        return None

    try:
        tree = ast.parse(source)
    except SyntaxError as exc:
        report.error(f"{label}:{exc.lineno}: синтаксическая ошибка: {exc.msg}")
        return None

    if not ast.get_docstring(tree):
        report.warn(f"{label}: нет docstring с назначением фрагмента")

    meta = _find_scene_meta(tree)
    if meta is None:
        report.error(f"{label}: не найден словарь SCENE_META с литеральными значениями")
        return None

    _check_unknown_keys(meta, SCENE_META_KEYS, label, report)
    title = _require_text(meta, "title", label, report)
    summary = _require_text(meta, "summary", label, report)
    narration = _require_text(meta, "narration", label, report, required=False)

    scene_classes = [
        node
        for node in tree.body
        if isinstance(node, ast.ClassDef) and _is_scene_class(node)
    ]
    if len(scene_classes) != 1:
        report.error(
            f"{label}: ожидается ровно один класс-наследник Scene, "
            f"найдено {len(scene_classes)}"
        )
        class_name = None
    else:
        class_name = scene_classes[0].name

    return {
        "id": path.stem,
        "file": _label(path),
        "class": class_name,
        "title": title or path.stem,
        "summary": summary or "",
        "narration": narration or "",
        "code": source,
    }


def _parse_comments(
    path: Path, scene_ids: set[str], report: Report
) -> dict[str, list[dict]]:
    label = _label(path)
    data = _load_json(path, report)
    if data is None:
        return {}

    comments: dict[str, list[dict]] = {}
    for scene_id, items in data.items():
        if scene_id not in scene_ids:
            report.error(f"{label}: комментарий к неизвестному фрагменту «{scene_id}»")
            continue
        if not isinstance(items, list):
            report.error(f"{label}: «{scene_id}»: ожидается список комментариев")
            continue
        parsed: list[dict] = []
        for index, item in enumerate(items, start=1):
            prefix = f"{label}: «{scene_id}», комментарий {index}"
            if not isinstance(item, dict):
                report.error(f"{prefix}: ожидается JSON-объект")
                continue
            _check_unknown_keys(item, COMMENT_KEYS, prefix, report)
            author = _require_text(item, "author", prefix, report)
            text = _require_text(item, "text", prefix, report)
            date_raw = _require_text(item, "date", prefix, report)
            parsed_date = None
            if date_raw is not None:
                try:
                    parsed_date = date.fromisoformat(date_raw)
                except ValueError:
                    report.error(f"{prefix}: дата должна быть в формате ГГГГ-ММ-ДД")
            issue = item.get("issue")
            if issue is not None:
                if not isinstance(issue, str) or not issue.startswith(
                    "https://github.com/"
                ):
                    report.error(
                        f"{prefix}: «issue» должна быть ссылкой на GitHub"
                    )
            if not (author and text and parsed_date):
                continue
            entry = {
                "author": author,
                "date": parsed_date.isoformat(),
                "text": text,
            }
            if isinstance(issue, str):
                entry["issue"] = issue
            parsed.append(entry)
        if parsed:
            comments[scene_id] = parsed
    return comments


def _load_conspect(path: Path, report: Report) -> dict | None:
    label = _label(path)
    meta = _load_json(path / "conspect.json", report)
    if meta is None:
        return None
    _check_unknown_keys(meta, CONSPECT_KEYS, label, report)

    title = _require_text(meta, "title", label, report)
    description = _require_text(meta, "description", label, report)
    status = meta.get("status", "draft")
    if status not in STATUSES:
        report.error(
            f"{label}: status должен быть одним из: {', '.join(STATUSES)}"
        )
        status = "draft"
    tags = meta.get("tags", [])
    if not isinstance(tags, list) or not all(
        isinstance(tag, str) and tag.strip() for tag in tags
    ):
        report.error(f"{label}: «tags» должен быть списком непустых строк")
        tags = []

    scenes_dir = path / "scenes"
    if not scenes_dir.is_dir():
        report.error(f"{label}: отсутствует папка scenes/")
        return None

    scene_paths = sorted(
        (
            item
            for item in scenes_dir.iterdir()
            if item.is_file() and item.suffix == ".py"
        ),
        key=lambda item: item.name,
    )
    if not scene_paths:
        report.error(f"{label}: в scenes/ нет ни одного фрагмента")
        return None

    scene_prefixes: dict[str, str] = {}
    scenes: list[dict] = []
    for scene_path in scene_paths:
        match = SCENE_FILE_RE.match(scene_path.name)
        if not match:
            report.error(
                f"{_label(scene_path)}: имя файла должно иметь вид "
                "NN_slug.py (например, 01_definition.py)"
            )
            continue
        prefix = match.group(1)
        if prefix in scene_prefixes:
            report.error(
                f"{_label(scene_path)}: префикс {prefix} уже занят файлом "
                f"{scene_prefixes[prefix]}"
            )
        else:
            scene_prefixes[prefix] = scene_path.name
        scene = _parse_scene(scene_path, report)
        if scene is not None:
            scenes.append(scene)

    if not scenes:
        return None

    scene_ids = {scene["id"] for scene in scenes}
    comments_path = path / "comments.json"
    if comments_path.is_file():
        comments = _parse_comments(comments_path, scene_ids, report)
    else:
        report.warn(f"{label}: нет comments.json (комментарии недоступны)")
        comments = {}
    for scene in scenes:
        scene["comments"] = comments.get(scene["id"], [])

    if not (path / "README.md").is_file():
        report.warn(f"{label}: нет README.md с планом и источниками")

    if title is None or description is None:
        return None
    return {
        "id": path.name,
        "dir": _label(path),
        "title": title,
        "description": description,
        "status": status,
        "tags": [tag.strip() for tag in tags],
        "scenes": scenes,
    }


def load_data(data_dir: Path = DATA_DIR) -> tuple[list[dict], Report]:
    """Возвращает отсортированную модель data/ и отчёт проверки."""
    report = Report()
    subjects: list[dict] = []

    if not data_dir.is_dir():
        report.error(f"не найдена папка {_label(data_dir)}")
        return subjects, report

    subject_dirs = sorted(
        (
            item
            for item in data_dir.iterdir()
            if item.is_dir() and not item.name.startswith((".", "_"))
        ),
        key=lambda item: item.name,
    )
    if not subject_dirs:
        report.warn("в data/ пока нет ни одного предмета")

    for subject_dir in subject_dirs:
        subject_label = _label(subject_dir)
        subject_id = subject_dir.name
        if not KEBAB_RE.match(subject_id):
            report.error(
                f"{subject_label}: имя папки предмета должно быть в kebab-case"
            )

        meta_path = subject_dir / "subject.json"
        if not meta_path.is_file():
            report.error(f"{subject_label}: отсутствует subject.json")
            continue
        meta = _load_json(meta_path, report)
        if meta is None:
            continue
        _check_unknown_keys(meta, SUBJECT_KEYS, subject_label, report)
        title = _require_text(meta, "title", subject_label, report)
        description = _require_text(meta, "description", subject_label, report)

        conspectuses: list[dict] = []
        for conspect_dir in sorted(
            (
                item
                for item in subject_dir.iterdir()
                if item.is_dir() and not item.name.startswith((".", "_"))
            ),
            key=lambda item: item.name,
        ):
            conspect_id = conspect_dir.name
            if not KEBAB_RE.match(conspect_id):
                report.error(
                    f"{_label(conspect_dir)}: имя папки конспекта должно быть "
                    "в kebab-case"
                )
            if not (conspect_dir / "conspect.json").is_file():
                report.error(f"{_label(conspect_dir)}: отсутствует conspect.json")
                continue
            conspect = _load_conspect(conspect_dir, report)
            if conspect is not None:
                conspectuses.append(conspect)

        conspectuses.sort(key=lambda item: item["title"].lower())
        if title is not None and description is not None:
            subjects.append(
                {
                    "id": subject_id,
                    "dir": subject_label,
                    "title": title,
                    "description": description,
                    "conspectuses": conspectuses,
                }
            )

    subjects.sort(key=lambda item: item["title"].lower())
    return subjects, report


def _plural(count: int, one: str, few: str, many: str) -> str:
    """Русская форма слова для числа count."""
    remainder = abs(count) % 100
    if 11 <= remainder <= 19:
        return many
    remainder %= 10
    if remainder == 1:
        return one
    if 2 <= remainder <= 4:
        return few
    return many


def print_report(subjects: list[dict], report: Report) -> None:
    conspect_count = sum(len(subject["conspectuses"]) for subject in subjects)
    scene_count = sum(
        len(conspect["scenes"])
        for subject in subjects
        for conspect in subject["conspectuses"]
    )
    comment_count = sum(
        len(scene["comments"])
        for subject in subjects
        for conspect in subject["conspectuses"]
        for scene in conspect["scenes"]
    )

    for warning in report.warnings:
        print(f"WARN  {warning}")
    for error in report.errors:
        print(f"ERROR {error}")

    if report.errors:
        print(
            f"\nПроверка не пройдена: {len(report.errors)} "
            f"{_plural(len(report.errors), 'ошибка', 'ошибки', 'ошибок')}, "
            f"{len(report.warnings)} "
            f"{_plural(len(report.warnings), 'предупреждение', 'предупреждения', 'предупреждений')}."
        )
    else:
        print(
            f"\nOK: {len(subjects)} "
            f"{_plural(len(subjects), 'предмет', 'предмета', 'предметов')}, "
            f"{conspect_count} "
            f"{_plural(conspect_count, 'конспект', 'конспекта', 'конспектов')}, "
            f"{scene_count} "
            f"{_plural(scene_count, 'фрагмент', 'фрагмента', 'фрагментов')}, "
            f"{comment_count} "
            f"{_plural(comment_count, 'комментарий', 'комментария', 'комментариев')}. "
            f"Предупреждений: {len(report.warnings)}."
        )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Проверить структуру и метаданные папки data/."
    )
    parser.add_argument(
        "path",
        nargs="?",
        type=Path,
        default=DATA_DIR,
        help="папка с данными (по умолчанию data/)",
    )
    args = parser.parse_args(argv)

    subjects, report = load_data(args.path.resolve())
    print_report(subjects, report)
    return 1 if report.errors else 0


if __name__ == "__main__":
    sys.exit(main())
