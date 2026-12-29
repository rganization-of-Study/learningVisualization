"""Фрагмент 11: Световоды и ситаллы."""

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
    "title": "Световоды и ситаллы",
    "summary": "Полное внутреннее отражение в оптоволокне, двухступенчатый отжиг термоситаллов и марки СТ.",
    "narration": "На основе сверхчистого стекла делают световоды — тонкие оптические волокна. Они передают сигналы за счёт полного внутреннего отражения на границе сердцевины и оболочки. Между стеклом и керамикой стоят ситаллы — стеклокристаллические материалы, получаемые кристаллизацией стекла. Термоситаллы проходят двухступенчатый нагрев. Сначала около семисот градусов образуются центры кристаллизации, а выше тысячи градусов растут кристаллы. В фотоситаллах кристаллизацию запускают ультрафиолетовым облучением. Ситаллы применяют как подложки тонкоплёночных и гибридных микросхем благодаря высокой пробивной напряжённости. Основные марки — эс тэ тридцать два один, эс тэ пятнадцать один и эс тэ пятьдесят один."
}


class OpticalFiberAndSitalls(Scene):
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
        t0, dur = self.start_audio("m2_s4_03", fallback=24.0)
        title = self.make_title("Световоды (оптоволокно) и ситаллы (стеклокерамика)", C_TEAL)

        # ВЕРХ: Живой световод — луч света зигзагом отражается от границы сердцевины и оболочки!
        clad = Rectangle(width=11.6, height=1.35, color=C_BLUE, fill_color=C_BLUE, fill_opacity=0.16, stroke_width=1.8).move_to([0.0, 1.55, 0])
        core = Rectangle(width=11.6, height=0.72, color=C_TEAL, fill_color=C_TEAL, fill_opacity=0.22, stroke_width=2.0).move_to([0.0, 1.55, 0])
        ray_pts = [
            [-5.8, 1.55, 0], [-4.2, 1.91, 0], [-2.1, 1.19, 0],
            [0.0, 1.91, 0], [2.1, 1.19, 0], [4.2, 1.91, 0], [5.8, 1.38, 0],
        ]
        ray_path = VMobject(color=C_GOLD, stroke_width=3.2).set_points_as_corners(ray_pts)
        f_lbl = self.rich("<b>Световод:</b> полное внутреннее отражение (n<sub>жилы</sub> > n<sub>оболочки</sub>)", size=14, color=C_GOLD).next_to(clad, UP, buff=0.08)

        # НИЗ СЛЕВА: Двухступенчатый температурный график получения термоситаллов (700 °C -> >1000 °C)
        ax = Axes(
            x_range=[0, 10, 2], y_range=[0, 1200, 300],
            x_length=5.6, y_length=2.8,
            axis_config={"include_tip": True, "color": C_MUTED, "stroke_width": 1.8},
        ).move_to([-3.3, -1.65, 0])
        t_ax_y = Text("T, °C", font_size=14, color=C_HOT, weight=BOLD).next_to(ax.y_axis, UP, buff=0.06)
        t_ax_x = Text("Время", font_size=14, color=C_MUTED).next_to(ax.x_axis, DOWN, buff=0.10).align_to(ax.x_axis, RIGHT)

        step_pts = [ax.c2p(0, 100), ax.c2p(2.0, 700), ax.c2p(4.6, 700), ax.c2p(6.4, 1080), ax.c2p(9.2, 1080)]
        step_curve = VMobject(color=C_HOT, stroke_width=3.5).set_points_as_corners(step_pts)
        st1_t = self.rich("1) ~700 °C\nцентры крист.", size=12, color=C_GOLD, align=ORIGIN).move_to(ax.c2p(3.3, 460))
        st2_t = self.rich("2) >1000 °C\nрост кристаллов", size=12, color=C_RED, align=ORIGIN).move_to(ax.c2p(7.8, 820))

        # НИЗ СПРАВА: Ситаллы — фотоситаллы + марки СТ32-1, СТ15-1, СТ50-1
        sit_box = self.make_pill(
            "Ситаллы (промежуточные: стекло ↔ керамика)",
            "• <b>Термоситаллы:</b> 2-ступенчатый нагрев\n"
            "• <b>Фотоситаллы:</b> кристаллизация от УФ-облучения\n"
            "• Назначение: подложки ГИС, тонкоплёночных схем, СВЧ\n"
            "  (выше E<sub>пр</sub>, чуть ниже λ, чем у керамики)\n"
            "• <b>СТ32-1:</b> ε=9,8 · tgδ=5·10<sup>−4</sup> · E<sub>пр</sub>=40 МВ/м\n"
            "• <b>СТ15-1:</b> ε=15 · tgδ=6·10<sup>−4</sup> · E<sub>пр</sub>=40 МВ/м\n"
            "• <b>СТ50-1:</b> ε=8,5 · tgδ=35·10<sup>−4</sup> · E<sub>пр</sub>=47 МВ/м",
            accent=C_TEAL, width=6.1, bsize=13,
        ).move_to([3.3, -1.65, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(clad, core, f_lbl), run_time=1.0)
        # Луч реально бежит по световоду!
        self.play(Create(ray_path), run_time=2.0, rate_func=linear)
        self.play(ShowPassingFlash(ray_path.copy().set_stroke(WHITE, width=5), time_width=0.30), run_time=1.2)

        # График термоситаллов + карточка марок
        self.play(Create(ax), FadeIn(t_ax_x, t_ax_y), run_time=0.9)
        self.play(Create(step_curve), FadeIn(st1_t, st2_t), run_time=2.2)
        self.play(FadeIn(sit_box, shift=LEFT * 0.18), run_time=1.3)
        self.wait_rest(t0, dur)
        self.clear_all()
