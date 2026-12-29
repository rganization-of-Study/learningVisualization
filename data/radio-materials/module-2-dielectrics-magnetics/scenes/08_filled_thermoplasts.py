"""Фрагмент 08: Наполненные термопласты."""

from pathlib import Path
import wave

import numpy as np
from manim import *

FONT_NAME = "Segoe UI"
VOICE = "v1"

C_BG = "#0A0E14"
C_PANEL = "#121824"
C_PANEL_ALT = "#1A2333"
C_BORDER = "#2B384F"
C_BLUE = "#38BDF8"
C_TEAL = "#2DD4BF"
C_GREEN = "#34D399"
C_PURPLE = "#A78BFA"
C_GOLD = "#FACC15"
C_HOT = "#FB923C"
C_RED = "#F87171"
C_SLATE = "#94A3B8"
C_DARK = "#64748B"
C_TEXT = "#F1F5F9"
C_MUTED = "#8B9BB4"

_SUP_MAP = {
    "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4",
    "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9",
    "⁻": "−", "⁺": "+", "ᴵ": "I", "ⱽ": "V",
}
_SUB_MAP = {
    "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4",
    "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9",
    "ₙ": "n",
}

SCENE_META = {
    "title": "Наполненные термопласты",
    "summary": "Управление диэлектрической проницаемостью порошком TiO2 и марки СТ-10, ПТ-5.",
    "narration": "Когда для высокочастотных плат и антенн требуется точно заданная проницаемость, применяют наполненные термопласты. В матрицу из полистирола, полиэтилена или поликарбоната вводят порошок диоксида титана или алунда. В отечественных марках эс тэ десять или пэ тэ пять цифра напрямую указывает диэлектрическую проницаемость пластика. К этой же группе относятся марки пэ вэ пэ эм, а пэ эл и пэ ка тэ."
}


class FilledThermoplastics(Scene):
    def setup(self):
        self.camera.background_color = C_BG
        Text.set_default(font=FONT_NAME)
        MarkupText.set_default(font=FONT_NAME)
        self._heat_grad = color_gradient(["#475569", "#B91C1C", "#F97316", "#FDE047"], 101)

    def heat_color(self, alpha: float):
        idx = int(np.clip(alpha * 100, 0, 100))
        return self._heat_grad[idx]

    def _now(self) -> float:
        return float(getattr(self.renderer, "time", 0.0))

    def _wav_duration(self, wav_path: Path) -> float:
        try:
            with wave.open(str(wav_path), "rb") as wf:
                rate = wf.getframerate()
                return wf.getnframes() / float(rate) if rate else 0.0
        except Exception:
            return 0.0

    def start_audio(self, _seg_id: str = "", fallback: float = 18.0) -> tuple[float, float]:
        t0 = self._now()
        scene_file = Path(__file__).resolve()
        scene_id = scene_file.stem
        conspect_dir = scene_file.parent.parent
        subject_dir = conspect_dir.parent
        repo_root = subject_dir.parent.parent
        candidates = [
            conspect_dir / "assets" / "audio" / f"{scene_id}.wav",
            repo_root / "build" / subject_dir.name / conspect_dir.name / "audio" / f"{scene_id}.wav",
        ]
        for wav_path in candidates:
            if wav_path.is_file() and wav_path.stat().st_size > 0:
                dur = self._wav_duration(wav_path)
                if dur > 0.1:
                    self.add_sound(str(wav_path))
                    return t0, dur
        return t0, fallback

    def wait_rest(self, t0: float, dur: float, pad: float = 0.30):
        rem = (t0 + dur + pad) - self._now()
        if rem > 0.05:
            self.wait(rem)

    def clear_all(self, rt: float = 0.40):
        for m in self.mobjects:
            m.clear_updaters()
        if self.mobjects:
            self.play(*[FadeOut(m) for m in list(self.mobjects)], run_time=rt)

    def _normalize_scripts(self, s: str) -> str:
        out = []
        i = 0
        n = len(s)
        while i < n:
            if s[i] in _SUP_MAP:
                buf = []
                while i < n and s[i] in _SUP_MAP:
                    buf.append(_SUP_MAP[s[i]])
                    i += 1
                out.append("<sup>" + "".join(buf) + "</sup>")
            elif s[i] in _SUB_MAP:
                buf = []
                while i < n and s[i] in _SUB_MAP:
                    buf.append(_SUB_MAP[s[i]])
                    i += 1
                out.append("<sub>" + "".join(buf) + "</sub>")
            else:
                out.append(s[i])
                i += 1
        return "".join(out)

    def _escape_pango(self, s: str) -> str:
        s = self._normalize_scripts(s)
        s = s.replace("&", "&amp;")
        for tag in ("b", "i", "sub", "sup"):
            s = s.replace(f"<{tag}>", f"@@O{tag}@@").replace(f"</{tag}>", f"@@C{tag}@@")
        s = s.replace("<", "&lt;").replace(">", "&gt;")
        for tag in ("b", "i", "sub", "sup"):
            s = s.replace(f"@@O{tag}@@", f"<{tag}>").replace(f"@@C{tag}@@", f"</{tag}>")
        return s

    def rich(
        self,
        text: str,
        size: int = 16,
        color=C_TEXT,
        bold: bool = False,
        align=LEFT,
        buff: float = 0.06,
    ) -> Mobject:
        lines = text.split("\n")
        mobs = []
        for ln in lines:
            safe = self._escape_pango(ln)
            content = f"<b>{safe}</b>" if bold else safe
            mobs.append(MarkupText(content, font=FONT_NAME, font_size=size, color=color))
        if len(mobs) == 1:
            return mobs[0]
        return VGroup(*mobs).arrange(DOWN, aligned_edge=align, buff=buff)

    def make_title(self, text: str, accent=C_BLUE) -> VGroup:
        lbl = self.rich(text, size=24, color=C_TEXT, bold=True)
        if lbl.width > 12.2:
            lbl.scale_to_fit_width(12.2)
        bar = Rectangle(
            width=0.09, height=0.38, color=accent,
            fill_color=accent, fill_opacity=1.0, stroke_width=0,
        )
        return VGroup(bar, lbl).arrange(RIGHT, buff=0.16).to_edge(UP, buff=0.28).to_edge(LEFT, buff=0.45)

    def make_pill(
        self,
        title: str,
        body: str,
        accent=C_BLUE,
        width: float = 5.8,
        bsize: int = 14,
    ) -> VGroup:
        h = self.rich(title, size=bsize + 3, color=accent, bold=True)
        b = self.rich(body, size=bsize, color=C_TEXT, buff=0.06)
        inner = VGroup(h, b).arrange(DOWN, aligned_edge=LEFT, buff=0.08)
        if inner.width > width - 0.34:
            inner.scale_to_fit_width(width - 0.34)
        box = RoundedRectangle(
            width=width,
            height=inner.height + 0.26,
            corner_radius=0.12,
            color=accent,
            stroke_width=1.8,
            fill_color=C_PANEL,
            fill_opacity=0.94,
        )
        inner.move_to(box.get_left() + RIGHT * (inner.width / 2.0 + 0.17))
        return VGroup(box, inner)

    def make_decoder(
        self,
        parts: list[tuple[str, str, str]],
        token_size: int = 24,
    ) -> tuple[VGroup, VGroup]:
        pills = VGroup()
        for tok, _, col in parts:
            t = self.rich(tok, size=token_size, color=C_TEXT, bold=True)
            b = RoundedRectangle(
                width=max(0.60, t.width + 0.28),
                height=0.64,
                corner_radius=0.10,
                color=col,
                fill_color=col,
                fill_opacity=0.20,
                stroke_width=2.2,
            )
            pills.add(VGroup(b, t))
        pills.arrange(RIGHT, buff=0.14)

        callouts = VGroup()
        for idx, ((_, desc, col), pl) in enumerate(zip(parts, pills)):
            direction = DOWN if idx % 2 == 0 else UP
            br = Brace(pl, direction=direction, color=col, buff=0.06)
            lb = self.rich(desc, size=14, color=col, bold=True, align=ORIGIN)
            lb.next_to(br, direction, buff=0.07)
            callouts.add(VGroup(br, lb))
        return pills, callouts

    def construct(self):
        t0, dur = self.start_audio("m2_s3_03", fallback=16.0)
        title = self.make_title("Наполненные термопласты: управление проницаемостью ε", C_GOLD)

        # Слева: анимация наполнения полимерной матрицы частицами TiO2 -> шкала ε растёт от 2.5 до 10!
        mat_box = RoundedRectangle(width=5.4, height=3.3, corner_radius=0.14, color=C_BLUE, stroke_width=2.0, fill_color=C_PANEL, fill_opacity=0.92).move_to([-3.3, 0.25, 0])
        mat_lbl = self.rich("Матрица (полистирол / PE / ПК) + порошок TiO<sub>2</sub> / алунд", size=14, color=C_BLUE, bold=True).next_to(mat_box, DOWN, buff=0.18)

        rng = np.random.default_rng(5)
        tio2_dots = VGroup(*[
            Circle(radius=0.11, color=C_GOLD, fill_color=C_GOLD, fill_opacity=0.88, stroke_width=0)
            .move_to(mat_box.get_center() + [float(rng.uniform(-2.2, 2.2)), float(rng.uniform(-1.25, 1.25)), 0])
            for _ in range(28)
        ])

        eps_tr = ValueTracker(2.5)
        eps_read = always_redraw(lambda: self.rich(f"ε = <b>{eps_tr.get_value():.1f}</b>".replace(".", ","), size=26, color=C_GOLD).next_to(mat_box, UP, buff=0.14))

        # Справа: декодер СТ-10 и ПТ-5
        p1, c1 = self.make_decoder([
            ("СТ", "Сополимер\nстирола + TiO<sub>2</sub>", C_BLUE),
            ("-10", "Заданная\nε = 10!", C_GOLD),
        ], token_size=30)
        d1 = VGroup(p1, c1)

        p2, c2 = self.make_decoder([
            ("ПТ", "Полистирол /\nтермопласт", C_TEAL),
            ("-5", "Заданная\nε = 5!", C_GREEN),
        ], token_size=30)
        d2 = VGroup(p2, c2)

        more_box = self.make_pill(
            "Серии наполненных термопластов",
            "• <b>СТ, ПТ</b> (цифра = ε)  ·  <b>ПВП-М, АПЛ, ПКТ</b>\n• Применение: подложки и ВЧ-платы с точной ε",
            accent=C_TEAL, width=5.9, bsize=14,
        )
        dec_row = VGroup(d1, d2).arrange(RIGHT, buff=0.55)
        if dec_row.width > 5.9:
            dec_row.scale_to_fit_width(5.9)
        right_col = VGroup(dec_row, more_box).arrange(DOWN, buff=0.55).move_to([3.25, -0.15, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(mat_box, mat_lbl, eps_read), run_time=1.0)
        # Порция 1 (до ε = 5), затем порция 2 (до ε = 10)!
        self.play(LaggedStart(*[GrowFromCenter(d) for d in tio2_dots[:12]], lag_ratio=0.06), eps_tr.animate.set_value(5.0), FadeIn(d2), run_time=2.2)
        self.play(LaggedStart(*[GrowFromCenter(d) for d in tio2_dots[12:]], lag_ratio=0.05), eps_tr.animate.set_value(10.0), FadeIn(d1), run_time=2.2)
        self.play(FadeIn(more_box, shift=UP * 0.12), run_time=1.0)
        self.wait_rest(t0, dur)
        self.clear_all()
