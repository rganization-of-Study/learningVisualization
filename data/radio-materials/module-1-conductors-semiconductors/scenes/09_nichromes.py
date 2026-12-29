"""Фрагмент 09: Нихромы Х15Н60 и Х20Н80."""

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
    "title": "Нихромы Х15Н60 и Х20Н80",
    "summary": "Нагревательные сплавы: влияние железа и защитной плёнки Cr2O3 на рабочую температуру.",
    "narration": "Для нагревательных элементов применяют нихромы с сопротивлением около одного микроом на метр. Сплав ха пятнадцать эн шестьдесят содержит от пятнадцати до восемнадцати процентов хрома, около шестидесяти никеля. Остаток составляет железо, а рабочая температура достигает тысячи градусов. В сплаве ха двадцать эн восемьдесят доля железа снижена до полутора процентов, а содержание хрома и никеля выше. Защитная оксидная плёнка становится плотнее, и рабочая температура достигает тысячи ста градусов."
}


class Nichromes(Scene):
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
        t0, dur = self.start_audio("s3_04", fallback=15.0)
        title = self.make_title("Нихромы: Х15Н60 и Х20Н80", C_HOT)

        coil_temp = ValueTracker(200.0)
        wave_t = ValueTracker(0.0)

        coil_x = -4.25
        coil_curve = ParametricFunction(
            lambda u: np.array([coil_x + 0.54 * np.cos(u * 2 * PI * 7), -1.45 + u * 3.1 + 0.16 * np.sin(u * 2 * PI * 7), 0.0]),
            t_range=[0, 1, 0.012], color="#475569", stroke_width=5.2,
        )
        coil_glow = coil_curve.copy().set_stroke("#475569", width=16, opacity=0.0)
        lead_t = Line([coil_x + 0.54, 1.65, 0], [coil_x + 0.54, 2.20, 0], color=C_MUTED, stroke_width=4)
        lead_b = Line([coil_x + 0.54, -1.45, 0], [coil_x + 0.54, -2.00, 0], color=C_MUTED, stroke_width=4)

        coil_curve.add_updater(lambda m: m.set_stroke(self.heat_color(np.clip((coil_temp.get_value() - 200) / 900, 0, 1))))
        coil_glow.add_updater(lambda m: m.set_stroke(self.heat_color(np.clip((coil_temp.get_value() - 200) / 900, 0, 1)), opacity=0.26 * np.clip((coil_temp.get_value() - 200) / 900, 0, 1)))

        def make_waves():
            alpha = np.clip((coil_temp.get_value() - 350) / 750, 0.0, 1.0)
            g = VGroup()
            if alpha <= 0.02:
                return g
            ph = wave_t.get_value()
            col = self.heat_color(0.4 + 0.6 * alpha)
            for side in (-1, 1):
                for k in range(3):
                    p = (ph + k / 3.0) % 1.0
                    x_off = side * (0.82 + p * 0.90)
                    arc = Arc(radius=1.20, start_angle=-0.45 if side == 1 else PI - 0.45, angle=0.90, color=col, stroke_width=2.4).set_opacity((1.0 - p) * 0.65 * alpha).move_to([coil_x + x_off, 0.1, 0])
                    g.add(arc)
            return g

        heat_waves = always_redraw(make_waves)
        coil_t_lbl = always_redraw(lambda: Text(f"{int(coil_temp.get_value())} °C", font_size=26, color=self.heat_color(np.clip((coil_temp.get_value() - 200) / 900, 0, 1)), weight=BOLD).move_to([coil_x, -2.55, 0]))

        def mark_tokens(cr_s, ni_s):
            t1 = self.rich(cr_s, size=40, color=C_CR, bold=True)
            t2 = self.rich(ni_s, size=40, color=C_NI, bold=True)
            b1 = RoundedRectangle(width=t1.width + 0.34, height=0.84, corner_radius=0.10, color=C_CR, fill_color=C_CR, fill_opacity=0.16, stroke_width=2.3)
            b2 = RoundedRectangle(width=t2.width + 0.34, height=0.84, corner_radius=0.10, color=C_NI, fill_color=C_NI, fill_opacity=0.16, stroke_width=2.3)
            return VGroup(VGroup(b1, t1), VGroup(b2, t2)).arrange(RIGHT, buff=0.22).move_to([2.4, 1.85, 0])

        mk1 = mark_tokens("Х15", "Н60")
        br_cr = Brace(mk1[0], DOWN, color=C_CR, buff=0.06)
        lb_cr1 = Text("15–18% Cr", font_size=15, color=C_CR).next_to(br_cr, DOWN, buff=0.06)
        br_ni = Brace(mk1[1], DOWN, color=C_NI, buff=0.06)
        lb_ni1 = Text("55–61% Ni", font_size=15, color=C_NI).next_to(br_ni, DOWN, buff=0.06)

        bar1 = self.make_comp_bar([(0.58, "Ni 58%", C_NI), (0.17, "Cr 17%", C_CR), (0.25, "Fe ~23%", C_FE)], width=6.2, height=0.46).move_to([2.4, 0.05, 0])

        loupe_c = np.array([0.65, -1.90, 0.0])
        loupe_ring = Circle(radius=0.98, color="#334155", stroke_width=2.4, fill_color=C_PANEL, fill_opacity=0.95).move_to(loupe_c)
        pts_l = [(-0.52, 0.42), (-0.08, 0.54), (0.40, 0.42), (-0.58, -0.02), (-0.14, 0.08), (0.34, 0.02), (0.62, -0.10), (-0.42, -0.48), (0.06, -0.42), (0.46, -0.44), (0.08, 0.24), (-0.28, -0.24)]
        ni_atoms = VGroup(*[Dot(loupe_c + [px, py, 0], radius=0.10, color=C_NI) for px, py in pts_l[:7]])
        cr_atoms = VGroup(*[Dot(loupe_c + [px, py, 0], radius=0.10, color=C_CR) for px, py in pts_l[7:9]])
        fe_atoms = VGroup(*[Dot(loupe_c + [px, py, 0], radius=0.11, color=C_FE) for px, py in pts_l[9:]])
        spec1 = self.rich("ρ ≈ <b>1,1</b> мкОм·м\nT<sub>раб</sub> = <b>1000 °C</b>\nОстаток — Fe (~23%)", size=17, color=C_HOT).move_to([4.0, -1.90, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(lead_t, lead_b, coil_glow, coil_curve, coil_t_lbl, heat_waves), run_time=0.9)
        self.play(FadeIn(mk1, br_cr, lb_cr1, br_ni, lb_ni1), GrowFromEdge(bar1, LEFT), FadeIn(loupe_ring, ni_atoms, cr_atoms, fe_atoms, spec1), run_time=1.3)
        self.play(coil_temp.animate.set_value(1000.0), wave_t.animate.increment_value(1.5), ShowPassingFlash(coil_curve.copy().set_stroke(C_GOLD, width=6), time_width=0.35), run_time=2.5, rate_func=linear)

        mk2 = mark_tokens("Х20", "Н80")
        lb_cr2 = Text("20–23% Cr", font_size=15, color=C_CR).move_to(lb_cr1)
        lb_ni2 = Text("75–78% Ni", font_size=15, color=C_NI).move_to(lb_ni1)
        bar2 = self.make_comp_bar([(0.76, "Ni 75–78%", C_NI), (0.22, "Cr 20–23%", C_CR), (0.02, "", C_FE)], width=6.2, height=0.46).move_to(bar1)
        spec2 = self.rich("ρ ≈ <b>1,05</b> мкОм·м\nT<sub>раб</sub> = <b>1100 °C</b>\nFe ≤ 1,5% · защита Cr<sub>2</sub>O<sub>3</sub>", size=17, color=C_GOLD).move_to(spec1)
        new_atoms = VGroup(
            Dot(loupe_c + [pts_l[9][0], pts_l[9][1], 0], radius=0.10, color=C_NI),
            Dot(loupe_c + [pts_l[10][0], pts_l[10][1], 0], radius=0.10, color=C_NI),
            Dot(loupe_c + [pts_l[11][0], pts_l[11][1], 0], radius=0.10, color=C_CR),
        )
        cr_shield = Circle(radius=1.04, color=C_CR, stroke_width=3.5).move_to(loupe_c)

        self.play(
            ReplacementTransform(mk1, mk2), ReplacementTransform(lb_cr1, lb_cr2), ReplacementTransform(lb_ni1, lb_ni2),
            ReplacementTransform(bar1, bar2), ReplacementTransform(spec1, spec2),
            FadeOut(fe_atoms, scale=0.25),
            LaggedStart(*[GrowFromCenter(d) for d in new_atoms], lag_ratio=0.12),
            Create(cr_shield), coil_temp.animate.set_value(1100.0), wave_t.animate.increment_value(1.8), run_time=2.5,
        )
        rem_t = max(1.0, (t0 + dur) - self._now())
        self.play(wave_t.animate.increment_value(rem_t * 0.7), run_time=rem_t, rate_func=linear)
        self.clear_all()
