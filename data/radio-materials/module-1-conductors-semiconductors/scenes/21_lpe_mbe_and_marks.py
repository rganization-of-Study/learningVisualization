"""Фрагмент 21: Эпитаксия ЖФЭ/МПЭ и маркировка A3B5."""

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
    "title": "Эпитаксия ЖФЭ/МПЭ и маркировка A3B5",
    "summary": "Слайдерная жидкофазная и вакуумная молекулярно-пучковая эпитаксия, расшифровка АГЧЦ.",
    "narration": "Эпитаксиальные структуры третьей и пятой групп выращивают жидкофазной и молекулярно-пучковой эпитаксией. В жидкофазной эпитаксии графитовый слайдер в среде водорода последовательно переводит подложку под камеры с расплавами. В молекулярно-пучковой эпитаксии в сверхвысоком вакууме открывают заслонки испарительных ячеек. Молекулярные пучки осаждаются на нагретую подложку под контролем масс-спектрометра. В маркировке арсенида галлия буквы а гэ обозначают материал, чэ или эн — Чохральский или горизонтальную кристаллизацию. Буквы цэ, о, тэ и пэ указывают примеси цинк, олово, теллур или полуизолирующий тип. Для фосфида индия используют серию эф и э, для антимонида индия — и эс э тэ, для нитрида галлия — гэс ган."
}


class LpeMbeAndA3B5Marks(Scene):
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
        t0, dur = self.start_audio("s6_04", fallback=24.0)
        title = self.make_title("Эпитаксия (ЖФЭ и МПЭ) и маркировка A<sup>III</sup>B<sup>V</sup>", C_CR)

        # ЖФЭ
        lx = -3.35
        lpe_h = self.rich("Жидкофазная эпитаксия (ЖФЭ · среда H<sub>2</sub>)", size=15, color=C_NI, bold=True).move_to([lx, 2.35, 0])
        cassette = Rectangle(width=4.6, height=1.15, color=C_FE, stroke_width=2.5, fill_color=C_PANEL, fill_opacity=0.85).move_to([lx, 1.35, 0])
        chambers = VGroup(*[
            Rectangle(width=1.15, height=0.82, color=col, fill_color=col, fill_opacity=0.48, stroke_width=1.8).move_to([lx - 1.45 + k * 1.45, 1.25, 0])
            for k, col in enumerate([C_HOT, C_GOLD, C_CR])
        ])
        slider_x = ValueTracker(lx - 1.45)
        slider = always_redraw(lambda: VGroup(
            Rectangle(width=3.2, height=0.22, color=C_AL, fill_color=C_AL, fill_opacity=0.65).move_to([slider_x.get_value(), 0.65, 0]),
            Rectangle(width=0.92, height=0.16, color=C_MN, fill_color=C_MN, fill_opacity=0.95).move_to([slider_x.get_value(), 0.72, 0]),
        ))
        lpe_cap = self.rich("Слайдер переводит подложку под камеры с расплавами", size=13, color=C_MUTED).move_to([lx, 0.18, 0])

        # МПЭ
        rx = 3.45
        mbe_h = self.rich("Молекулярно-пучковая эпитаксия (МПЭ · вакуум)", size=15, color=C_GOLD, bold=True).move_to([rx, 2.35, 0])
        cam = Circle(radius=1.35, color=C_NI, stroke_width=2.2, fill_color=C_PANEL, fill_opacity=0.75).move_to([rx, 0.90, 0])
        heater_sub = Rectangle(width=1.05, height=0.42, color=C_HOT, fill_color=C_HOT, fill_opacity=0.45).move_to([rx, 1.48, 0])
        sub_mbe = Rectangle(width=0.85, height=0.14, color=C_MN, fill_color=C_MN, fill_opacity=0.95).next_to(heater_sub, DOWN, buff=0)

        cells = VGroup()
        beams = VGroup()
        for ang, col in zip([-2.25, -1.78, -1.36, -0.89], [C_GOLD, C_CR, C_NI, C_HOT]):
            p_cell = np.array([rx + 1.35 * np.cos(ang), 0.90 + 1.35 * np.sin(ang), 0])
            cells.add(Dot(p_cell, radius=0.11, color=col))
            beams.add(DashedLine(p_cell, sub_mbe.get_bottom(), color=col, stroke_width=2.2))

        # Маркировка A3B5
        p_ab, c_ab = self.make_decoder([
            ("АГ", "GaAs\n(арсенид галлия)", C_GOLD),
            ("Ч / Н", "Чохральский /\nнапр. крист.", C_NI),
            ("Ц / О / Т / П", "Zn / Sn / Te /\nполуизолир.", C_CR),
        ], token_size=22)
        dec_ab = VGroup(p_ab, c_ab).scale(0.84).move_to([-2.4, -2.05, 0])

        other_ab = self.make_pill(
            "Другие серии A<sup>III</sup>B<sup>V</sup>",
            "• <b>GaAs:</b> АГЧЦ, АГНО, АГЧТ-1, АГЧП-1\n"
            "• <b>InP:</b> ФИЭ-1, ФИЭТ-2, ФИДЦ-1\n"
            "• <b>InSb:</b> ИСЭТ-11-2 · <b>GaN:</b> ГЭСГАН-1, ГЭСГАН-2",
            accent=C_MN, width=5.3, bsize=13,
        ).move_to([3.7, -2.05, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(lpe_h, cassette, chambers, slider, lpe_cap), run_time=1.1)
        self.play(slider_x.animate.set_value(lx), run_time=1.1)
        self.play(slider_x.animate.set_value(lx + 1.45), run_time=1.1)

        self.play(FadeIn(mbe_h, cam, heater_sub, sub_mbe, cells), run_time=1.0)
        self.play(LaggedStart(*[Create(b) for b in beams], lag_ratio=0.18), run_time=1.6)
        self.play(Indicate(sub_mbe, color=C_GOLD, scale_factor=1.15), run_time=0.6)

        self.play(FadeIn(p_ab), LaggedStart(*[FadeIn(x) for x in c_ab], lag_ratio=0.18), FadeIn(other_ab, shift=LEFT * 0.15), run_time=2.3)
        self.wait_rest(t0, dur, pad=0.5)
        self.clear_all()
