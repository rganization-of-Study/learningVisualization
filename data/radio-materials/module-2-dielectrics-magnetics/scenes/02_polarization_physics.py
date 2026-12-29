"""Фрагмент 02: Механизмы поляризации диэлектриков."""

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
    "title": "Механизмы поляризации диэлектриков",
    "summary": "Электронная, ионная, дипольно-релаксационная, миграционная и спонтанная поляризация.",
    "narration": "Поведение диэлектрика в поле определяет механизм его поляризации. Электронная поляризация возникает мгновенно во всех веществах за счёт смещения электронных облаков и почти без потерь. Ионная поляризация характерна для ионных кристаллов: катионы и анионы смещаются навстречу друг другу. В полярных диэлектриках действует дипольно-релаксационная поляризация. Готовые диполи разворачиваются по полю, сталкиваются с тепловым движением, отстают на высоких частотах и греют материал. В неоднородных материалах добавляется миграционная поляризация, а в сегнетоэлектриках — спонтанная поляризация доменов."
}


class PolarizationMechanisms(Scene):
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
        t0, dur = self.start_audio("m2_s1_03", fallback=22.0)
        title = self.make_title("Механизмы поляризации диэлектриков в поле E", C_GOLD)

        # Общая верхняя стрелка внешнего электрического поля E (включается синхронно!)
        e_val = ValueTracker(0.0)  # 0 -> 1 (включение поля E слева направо)
        e_banner = always_redraw(lambda: VGroup(
            Arrow([-2.2, 2.22, 0], [-2.2 + 4.4 * max(0.18, e_val.get_value()), 2.22, 0], color=C_GOLD, stroke_width=4, tip_length=0.20)
            .set_opacity(min(1.0, e_val.get_value() * 3.0)),
            self.rich("Внешнее поле E →" if e_val.get_value() > 0.1 else "Поле E = 0", size=16, color=C_GOLD if e_val.get_value() > 0.1 else C_MUTED, bold=True)
            .move_to([0, 2.52, 0]),
        ))

        # 3 живых окна: 1) Электронная  2) Ионная  3) Дипольно-релаксационная
        xs = [-4.2, 0.0, 4.2]
        cards = VGroup()
        titles_p = [
            ("1. Электронная", "Смещение e<sup>−</sup>-облака\nмгновенна, без потерь", C_BLUE),
            ("2. Ионная", "Сдвиг ионов (+) и (−)\nионные кристаллы", C_TEAL),
            ("3. Дипольная", "Разворот диполей по E\nпотери и нагрев на ВЧ!", C_HOT),
        ]
        for x, (h, b, col) in zip(xs, titles_p):
            bg = RoundedRectangle(width=3.85, height=3.85, corner_radius=0.14, color=col, stroke_width=1.8, fill_color=C_PANEL, fill_opacity=0.92).move_to([x, -0.20, 0])
            th = self.rich(h, size=17, color=col, bold=True).move_to(bg.get_top() + DOWN * 0.34)
            tb = self.rich(b, size=13, color=C_TEXT, align=ORIGIN).move_to(bg.get_bottom() + UP * 0.48)
            cards.add(VGroup(bg, th, tb))

        # --- 1) Электронная: ядро (+) в центре, электронное облако смещается ВЛЕВО против E ---
        c1 = np.array([xs[0], -0.10, 0])
        el_mob = always_redraw(lambda: VGroup(
            Circle(radius=0.72, color=C_BLUE, fill_color=C_BLUE, fill_opacity=0.22, stroke_width=2.5)
            .move_to(c1 + LEFT * (0.34 * e_val.get_value())),
            Circle(radius=0.18, color=C_RED, fill_color=C_RED, fill_opacity=0.9, stroke_width=0).move_to(c1 + RIGHT * (0.08 * e_val.get_value())),
            Text("+", font_size=18, color=C_TEXT, weight=BOLD).move_to(c1 + RIGHT * (0.08 * e_val.get_value())),
            Text("−", font_size=22, color=C_BLUE, weight=BOLD).move_to(c1 + LEFT * (0.50 + 0.25 * e_val.get_value())),
        ))

        # --- 2) Ионная: 2x2 решётка (+) и (−), при поле (+) едут вправо, (−) влево ---
        c2 = np.array([xs[1], -0.10, 0])
        ion_mob = always_redraw(lambda: VGroup(*[
            VGroup(
                Circle(
                    radius=0.22,
                    color=C_RED if (i + j) % 2 == 0 else C_BLUE,
                    fill_color=C_RED if (i + j) % 2 == 0 else C_BLUE,
                    fill_opacity=0.78, stroke_width=1.8,
                ),
                Text("+" if (i + j) % 2 == 0 else "−", font_size=18, color=C_TEXT, weight=BOLD),
            ).move_to(
                c2
                + np.array([(-0.62 + i * 1.24), (-0.48 + j * 0.96), 0])
                + RIGHT * ((0.22 if (i + j) % 2 == 0 else -0.22) * e_val.get_value())
            )
            for i in range(2) for j in range(2)
        ]))

        # --- 3) Дипольная: 4 хаотичных диполя поворачиваются вдоль E! ---
        c3 = np.array([xs[2], -0.10, 0])
        init_angles = [2.1, -1.7, 2.7, -2.3]
        dip_offsets = [(-0.75, 0.45), (0.75, 0.45), (-0.75, -0.45), (0.75, -0.45)]

        def make_dipoles():
            g = VGroup()
            a = e_val.get_value()
            for (dx, dy), ang0 in zip(dip_offsets, init_angles):
                ang = ang0 * (1.0 - a)  # плавно разворачивается к 0 (вправо, по полю!)
                center = c3 + np.array([dx, dy, 0])
                v = 0.34 * np.array([np.cos(ang), np.sin(ang), 0])
                g.add(
                    Line(center - v, center + v, color=C_HOT, stroke_width=3.5),
                    Dot(center - v, radius=0.11, color=C_BLUE),
                    Dot(center + v, radius=0.11, color=C_RED),
                )
            return g

        dip_mob = always_redraw(make_dipoles)

        # Нижняя строка: миграционная и спонтанная
        foot = self.rich(
            "Также:  <b>4. Миграционная</b> (накопление зарядов на границах неоднородностей)   ·   "
            "<b>5. Спонтанная</b> (домены сегнетоэлектриков)",
            size=14, color=C_MUTED,
        ).move_to([0, -2.90, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(cards, e_banner, el_mob, ion_mob, dip_mob), run_time=1.3)
        self.wait(0.8)
        # Включаем электрическое поле E: все три механизма оживают!
        self.play(e_val.animate.set_value(1.0), run_time=3.2, rate_func=smooth)
        self.wait(0.7)
        # Переменное поле: переполюсовка диполей и облака
        self.play(e_val.animate.set_value(0.25), run_time=1.4)
        self.play(e_val.animate.set_value(1.0), FadeIn(foot, shift=UP * 0.1), run_time=1.6)
        self.wait_rest(t0, dur)
        self.clear_all()
