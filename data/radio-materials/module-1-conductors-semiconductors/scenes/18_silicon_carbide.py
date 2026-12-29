"""Фрагмент 18: Карбид кремния (SiC) и метод сублимации."""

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
    "title": "Карбид кремния (SiC) и метод сублимации",
    "summary": "Широкозонный SiC, сублимационный рост на затравку, легирование и силовое применение.",
    "narration": "Карбид кремния — единственное бинарное соединение элементов четвёртой группы. Его ширина запрещённой зоны достигает от двух целых тридцати девяти сотых до трёх электронвольт. Исходный материал синтезируют восстановлением диоксида кремния углеродом около двух тысяч градусов. Объёмные монокристаллы выращивают методом сублимации в графитовом тигле. Порошковая шихта возгоняется и осаждается на охлаждаемую затравку сверху. Азот выступает донором, алюминий — акцептором. Карбид кремния незаменим в силовой электронике до четырёхсот градусов, в радиационно-стойкой и космической аппаратуре. Однако его сдерживают высокая стоимость и дефектность пластин."
}


class SiliconCarbideSublimation(Scene):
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
        t0, dur = self.start_audio("s6_01", fallback=22.0)
        title = self.make_title("Карбид кремния (SiC, A<sup>IV</sup>B<sup>IV</sup>) · метод сублимации", C_MN)

        cx = -3.35
        heater = RoundedRectangle(width=4.4, height=4.8, corner_radius=0.12, color=C_HOT, stroke_width=3.0, fill_color=C_PANEL, fill_opacity=0.55).move_to([cx, -0.35, 0])
        cruc = Rectangle(width=3.2, height=3.8, color=C_FE, stroke_width=4.5, fill_color=C_BG, fill_opacity=0.85).move_to([cx, -0.45, 0])
        shields = VGroup(
            Rectangle(width=2.6, height=0.14, color=C_AL, fill_color=C_AL, fill_opacity=0.8).move_to([cx, 1.72, 0]),
            Rectangle(width=2.6, height=0.14, color=C_AL, fill_color=C_AL, fill_opacity=0.8).move_to([cx, 1.94, 0]),
        )
        powder = Rectangle(width=3.08, height=1.25, color=C_GOLD, fill_color=C_GOLD, fill_opacity=0.35, stroke_width=1.5).align_to(cruc.get_bottom() + UP * 0.06, DOWN).set_x(cx)
        pow_t = Text("Шихта SiC (~2000 °C)", font_size=14, color=C_GOLD, weight=BOLD).move_to(powder)
        seed = Rectangle(width=1.7, height=0.18, color=C_NI, fill_color=C_NI, fill_opacity=0.95).align_to(cruc.get_top() + DOWN * 0.06, UP).set_x(cx)

        grow_h = ValueTracker(0.05)
        sic_cryst = always_redraw(lambda: Rectangle(
            width=1.95, height=grow_h.get_value(), color=C_MN, fill_color=C_MN, fill_opacity=0.72, stroke_width=2.0,
        ).next_to(seed, DOWN, buff=0))

        p_sic1 = self.make_pill(
            "Свойства и синтез SiC",
            "• E<sub>g</sub> = <b>2,39–3,02 эВ</b> (широкозонный)\n"
            "• Синтез: SiO<sub>2</sub> + 3C → SiC + 2CO↑ (~2000 °C)\n"
            "• Легирование: <b>N</b> — донор, <b>Al</b> — акцептор",
            accent=C_MN, width=6.0, bsize=14,
        )
        p_sic2 = self.make_pill(
            "Применение и ограничения",
            "• Силовая электроника (<b>t ≤ 400 °C</b>), радиация,\n"
            "  агрессивные среды, СВЧ, космос, варисторы\n"
            "• <b>Минусы:</b> дефектность пластин, высокая цена",
            accent=C_HOT, width=6.0, bsize=14,
        )
        right_s = VGroup(p_sic1, p_sic2).arrange(DOWN, buff=0.32).move_to([3.2, -0.25, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(heater, cruc, shields, powder, pow_t, seed, sic_cryst), run_time=1.2)
        self.play(FadeIn(p_sic1, shift=LEFT * 0.15), run_time=1.1)

        # Пары поднимаются от шихты (-1.02) строго к фронту кристаллизации (+0.26), не протыкая растущий слиток!
        vapors = [Line([cx - 0.70 + k * 0.35, -1.00, 0], [cx - 0.55 + k * 0.28, 0.24, 0], color=C_HOT, stroke_width=2.5) for k in range(5)]
        self.play(
            LaggedStart(*[ShowPassingFlash(v, time_width=0.45) for v in vapors], lag_ratio=0.14),
            grow_h.animate.set_value(0.92),
            FadeIn(p_sic2, shift=LEFT * 0.15),
            run_time=3.2,
        )
        self.wait_rest(t0, dur)
        self.clear_all()
