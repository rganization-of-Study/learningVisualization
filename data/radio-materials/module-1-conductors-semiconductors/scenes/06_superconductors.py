"""Фрагмент 06: Сверхпроводники: НТСП и ВТСП."""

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
    "title": "Сверхпроводники: НТСП и ВТСП",
    "summary": "Скачок удельного сопротивления до нуля, порог жидкого азота 77 К, составы НТСП и ВТСП.",
    "narration": "Сверхпроводники — это материалы, у которых ниже критической температуры сопротивление скачком падает до нуля. Низкотемпературные сплавы на основе ниобия — ниобий-титан, ниобий три олово и ванадий три галлий — требуют гелия. Высокотемпературные сверхпроводники переходят в это состояние выше семидесяти семи кельвинов, уже в жидком азоте. Обычно это оксидные керамики: иттрий-бариевая на девяносто два кельвина и ртутная на сто тридцать пять кельвинов. Их используют в сверхпроводящих магнитах, токоведущих элементах и квантово-интерференционных детекторах."
}


class Superconductors(Scene):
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
        t0, dur = self.start_audio("s2_03", fallback=20.0)
        title = self.make_title("Сверхпроводники: скачок ρ → 0 и порог 77 К", C_CR)

        ax = Axes(
            x_range=[0, 160, 20], y_range=[0, 10, 2],
            x_length=9.8, y_length=4.4,
            axis_config={"include_tip": True, "color": C_MUTED, "stroke_width": 2, "include_numbers": True, "font_size": 15},
        ).move_to([-0.2, -0.40, 0])
        xl = Text("Температура T, К", font_size=16, color=C_TEXT).next_to(ax.x_axis, DOWN, buff=0.32).align_to(ax.x_axis, RIGHT)
        yl = MathTex(r"\rho", font_size=30, color=C_GOLD).next_to(ax.y_axis, UP, buff=0.12)

        n2_line = DashedLine(ax.c2p(77, 0), ax.c2p(77, 9.6), color=C_NI, stroke_width=2.5)
        n2_lbl = self.rich("Жидкий азот\n<b>77 К</b>", size=14, color=C_NI, align=ORIGIN).next_to(n2_line, UP, buff=0.06)

        temp_t = ValueTracker(155.0)

        def rho_ht(T):
            return 0.04 if T <= 92.0 else 5.2 + 0.055 * (T - 92.0)

        def rho_lt(T):
            return 0.04 if T <= 18.0 else 2.2 + 0.032 * (T - 18.0)

        def build_curve(fn, col, tc, tmax=155.0):
            cur = temp_t.get_value()
            if tmax - cur < 0.4:
                return VGroup(Dot(ax.c2p(tmax, fn(tmax)), color=col, radius=0.08))
            ts = np.linspace(tmax, cur, 140)
            # Вставляем точные точки вокруг скачка T_c, чтобы ступенька была идеально вертикальной
            if cur < tc < tmax:
                ts = np.sort(np.unique(np.concatenate([ts, [tc + 0.05, tc - 0.05]])))[::-1]
            pts = [ax.c2p(t, fn(t)) for t in ts]
            curve = VMobject(color=col, stroke_width=3.6).set_points_as_corners(pts)
            dot = Dot(pts[-1], color=col, radius=0.08)
            return VGroup(curve, dot)

        ht_mob = always_redraw(lambda: build_curve(rho_ht, C_CR, 92.0))
        lt_mob = always_redraw(lambda: build_curve(rho_lt, C_HOT, 18.0))
        cool_bar = always_redraw(lambda: DashedLine(ax.c2p(temp_t.get_value(), 0), ax.c2p(temp_t.get_value(), 9.4), color=C_GOLD, stroke_width=1.6).set_opacity(0.6))
        cool_lbl = always_redraw(lambda: Text(f"T = {int(temp_t.get_value())} К", font_size=18, color=C_GOLD, weight=BOLD).move_to([5.4, 2.50, 0]))

        lbl_ht = self.rich("<b>ВТСП (T<sub>c</sub> > 77 К)</b>\nYBa<sub>2</sub>Cu<sub>3</sub>O<sub>7−δ</sub> (92 К)\nHg-керамика (135 К)", size=14, color=C_CR).move_to(ax.c2p(124, 2.7))
        lbl_lt = self.rich("<b>НТСП (жидкий гелий)</b>\nNb–Ti, Nb<sub>3</sub>Sn, V<sub>3</sub>Ga, Nb<sub>3</sub>Ge", size=14, color=C_HOT).move_to(ax.c2p(42, 6.2))
        use_t = self.rich("Применение: сверхпроводящие магниты, токоведущие элементы, квантовые детекторы", size=14, color=C_MUTED).move_to([0, -3.40, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), Create(ax), FadeIn(xl, yl), run_time=1.0)
        self.play(Create(n2_line), FadeIn(n2_lbl), run_time=0.8)
        self.add(ht_mob, lt_mob, cool_bar, cool_lbl)

        # 1) Охлаждаем точно до 92.1 К -> мгновенный обрыв ВТСП + Flash ровно в точке скачка!
        self.play(temp_t.animate.set_value(92.2), run_time=2.5, rate_func=linear)
        self.play(temp_t.animate.set_value(91.5), Flash(ax.c2p(92, 0.04), color=C_CR, line_length=0.22), FadeIn(lbl_ht), run_time=0.8)

        # 2) Охлаждаем точно до 18.2 К -> мгновенный обрыв НТСП + Flash ровно в точке скачка!
        self.play(temp_t.animate.set_value(18.2), run_time=2.7, rate_func=linear)
        self.play(temp_t.animate.set_value(17.5), Flash(ax.c2p(18, 0.04), color=C_HOT, line_length=0.22), FadeIn(lbl_lt), run_time=0.8)
        self.play(temp_t.animate.set_value(4.0), FadeOut(cool_bar), FadeIn(use_t), run_time=0.8)
        self.wait_rest(t0, dur)
        self.clear_all()
