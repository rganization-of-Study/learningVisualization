"""Фрагмент 16: Электронные датчики."""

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
    "title": "Электронные датчики",
    "summary": "Структурная схема преобразования энергий, передаточная характеристика с насыщением и классификация.",
    "narration": "Электронный датчик — средство измерений, вырабатывающее измерительный сигнал для передачи и обработки. Внутри датчика внешнее воздействие воспринимает чувствительный элемент. Затем преобразователь физической величины формирует выходной электрический сигнал. Выделяют четыре основные характеристики датчика: чувствительность, время преобразования, погрешность и частотный диапазон. Чувствительность равна отношению изменения выходного сигнала к изменению входной величины. Дополнительно нормируют диапазоны входа и выхода, а также область насыщения. В области насыщения дальнейший рост воздействия уже не увеличивает выходной сигнал. Датчики делят на прямого действия и составные, пассивные и активные, абсолютные и относительные. А электрические датчики неэлектрических величин делят на генераторные и параметрические."
}


class ElectronicSensors(Scene):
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
        t0, dur = self.start_audio("m3_s6_02", fallback=28.0)
        title = self.make_title("Электронные датчики: структура, насыщение и классификация", C_CONN)

        b_in = self.rich("Внешнее\nвоздействие\n(e<sub>1</sub>)", size=13, color=C_GOLD, bold=True, align=ORIGIN)
        b_ce = VGroup(RoundedRectangle(width=2.2, height=0.86, corner_radius=0.10, color=C_CONN, fill_color=C_PANEL, fill_opacity=0.95), self.rich("ЧЭ\n(преобр. 1)", size=13, color=C_CONN, bold=True, align=ORIGIN))
        b_p2 = VGroup(RoundedRectangle(width=2.2, height=0.86, corner_radius=0.10, color=C_SOFT, fill_color=C_PANEL, fill_opacity=0.95), self.rich("Преобр. 2\n(e<sub>2</sub> → e<sub>3</sub>)", size=13, color=C_SOFT, bold=True, align=ORIGIN))
        b_out = self.rich("Выходной\nэл. сигнал", size=13, color=C_PASS, bold=True, align=ORIGIN)
        chain = VGroup(b_in, b_ce, b_p2, b_out).arrange(RIGHT, buff=0.95).move_to([0.0, 1.85, 0])
        ar1 = Arrow(b_in.get_right(), b_ce.get_left(), buff=0.10, color=C_GOLD, stroke_width=2.6, tip_length=0.14)
        ar2 = Arrow(b_ce.get_right(), b_p2.get_left(), buff=0.10, color=C_CONN, stroke_width=2.6, tip_length=0.14)
        ar3 = Arrow(b_p2.get_right(), b_out.get_left(), buff=0.10, color=C_PASS, stroke_width=2.6, tip_length=0.14)
        sensor_frame = DashedVMobject(RoundedRectangle(width=5.8, height=1.22, corner_radius=0.14, color=C_MUTED, stroke_width=1.6)).move_to(VGroup(b_ce, b_p2).get_center())
        sf_lbl = Text("Датчик", font_size=12, color=C_MUTED).next_to(sensor_frame, UP, buff=0.05)

        # График передаточной функции: sens_t и sat_t строго ВНЕ кривой (0 наездов!)
        ax = Axes(
            x_range=[0, 10, 2], y_range=[0, 6, 2],
            x_length=5.2, y_length=2.85,
            axis_config={"include_tip": True, "color": C_MUTED, "stroke_width": 1.8},
        ).move_to([-3.3, -1.45, 0])
        xl = Text("Вход X", font_size=13, color=C_GOLD, weight=BOLD).next_to(ax.x_axis, DOWN, buff=0.10).align_to(ax.x_axis, RIGHT)
        yl = Text("Выход Y", font_size=13, color=C_PASS, weight=BOLD).next_to(ax.y_axis, UP, buff=0.06)

        tf_curve = ax.plot(lambda x: 4.8 * np.tanh(0.38 * x), x_range=[0.0, 9.5], color=C_CONN, stroke_width=3.5)
        # Зона насыщения строго от x=6.2 до x=9.5
        sat_left = ax.c2p(6.2, 0)[0]
        sat_right = ax.c2p(9.5, 0)[0]
        sat_top = ax.c2p(0, 5.2)[1]
        sat_bot = ax.c2p(0, 0)[1]
        sat_zone = Rectangle(width=sat_right - sat_left, height=sat_top - sat_bot, color=C_HARD, fill_color=C_HARD, fill_opacity=0.14, stroke_width=1.4).move_to([(sat_left + sat_right) / 2, (sat_top + sat_bot) / 2, 0])
        # Подписи в абсолютно свободных квадрантах (при x=1.7 кривая=2.73, sens_t на y=4.7; при x=7.9 кривая=4.78, sat_t на y=2.2)
        sens_t = self.rich("Чувствит.\nS = ΔY/ΔX", size=12, color=C_GOLD, bold=True, align=ORIGIN).move_to(ax.c2p(1.8, 4.75))
        sens_lead = Line(sens_t.get_bottom() + DOWN * 0.04, ax.c2p(1.8, 4.8 * np.tanh(0.38 * 1.8)), color=C_GOLD, stroke_width=1.3)
        sat_t = self.rich("Насыщение\n(ΔY ≈ 0)", size=12, color=C_HARD, bold=True, align=ORIGIN).move_to(ax.c2p(7.85, 2.15))

        c_sen = self.make_pill(
            "4 основные характеристики и классификация",
            "• <b>Характеристики:</b> 1) чувствительность; 2) время преобразования;\n"
            "  3) погрешность; 4) частотный диапазон (+ диапазоны X/Y, насыщение)\n"
            "• <b>По построению:</b> прямого действия и составные\n"
            "• <b>По энергии:</b> пассивные (без питания) и активные (с питанием)\n"
            "• <b>По отсчёту:</b> абсолютные и относительные\n"
            "• <b>Электрические:</b> генераторные / параметрические; пропорц., релейные...",
            accent=C_CONN, width=6.1, bsize=11,
        ).move_to([3.25, -1.45, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(sensor_frame, sf_lbl, b_in), run_time=0.9)
        self.play(GrowArrow(ar1), FadeIn(b_ce), run_time=0.7)
        self.play(GrowArrow(ar2), FadeIn(b_p2), run_time=0.7)
        self.play(GrowArrow(ar3), FadeIn(b_out), run_time=0.7)
        # Волна сигнала аккуратно проходит ПО СТРЕЛКАМ и ПОДСВЕЧИВАЕТ БЛОКИ (не режет текст!)
        self.play(ShowPassingFlash(ar1.copy().set_stroke(WHITE, width=5), time_width=0.6), Indicate(b_ce[0], color=C_GOLD, scale_factor=1.05), run_time=0.65)
        self.play(ShowPassingFlash(ar2.copy().set_stroke(WHITE, width=5), time_width=0.6), Indicate(b_p2[0], color=C_GOLD, scale_factor=1.05), run_time=0.65)
        self.play(ShowPassingFlash(ar3.copy().set_stroke(WHITE, width=5), time_width=0.6), Indicate(b_out, color=C_PASS, scale_factor=1.08), run_time=0.65)

        self.play(Create(ax), FadeIn(xl, yl), Create(tf_curve), Create(sens_lead), FadeIn(sens_t), run_time=1.8)
        self.play(FadeIn(sat_zone, sat_t), FadeIn(c_sen, shift=LEFT * 0.15), run_time=1.4)
        self.wait_rest(t0, dur)
        self.clear_all()
