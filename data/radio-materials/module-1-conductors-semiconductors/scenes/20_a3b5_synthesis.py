"""Фрагмент 20: Синтез A3B5: двухтемпературный метод и флюс B2O3."""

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
C_CU = "#E07A5F"
C_AL = "#94A3B8"
C_NI = "#38BDF8"
C_CR = "#34D399"
C_MN = "#A78BFA"
C_FE = "#64748B"
C_GOLD = "#FACC15"
C_HOT = "#FB923C"
C_RED = "#F87171"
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
    "title": "Синтез A3B5: двухтемпературный метод и флюс B2O3",
    "summary": "Подавление испарения мышьяка и фосфора в ампуле и по Чохральскому под флюсом.",
    "narration": "Антимониды получают прямым сплавлением, а арсениды и фосфиды разлагаются из-за высокого давления паров мышьяка и фосфора. Поэтому для их синтеза применяют два специальных метода. Первый — двухтемпературный синтез в герметичной кварцевой ампуле. Расплав находится в горячей зоне, а конденсат летучего компонента в холодной, что задаёт равновесное давление паров. Второй метод — вытягивание по Чохральскому из-под герметизирующего слоя инертного флюса оксида бора. Высокое давление аргона сверху надёжно запирает летучий компонент внутри расплава."
}


class A3B5Synthesis(Scene):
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

    def make_title(self, text: str, accent=C_NI) -> VGroup:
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
        accent=C_NI,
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

    def make_comp_bar(
        self,
        segments: list[tuple[float, str, str]],
        width: float = 5.4,
        height: float = 0.44,
    ) -> VGroup:
        bar_grp = VGroup()
        x_cur = -width / 2.0
        for frac, label, col in segments:
            w = max(0.06, width * frac)
            rect = Rectangle(
                width=w, height=height, color=C_BG, stroke_width=1.5,
                fill_color=col, fill_opacity=0.88,
            ).move_to([x_cur + w / 2.0, 0, 0])
            bar_grp.add(rect)
            if label and w > 0.55:
                t = self.rich(label, size=14, color=C_BG if col in (C_GOLD, C_NI, C_CR) else C_TEXT, bold=True)
                if t.width > w - 0.12:
                    t.scale_to_fit_width(w - 0.12)
                t.move_to(rect)
                bar_grp.add(t)
            x_cur += w
        return bar_grp

    def make_decoder(
        self,
        parts: list[tuple[str, str, str]],
        token_size: int = 26,
    ) -> tuple[VGroup, VGroup]:
        pills = VGroup()
        for tok, _, col in parts:
            t = self.rich(tok, size=token_size, color=C_TEXT, bold=True)
            b = RoundedRectangle(
                width=max(0.60, t.width + 0.28),
                height=0.66,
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
        t0, dur = self.start_audio("s6_03", fallback=20.0)
        title = self.make_title("Синтез A<sup>III</sup>B<sup>V</sup>: двухтемпературный метод и флюс B<sub>2</sub>O<sub>3</sub>", C_HOT)

        lx = -3.3
        amp = RoundedRectangle(width=5.8, height=1.35, corner_radius=0.35, color=C_NI, stroke_width=2.2, fill_color=C_PANEL, fill_opacity=0.75).move_to([lx, 1.15, 0])
        boat = Rectangle(width=2.3, height=0.58, color=C_HOT, fill_color=C_HOT, fill_opacity=0.62, stroke_width=2).move_to([lx - 1.35, 0.95, 0])
        boat_t = self.rich("Расплав (T<sub>гор</sub>)", size=13, color=C_TEXT, bold=True).move_to(boat)
        cond = Ellipse(width=1.05, height=0.42, color=C_GOLD, fill_color=C_GOLD, fill_opacity=0.75).move_to([lx + 1.85, 0.90, 0])
        cond_t = Text("As / P", font_size=13, color=C_BG, weight=BOLD).move_to(cond)

        ax_t = Axes(x_range=[0, 10, 2], y_range=[0, 10, 2], x_length=5.6, y_length=1.9, axis_config={"include_tip": True, "color": C_MUTED, "stroke_width": 1.8}).move_to([lx, -1.25, 0])
        t_prof = ax_t.plot(lambda x: 7.8 / (1 + np.exp(1.8 * (x - 4.5))) + 1.8, x_range=[0.4, 9.6], color=C_HOT, stroke_width=3.2)
        t_lbl = self.rich("Профиль T(z) в ампуле", size=14, color=C_HOT, bold=True).next_to(ax_t, DOWN, buff=0.14)

        rx = 3.45
        c_title = self.rich("Чохральский под флюсом B<sub>2</sub>O<sub>3</sub> + Ar", size=15, color=C_GOLD, bold=True).move_to([rx, 2.25, 0])
        cruc = VGroup(
            Line([rx - 1.45, 0.35, 0], [rx - 1.45, -1.55, 0], color=C_FE, stroke_width=5),
            Line([rx - 1.45, -1.55, 0], [rx + 1.45, -1.55, 0], color=C_FE, stroke_width=5),
            Line([rx + 1.45, -1.55, 0], [rx + 1.45, 0.35, 0], color=C_FE, stroke_width=5),
        )
        melt_r = Rectangle(width=2.76, height=1.10, color=C_HOT, fill_color=C_HOT, fill_opacity=0.62, stroke_width=0).move_to([rx, -0.96, 0])
        flux_cap = Rectangle(width=2.76, height=0.45, color=C_NI, fill_color=C_NI, fill_opacity=0.55, stroke_width=1.8).next_to(melt_r, UP, buff=0)
        flux_t = self.rich("B<sub>2</sub>O<sub>3</sub>", size=14, color=C_TEXT, bold=True).move_to(flux_cap.get_right() + LEFT * 0.55)
        cryst = Rectangle(width=0.76, height=1.45, color=C_MN, fill_color=C_MN, fill_opacity=0.72, stroke_width=2.0).align_to(melt_r.get_top(), DOWN).set_x(rx)
        ar1 = Arrow([rx - 1.0, 1.55, 0], [rx - 1.0, 0.25, 0], color=C_CR, stroke_width=3.2, tip_length=0.16)
        ar2 = Arrow([rx + 1.0, 1.55, 0], [rx + 1.0, 0.25, 0], color=C_CR, stroke_width=3.2, tip_length=0.16)
        ar_t = Text("Давление Ar", font_size=14, color=C_CR, weight=BOLD).move_to([rx, -2.05, 0])
        cap_note = self.rich("Флюс и Ar запирают пары As / P в расплаве", size=14, color=C_MUTED).move_to([rx, -2.60, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(amp, boat, boat_t, cond, cond_t), Create(ax_t), Create(t_prof), FadeIn(t_lbl), run_time=1.5)
        vap = Arrow(cond.get_top() + UP * 0.04, boat.get_top() + RIGHT * 0.4 + UP * 0.04, path_arc=-0.50, color=C_GOLD, stroke_width=3.0)
        self.play(ShowPassingFlash(vap.copy(), time_width=0.55), run_time=1.3)
        self.play(ShowPassingFlash(vap.copy(), time_width=0.55), run_time=1.1)

        self.play(FadeIn(c_title, cruc, melt_r, flux_cap, flux_t, cryst), GrowArrow(ar1), GrowArrow(ar2), FadeIn(ar_t, cap_note), run_time=1.6)
        # Атом As/P подлетает к границе флюса -> удар -> вспышка -> возврат в расплав!
        as_dot = Dot([rx - 0.85, -1.05, 0], radius=0.08, color=C_GOLD)
        self.add(as_dot)
        self.play(as_dot.animate.move_to([rx - 0.85, -0.49, 0]), run_time=0.55, rate_func=rush_into)
        self.play(Flash([rx - 0.85, -0.41, 0], color=C_NI, line_length=0.15), as_dot.animate.move_to([rx - 0.85, -1.05, 0]), run_time=0.60, rate_func=rush_from)
        self.wait_rest(t0, dur)
        self.clear_all()
