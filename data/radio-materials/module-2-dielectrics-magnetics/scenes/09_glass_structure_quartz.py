"""Фрагмент 09: Структура стёкол и кварцевое стекло."""

from pathlib import Path
import wave

import numpy as np
from manim import *

FONT_NAME = "Segoe UI"
VOICE = "v2"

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
    "title": "Структура стёкол и кварцевое стекло",
    "summary": "Ближний и дальний порядок, три группы силикатных стёкол и термостойкость кварца.",
    "narration": "Неорганические стёкла — квазиаморфные твёрдые тела: есть ближний порядок соседних атомов, но нет дальнего порядка. По составу выделяют элементарные, халькогенидные, галогенидные и оксидные стёкла, прежде всего силикатные. Силикатные стёкла делят на три группы. Бесщелочные — самые термостойкие и с лучшими электрическими свойствами, но трудные в обработке. Щелочные без тяжёлых металлов технологичнее, но с худшими параметрами. А щелочные с оксидами свинца или бария дают удачный компромисс между технологичностью и потерями. Особое место занимает кварцевое стекло со сверхмалым коэффициентом расширения ноль пять на десять в минус шестой. Оно выдерживает резкие термоудары и имеет потери две десятитысячных при сопротивлении выше десяти в пятнадцатой ом на метр."
}


class GlassStructureAndQuartz(Scene):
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
        t0, dur = self.start_audio("m2_s4_01", fallback=28.0)
        title = self.make_title("Неорганические стёкла: структура, 3 группы и кварцевое стекло", C_BLUE)

        # Слева вверху: Сравнение решётки КРИСТАЛЛА (дальний порядок) vs СТЕКЛА (квазиаморфная сетка)
        cr_box = RoundedRectangle(width=2.85, height=2.55, corner_radius=0.12, color=C_TEAL, stroke_width=1.6, fill_color=C_PANEL, fill_opacity=0.92).move_to([-4.95, 1.05, 0])
        gl_box = RoundedRectangle(width=2.85, height=2.55, corner_radius=0.12, color=C_BLUE, stroke_width=1.6, fill_color=C_PANEL, fill_opacity=0.92).move_to([-1.80, 1.05, 0])
        t_cr = self.rich("Кристалл\nдальний порядок", size=13, color=C_TEAL, bold=True, align=ORIGIN).move_to(cr_box.get_bottom() + UP * 0.34)
        t_gl = self.rich("Стекло (SiO<sub>2</sub>)\nближний порядок", size=13, color=C_BLUE, bold=True, align=ORIGIN).move_to(gl_box.get_bottom() + UP * 0.34)

        # Кристалл: ровная сетка 3x3
        cr_pts = [cr_box.get_center() + UP * 0.28 + [-0.75 + i * 0.75, -0.58 + j * 0.58, 0] for i in range(3) for j in range(3)]
        cr_net = VGroup(
            *[Line(cr_pts[i * 3 + j], cr_pts[i * 3 + j + 1], color=C_TEAL, stroke_width=1.5) for i in range(3) for j in range(2)],
            *[Line(cr_pts[i * 3 + j], cr_pts[(i + 1) * 3 + j], color=C_TEAL, stroke_width=1.5) for i in range(2) for j in range(3)],
            *[Dot(p, radius=0.075, color=C_TEAL) for p in cr_pts],
        )

        # Стекло: искажённая сетка (ближний порядок есть, дальнего нет!)
        rng = np.random.default_rng(19)
        gl_pts = [gl_box.get_center() + UP * 0.28 + [-0.72 + i * 0.72 + float(rng.uniform(-0.22, 0.22)), -0.55 + j * 0.55 + float(rng.uniform(-0.18, 0.18)), 0] for i in range(3) for j in range(3)]
        gl_net = VGroup(
            *[Line(gl_pts[i * 3 + j], gl_pts[i * 3 + j + 1], color=C_BLUE, stroke_width=1.5) for i in range(3) for j in range(2)],
            *[Line(gl_pts[i * 3 + j], gl_pts[(i + 1) * 3 + j], color=C_BLUE, stroke_width=1.5) for i in range(2) for j in range(3)],
            *[Dot(p, radius=0.075, color=C_BLUE) for p in gl_pts],
        )

        # Слева внизу: кварцевое стекло
        quartz_box = self.make_pill(
            "Кварцевое стекло (чистый SiO<sub>2</sub>)",
            "• Сверхмалый ТКЛР ≈ <b>0,5·10<sup>−6</sup> 1/К</b> → держит резкие термоудары!\n"
            "• ε = <b>3,8</b> · tg δ = <b>2·10<sup>−4</sup></b> · ρ > <b>10<sup>15</sup> Ом·м</b>\n"
            "• Применение: полупроводн. реакторы, оптика, СВЧ-изоляторы",
            accent=C_GOLD, width=6.0, bsize=13,
        ).move_to([-3.38, -1.85, 0])

        # Справа: 3 группы силикатных стёкол
        groups_g = VGroup(
            self.make_pill("1. Бесщелочные (без Na<sub>2</sub>O, K<sub>2</sub>O)", "Макс. нагревостойкость и лучшие эл. свойства\nМинус: сложны и дороги в обработке (кварцевое)", C_GREEN, 6.1, 13),
            self.make_pill("2. Щелочные без тяжёлых металлов (Na, K)", "Технологичнее и дешевле в формовании\nМинус: ниже термостойкость и выше потери", C_HOT, 6.1, 13),
            self.make_pill("3. Щелочные с тяжёлыми оксидами (Pb, Ba)", "Компромисс: технологичнее 1-й группы и\nлучше по электрическим свойствам, чем 2-я", C_BLUE, 6.1, 13),
        ).arrange(DOWN, buff=0.28).move_to([3.25, -0.15, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(cr_box, t_cr, cr_net, gl_box, t_gl, gl_net), run_time=1.4)
        for g in groups_g:
            self.play(FadeIn(g, shift=LEFT * 0.18), run_time=1.2)
        self.play(FadeIn(quartz_box, shift=UP * 0.15), Indicate(quartz_box, color=C_GOLD, scale_factor=1.02), run_time=1.2)
        self.wait_rest(t0, dur)
        self.clear_all()
