"""Фрагмент 15: Интегральные микросхемы (ИМС)."""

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
    "title": "Интегральные микросхемы (ИМС)",
    "summary": "Технологии, пороги степени интеграции, декодер К155ЛА3А, Pro Electron и корпуса DIP/SIP/ZIP.",
    "narration": "Интегральная микросхема — изделие, в котором элементы выполнены нераздельно в кристалле или на подложке. Компонент можно выделить как самостоятельную деталь. А сочетание плёночных элементов и дискретных компонентов образует гибридную микросхему. По технологии различают полупроводниковые, плёночные и гибридные микросхемы. Полупроводниковые бывают биполярными, эм о пэ и комплементарными ка эм о пэ. По способу обработки сигнала схемы делят на аналоговые, цифровые и аналого-цифровые. Сложность оценивают плотностью упаковки и степенью интеграции ка, равной десятичному логарифму числа элементов. Малые микросхемы содержат до ста элементов, средние — до тысячи цифровых и пятисот аналоговых. Большие схемы имеют свыше тысячи цифровых или пятисот аналоговых элементов. К сверхбольшим относят схемы свыше ста тысяч цифровых регулярных или десяти тысяч аналоговых элементов. В отечественной маркировке пять элементов: префикс, серия, функциональная группа, вариант и версия. Первая цифра серии задаёт технологию: один, пять и шесть — монолитные, семь — бескорпусные, а два, четыре и восемь — гибридные. В системе про-электрон буквы эс, тэ и у задают цифровую, аналоговую или смешанную схему. А для навесного монтажа применяют три типа корпусов: дип, сип и зип."
}


class IntegratedCircuits(Scene):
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
        t0, dur = self.start_audio("m3_s6_01", fallback=32.0)
        title = self.make_title("Интегральные микросхемы (ИМС): технологии, интеграция, марки и корпуса", C_ACT)

        c_ic_def = self.make_pill(
            "Технологии и степень интеграции K = lg(N)",
            "• <b>Элемент</b> — неразделен с кристаллом; <b>компонент</b> — выделяем\n"
            "• <b>Технологии:</b> полупроводниковые (БПТ, МОП/КМОП), плёночные\n"
            "  (тонко-/толстоплёночные), <b>гибридные</b> (плёнки + дискретные)\n"
            "• <b>МИС:</b> ≤ 100   ·   <b>СИС:</b> 101–1000 цифр. / 101–500 аналог.\n"
            "• <b>БИС:</b> > 1000 / > 500   ·   <b>СБИС:</b> > 100 000 рег. (> 50 000 нерег.) / > 10 000 анал.",
            accent=C_ACT, width=6.4, bsize=11,
        ).move_to([-3.1, 1.05, 0])

        p_ic, c_ic = self.make_decoder([
            ("К / Э", "Комм./Эксп.\n(нет→ВП)", C_HARD),
            ("1 / 2 / 7", "1,5,6-п/п · 7-б/к\n2,4,8-гибрид.", C_GOLD),
            ("55", "№ серии", C_SOFT),
            ("ЛА", "Функц.\nгруппа", C_PASS),
            ("3 А", "Вариант ·\nверсия", C_EKB),
        ], token_size=19, max_w=6.3, max_h=1.90)
        dec_ic = VGroup(p_ic, c_ic).move_to([-3.1, -1.65, 0])
        pro_ic = self.rich("Pro Electron: <b>S</b>-цифр., <b>T</b>-аналог., <b>U</b>-АЦП + темп. диапазон + корпус", size=12, color=C_MUTED).move_to([-3.1, -3.05, 0])

        c_ic_par = self.make_pill(
            "5 основных параметров ИМС",
            "1) Напряжение питания   ·   2) Потребляемая мощность\n"
            "3) Напряжение логического нуля   ·   4) Коэффициент усиления\n"
            "5) Диапазон рабочих частот",
            accent=C_GOLD, width=5.9, bsize=12,
        ).move_to([3.3, 1.65, 0])

        # Выровненные слоты для 3 корпусов навесного монтажа
        def pkg_slot(body_mob, pins_mob, lbl_txt, col):
            slot = Rectangle(width=1.85, height=1.80, stroke_opacity=0, fill_opacity=0)
            body_mob.move_to([0, 0.25, 0])
            pins_mob.shift(UP * 0.25)
            t = self.rich(lbl_txt, size=11, color=col, align=ORIGIN).move_to([0, -0.68, 0])
            return VGroup(slot, body_mob, pins_mob, t)

        dip_p = VGroup(
            *[Line([-0.55 + k * 0.275, 0.30, 0], [-0.55 + k * 0.275, 0.52, 0], color=C_GOLD, stroke_width=2.5) for k in range(5)],
            *[Line([-0.55 + k * 0.275, -0.30, 0], [-0.55 + k * 0.275, -0.52, 0], color=C_GOLD, stroke_width=2.5) for k in range(5)],
        )
        sip_p = VGroup(*[Line([-0.55 + k * 0.275, -0.26, 0], [-0.55 + k * 0.275, -0.56, 0], color=C_GOLD, stroke_width=2.5) for k in range(5)])
        zip_p = VGroup(*[
            Line([-0.55 + k * 0.275, -0.26, 0], [-0.55 + k * 0.275, -0.46 if k % 2 == 0 else -0.62, 0], color=C_GOLD, stroke_width=2.5)
            for k in range(5)
        ])

        pkgs = VGroup(
            pkg_slot(Rectangle(width=1.50, height=0.60, color=C_SOFT, fill_color=C_PANEL_ALT, fill_opacity=0.95, stroke_width=2), dip_p, "<b>DIP</b>\n2 ряда выводов", C_SOFT),
            pkg_slot(Rectangle(width=1.50, height=0.52, color=C_PASS, fill_color=C_PANEL_ALT, fill_opacity=0.95, stroke_width=2), sip_p, "<b>SIP</b>\nс 1 стороны", C_PASS),
            pkg_slot(Rectangle(width=1.50, height=0.52, color=C_EKB, fill_color=C_PANEL_ALT, fill_opacity=0.95, stroke_width=2), zip_p, "<b>ZIP</b>\nзигзаг выводов", C_EKB),
        ).arrange(RIGHT, buff=0.14)
        pkg_grp = VGroup(self.rich("Корпуса навесного монтажа (число = выводы)", size=13, color=C_GOLD, bold=True), pkgs).arrange(DOWN, buff=0.18).move_to([3.3, -1.45, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(c_ic_def, shift=RIGHT * 0.15), run_time=1.4)
        self.play(FadeIn(p_ic), LaggedStart(*[FadeIn(x) for x in c_ic], lag_ratio=0.14), FadeIn(pro_ic), run_time=2.2)
        self.play(FadeIn(c_ic_par, shift=LEFT * 0.15), FadeIn(pkg_grp, shift=UP * 0.12), run_time=1.5)
        self.wait_rest(t0, dur)
        self.clear_all()
