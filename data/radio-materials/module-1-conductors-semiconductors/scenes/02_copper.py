"""Фрагмент 02: Медь: получение, маркировка и отжиг."""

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
    "title": "Медь: получение, маркировка и отжиг",
    "summary": "Огневая плавка и электролиз меди, буквы раскисления, перекристаллизация МТ в ММ.",
    "narration": "Материалы высокой проводимости — это медь, алюминий, серебро и золото. У меди сопротивление ноль целых семнадцать тысячных микроом на метр, высокая теплопроводность и лёгкость пайки. Сначала из руды получают черновую медь, затем электролизом — чистую катодную медь с буквой ка. Основные катодные марки — эм ноль ноль ка, эм ноль ка и эм один ка. В литых марках буква бэ означает бескислородную медь, эр — раскисленную, эф — фосфористую. Холодная протяжка даёт твёрдую медь эм тэ, а термический отжиг превращает её в гибкую мягкую медь эм эм."
}


class CopperProductionAndGrades(Scene):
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
        t0, dur = self.start_audio("s1_03", fallback=25.0)
        title = self.make_title("Медь (Cu) · ρ ≈ 0,017 мкОм·м · получение, марки и отжиг", C_CU)

        # Слева сверху: цепочка получения (руда -> черновая -> электролиз -> катодная)
        s1 = RoundedRectangle(width=2.65, height=0.86, corner_radius=0.10, color=C_FE, fill_color=C_PANEL, fill_opacity=0.95)
        t1 = self.rich("1. Огневая плавка\nЧерновая 99–99,7%", size=13, align=ORIGIN).move_to(s1)
        s2 = RoundedRectangle(width=2.85, height=0.86, corner_radius=0.10, color=C_CU, fill_color=C_PANEL, fill_opacity=0.95)
        t2 = self.rich("2. Электролиз\nКатодная М00к/М0к/М1к", size=13, color=C_GOLD, align=ORIGIN).move_to(s2)
        arr12 = Arrow(LEFT * 0.4, RIGHT * 0.4, color=C_GOLD, stroke_width=2.5, tip_length=0.14)
        chain = VGroup(VGroup(s1, t1), arr12, VGroup(s2, t2)).arrange(RIGHT, buff=0.16).move_to([-3.25, 1.75, 0])

        # Слева внизу: декодер букв раскисления + применение
        p_m1, c_m1 = self.make_decoder([
            ("к", "Катодная\n≤0,0065% прим.", C_GOLD),
            ("б", "Бескислород.\nЭВП, СВЧ", C_CR),
            ("р", "Раскисленная", C_NI),
            ("ф", "Фосфористая", C_MN),
        ], token_size=24)
        dec_cu = VGroup(p_m1, c_m1).scale(0.86).move_to([-3.25, -0.45, 0])

        cu_use = self.make_pill(
            "Применение меди",
            "Жилы кабелей, печатные платы, фольгированные диэлектрики,\nобмотки трансформаторов, волноводы, резонаторы, база припоев.",
            accent=C_CU, width=6.1, bsize=13,
        ).move_to([-3.25, -2.55, 0])

        # Справа: анимация структуры зёрен МТ (холодная протяжка) -> отжиг -> ММ (мягкая)
        box_st = RoundedRectangle(width=5.4, height=3.1, corner_radius=0.14, color=C_CU, fill_color=C_PANEL, fill_opacity=0.92, stroke_width=2.2).move_to([3.3, 0.15, 0])
        st_lbl_mt = self.rich("МТ · холодная протяжка (прочнее, жёстче)", size=15, color=C_RED, bold=True).next_to(box_st, UP, buff=0.14)
        st_lbl_mm = self.rich("ММ · после отжига (пластичная, гибкая)", size=15, color=C_CR, bold=True).move_to(st_lbl_mt)

        grains_mt = VGroup(*[
            Ellipse(width=1.45, height=0.34, color=C_CU, fill_color=C_CU, fill_opacity=0.38, stroke_width=2.0)
            .move_to(box_st.get_center() + np.array([dx, dy, 0]))
            for dx in (-1.55, 0.0, 1.55) for dy in (-0.95, -0.32, 0.32, 0.95)
        ])
        grains_mm = VGroup(*[
            RegularPolygon(n=6, radius=0.36, color=C_GOLD, fill_color=C_CU, fill_opacity=0.45, stroke_width=2.0)
            .move_to(box_st.get_center() + np.array([dx, dy, 0]))
            for dx in (-1.65, -0.55, 0.55, 1.65) for dy in (-0.85, 0.0, 0.85)
        ])
        oven_glow = box_st.copy().set_stroke(C_HOT, width=10, opacity=0.45).set_fill(C_HOT, opacity=0.12)
        oven_lbl = self.rich("Отжиг · рекристаллизация", size=16, color=C_HOT, bold=True).next_to(box_st, DOWN, buff=0.16)

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(chain[0]), run_time=0.9)
        self.play(GrowArrow(chain[1]), FadeIn(chain[2], shift=RIGHT * 0.15), run_time=1.0)
        self.play(FadeIn(p_m1), LaggedStart(*[FadeIn(x) for x in c_m1], lag_ratio=0.22), run_time=2.3)

        self.play(FadeIn(box_st, st_lbl_mt, grains_mt), run_time=1.1)
        self.wait(0.8)
        self.play(FadeIn(oven_glow, oven_lbl), run_time=0.7)
        self.play(
            ReplacementTransform(grains_mt, grains_mm),
            ReplacementTransform(st_lbl_mt, st_lbl_mm),
            box_st.animate.set_stroke(C_CR),
            FadeOut(oven_glow),
            run_time=2.0,
        )
        self.play(FadeIn(cu_use, shift=UP * 0.1), run_time=0.8)
        self.wait_rest(t0, dur)
        self.clear_all()
