"""Фрагмент 07: Сплавы высокого сопротивления: рассеяние в решётке."""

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
    "title": "Сплавы высокого сопротивления: рассеяние в решётке",
    "summary": "Физика роста удельного сопротивления при легировании примесями выше 0,3 мкОм·м.",
    "narration": "Сплавы высокого сопротивления — это материалы с удельным сопротивлением свыше трёх десятых микроом на метр. Когда в кристаллическую решётку чистого металла вводят примеси, электроны активно рассеиваются на искажениях. В итоге удельное сопротивление класса достигает от сорока двух сотых до одной целой двух десятых микроом на метр. Предельные рабочие температуры таких сплавов лежат в диапазоне от ста до тысячи ста градусов."
}


class LatticeScattering(Scene):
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
        t0, dur = self.start_audio("s3_01", fallback=15.0)
        title = self.make_title("Сплавы высокого сопротивления (ρ > 0,3 мкОм·м)", C_GOLD)

        lat_origin = np.array([-3.0, -0.05, 0.0])
        xs = np.linspace(-2.7, 2.7, 7)
        ys = np.linspace(-1.45, 1.45, 4)

        lat_frame = RoundedRectangle(width=6.8, height=4.4, corner_radius=0.16, color=C_BORDER, stroke_width=1.6, fill_color=C_PANEL, fill_opacity=0.72).move_to(lat_origin)
        bonds = VGroup(
            *[Line(lat_origin + [x, ys[0], 0], lat_origin + [x, ys[-1], 0], color="#1E293B", stroke_width=1.1) for x in xs],
            *[Line(lat_origin + [xs[0], y, 0], lat_origin + [xs[-1], y, 0], color="#1E293B", stroke_width=1.1) for y in ys],
        )

        atoms = VGroup()
        atom_grid = {}
        atom_base = {}
        for i, x in enumerate(xs):
            for j, y in enumerate(ys):
                pos = lat_origin + np.array([x, y, 0.0])
                d = Circle(radius=0.16, color=C_CU, fill_color=C_CU, fill_opacity=0.48, stroke_width=2.0).move_to(pos)
                atoms.add(d)
                atom_grid[(i, j)] = d
                atom_base[(i, j)] = pos

        lat_cap = Text("Чистый металл — прямой пролёт электронов", font_size=16, color=C_CU).next_to(lat_frame, DOWN, buff=0.18)

        rho_val = ValueTracker(0.017)
        bar_h = 4.0
        bar_x = 2.65
        bar_bottom = -2.15
        scale_bg = RoundedRectangle(width=0.72, height=bar_h, corner_radius=0.10, color=C_BORDER, stroke_width=1.8, fill_color=C_PANEL, fill_opacity=0.92).move_to([bar_x, bar_bottom + bar_h / 2.0, 0])

        y_thr = bar_bottom + (0.30 / 1.30) * bar_h
        thr_line = DashedLine([bar_x - 0.72, y_thr, 0], [bar_x + 0.72, y_thr, 0], color=C_RED, stroke_width=2.2)
        thr_lbl = Text("0,30", font_size=15, color=C_RED, weight=BOLD).next_to(thr_line, LEFT, buff=0.10)

        y_lo = bar_bottom + (0.42 / 1.30) * bar_h
        y_hi = bar_bottom + (1.20 / 1.30) * bar_h
        zone_brace = Brace(Line([bar_x + 0.52, y_lo, 0], [bar_x + 0.52, y_hi, 0]), direction=RIGHT, color=C_GOLD)
        zone_lbl = self.rich("<b>0,42–1,20</b>\nмкОм·м", size=16, color=C_GOLD).next_to(zone_brace, RIGHT, buff=0.10)

        rho_fill = always_redraw(lambda: Rectangle(
            width=0.62,
            height=max(0.06, (rho_val.get_value() / 1.30) * bar_h),
            stroke_width=0,
            fill_color=C_CU if rho_val.get_value() < 0.30 else C_GOLD,
            fill_opacity=0.90,
        ).align_to(scale_bg, DOWN).shift(UP * 0.04).set_x(bar_x))

        rho_num = always_redraw(lambda: Text(
            f"ρ = {rho_val.get_value():.2f}".replace(".", ","),
            font_size=23, color=C_CU if rho_val.get_value() < 0.30 else C_GOLD, weight=BOLD,
        ).move_to([bar_x, bar_bottom + bar_h + 0.40, 0]))

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(lat_frame, bonds, atoms, lat_cap), FadeIn(scale_bg, rho_fill, rho_num, thr_line, thr_lbl), run_time=1.0)

        clean_lines = [Line(lat_origin + [-3.2, y, 0], lat_origin + [3.2, y, 0], color=C_NI, stroke_width=3.0) for y in (-1.0, 0.0, 1.0)]
        self.play(LaggedStart(*[ShowPassingFlash(ln, time_width=0.40) for ln in clean_lines], lag_ratio=0.14), run_time=1.8)

        impurities_idx = [(1, 1), (3, 2), (4, 0), (5, 2), (2, 3)]
        imp_anims = []
        for idx, (ci, cj) in enumerate(impurities_idx):
            col = [C_MN, C_NI, C_CR][idx % 3]
            big = Circle(radius=0.26, color=col, fill_color=col, fill_opacity=0.84, stroke_width=2.5).move_to(atom_base[(ci, cj)])
            imp_anims.append(ReplacementTransform(atom_grid[(ci, cj)], big))

        new_cap = Text("Сплав с примесями — столкновения и рассеяние", font_size=16, color=C_GOLD).move_to(lat_cap)
        self.play(*imp_anims, ReplacementTransform(lat_cap, new_cap), rho_val.animate.set_value(0.34), run_time=1.2)

        # Посегментное движение электрона: вспышка запускается ТОЛЬКО после прилёта шарика!
        def run_exact_electron(pts, col, rho_steps, seg_rt=0.40):
            e_dot = Dot(pts[0], radius=0.09, color=col)
            e_glow = Dot(pts[0], radius=0.19, color=col, fill_opacity=0.28)
            e_grp = VGroup(e_glow, e_dot)
            self.add(e_grp)
            for k in range(len(pts) - 1):
                seg = Line(pts[k], pts[k + 1], color=col, stroke_width=2.6)
                trace = seg.copy().set_stroke(col, width=1.6, opacity=0.38)
                self.play(MoveAlongPath(e_grp, seg), Create(trace), run_time=seg_rt, rate_func=linear)
                if k < len(pts) - 2:
                    self.play(
                        Flash(pts[k + 1], color=col, line_length=0.18, num_lines=8, flash_radius=0.14),
                        rho_val.animate.set_value(rho_steps[k]),
                        run_time=0.20,
                    )
            self.play(FadeOut(e_grp), run_time=0.15)

        pts1 = [
            lat_origin + [-3.2, -0.5, 0],
            atom_base[(1, 1)] + [-0.26, 0.05, 0],
            atom_base[(3, 2)] + [-0.15, -0.26, 0],
            atom_base[(4, 0)] + [-0.12, 0.26, 0],
            atom_base[(5, 2)] + [-0.24, -0.10, 0],
            lat_origin + [3.2, 0.80, 0],
        ]
        pts2 = [
            lat_origin + [-3.2, 1.15, 0],
            atom_base[(2, 3)] + [-0.20, -0.22, 0],
            atom_base[(1, 1)] + [0.22, 0.18, 0],
            atom_base[(5, 2)] + [-0.15, 0.24, 0],
            lat_origin + [3.2, -0.75, 0],
        ]

        run_exact_electron(pts1, C_GOLD, [0.46, 0.60, 0.74, 0.88], seg_rt=0.40)
        self.play(FadeIn(zone_brace, zone_lbl), run_time=0.45)
        run_exact_electron(pts2, C_HOT, [0.99, 1.10, 1.20], seg_rt=0.40)

        self.wait_rest(t0, dur)
        self.clear_all()
