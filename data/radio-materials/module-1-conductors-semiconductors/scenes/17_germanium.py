"""Фрагмент 17: Германий и горизонтальная зонная плавка."""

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
    "title": "Германий и горизонтальная зонная плавка",
    "summary": "Высокая подвижность носителей, ограничение по температуре 80 °C и очистка кареткой.",
    "narration": "Второй простой полупроводник — германий. Он обладает очень высокой подвижностью носителей: три тысячи девятьсот у электронов и тысяча девятьсот у дырок. Поэтому германий хорошо подходит для высокочастотных приборов, датчиков Холла и инфракрасных фотоприёмников. Однако его запрещённая зона узкая — всего ноль целых шестьсот шестьдесят пять тысячных электронвольта. Из-за этого предельная рабочая температура германия ограничена восемьюдесятью градусами. Маркировка: гэ дэ для дырочного и гэ э для электронного типа. Германий извлекают через очистку тетрахлорида, гидролиз до диоксида и восстановление водородом. Финальную очистку проводят методом Чохральского или горизонтальной зонной плавкой в графитовой лодочке с кареткой."
}


class GermaniumZoneRefining(Scene):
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
        t0, dur = self.start_audio("s5_04", fallback=22.0)
        title = self.make_title("Германий (Ge) · горизонтальная зонная плавка", C_CR)

        ge_info = self.make_pill(
            "Свойства и маркировка Ge",
            "• E<sub>g</sub> = <b>0,665 эВ</b>  ·  t<sub>пл</sub> = 936–938 °C  ·  <b>T<sub>раб</sub> ≈ 80 °C (главный минус)</b>\n"
            "• Подвижность: μ<sub>n</sub> = <b>3900</b>, μ<sub>p</sub> = <b>1900 см<sup>2</sup>/(В·с)</b>\n"
            "• Марки: <b>ГД</b> (дырочный), <b>ГЭ</b> (электронный), подгруппы а, б, 1, 2, 3",
            accent=C_NI, width=7.5, bsize=13,
        ).move_to([-2.7, 1.55, 0])

        ge_chem = self.make_pill(
            "Химический путь",
            "1) Очистка GeCl<sub>4</sub>\n2) Гидролиз → GeO<sub>2</sub>\n3) + H<sub>2</sub> (650–700 °C) → Ge",
            accent=C_GOLD, width=4.6, bsize=13,
        ).move_to([4.1, 1.55, 0])

        q_tube = RoundedRectangle(width=11.4, height=1.75, corner_radius=0.10, color=C_NI, stroke_width=2.0, fill_color=C_PANEL, fill_opacity=0.65).move_to([0.0, -0.70, 0])
        boat = Polygon([-4.6, -0.95, 0], [4.6, -0.95, 0], [4.2, -1.35, 0], [-4.2, -1.35, 0], color=C_FE, fill_color=C_FE, fill_opacity=0.85)
        ingot = Rectangle(width=8.6, height=0.48, color=C_AL, fill_color=C_AL, fill_opacity=0.35, stroke_width=2.0).next_to(boat, UP, buff=0)

        car_x = ValueTracker(-2.8)
        carriage = always_redraw(lambda: VGroup(
            # Расплавленные зоны внутри слитка
            *[Rectangle(width=0.34, height=0.46, color=C_HOT, fill_color=C_HOT, fill_opacity=0.88, stroke_width=0).move_to([car_x.get_value() + dx, -0.71, 0]) for dx in (-1.1, 0.0, 1.1)],
            # Витки ВЧ-генератора СНАРУЖИ кварцевой трубы + стойки до каретки
            *[Ellipse(width=0.32, height=1.96, color=C_GOLD, stroke_width=2.8).move_to([car_x.get_value() + dx, -0.70, 0]) for dx in (-1.1, 0.0, 1.1)],
            *[Line([car_x.get_value() + dx, -1.68, 0], [car_x.get_value() + dx, -1.86, 0], color=C_GOLD, stroke_width=2.6) for dx in (-1.1, 0.0, 1.1)],
            RoundedRectangle(width=3.0, height=0.38, corner_radius=0.08, color=C_CR, fill_color=C_PANEL_ALT, fill_opacity=0.95).move_to([car_x.get_value(), -2.05, 0]),
            Circle(radius=0.13, color=C_MUTED, stroke_width=2).move_to([car_x.get_value() - 1.0, -2.36, 0]),
            Circle(radius=0.13, color=C_MUTED, stroke_width=2).move_to([car_x.get_value() + 1.0, -2.36, 0]),
        ))
        rail = Line([-5.8, -2.50, 0], [5.8, -2.50, 0], color=C_MUTED, stroke_width=2)
        imp_cap = self.rich("Каретка ВЧ-генератора прогоняет расплавленные зоны и сгоняет примеси в край слитка", size=14, color=C_GOLD).move_to([0.0, -3.05, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(ge_info, ge_chem), run_time=1.3)
        self.play(FadeIn(q_tube, boat, ingot, rail, carriage, imp_cap), run_time=1.1)
        self.play(car_x.animate.set_value(2.8), run_time=5.2, rate_func=linear)
        self.wait_rest(t0, dur)
        self.clear_all()
