"""Фрагмент 08: Резисторы: параметры, маркировка и УГО."""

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
    "title": "Резисторы: параметры, маркировка и УГО",
    "summary": "Десять параметров, декодер полного обозначения Р1-12 и условные обозначения по ГОСТ.",
    "narration": "Резисторы характеризуют десятью основными параметрами. Сначала идут номинальное сопротивление из рядов от йе три до йе сто девяносто два, допуск и мощность рассеяния. Затем предельное напряжение как корень из произведения мощности на сопротивление и уровень тепловых шумов. Дополняют список температурный коэффициент сопротивления, максимальная частота, температуры, старение и коэффициент напряжения. В сокращённом обозначении буквы задают тип: эр — постоянный, эр пэ — переменный, тэ эр — терморезистор, вэ эр — варистор. Старая система обозначений начиналась с буквы эс. Цифра один означает непроволочное исполнение, два — проволочное, далее идёт номер разработки. В полном обозначении эр один двенадцать добавляются мощность, номинал, допуск, группа тэ ка эс и технические условия. На схемах по госту базовый прямоугольник дополняют отводами, стрелкой регулировки, штрихом подстройки или знаком нелинейности."
}


class ResistorsParamsMarksUgo(Scene):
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
        t0, dur = self.start_audio("m3_s3_03", fallback=32.0)
        title = self.make_title("Резисторы: 10 параметров, маркировка и УГО (ГОСТ 2.728-74)", C_PASS)

        p_r, c_r = self.make_decoder([
            ("Р", "Пост.\n(РП,ТР,ВР)", C_PASS),
            ("1", "Непров.\n(2-пров.)", C_SOFT),
            ("-12", "№ раз-\nработки", C_MUTED),
            ("0,125", "P<sub>ном</sub>\nВт", C_GOLD),
            ("4,7 кОм", "R<sub>ном</sub>", C_ACT),
            ("±5%", "Допуск", C_HARD),
            ("М · «А»", "ТКС · авто-\nсборка", C_EKB),
        ], token_size=20, max_w=12.4, max_h=2.0)
        dec_r = VGroup(p_r, c_r).move_to([0.0, 1.50, 0])

        c_par = self.make_pill(
            "10 параметров и формулы (старая система: С, СП, СТ, СН)",
            "1) R<sub>ном</sub> (ряды E3–E192) · 2) ΔR (%) · 3) P<sub>ном</sub> (T<sub>R</sub> = UIR<sub>T</sub> + T<sub>0</sub>)\n"
            "4) U<sub>пред</sub> = √(P<sub>ном</sub>·R<sub>ном</sub>) · 5) Шумы: E<sub>T</sub> = √(4kTRΔf)\n"
            "6) ТКС α<sub>R</sub> = ΔR/(R<sub>0</sub>ΔT) · 7) f<sub>max</sub> · 8) T<sub>раб</sub>\n"
            "9) Старение β<sub>R</sub> = ΔR/(R<sub>0</sub>Δt) · 10) K<sub>н</sub> = (R<sub>100</sub>−R<sub>10</sub>)/R<sub>100</sub>",
            accent=C_PASS, width=6.2, bsize=12,
        ).move_to([-3.2, -1.65, 0])

        # 6 векторных УГО в единых выровненных слотах (все оси и подписи строго по линейке!)
        def mini_res(label, extra_fn=None, col=C_TEXT):
            slot = Rectangle(width=1.78, height=1.12, stroke_opacity=0, fill_opacity=0)
            box = Rectangle(width=0.78, height=0.26, color=col, stroke_width=2.2).move_to([0, 0.16, 0])
            l1 = Line(box.get_left() + LEFT * 0.24, box.get_left(), color=col, stroke_width=2)
            l2 = Line(box.get_right(), box.get_right() + RIGHT * 0.24, color=col, stroke_width=2)
            g = VGroup(box, l1, l2)
            if extra_fn:
                g.add(extra_fn(box))
            t = self.rich(label, size=11, color=C_MUTED, align=ORIGIN).move_to([0, -0.40, 0])
            return VGroup(slot, g, t)

        u1 = mini_res("Пост. (1 Вт)", lambda b: Line(b.get_top() + DOWN * 0.04, b.get_bottom() + UP * 0.04, color=C_GOLD, stroke_width=2))
        u2 = mini_res("Переменный", lambda b: Arrow(b.get_top() + UP * 0.28, b.get_top(), buff=0, color=C_PASS, stroke_width=2, tip_length=0.10))
        u3 = mini_res("Подстроечный", lambda b: VGroup(
            Line(b.get_corner(DL) + DL * 0.13, b.get_corner(UR) + UR * 0.13, color=C_SOFT, stroke_width=2),
            Line(b.get_corner(UR) + UR * 0.13 + UL * 0.08, b.get_corner(UR) + UR * 0.13 + DR * 0.08, color=C_SOFT, stroke_width=2),
        ))
        u4 = mini_res("Терморезистор", lambda b: VGroup(
            Line(b.get_corner(DL) + DL * 0.12, b.get_corner(UR) + UR * 0.12, color=C_HARD, stroke_width=2),
            Line(b.get_corner(DL) + DL * 0.12, b.get_corner(DL) + DL * 0.12 + LEFT * 0.16, color=C_HARD, stroke_width=2),
            Text("t°", font_size=11, color=C_HARD).next_to(b, UR, buff=0.02),
        ))
        u5 = mini_res("Варистор", lambda b: VGroup(
            Line(b.get_corner(DL) + DL * 0.12, b.get_corner(UR) + UR * 0.12, color=C_GOLD, stroke_width=2),
            Line(b.get_corner(DL) + DL * 0.12, b.get_corner(DL) + DL * 0.12 + LEFT * 0.16, color=C_GOLD, stroke_width=2),
            Text("U", font_size=11, color=C_GOLD).next_to(b, UR, buff=0.02),
        ))
        u6 = mini_res("Фоторезистор", lambda b: VGroup(
            Circle(radius=0.38, color=C_ACT, stroke_width=1.5).move_to(b.get_center()),
            Arrow(b.get_center() + UL * 0.50, b.get_center() + UL * 0.24, buff=0, color=C_ACT, stroke_width=1.8, tip_length=0.08),
        ))
        ugo_grid = VGroup(u1, u2, u3, u4, u5, u6).arrange_in_grid(rows=2, cols=3, buff=0.14)
        ugo_box = VGroup(self.rich("УГО резисторов (ГОСТ 2.728-74)", size=14, color=C_GOLD, bold=True), ugo_grid).arrange(DOWN, buff=0.10).move_to([3.3, -1.65, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(c_par, shift=RIGHT * 0.15), run_time=1.3)
        self.play(FadeIn(p_r), LaggedStart(*[FadeIn(x) for x in c_r], lag_ratio=0.12), run_time=2.3)
        self.play(FadeIn(ugo_box, shift=UP * 0.12), run_time=1.3)
        self.wait_rest(t0, dur)
        self.clear_all()
