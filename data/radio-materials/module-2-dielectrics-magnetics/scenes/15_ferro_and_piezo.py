"""Фрагмент 15: Сегнетоэлектрики и пьезоэлектрики."""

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
    "title": "Сегнетоэлектрики и пьезоэлектрики",
    "summary": "Петля диэлектрического гистерезиса, прямой и обратный пьезоэффект кристалла.",
    "narration": "Активные диэлектрики способны преобразовывать, генерировать и усиливать сигналы. Сегнетоэлектрики обладают спонтанной поляризацией доменов. Её направление переключается внешним полем с образованием петли диэлектрического гистерезиса. К ионным сегнетоэлектрикам относят титанат бария, титанат свинца, ниобат и танталат лития, к дипольным — сегнетову соль. Их применяют в нелинейных конденсаторах и энергонезависимой памяти. В пьезоэлектриках — кварце и ниобате лития — механическое сжатие порождает электрический заряд на гранях. Это прямой пьезоэффект, а деформация кристалла под напряжением — обратный пьезоэффект для датчиков и резонаторов."
}


class FerroelectricsAndPiezoelectrics(Scene):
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
        t0, dur = self.start_audio("m2_s6_01", fallback=26.0)
        title = self.make_title("Активные диэлектрики: сегнетоэлектрики и пьезоэлектрики", C_PURPLE)

        # --- СЛЕВА: СЕГНЕТОЭЛЕКТРИКИ (живая петля гистерезиса P(E)!) ---
        ax_f = Axes(
            x_range=[-3, 3, 1], y_range=[-3, 3, 1],
            x_length=4.8, y_length=3.3,
            axis_config={"include_tip": True, "color": C_MUTED, "stroke_width": 1.8},
        ).move_to([-3.35, 0.55, 0])
        xf = MathTex("E", font_size=24, color=C_GOLD).next_to(ax_f.x_axis, RIGHT, buff=0.08)
        yf = MathTex("P", font_size=24, color=C_PURPLE).next_to(ax_f.y_axis, UP, buff=0.08)

        # Классическая S-образная петля гистерезиса
        u_up = np.linspace(-2.5, 2.5, 60)
        p_up = 2.35 * np.tanh(1.15 * (u_up - 0.85))
        u_dn = np.linspace(2.5, -2.5, 60)
        p_dn = 2.35 * np.tanh(1.15 * (u_dn + 0.85))
        hyst_pts = [ax_f.c2p(x, y) for x, y in zip(u_up, p_up)] + [ax_f.c2p(x, y) for x, y in zip(u_dn, p_dn)]
        hyst_loop = VMobject(color=C_PURPLE, stroke_width=3.6).set_points_as_corners(hyst_pts)
        ferro_box = self.make_pill(
            "Сегнетоэлектрики (спонтанная P)",
            "• Ионные: <b>BaTiO<sub>3</sub>, PbTiO<sub>3</sub>, LiNbO<sub>3</sub>, LiTaO<sub>3</sub>, «БАНАН»</b>\n"
            "• Дипольные: <b>сегнетова соль, ТГС, NaNO<sub>2</sub></b>\n"
            "• Применение: нелинейные конденсаторы, FeRAM",
            accent=C_PURPLE, width=5.9, bsize=13,
        ).move_to([-3.35, -2.25, 0])

        # --- СПРАВА: ПЬЕЗОЭЛЕКТРИК (стрелки F и заряды +/- точно привязаны к граням кристалла!) ---
        squeeze = ValueTracker(0.0)  # +0.85 сжатие (прямой), -0.65 растяжение (обратный)
        pz_c = np.array([3.35, 0.55, 0])
        pz_mob = always_redraw(lambda: VGroup(
            Rectangle(
                width=2.6 + 0.44 * squeeze.get_value(),
                height=1.50 - 0.42 * squeeze.get_value(),
                color=C_TEAL, fill_color=C_TEAL, fill_opacity=0.35, stroke_width=2.6,
            ).move_to(pz_c),
            self.rich("Кварц / LiNbO<sub>3</sub>", size=14, color=C_TEXT, bold=True).move_to(pz_c),
        ))
        # Стрелки силы F движутся СИНХРОННО с верхней и нижней гранями кристалла!
        f_arrows = always_redraw(lambda: VGroup(
            Arrow(
                pz_c + UP * ((1.50 - 0.42 * squeeze.get_value()) / 2.0 + 0.65),
                pz_c + UP * ((1.50 - 0.42 * squeeze.get_value()) / 2.0 + 0.04),
                buff=0, color=C_HOT, stroke_width=4, tip_length=0.16,
            ),
            Arrow(
                pz_c + DOWN * ((1.50 - 0.42 * squeeze.get_value()) / 2.0 + 0.65),
                pz_c + DOWN * ((1.50 - 0.42 * squeeze.get_value()) / 2.0 + 0.04),
                buff=0, color=C_HOT, stroke_width=4, tip_length=0.16,
            ),
        ))
        # Заряды + / − сидят СТРОГО на внутренней кромке верхней и нижней граней кристалла!
        q_charges = always_redraw(lambda: VGroup(
            Text("+  +  +", font_size=17, color=C_RED, weight=BOLD).move_to(
                pz_c + UP * ((1.50 - 0.42 * squeeze.get_value()) / 2.0 - 0.18)
            ),
            Text("−  −  −", font_size=17, color=C_BLUE, weight=BOLD).move_to(
                pz_c + DOWN * ((1.50 - 0.42 * squeeze.get_value()) / 2.0 - 0.18)
            ),
        ))
        pz_mode1 = self.rich("Прямой эффект: сила F → заряд Q", size=15, color=C_GOLD, bold=True).move_to([3.35, 2.38, 0])
        pz_mode2 = self.rich("Обратный эффект: поле E → деформация", size=15, color=C_GREEN, bold=True).move_to(pz_mode1)

        piezo_box = self.make_pill(
            "Пьезоэлектрики (кварц, LiNbO<sub>3</sub>)",
            "• Прямой: деформация → поляризация (датчики)\n• Обратный: напряжение → деформация (актюаторы, ВЧ)",
            accent=C_TEAL, width=5.9, bsize=13,
        ).move_to([3.35, -2.25, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), Create(ax_f), FadeIn(xf, yf), run_time=1.0)
        self.play(Create(hyst_loop), FadeIn(ferro_box, shift=UP * 0.12), run_time=2.4)

        # Прямой пьезоэффект: стрелки давят точно в грани, внутри граней появляются + и −
        self.play(FadeIn(pz_mob, pz_mode1, piezo_box, f_arrows), run_time=1.1)
        self.play(squeeze.animate.set_value(0.82), FadeIn(q_charges), run_time=1.3)
        self.wait(0.5)
        # Обратный пьезоэффект: снимаем механическую силу F, подаём поле -> кристалл растягивается с зарядами на гранях!
        self.play(FadeOut(f_arrows), ReplacementTransform(pz_mode1, pz_mode2), squeeze.animate.set_value(-0.65), run_time=1.5)
        self.play(squeeze.animate.set_value(0.0), run_time=0.8)
        self.wait_rest(t0, dur)
        self.clear_all()
