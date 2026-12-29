"""Фрагмент 01: ВЧ-ферриты: технология и компромисс μ(f)."""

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
C_SOFT = "#38BDF8"
C_HARD = "#F87171"
C_EKB = "#A78BFA"
C_PASS = "#34D399"
C_CONN = "#2DD4BF"
C_ACT = "#FB923C"
C_GOLD = "#FACC15"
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
    "title": "ВЧ-ферриты: технология и компромисс μ(f)",
    "summary": "Четыре этапа керамической технологии, зависимость проницаемости от частоты и декодер 2000НМ1.",
    "narration": "На высоких частотах металлы сильно греются вихревыми токами. Поэтому применяют ферриты — оксидные материалы с некомпенсированным антиферромагнетизмом и высоким сопротивлением. Керамические ферриты получают в четыре этапа: измельчение оксидов, предварительный обжиг, формование и спекание. Окончательное спекание проходит при температуре около тысячи четырёхсот градусов. Главный закон высокочастотных ферритов — компромисс между проницаемостью и предельной частотой. В марках первое число показывает начальную проницаемость, а буквы — тип и диапазон. Марганец-цинковый феррит двадцать тысяч эн эм имеет огромную проницаемость, но работает лишь до десяти килогерц. Термостабильный две тысячи эн эм один работает до половины мегагерца. Высокочастотные ферриты двести вэ чэ и девять вэ чэ снижают проницаемость до десятков. Зато они работают до двухсот пятидесяти мегагерц с точкой Кюри до пятисот градусов и высоким сопротивлением."
}


class HighFreqFerrites(Scene):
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

    def make_title(self, text: str, accent=C_SOFT) -> VGroup:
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
        accent=C_SOFT,
        width: float = 5.8,
        bsize: int = 13,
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
        token_size: int = 23,
        max_w: float = 12.2,
        max_h: float = 2.05,
    ) -> tuple[VGroup, VGroup]:
        pills = VGroup()
        labels_pre = []
        for tok, desc, col in parts:
            t = self.rich(tok, size=token_size, color=C_TEXT, bold=True)
            b = RoundedRectangle(
                width=max(0.58, t.width + 0.28),
                height=0.58,
                corner_radius=0.10,
                color=col,
                fill_color=col,
                fill_opacity=0.20,
                stroke_width=2.2,
            )
            pills.add(VGroup(b, t))
            labels_pre.append(self.rich(desc, size=13, color=col, bold=True, align=ORIGIN))

        x_centers = [0.0]
        for i in range(1, len(parts)):
            min_dx = (pills[i - 1].width + pills[i].width) / 2.0 + 0.18
            if i >= 2:
                same_side_need = (labels_pre[i - 2].width + labels_pre[i].width) / 2.0 + 0.26
                cur_prev_gap = x_centers[i - 1] - x_centers[i - 2]
                min_dx = max(min_dx, same_side_need - cur_prev_gap)
            x_centers.append(x_centers[-1] + min_dx)

        mid_x = (x_centers[0] + x_centers[-1]) / 2.0
        for pl, xc in zip(pills, x_centers):
            pl.move_to([xc - mid_x, 0.0, 0.0])

        callouts = VGroup()
        for idx, ((_, _, col), pl, lb) in enumerate(zip(parts, pills, labels_pre)):
            direction = DOWN if idx % 2 == 0 else UP
            br = Brace(pl, direction=direction, color=col, buff=0.05)
            lb.next_to(br, direction, buff=0.07)
            callouts.add(VGroup(br, lb))

        full = VGroup(pills, callouts)
        if full.width > max_w and full.width > 0:
            full.scale(max_w / full.width)
        if full.height > max_h and full.height > 0:
            full.scale(max_h / full.height)
        return pills, callouts

    def construct(self):
        t0, dur = self.start_audio("m3_s1_02", fallback=30.0)
        title = self.make_title("ВЧ-ферриты: 4 этапа керамики и закон компромисса μ(f)", C_SOFT)

        steps_txt = [
            "1. Измельчение и смешивание оксидов",
            "2. Предварительный обжиг",
            "3. Формование в пресс-формах",
            "4. Спекание при t ≈ 1400 °C",
        ]
        st_mobs = VGroup()
        for i, st in enumerate(steps_txt):
            col = C_ACT if i == 3 else C_SOFT
            b = RoundedRectangle(width=5.8, height=0.46, corner_radius=0.08, color=col, fill_color=C_PANEL, fill_opacity=0.94, stroke_width=1.6)
            t = self.rich(st, size=13, color=col if i == 3 else C_TEXT, bold=(i == 3)).move_to(b.get_left() + RIGHT * 0.16, aligned_edge=LEFT)
            st_mobs.add(VGroup(b, t))
        st_mobs.arrange(DOWN, buff=0.10).move_to([-3.35, 1.15, 0])

        p_f, c_f = self.make_decoder([
            ("2000", "μ<sub>нач</sub> ≈ 2000", C_SOFT),
            ("НМ", "НЧ / Mn–Zn", C_PASS),
            ("1", "Термостаб.", C_GOLD),
        ], token_size=22, max_w=5.8, max_h=1.85)
        dec_f = VGroup(p_f, c_f).move_to([-3.35, -1.55, 0])
        f_note = self.rich("9ВЧ: μ<sub>нач</sub>≈10 · ВЧ (Ni–Zn) · f<sub>кр</sub> до 250 МГц · ρ до 10<sup>7</sup> Ом·м", size=12, color=C_GOLD).move_to([-3.35, -2.95, 0])

        # Справа: анимированный график компромисса μ_нач(f_кр) с живым бегунком и разведёнными выносками!
        ax = Axes(
            x_range=[0, 10, 2], y_range=[0, 10, 2],
            x_length=5.6, y_length=4.1,
            axis_config={"include_tip": True, "color": C_MUTED, "stroke_width": 2},
        ).move_to([3.3, -0.30, 0])
        xl = self.rich("f<sub>кр</sub>, T<sub>К</sub>, ρ →", size=14, color=C_GOLD, bold=True).next_to(ax.x_axis, DOWN, buff=0.14).align_to(ax.x_axis, RIGHT)
        yl = self.rich("μ<sub>нач</sub>", size=16, color=C_SOFT, bold=True).next_to(ax.y_axis, UP, buff=0.10)

        def f_mu(x):
            return 8.8 * np.exp(-0.34 * x) + 0.40

        scan_x = ValueTracker(0.45)
        dyn_curve = always_redraw(lambda: VGroup(
            ax.plot(f_mu, x_range=[0.4, max(0.45, scan_x.get_value())], color=C_SOFT, stroke_width=3.4),
            DashedLine(ax.c2p(scan_x.get_value(), 0), ax.c2p(scan_x.get_value(), f_mu(scan_x.get_value())), color=C_GOLD, stroke_width=1.4).set_opacity(0.55),
            Dot(ax.c2p(scan_x.get_value(), f_mu(scan_x.get_value())), color=C_GOLD, radius=0.08),
        ))

        # Математически разведённые метки (0 пересечений друг с другом и с кривой!)
        marks_cfg = [
            (0.8, 3.6, 8.2, "<b>20000НМ</b> · 10 кГц (НЧ)", C_SOFT),
            (3.0, 5.8, 5.7, "<b>2000НМ1</b> · 0,5 МГц", C_PASS),
            (5.8, 7.3, 3.6, "<b>200ВЧ</b> · 20 МГц", C_ACT),
            (8.8, 7.6, 1.9, "<b>9ВЧ</b> · 250 МГц · 500 °C", C_GOLD),
        ]
        callouts = []
        for xv, lx, ly, txt, col in marks_cfg:
            pt = ax.c2p(xv, f_mu(xv))
            d = Dot(pt, color=col, radius=0.085)
            lb = self.rich(txt, size=12, color=col).move_to(ax.c2p(lx, ly))
            if lb.get_right()[0] > 6.55:
                lb.shift(LEFT * (lb.get_right()[0] - 6.55))
            lead = Line(pt, lb.get_left() + LEFT * 0.04 if lx > xv else lb.get_bottom() + DOWN * 0.04, color=col, stroke_width=1.4)
            callouts.append((xv, pt, col, VGroup(d, lead, lb)))

        self.play(FadeIn(title, shift=DOWN * 0.1), LaggedStart(*[FadeIn(s, shift=RIGHT * 0.15) for s in st_mobs], lag_ratio=0.18), run_time=2.0)
        self.play(Create(ax), FadeIn(xl, yl), run_time=0.9)
        self.add(dyn_curve)

        # Бегунок плавно спускается по кривой и по очереди открывает 4 марки!
        for xv, pt, col, grp in callouts:
            self.play(scan_x.animate.set_value(xv), run_time=1.05, rate_func=linear)
            self.play(Flash(pt, color=col, line_length=0.16, num_lines=8), FadeIn(grp), run_time=0.50)

        self.play(FadeIn(p_f), LaggedStart(*[FadeIn(x) for x in c_f], lag_ratio=0.18), FadeIn(f_note), run_time=2.0)
        self.wait_rest(t0, dur)
        self.clear_all()
