"""Фрагмент 05: Носители магнитной записи."""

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
    "title": "Носители магнитной записи",
    "summary": "Принцип записи головкой на ленту и четыре порошка от гамма-Fe2O3 до гексаферрита бария.",
    "narration": "В системах магнитной записи информация сохраняется при взаимодействии движущегося носителя и магнитной головки. Рабочим слоем служит магнитный порошок в связке либо сплошная металлическая плёнка. От порошка требуются высокая коэрцитивная сила, большая намагниченность насыщения и малый размер частиц. Базовый классический материал лент — игольчатый гамма-оксид железа с плотностью до пятисот бит на миллиметр. Диоксид хрома поднимает коэрцитивную силу и плотность до двух тысяч бит на миллиметр. Игольчатое чистое железо даёт рекордную намагниченность около тысячи семисот килоампер на метр и плотность до шести тысяч. А рекорд плотности до тринадцати тысяч пятисот бит на миллиметр даёт пластинчатый гексаферрит бария."
}


class MagneticRecordingMedia(Scene):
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
        t0, dur = self.start_audio("m3_s2_03", fallback=22.0)
        title = self.make_title("Носители магнитной записи: принцип и 4 порошка", C_ACT)

        # Верх: магнитная головка + БЕСШОВНАЯ бесконечная лента (слева хаос -> под головкой запись -> справа биты!)
        head_y = 1.62
        head = VGroup(
            Arc(radius=0.56, start_angle=-0.35 * PI, angle=1.70 * PI, color=C_SLATE, stroke_width=6.0).move_to([0.0, head_y, 0]),
            Line([-0.24, head_y - 0.50, 0], [-0.12, head_y - 0.66, 0], color=C_SLATE, stroke_width=5),
            Line([0.24, head_y - 0.50, 0], [0.12, head_y - 0.66, 0], color=C_SLATE, stroke_width=5),
            Text("Головка", font_size=12, color=C_SLATE, weight=BOLD).move_to([0.0, head_y + 0.04, 0]),
        )
        gap_glow = Circle(radius=0.22, color=C_GOLD, fill_color=C_GOLD, fill_opacity=0.28, stroke_width=0).move_to([0.0, 0.88, 0])
        tape_bg = Rectangle(width=11.6, height=0.54, color=C_ACT, fill_color=C_PANEL, fill_opacity=0.92, stroke_width=1.8).move_to([0.0, 0.56, 0])
        lbl_pre = self.rich("до записи (хаос)", size=11, color=C_MUTED).move_to([-3.4, 1.04, 0])
        lbl_post = self.rich("записанные биты →", size=11, color=C_GOLD, bold=True).move_to([3.4, 1.04, 0])

        tape_shift = ValueTracker(0.0)
        chaos_angles = [0.9, -1.1, 2.3, -0.6, 1.4, -2.1, 0.5, -1.5, 2.0, -0.8, 1.2, -1.9]

        def _make_tape_domains():
            g = VGroup()
            sh = tape_shift.get_value()
            for k in range(12):
                # Бесконечный цикл по ширине ленты [-5.4 .. +5.4] — никаких пустых хвостов!
                x = -5.4 + ((k * 0.90 + sh) % 10.8)
                if x < -5.35 or x > 5.35:
                    continue
                if x < -0.10:
                    ang = chaos_angles[k % len(chaos_angles)]
                    col = C_MUTED
                else:
                    ang = 0.0 if k % 2 == 0 else PI
                    col = C_GOLD if k % 2 == 0 else C_SOFT
                v = 0.24 * np.array([np.cos(ang), np.sin(ang), 0])
                g.add(Arrow(np.array([x, 0.56, 0]) - v, np.array([x, 0.56, 0]) + v, buff=0, color=col, stroke_width=3.0, tip_length=0.13))
            return g

        bits_mob = always_redraw(_make_tape_domains)

        powders = [
            ("γ-Fe<sub>2</sub>O<sub>3</sub> (+Co)", "Игольчатые · H<sub>c</sub>~24 кА/м", "K<sub>a</sub> ~ 250–500 бит/мм (классика)", 0.45, C_SLATE),
            ("CrO<sub>2</sub> (диоксид хрома)", "Игольчатые · H<sub>c</sub>~40–50 кА/м", "K<sub>a</sub> до 2000 бит/мм (повышенная)", 1.25, C_SOFT),
            ("Fe (чистое металл.)", "Игольчатые · H<sub>c</sub> до 160 кА/м", "K<sub>a</sub> до 6000 · <b>РЕКОРД J<sub>s</sub> ≈ 1700 кА/м</b>", 2.60, C_PASS),
            ("BaFe<sub>12</sub>O<sub>19</sub> (гексаферрит)", "Пластинчатые (перпенд. запись)", "<b>РЕКОРД K<sub>a</sub> до 13 500 бит/мм</b>", 4.60, C_GOLD),
        ]
        rows = VGroup()
        fills = []
        for idx, (nm, sh, info, w_b, col) in enumerate(powders):
            y = -0.38 - idx * 0.85
            tn = self.rich(nm, size=14, color=col, bold=True).move_to([-6.3, y + 0.14, 0], aligned_edge=LEFT)
            ts = self.rich(sh, size=11, color=C_MUTED).move_to([-6.3, y - 0.16, 0], aligned_edge=LEFT)
            bg = RoundedRectangle(width=4.7, height=0.28, corner_radius=0.05, color=C_BORDER, fill_color=C_PANEL, fill_opacity=0.9).move_to([-0.2, y, 0])
            fl = RoundedRectangle(width=w_b, height=0.22, corner_radius=0.04, color=col, fill_color=col, fill_opacity=0.88, stroke_width=0).align_to(bg, LEFT).shift(RIGHT * 0.03).set_y(y)
            ti = self.rich(info, size=13, color=col if idx >= 2 else C_TEXT)
            if ti.width > 4.2:
                ti.scale_to_fit_width(4.2)
            ti.move_to([2.45, y, 0], aligned_edge=LEFT)
            rows.add(VGroup(tn, ts, bg, ti))
            fills.append(fl)

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(head, gap_glow, tape_bg, lbl_pre, lbl_post, bits_mob), run_time=1.0)
        self.play(tape_shift.animate.increment_value(2.2), FadeIn(rows), run_time=2.0, rate_func=linear)
        for fl in fills:
            self.play(GrowFromEdge(fl, LEFT), tape_shift.animate.increment_value(1.2), run_time=1.0, rate_func=linear)
        self.wait_rest(t0, dur)
        self.clear_all()
