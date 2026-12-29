"""Фрагмент 11: Термопары: сплавы и зависимость термо-ЭДС."""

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
    "title": "Термопары: сплавы и зависимость термо-ЭДС",
    "summary": "Хромель, копель, алюмель и платинородий: графики чувствительности и диапазоны температур.",
    "narration": "Для измерения высоких температур собирают термопары из четырёх сплавов: хромэля, копэля, алюмэля и платинородия. Максимальную чувствительность даёт пара хромэль-копэль — свыше шестидесяти шести милливольт при восьмистах градусах. Пара железо-константан работает до семисот пятидесяти градусов, а хромэль-алюмэль — до тысячи трёхсот. Максимальный температурный диапазон до тысячи шестисот градусов обеспечивает пара платинородий-платина."
}


class Thermocouples(Scene):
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
        t0, dur = self.start_audio("s3_06", fallback=18.0)
        title = self.make_title("Термопары: составы сплавов и зависимость термо-ЭДС", C_GOLD)

        alloy_data = [
            ("Хромель", "90% Ni · 10% Cr", C_CR),
            ("Копель", "56% Cu · 44% Ni", C_GOLD),
            ("Алюмель", "95% Ni + Al, Si, Mn", C_NI),
            ("Платинородий", "90% Pt · 10% Rh", C_RED),
        ]
        pills = VGroup()
        for nm, comp, col in alloy_data:
            t1 = self.rich(nm, size=15, color=col, bold=True)
            t2 = Text(comp, font_size=13, color=C_TEXT)
            inn = VGroup(t1, t2).arrange(DOWN, buff=0.05)
            bg = RoundedRectangle(width=2.95, height=0.70, corner_radius=0.10, color=col, stroke_width=1.6, fill_color=C_PANEL, fill_opacity=0.92)
            inn.move_to(bg)
            pills.add(VGroup(bg, inn))
        pills.arrange(RIGHT, buff=0.22).move_to([0.0, 2.38, 0.0])

        ax = Axes(
            x_range=[0, 1700, 200], y_range=[0, 75, 10],
            x_length=10.6, y_length=4.15,
            axis_config={"include_tip": True, "color": C_MUTED, "stroke_width": 2, "include_numbers": True, "font_size": 15},
        ).move_to([0.0, -0.82, 0])
        x_lbl = Text("Температура T, °C", font_size=16, color=C_TEXT).next_to(ax.x_axis, DOWN, buff=0.32).align_to(ax.x_axis, RIGHT)
        y_lbl = Text("Термо-ЭДС, мВ", font_size=16, color=C_GOLD).next_to(ax.y_axis, UP, buff=0.10).align_to(ax.y_axis, LEFT)
        grid = VGroup(
            *[Line(ax.c2p(xv, 0), ax.c2p(xv, 72), color="#1E293B", stroke_width=1) for xv in range(200, 1700, 200)],
            *[Line(ax.c2p(0, yv), ax.c2p(1650, yv), color="#1E293B", stroke_width=1) for yv in range(10, 75, 10)],
        )

        t_scan = ValueTracker(2.0)
        curves = [
            (800.0, 66.5, C_GOLD),
            (750.0, 42.3, C_NI),
            (1300.0, 52.4, C_CR),
            (1600.0, 16.8, C_RED),
        ]
        dyn_lines = VGroup()
        for tmax, emax, col in curves:
            def _mk(tm=tmax, em=emax, c=col):
                ct = min(t_scan.get_value(), tm)
                ce = em * (ct / tm)
                return VGroup(Line(ax.c2p(0, 0), ax.c2p(ct, ce), color=c, stroke_width=3.6), Dot(ax.c2p(ct, ce), color=c, radius=0.075))
            dyn_lines.add(always_redraw(_mk))

        scanner = always_redraw(lambda: DashedLine(ax.c2p(t_scan.get_value(), 0), ax.c2p(t_scan.get_value(), 72), color=C_HOT, stroke_width=1.8).set_opacity(0.60))
        scan_t = always_redraw(lambda: Text(f"T = {int(t_scan.get_value())} °C", font_size=17, color=C_HOT, weight=BOLD).move_to([ax.c2p(min(t_scan.get_value(), 1520), 0)[0], ax.c2p(0, 74)[1], 0]))

        # Математически разведённые подписи (0 пересечений с линиями и между собой)
        lbl_hk = self.rich("<b>Хромель–копель</b> (800 °C · 66,5 мВ)\n<i>макс. чувствительность</i>", size=13, color=C_GOLD).next_to(ax.c2p(800, 66.5), RIGHT, buff=0.20)
        lbl_jk = self.rich("<b>Железо–константан</b>\n(750 °C · 42 мВ)", size=13, color=C_NI, align=LEFT).move_to(ax.c2p(990, 29))
        lead_jk = Line(lbl_jk.get_left() + LEFT * 0.05, ax.c2p(750, 42.3), color=C_NI, stroke_width=1.5)
        lbl_ha = self.rich("<b>Хромель–алюмель</b> (1300 °C · 52 мВ)", size=13, color=C_CR).move_to(ax.c2p(1400, 59))
        lead_ha = Line(lbl_ha.get_bottom() + DOWN * 0.04, ax.c2p(1300, 52.4), color=C_CR, stroke_width=1.5)
        lbl_pp = self.rich("<b>Платинородий–платина</b> (1600 °C · 17 мВ)\n<i>макс. диапазон температур</i>", size=13, color=C_RED).move_to(ax.c2p(1410, 31))
        lead_pp = Line(lbl_pp.get_bottom() + RIGHT * 0.55, ax.c2p(1600, 16.8), color=C_RED, stroke_width=1.5)

        self.play(FadeIn(title, shift=DOWN * 0.1), LaggedStart(*[FadeIn(p, shift=DOWN * 0.1) for p in pills], lag_ratio=0.14), run_time=1.5)
        self.play(FadeIn(grid), Create(ax), FadeIn(x_lbl, y_lbl), run_time=0.9)
        self.add(dyn_lines, scanner, scan_t)

        self.play(t_scan.animate.set_value(800.0), run_time=3.1, rate_func=linear)
        self.play(FadeIn(lbl_hk), Indicate(pills[0], color=C_CR), Indicate(pills[1], color=C_GOLD), run_time=0.7)
        self.play(Create(lead_jk), FadeIn(lbl_jk), run_time=0.6)

        self.play(t_scan.animate.set_value(1300.0), run_time=2.5, rate_func=linear)
        self.play(Create(lead_ha), FadeIn(lbl_ha), Indicate(pills[2], color=C_NI), run_time=0.7)

        self.play(t_scan.animate.set_value(1600.0), run_time=2.3, rate_func=linear)
        self.play(Create(lead_pp), FadeIn(lbl_pp), Indicate(pills[3], color=C_RED), FadeOut(scanner, scan_t), run_time=0.8)
        self.wait_rest(t0, dur, pad=0.5)
        self.clear_all()
