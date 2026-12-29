"""Фрагмент 08: Манганин и константан: термо-ЭДС с медью."""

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
    "title": "Манганин и константан: термо-ЭДС с медью",
    "summary": "Сравнение состава, термо-ЭДС в паре с медью и областей применения манганина и константана.",
    "narration": "Первый представитель — манганин: восемьдесят шесть процентов меди, двенадцать марганца и два никеля. Его удельное сопротивление составляет около сорока пяти сотых микроом на метр. В паре с медью манганин даёт почти нулевую термо э-де-эс. Поэтому его применяют в образцовых резисторах и точных электроизмерительных приборах до двухсот градусов. Константан состоит из шестидесяти процентов меди и сорока процентов никеля. Он имеет сопротивление ноль целых пять десятых микроом на метр и выдерживает нагрев до пятисот градусов. В отличие от манганина, в паре с медью константан создаёт высокую термо э-де-эс. Поэтому сплав широко используют в реостатах, нагрузочных резисторах и термопарах."
}


class ManganinAndConstantan(Scene):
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
        t0, total_dur = self.start_audio("s3_02", fallback=24.5)
        dur1 = total_dur * 0.54
        title = self.make_title("Манганин и Константан: термо-ЭДС в паре с медью", C_MN)

        junc_pos = np.array([-5.25, 0.75, 0.0])
        meter_center = np.array([3.0, 0.75, 0.0])

        temp_val = ValueTracker(25.0)
        emf_val = ValueTracker(0.0)
        flame_phase = ValueTracker(0.0)
        charge_phase = ValueTracker(0.0)

        cu_pts = [junc_pos, [-4.10, 1.75, 0], [0.85, 1.75, 0], [0.85, 1.15, 0], [1.40, 1.15, 0]]
        al_pts = [junc_pos, [-4.10, -0.25, 0], [0.85, -0.25, 0], [0.85, 0.35, 0], [1.40, 0.35, 0]]

        wire_cu = VMobject(color=C_CU, stroke_width=4.5).set_points_as_corners(cu_pts)
        wire_alloy = VMobject(color=C_MN, stroke_width=4.5).set_points_as_corners(al_pts)
        cu_lbl = Text("Медь (Cu)", font_size=17, color=C_CU, weight=BOLD).move_to([-1.65, 2.06, 0])
        alloy_lbl = Text("Манганин", font_size=19, color=C_MN, weight=BOLD).move_to([-1.65, -0.60, 0])

        al_rev = VMobject().set_points_as_corners(list(reversed(al_pts)))
        charges = always_redraw(lambda: VGroup(
            *[Dot(wire_cu.point_from_proportion((charge_phase.get_value() + k / 4.0) % 1.0), radius=0.065, color=C_GOLD, fill_opacity=0.2 + 0.8 * emf_val.get_value()) for k in range(4)],
            *[Dot(al_rev.point_from_proportion((charge_phase.get_value() + k / 4.0) % 1.0), radius=0.065, color=C_GOLD, fill_opacity=0.2 + 0.8 * emf_val.get_value()) for k in range(4)],
        ))

        def make_flame():
            heat = np.clip((temp_val.get_value() - 25.0) / 475.0, 0.0, 1.0)
            ph = flame_phase.get_value()
            g = VGroup()
            if heat > 0.03:
                h_out = 0.25 + 0.42 * heat + 0.05 * np.sin(ph * 10)
                w_out = 0.19 + 0.12 * heat
                base = junc_pos + DOWN * 0.82
                outer = Polygon(base + LEFT * w_out, base + UP * h_out + RIGHT * (0.03 * np.sin(ph * 12)), base + RIGHT * w_out, base + DOWN * 0.10, color=C_HOT, fill_color=C_HOT, fill_opacity=0.82, stroke_width=0)
                inner = Polygon(base + LEFT * (w_out * 0.5), base + UP * (h_out * 0.62), base + RIGHT * (w_out * 0.5), base + DOWN * 0.05, color=C_GOLD, fill_color=C_GOLD, fill_opacity=0.92, stroke_width=0)
                glow = Circle(radius=0.26 + 0.30 * heat, stroke_width=0, fill_color=self.heat_color(heat), fill_opacity=0.30 * heat).move_to(junc_pos)
                g.add(glow, outer, inner)
            g.add(Dot(junc_pos, radius=0.16, color=self.heat_color(heat)))
            return g

        flame_junc = always_redraw(make_flame)
        temp_lbl = always_redraw(lambda: Text(
            f"{int(temp_val.get_value())} °C",
            font_size=19, color=self.heat_color(np.clip((temp_val.get_value() - 25) / 475, 0, 1)), weight=BOLD,
        ).move_to(junc_pos + LEFT * 0.90))

        m_box = RoundedRectangle(width=3.2, height=2.45, corner_radius=0.16, color="#334155", stroke_width=2.2, fill_color=C_PANEL, fill_opacity=0.96).move_to(meter_center)
        arc_center = meter_center + DOWN * 0.42
        m_arc = Arc(radius=1.10, start_angle=PI * 0.90, angle=-PI * 0.80, color=C_MUTED, stroke_width=3).move_arc_center_to(arc_center)
        ticks = VGroup(*[
            Line(
                arc_center + 0.98 * np.array([np.cos(PI * (0.90 - 0.80 * k / 8)), np.sin(PI * (0.90 - 0.80 * k / 8)), 0]),
                arc_center + 1.14 * np.array([np.cos(PI * (0.90 - 0.80 * k / 8)), np.sin(PI * (0.90 - 0.80 * k / 8)), 0]),
                color=C_RED if k >= 6 else C_TEXT, stroke_width=2,
            )
            for k in range(9)
        ])
        m_unit = Text("Термо-ЭДС (мВ)", font_size=14, color=C_MUTED).move_to(meter_center + DOWN * 0.88)
        m_zero = Text("0", font_size=14, color=C_CR, weight=BOLD).move_to(arc_center + LEFT * 1.15 + UP * 0.14)
        m_max = Text("MAX", font_size=13, color=C_RED, weight=BOLD).move_to(arc_center + RIGHT * 1.10 + UP * 0.14)
        pivot = Dot(arc_center, radius=0.07, color=C_GOLD)
        needle = always_redraw(lambda: Line(
            arc_center,
            arc_center + 0.95 * np.array([np.cos(PI * (0.90 - 0.80 * emf_val.get_value())), np.sin(PI * (0.90 - 0.80 * emf_val.get_value())), 0]),
            color=C_GOLD, stroke_width=3.6,
        ))
        meter = VGroup(m_box, m_arc, ticks, m_unit, m_zero, m_max, pivot, needle)

        comp_man = self.make_comp_bar([(0.86, "86% Cu", C_CU), (0.12, "12% Mn", C_MN), (0.02, "", C_NI)], width=5.4, height=0.46).move_to([-3.4, -1.75, 0])
        ni_tag = Text("+ 2% Ni", font_size=14, color=C_NI, weight=BOLD).next_to(comp_man, RIGHT, buff=0.10)
        spec_man = self.rich("ρ ≈ <b>0,45</b> мкОм·м  |  T<sub>раб</sub> = <b>100–200 °C</b>\nТермо-ЭДС с Cu ≈ 0", size=16).move_to([-3.1, -2.75, 0])

        dev_box = RoundedRectangle(width=5.3, height=2.10, corner_radius=0.14, color=C_CR, stroke_width=1.8, fill_color=C_PANEL, fill_opacity=0.92).move_to([3.4, -2.25, 0])
        dev_t1 = self.rich("Применение: образцовые резисторы", size=15, color=C_CR, bold=True).move_to(dev_box.get_top() + DOWN * 0.28)
        r_body = Rectangle(width=1.65, height=0.52, color=C_MN, fill_color=C_MN, fill_opacity=0.24, stroke_width=2.5).move_to(dev_box.get_center() + DOWN * 0.16 + LEFT * 0.72)
        r_l1 = Line(r_body.get_left() + LEFT * 0.6, r_body.get_left(), color=C_CU, stroke_width=3)
        r_l2 = Line(r_body.get_right(), r_body.get_right() + RIGHT * 0.6, color=C_CU, stroke_width=3)
        r_val = self.rich("R = const", size=15, bold=True).move_to(r_body)
        r_tag = self.rich("нет паразитной\nтермо-ЭДС", size=14, color=C_GOLD).move_to(dev_box.get_center() + DOWN * 0.16 + RIGHT * 1.45)
        dev_man = VGroup(dev_t1, r_body, r_l1, r_l2, r_val, r_tag)

        self.play(FadeIn(title, shift=DOWN * 0.1), Create(wire_cu), Create(wire_alloy), FadeIn(cu_lbl, alloy_lbl, flame_junc, temp_lbl, meter, charges), run_time=1.2)
        self.play(GrowFromEdge(comp_man, LEFT), FadeIn(ni_tag), run_time=0.9)
        self.play(temp_val.animate.set_value(200.0), emf_val.animate.set_value(0.04), flame_phase.animate.increment_value(2.4), charge_phase.animate.increment_value(0.06), run_time=2.4)
        self.play(FadeIn(spec_man, dev_box, dev_man, shift=UP * 0.1), Indicate(m_zero, color=C_CR, scale_factor=1.3), flame_phase.animate.increment_value(1.6), run_time=1.3)
        self.wait_rest(t0, dur1, pad=0.15)

        # Вторая часть того же фрагмента (константан)
        new_lbl = Text("Константан", font_size=19, color=C_NI, weight=BOLD).move_to(alloy_lbl)
        comp_kon = self.make_comp_bar([(0.60, "60% Cu", C_CU), (0.40, "40% Ni", C_NI)], width=5.4, height=0.46).move_to(comp_man)
        spec_kon = self.rich("ρ ≈ <b>0,50</b> мкОм·м  |  T<sub>раб</sub> = <b>450–500 °C</b>\nВысокая термо-ЭДС с Cu", size=16).move_to(spec_man)

        dev_t2 = self.rich("Применение: реостаты и термопары", size=15, color=C_NI, bold=True).move_to(dev_t1)
        rh_body = Rectangle(width=2.0, height=0.50, color=C_NI, fill_color=C_NI, fill_opacity=0.22, stroke_width=2.4).move_to(dev_box.get_center() + DOWN * 0.25 + LEFT * 0.65)
        rh_coils = VGroup(*[Line(rh_body.get_bottom() + LEFT * 0.85 + RIGHT * k * 0.21, rh_body.get_top() + LEFT * 0.75 + RIGHT * k * 0.21, color=C_NI, stroke_width=1.5) for k in range(9)])
        rh_l1 = Line(rh_body.get_left() + LEFT * 0.5, rh_body.get_left(), color=C_CU, stroke_width=3)
        rh_l2 = Line(rh_body.get_right(), rh_body.get_right() + RIGHT * 0.5, color=C_CU, stroke_width=3)
        wiper_x = ValueTracker(-0.70)
        wiper = always_redraw(lambda: VGroup(
            Arrow(rh_body.get_top() + RIGHT * wiper_x.get_value() + UP * 0.44, rh_body.get_top() + RIGHT * wiper_x.get_value() + UP * 0.02, buff=0, color=C_GOLD, stroke_width=2.5, tip_length=0.13),
            Line(rh_body.get_top() + RIGHT * wiper_x.get_value() + UP * 0.44, rh_body.get_top() + RIGHT * 1.10 + UP * 0.44, color=C_GOLD, stroke_width=2.0),
        ))
        rh_tag = self.rich("регулировка R\n+ термопары", size=14, color=C_HOT).move_to(r_tag)
        dev_kon_static = VGroup(dev_t2, rh_body, rh_coils, rh_l1, rh_l2, rh_tag)

        self.play(
            wire_alloy.animate.set_color(C_NI), ReplacementTransform(alloy_lbl, new_lbl), FadeOut(ni_tag),
            ReplacementTransform(comp_man, comp_kon), ReplacementTransform(spec_man, spec_kon),
            dev_box.animate.set_stroke(C_NI),
            FadeOut(dev_man, shift=DOWN * 0.10),
            FadeIn(dev_kon_static, shift=UP * 0.10),
            FadeIn(wiper),
            flame_phase.animate.increment_value(1.5), run_time=1.4,
        )
        self.play(temp_val.animate.set_value(500.0), emf_val.animate.set_value(0.90), charge_phase.animate.increment_value(1.2), flame_phase.animate.increment_value(3.0), wiper_x.animate.set_value(0.70), run_time=2.8, rate_func=linear)
        self.play(charge_phase.animate.increment_value(1.3), flame_phase.animate.increment_value(2.6), wiper_x.animate.set_value(-0.3), Indicate(m_max, color=C_RED, scale_factor=1.3), run_time=2.5, rate_func=linear)
        self.wait_rest(t0, total_dur)
        self.clear_all()
