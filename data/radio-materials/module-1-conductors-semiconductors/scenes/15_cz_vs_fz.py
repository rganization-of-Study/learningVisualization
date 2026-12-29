"""Фрагмент 15: Выращивание кремния: Чохральский и БЗП."""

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
    "title": "Выращивание кремния: Чохральский и БЗП",
    "summary": "Сравнение метода Чохральского и бестигельной зонной плавки по содержанию кислорода.",
    "narration": "Монокристаллы кремния выращивают двумя основными методами. В методе Чохральского затравку опускают в расплав в кварцевом вкладыше в графитовом тигле. Затем кристалл плавно вытягивают вверх при встречном вращении тигля и штока. Метод даёт высокое качество, но кварцевый вкладыш частично растворяется и загрязняет кристалл кислородом. Чтобы получить сверхчистый кремний без кислорода, применяют бестигельную зонную плавку. Высокочастотный индуктор создаёт узкую расплавленную зону, через которую проходит поликристаллический стержень. Внизу растёт чистый монокристалл, а примеси оттесняются в верхнюю часть слитка."
}


class CzochralskiVsFloatZone(Scene):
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
        t0, dur = self.start_audio("s5_02", fallback=22.0)
        title = self.make_title("Монокристаллы Si: Чохральский vs Бестигельная зонная плавка", C_HOT)

        # --- СЛЕВА: ЧОХРАЛЬСКИЙ ---
        cz_x = -3.35
        cz_head = self.rich("Метод Чохральского (вытягивание из расплава)", size=15, color=C_HOT, bold=True).move_to([cz_x, 2.30, 0])
        cruc_out = VGroup(
            Line([cz_x - 1.35, -0.30, 0], [cz_x - 1.35, -1.65, 0], color=C_FE, stroke_width=6),
            Line([cz_x - 1.35, -1.65, 0], [cz_x + 1.35, -1.65, 0], color=C_FE, stroke_width=6),
            Line([cz_x + 1.35, -1.65, 0], [cz_x + 1.35, -0.30, 0], color=C_FE, stroke_width=6),
        )
        quartz = VGroup(
            Line([cz_x - 1.22, -0.34, 0], [cz_x - 1.22, -1.52, 0], color=C_NI, stroke_width=3.5),
            Line([cz_x - 1.22, -1.52, 0], [cz_x + 1.22, -1.52, 0], color=C_NI, stroke_width=3.5),
            Line([cz_x + 1.22, -1.52, 0], [cz_x + 1.22, -0.34, 0], color=C_NI, stroke_width=3.5),
        )
        melt = Rectangle(width=2.36, height=0.86, color=C_HOT, fill_color=C_HOT, fill_opacity=0.68, stroke_width=0).move_to([cz_x, -1.06, 0])
        bot_shaft = Line([cz_x, -1.68, 0], [cz_x, -2.35, 0], color=C_AL, stroke_width=5)
        w2_lbl = MathTex(r"\omega_2", font_size=22, color=C_AL).next_to(bot_shaft, RIGHT, buff=0.14)

        pull_h = ValueTracker(0.05)
        ingot_mob = always_redraw(lambda: VGroup(
            Rectangle(width=0.82, height=pull_h.get_value(), color=C_MN, fill_color=C_MN, fill_opacity=0.60, stroke_width=2.2)
            .align_to(melt.get_top(), DOWN).set_x(cz_x),
            Rectangle(width=0.22, height=0.35, color=C_GOLD, fill_color=C_GOLD, fill_opacity=0.85, stroke_width=1.5)
            .move_to([cz_x, melt.get_top()[1] + pull_h.get_value() + 0.175, 0]),
            Line([cz_x, melt.get_top()[1] + pull_h.get_value() + 0.35, 0], [cz_x, 1.85, 0], color=C_AL, stroke_width=4),
        ))
        w1_lbl = MathTex(r"\omega_1", font_size=22, color=C_GOLD).move_to([cz_x + 0.45, 1.65, 0])

        o2_dots = VGroup(*[Dot([cz_x - 1.15, -0.8 - k * 0.28, 0], radius=0.06, color=C_RED) for k in range(3)])
        cz_note = self.rich("Минус: загрязнение O<sub>2</sub> из кварцевого тигля", size=14, color=C_RED, bold=True).move_to([cz_x, -2.85, 0])

        # --- СПРАВА: БЕСТИГЕЛЬНАЯ ЗОННАЯ ПЛАВКА ---
        fz_x = 3.35
        fz_head = self.rich("Бестигельная зонная плавка (без кислорода)", size=15, color=C_CR, bold=True).move_to([fz_x, 2.30, 0])
        fz_prog = ValueTracker(0.15)
        rod_top_y = 1.65
        rod_h = 3.20

        fz_rod = always_redraw(lambda: VGroup(
            Rectangle(width=0.95, height=max(0.1, rod_h * fz_prog.get_value()), color=C_CR, fill_color=C_CR, fill_opacity=0.45, stroke_width=2.2)
            .align_to([fz_x, rod_top_y - rod_h, 0], DOWN).set_x(fz_x),
            Rectangle(width=0.95, height=max(0.1, rod_h * (1.0 - fz_prog.get_value())), color=C_FE, fill_color=C_FE, fill_opacity=0.40, stroke_width=2.0)
            .align_to([fz_x, rod_top_y, 0], UP).set_x(fz_x),
            RoundedRectangle(width=0.80, height=0.42, corner_radius=0.14, color=C_HOT, fill_color=C_HOT, fill_opacity=0.85, stroke_width=2)
            .move_to([fz_x, (rod_top_y - rod_h) + rod_h * fz_prog.get_value(), 0]),
            Ellipse(width=1.45, height=0.32, color=C_GOLD, stroke_width=3.5)
            .move_to([fz_x, (rod_top_y - rod_h) + rod_h * fz_prog.get_value(), 0]),
        ))
        fz_lbl_ind = always_redraw(lambda: self.rich("ВЧ-индуктор\n+ расплав", size=13, color=C_GOLD).move_to([fz_x + 1.65, (rod_top_y - rod_h) + rod_h * fz_prog.get_value(), 0]))
        fz_note = self.rich("Примеси оттесняются вверх · минимум O<sub>2</sub>", size=14, color=C_CR, bold=True).move_to([fz_x, -2.85, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(cz_head, cruc_out, quartz, melt, bot_shaft, w2_lbl, ingot_mob, w1_lbl), run_time=1.2)
        self.play(pull_h.animate.set_value(1.45), run_time=3.1, rate_func=linear)
        self.play(FadeIn(o2_dots), run_time=0.4)
        self.play(*[d.animate.shift(RIGHT * 0.85 + UP * 0.15) for d in o2_dots], FadeIn(cz_note), run_time=1.3)

        self.play(FadeIn(fz_head, fz_rod, fz_lbl_ind), run_time=1.0)
        self.play(fz_prog.animate.set_value(0.82), run_time=3.5, rate_func=linear)
        self.play(FadeIn(fz_note), run_time=0.8)
        self.wait_rest(t0, dur)
        self.clear_all()
