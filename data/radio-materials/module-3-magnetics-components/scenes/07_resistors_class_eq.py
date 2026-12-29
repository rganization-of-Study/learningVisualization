"""Фрагмент 07: Резисторы: классификация и ВЧ эквивалентная схема."""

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
    "title": "Резисторы: классификация и ВЧ эквивалентная схема",
    "summary": "Проволочные и плёночные материалы резисторов и эквивалентная схема с паразитными L и C.",
    "narration": "Резистор — элемент электрической цепи для использования его сопротивления при регулировании энергии. Линейные резисторы делят на постоянные, переменные, наборы и резисторы специального назначения. Переменные бывают регулировочными и подстроечными. По конструкции различают проволочные, металлофольговые и непроволочные резисторы. Непроволочные бывают объёмными композиционными и поверхностными плёночными. К плёночным относят углеродистые, металлооксидные, металлодиэлектрические и металлоплёночные. Прецизионные делают из фольги, манганина и стабильных плёнок, мощные — из нихрома, константана и металлооксидов. Высокомегаомные делают из композитов и металлодиэлектриков. Высокочастотные и чип-резисторы выполняют из поверхностных плёнок с малыми паразитными параметрами. На высоких частотах резистор описывают эквивалентной схемой с индуктивностью выводов и паразитными ёмкостями."
}


class ResistorsClassAndEquivalent(Scene):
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
        t0, dur = self.start_audio("m3_s3_02", fallback=28.0)
        title = self.make_title("Резисторы: классификация, материалы и ВЧ эквивалентная схема", C_PASS)

        c_cls = self.make_pill(
            "Классификация и материалы (проволочные vs непроволочные)",
            "• <b>Объёмные:</b> металлофольговые, нихром, константан, манганин, композит\n"
            "• <b>Поверхностные (плёнки):</b> углеродистые, металлооксидные,\n"
            "  металлодиэлектрические, металлоплёночные\n"
            "• <b>Прецизионные:</b> фольга, манганин, углерод., металлоплёночные\n"
            "• <b>Мощные:</b> нихром, константан, металлооксидные\n"
            "• <b>Высоковольтные / мегаомные:</b> композиты, металлодиэлектрические\n"
            "• <b>ВЧ и чип-резисторы:</b> 4 поверхностных плёночных (малые L и C)",
            accent=C_PASS, width=6.3, bsize=12,
        ).move_to([-3.2, -0.15, 0])

        cx, cy = 3.3, 0.35
        wl = Line([cx - 2.6, cy, 0], [cx - 2.0, cy, 0], stroke_width=2.4)
        wr = Line([cx + 2.0, cy, 0], [cx + 2.6, cy, 0], stroke_width=2.4)
        nl, nr = Dot([cx - 2.0, cy, 0], radius=0.06), Dot([cx + 2.0, cy, 0], radius=0.06)
        l_arcs = VGroup(*[Arc(radius=0.14, start_angle=0, angle=PI, color=C_SOFT, stroke_width=2.5).move_to([cx - 1.56 + i * 0.28, cy + 0.07, 0]) for i in range(3)])
        wm1 = Line([cx - 2.0, cy, 0], [cx - 1.70, cy, 0], stroke_width=2)
        wm2 = Line([cx - 0.86, cy, 0], [cx - 0.52, cy, 0], stroke_width=2)
        rr = Rectangle(width=0.95, height=0.36, color=C_PASS, fill_color=C_PANEL, fill_opacity=1, stroke_width=2.4).move_to([cx - 0.04, cy, 0])
        wm3 = Line([cx + 0.44, cy, 0], [cx + 0.72, cy, 0], stroke_width=2)
        rk = Rectangle(width=0.82, height=0.36, color=C_ACT, fill_color=C_PANEL, fill_opacity=1, stroke_width=2.4).move_to([cx + 1.13, cy, 0])
        wm4 = Line([cx + 1.54, cy, 0], [cx + 2.0, cy, 0], stroke_width=2)
        riz_b = Rectangle(width=1.05, height=0.34, color=C_GOLD, fill_color=C_PANEL, fill_opacity=1, stroke_width=2.3).move_to([cx, cy + 0.92, 0])
        riz_w = VGroup(
            Line([cx - 2.0, cy, 0], [cx - 2.0, cy + 0.92, 0], stroke_width=2),
            Line([cx - 2.0, cy + 0.92, 0], [cx - 0.525, cy + 0.92, 0], stroke_width=2),
            Line([cx + 0.525, cy + 0.92, 0], [cx + 2.0, cy + 0.92, 0], stroke_width=2),
            Line([cx + 2.0, cy + 0.92, 0], [cx + 2.0, cy, 0], stroke_width=2),
        )
        cr_w = VGroup(
            Line([cx - 2.0, cy + 0.92, 0], [cx - 2.0, cy + 1.72, 0], stroke_width=2),
            Line([cx - 2.0, cy + 1.72, 0], [cx - 0.12, cy + 1.72, 0], stroke_width=2),
            Line([cx + 0.12, cy + 1.72, 0], [cx + 2.0, cy + 1.72, 0], stroke_width=2),
            Line([cx + 2.0, cy + 1.72, 0], [cx + 2.0, cy + 0.92, 0], stroke_width=2),
            Line([cx - 0.12, cy + 1.48, 0], [cx - 0.12, cy + 1.96, 0], color=C_SOFT, stroke_width=3),
            Line([cx + 0.12, cy + 1.48, 0], [cx + 0.12, cy + 1.96, 0], color=C_SOFT, stroke_width=3),
        )
        cv1 = VGroup(
            Line([cx - 2.0, cy, 0], [cx - 2.0, cy - 0.52, 0], stroke_width=2),
            Line([cx - 2.22, cy - 0.52, 0], [cx - 1.78, cy - 0.52, 0], color=C_SOFT, stroke_width=3),
            Line([cx - 2.22, cy - 0.70, 0], [cx - 1.78, cy - 0.70, 0], color=C_SOFT, stroke_width=3),
            Line([cx - 2.0, cy - 0.70, 0], [cx - 2.0, cy - 1.05, 0], stroke_width=2),
            Line([cx - 2.25, cy - 1.05, 0], [cx - 1.75, cy - 1.05, 0], stroke_width=3),
        )
        cv2 = cv1.copy().shift(RIGHT * 4.0)
        lbs = VGroup(
            self.rich("L<sub>R</sub>", size=14, color=C_SOFT, bold=True).next_to(l_arcs, UP, buff=0.05),
            self.rich("R<sub>R</sub>", size=14, color=C_PASS, bold=True).next_to(rr, DOWN, buff=0.05),
            self.rich("R<sub>к</sub>", size=14, color=C_ACT, bold=True).next_to(rk, DOWN, buff=0.05),
            self.rich("R<sub>из</sub>", size=14, color=C_GOLD, bold=True).next_to(riz_b, UP, buff=0.04),
            self.rich("C<sub>R</sub>", size=14, color=C_SOFT, bold=True).move_to([cx, cy + 2.15, 0]),
            self.rich("C<sub>в1</sub>", size=13, color=C_SOFT).next_to(cv1, LEFT, buff=0.06),
            self.rich("C<sub>в2</sub>", size=13, color=C_SOFT).next_to(cv2, RIGHT, buff=0.06),
        )
        f_r = self.rich("Активное сопротивление:   <b>R = (R<sub>R</sub> + R<sub>к</sub>)·R<sub>из</sub> / (R<sub>R</sub> + R<sub>к</sub> + R<sub>из</sub>)</b>", size=14, color=C_GOLD).move_to([cx, -1.75, 0])
        if f_r.width > 5.8:
            f_r.scale_to_fit_width(5.8)
        eq_cap = self.rich("Паразитные L<sub>R</sub>, C<sub>R</sub> и C<sub>в1,в2</sub> проявляются на ВЧ", size=13, color=C_MUTED).move_to([cx, -2.35, 0])

        # Анимация прохода ВЧ-сигнала в обход через паразитную ёмкость C_R!
        hf_bypass = VMobject(color=C_SOFT, stroke_width=4.0).set_points_as_corners([
            [cx - 2.6, cy, 0], [cx - 2.0, cy, 0], [cx - 2.0, cy + 1.72, 0],
            [cx + 2.0, cy + 1.72, 0], [cx + 2.0, cy, 0], [cx + 2.6, cy, 0],
        ])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(c_cls, shift=RIGHT * 0.15), run_time=1.3)
        self.play(Create(VGroup(wl, wr, wm1, wm2, wm3, wm4, riz_w, cr_w)), FadeIn(nl, nr, l_arcs, rr, rk, riz_b, cv1, cv2, lbs), run_time=2.0)
        self.play(ShowPassingFlash(hf_bypass, time_width=0.45), FadeIn(f_r, eq_cap, shift=UP * 0.1), run_time=1.5)
        self.wait_rest(t0, dur)
        self.clear_all()
