#!/usr/bin/env python3
"""Сборка видео из фрагментов одного конспекта.

Каждый фрагмент рендерится отдельно (Manim), затем готовые mp4 склеиваются
в один ролик через FFmpeg. Скрипт запускается в том же Python-окружении,
в котором установлен Manim.

Опционально поддерживает предварительную генерацию озвучки из поля
SCENE_META["narration"] в отдельном Python-окружении с OmniVoice (--tts-python).
Аудиофайлы сохраняются в build/<предмет>/<конспект>/audio/ и в git не попадают.

Примеры:
    python tools/render_conspect.py mathematics/limits-introduction
    python tools/render_conspect.py mathematics/limits-introduction --quality h
    python tools/render_conspect.py mathematics/limits-introduction --scene 02_definition
    python tools/render_conspect.py mathematics/limits-introduction --dry-run
    python tools/render_conspect.py radio-materials/module-1-conductors-semiconductors --quality l --fps 30 --tts-python /path/to/tts-python
"""

from __future__ import annotations

import argparse
import ast
import json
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
    "l": (480, 15),
    "m": (720, 30),
    "h": (1080, 60),
    "k": (2160, 60),
}

TTS_WORKER_SOURCE = 'import json\nimport re\nimport sys\nfrom pathlib import Path\n\nimport numpy as np\nimport soundfile as sf\nimport torch\nfrom omnivoice import OmniVoice\n\nSAMPLE_RATE = 24000\nPAUSE_SENTENCE_SEC = 0.22\nMAX_CHUNK_CHARS = 135\n\n\ndef split_text(text: str, max_chars: int = MAX_CHUNK_CHARS) -> list[str]:\n    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\\s+", text.strip()) if s.strip()]\n    chunks = []\n    for s in sentences:\n        if len(s) <= max_chars:\n            chunks.append(s)\n            continue\n        subparts = [p.strip() for p in re.split(r"(?<=[;,])\\s+", s) if p.strip()]\n        buf = ""\n        for p in subparts:\n            if not buf:\n                buf = p\n            elif len(buf) + 1 + len(p) <= max_chars:\n                buf += " " + p\n            else:\n                chunks.append(buf)\n                buf = p\n        if buf:\n            chunks.append(buf)\n    return chunks\n\n\ndef synth_chunk(model: OmniVoice, text: str, ref_path: Path | None) -> np.ndarray:\n    if ref_path is not None and ref_path.is_file():\n        audio = model.generate(text=text, ref_audio=str(ref_path))\n    else:\n        audio = model.generate(text=text)\n    wav = audio[0]\n    if torch.is_tensor(wav):\n        wav = wav.squeeze().detach().cpu().numpy()\n    else:\n        wav = np.asarray(wav).squeeze()\n    wav = np.nan_to_num(wav.astype(np.float32), nan=0.0, posinf=0.0, neginf=0.0)\n    peak = float(np.max(np.abs(wav))) if wav.size else 0.0\n    if peak > 0.98:\n        wav = wav * (0.95 / peak)\n    return wav\n\n\ndef main() -> int:\n    job_path = Path(sys.argv[1])\n    cfg = json.loads(job_path.read_text(encoding="utf-8"))\n    out_dir = Path(cfg["audio_dir"])\n    out_dir.mkdir(parents=True, exist_ok=True)\n    regen = bool(cfg.get("regen", False))\n    voices = {k: (Path(v) if v else None) for k, v in cfg.get("voices", {}).items()}\n    jobs = cfg.get("jobs", [])\n\n    need_model = any(\n        regen or not (out_dir / f"{j[\'id\']}.wav").is_file() or (out_dir / f"{j[\'id\']}.wav").stat().st_size == 0\n        for j in jobs\n    )\n    if not need_model:\n        print(f"[TTS] Все {len(jobs)} аудиофайлов уже готовы в кэше.")\n        return 0\n\n    device = "cuda" if torch.cuda.is_available() else "cpu"\n    print(f"[OmniVoice] Загружаю модель на: {device}")\n    model = OmniVoice.from_pretrained("k2-fsa/OmniVoice", device_map=device)\n    pause = np.zeros(int(SAMPLE_RATE * PAUSE_SENTENCE_SEC), dtype=np.float32)\n\n    for j in jobs:\n        out_wav = out_dir / f"{j[\'id\']}.wav"\n        if not regen and out_wav.is_file() and out_wav.stat().st_size > 0:\n            dur = float(sf.info(str(out_wav)).duration)\n            print(f"  [SKIP] {out_wav.name} ({dur:.2f} с)")\n            continue\n        chunks = split_text(j["narration"])\n        if not chunks:\n            continue\n        ref_path = voices.get(j["voice"])\n        print(f"\\n=== {j[\'id\']} ({j[\'voice\']}) · {len(chunks)} фраз ===")\n        parts = []\n        for idx, ch in enumerate(chunks):\n            print(f"  [{idx + 1}/{len(chunks)}] {ch[:72]}...")\n            parts.append(synth_chunk(model, ch, ref_path))\n            if idx < len(chunks) - 1:\n                parts.append(pause)\n        full_wav = np.concatenate(parts)\n        sf.write(str(out_wav), full_wav, SAMPLE_RATE, subtype="PCM_16")\n        dur = len(full_wav) / float(SAMPLE_RATE)\n        print(f"  [OK] {out_wav.name} ({dur:.2f} с)")\n    return 0\n\n\nif __name__ == "__main__":\n    raise SystemExit(main())\n'


def quality_folder(quality: str, fps: int | None) -> str:
    height, default_fps = QUALITIES[quality]
    return f"{height}p{fps or default_fps}"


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


def read_scene_tts_info(scene_file: Path, default_voice: str) -> tuple[str, str]:
    """Извлекает narration из SCENE_META и опциональную константу VOICE через AST."""
    tree = ast.parse(scene_file.read_text(encoding="utf-8"), filename=str(scene_file))
    narration = ""
    voice = default_voice
    for node in tree.body:
        if not isinstance(node, ast.Assign):
            continue
        for target in node.targets:
            if not isinstance(target, ast.Name):
                continue
            if target.id == "SCENE_META":
                try:
                    meta = ast.literal_eval(node.value)
                    if isinstance(meta, dict):
                        narration = str(meta.get("narration") or "").strip()
                except Exception:
                    pass
            elif target.id == "VOICE":
                try:
                    val = ast.literal_eval(node.value)
                    if isinstance(val, str) and val.strip():
                        voice = val.strip()
                except Exception:
                    pass
    return voice, narration


def synthesize_tts(
    tts_python: Path,
    scenes: list[dict],
    audio_dir: Path,
    voice_v1: Path | None,
    voice_v2: Path | None,
    regen: bool,
    dry_run: bool,
) -> None:
    jobs = []
    for idx, scene in enumerate(scenes):
        default_voice = "v1" if idx % 2 == 0 else "v2"
        voice, narration = read_scene_tts_info(ROOT / scene["file"], default_voice)
        if narration:
            jobs.append({"id": scene["id"], "voice": voice, "narration": narration})

    if not jobs:
        print("WARN  В выбранных фрагментах нет текста narration — TTS пропущен.")
        return

    if dry_run:
        print(f"$ {tts_python} <tts_worker> ({len(jobs)} аудиофайлов -> {audio_dir.relative_to(ROOT).as_posix()})")
        return

    audio_dir.mkdir(parents=True, exist_ok=True)
    worker_py = audio_dir / "_tts_worker.py"
    job_json = audio_dir / "_tts_jobs.json"
    worker_py.write_text(TTS_WORKER_SOURCE, encoding="utf-8")
    job_json.write_text(
        json.dumps(
            {
                "audio_dir": str(audio_dir),
                "regen": regen,
                "voices": {
                    "v1": str(voice_v1) if voice_v1 else None,
                    "v2": str(voice_v2) if voice_v2 else None,
                },
                "jobs": jobs,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"\n=== Генерация озвучки ({len(jobs)} фрагментов) ===")
    result = subprocess.run([str(tts_python), str(worker_py), str(job_json)])
    if result.returncode != 0:
        raise SystemExit(f"Генерация TTS завершилась с ошибкой (код {result.returncode}).")


def scene_command(scene: dict, quality: str, fps: int | None, media_dir: Path) -> list[str]:
    cmd = [
        sys.executable,
        "-m",
        "manim",
        "render",
        f"-q{quality}",
    ]
    if fps is not None:
        cmd.extend(["--fps", str(fps)])
    cmd.extend([
        "--format",
        "mp4",
        "--progress_bar",
        "none",
        "--media_dir",
        str(media_dir),
        str(ROOT / scene["file"]),
        scene["class"],
    ])
    return cmd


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
        "--fps",
        type=int,
        default=None,
        help="переопределить частоту кадров (например 30 при --quality l)",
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
        "--tts-python",
        type=Path,
        default=None,
        help="путь к Python с OmniVoice для генерации озвучки из SCENE_META['narration']",
    )
    parser.add_argument(
        "--voice-v1",
        type=Path,
        default=None,
        help="путь к эталонному wav для голоса v1",
    )
    parser.add_argument(
        "--voice-v2",
        type=Path,
        default=None,
        help="путь к эталонному wav для голоса v2",
    )
    parser.add_argument(
        "--regen-audio",
        action="store_true",
        help="перегенерировать кэшированные wav-файлы озвучки",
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
    audio_dir = work_dir / "audio"
    output = args.output or (BUILD_DIR / subject["id"] / f"{conspect['id']}.mp4")
    q_dir = quality_folder(args.quality, args.fps)

    print(
        f"Конспект: {conspect['title']} ({len(scenes)} "
        f"{check_data._plural(len(scenes), 'фрагмент', 'фрагмента', 'фрагментов')}, "
        f"качество {args.quality} = {q_dir})"
    )

    if args.tts_python is not None:
        if not args.dry_run and not args.tts_python.is_file():
            print(f"ERROR не найден интерпретатор TTS: {args.tts_python}")
            return 1
        synthesize_tts(
            args.tts_python,
            scenes,
            audio_dir,
            args.voice_v1,
            args.voice_v2,
            args.regen_audio,
            args.dry_run,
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
        command = scene_command(scene, args.quality, args.fps, media_dir)
        expected = (
            media_dir
            / "videos"
            / Path(scene["file"]).stem
            / q_dir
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
