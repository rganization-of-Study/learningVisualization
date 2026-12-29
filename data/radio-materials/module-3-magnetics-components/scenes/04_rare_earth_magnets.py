"""Фрагмент 04: Редкоземельные магниты: Nd–Fe–B против Sm–Co."""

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
    "title": "Редкоземельные магниты: Nd–Fe–B против Sm–Co",
    "summary": "Сравнение магнитной энергии и рабочей температуры, расшифровка серий и композиты.",
    "narration": "Рекордные постоянные магниты делают на основе редкоземельных металлов. Сплавы неодим-железо-бор серий тридцать восемь аш, сорок два аш и сорок четыре эс аш самые мощные. Они дают энергию до трёхсот сорока килоджоулей на кубометр и остаточную индукцию до одной целой тридцати пяти сотых тесла. Число в марке означает энергию в мегагаусс-эрстэдах, а буквы — уровень коэрцитивной силы. Главный минус неодимовых магнитов — коррозия и предел рабочей температуры до ста двадцати или ста пятидесяти градусов. Сплавы самарий-кобальт марок эс эм сто десять на тысячу триста и эс эм сто пятьдесят на девятьсот уступают по энергии. Зато они не боятся агрессивных сред и стабильно работают до двухсот пятидесяти или трёхсот градусов. Для недорогих гибких магнитов используют композиционные материалы из порошка феррита в полимере или резине."
}


class RareEarthMagnetsDuel(Scene):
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
        t0, dur = self.start_audio("m3_s2_02", fallback=26.0)
        title = self.make_title("Редкоземельные магниты (РЗМ): Nd–Fe–B vs Sm–Co", C_GOLD)

        def make_bar(cx, y, frac, label_txt, col):
            bg = RoundedRectangle(width=5.4, height=0.46, corner_radius=0.07, color=C_BORDER, fill_color=C_PANEL, fill_opacity=0.92).move_to([cx, y, 0])
            wf = max(0.3, 5.28 * frac)
            fl = RoundedRectangle(width=wf, height=0.38, corner_radius=0.06, color=col, fill_color=col, fill_opacity=0.88, stroke_width=0).align_to(bg, LEFT).shift(RIGHT * 0.06).set_y(y)
            # Если полоса широкая — текст внутри неё с автоподгонкой; если короткая — справа от полосы!
            if wf >= 3.2:
                t = self.rich(label_txt, size=13, color=C_BG, bold=True)
                if t.width > wf - 0.24:
                    t.scale_to_fit_width(wf - 0.24)
                t.move_to(fl)
            else:
                t = self.rich(label_txt, size=13, color=col, bold=True)
                avail = (bg.get_right()[0] - fl.get_right()[0]) - 0.22
                if t.width > avail:
                    t.scale_to_fit_width(avail)
                t.next_to(fl, RIGHT, buff=0.12)
            return bg, fl, t

        e_head = self.rich("Магнитная энергия (BH)<sub>макс</sub>, кДж/м<sup>3</sup>", size=15, color=C_GOLD, bold=True).move_to([-3.3, 2.05, 0])
        bg_e1, fl_e1, t_e1 = make_bar(-3.3, 1.32, 0.96, "Nd–Fe–B: до 340 (РЕКОРД)", C_HARD)
        bg_e2, fl_e2, t_e2 = make_bar(-3.3, 0.65, 0.56, "Sm–Co: 110–207", C_SOFT)

        t_head = self.rich("Предельная рабочая температура T<sub>раб</sub>, °C", size=15, color=C_ACT, bold=True).move_to([3.3, 2.05, 0])
        bg_t1, fl_t1, t_t1 = make_bar(3.3, 1.32, 0.45, "Nd–Fe–B: ≤ 120–150 °C", C_HARD)
        bg_t2, fl_t2, t_t2 = make_bar(3.3, 0.65, 0.96, "Sm–Co: до 250–300 °C (РЕКОРД)", C_SOFT)

        c_nd = self.make_pill(
            "Nd–Fe–B: 38H, 42H, 30SH, 44SH",
            "• Цифра = (BH)<sub>макс</sub> (МГс·Э); буквы (H, SH) = уровень H<sub>cM</sub>\n"
            "• B<sub>r</sub> до 1,35 Тл · H<sub>c</sub> ≈ 900–1000 кА/м · боятся перегрева и коррозии",
            accent=C_HARD, width=6.1, bsize=12,
        ).move_to([-3.25, -1.10, 0])

        c_sm = self.make_pill(
            "Sm–Co: СМ110/1300, СМ150/900, СМК-1/5",
            "• Числа в дроби = (BH)<sub>макс</sub> / H<sub>cM</sub>\n"
            "• Стойкие к высоким температурам и агрессивным средам, дороже Nd–Fe–B",
            accent=C_SOFT, width=6.1, bsize=12,
        ).move_to([3.3, -1.10, 0])

        c_comp = self.make_pill(
            "Композиционные магнитотвёрдые материалы",
            "Порошок Ba / Sr-феррита + полимер или резина → высокая технологичность, гибкость и низкая стоимость",
            accent=C_PASS, width=12.6, bsize=13,
        ).move_to([0.0, -2.75, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(e_head, t_head, bg_e1, bg_e2, bg_t1, bg_t2), run_time=1.0)
        self.play(GrowFromEdge(fl_e1, LEFT), FadeIn(t_e1), GrowFromEdge(fl_t1, LEFT), FadeIn(t_t1), FadeIn(c_nd, shift=UP * 0.12), run_time=1.7)
        self.play(GrowFromEdge(fl_e2, LEFT), FadeIn(t_e2), GrowFromEdge(fl_t2, LEFT), FadeIn(t_t2), FadeIn(c_sm, shift=UP * 0.12), run_time=1.7)
        self.play(FadeIn(c_comp, shift=UP * 0.12), run_time=1.0)
        self.wait_rest(t0, dur)
        self.clear_all()
