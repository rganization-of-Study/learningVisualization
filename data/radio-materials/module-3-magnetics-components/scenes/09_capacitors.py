"""Фрагмент 09: Конденсаторы: диэлектрики, маркировка и УГО."""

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
    "title": "Конденсаторы: диэлектрики, маркировка и УГО",
    "summary": "Семиэлементный декодер ОС К52-18, коды диэлектриков, УГО и отличие вариконда от варикапа.",
    "narration": "Конденсатор предназначен для использования его электрической ёмкости. Конструктивно выпускают плоскопластинчатые, цилиндрические, секционные, дисковые, рулонные и чип-конденсаторы. По типу диэлектрика выделяют четыре семейства: органические, газообразные, неорганические и оксидные электролитические. Восемь параметров включают номинальную ёмкость из рядов йе, допуск, номинальное напряжение, тэ ка йе и старение. Также нормируют сопротивление изоляции и взаимно обратные тангенс угла потерь и добротность. Полное обозначение содержит семь элементов с дефисом после кода диэлектрика. Разберём пример: о эс ка пятьдесят два восемнадцать. О эс — категория качества, ка — постоянный конденсатор, пятьдесят два — пористый тантал, восемнадцать — номер разработки. Ключевые коды: десять и пятнадцать — керамические, пятидесятые — оксидные, пятьдесят восемь — ионисторы, семидесятые — плёночные. Электролитические конденсаторы полярны и маркируются по морозостойкости. Не путайте нелинейный конденсатор вариконд с полупроводниковым диодом варикапом."
}


class CapacitorsOverview(Scene):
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
        t0, dur = self.start_audio("m3_s4_01", fallback=32.0)
        title = self.make_title("Конденсаторы: конструкции, диэлектрики, маркировка и УГО", C_PASS)

        p_c, c_c = self.make_decoder([
            ("ОС", "Категория\n(нет→ВП)", C_HARD),
            ("К", "Подкласс\nК/КТ/КП/КН", C_PASS),
            ("52", "Диэлектрик\n(Ta порист.)", C_GOLD),
            ("-18", "№ раз-\nработки", C_SOFT),
            ("6,3В · 1000мкФ ±20%", "U<sub>ном</sub> · C<sub>ном</sub> · допуск", C_ACT),
            ("(В) · ТУ", "Климат · ТУ", C_CONN),
        ], token_size=19, max_w=12.4, max_h=2.0)
        dec_c = VGroup(p_c, c_c).move_to([0.0, 1.50, 0])

        c_grp = self.make_pill(
            "Коды групп диэлектрика (3-й элемент) и 8 параметров",
            "• <b>10 (<1600 В), 15 (≥1600 В)</b> — керамич. · <b>26</b> — тонкопл.\n"
            "• <b>50(Al), 51/52(Ta)</b> — окс.-эл. · <b>53</b> — окс.-п/п · <b>58</b> — ионисторы\n"
            "• <b>61</b> — вакуум. · <b>70, 73(лавсан), 75, 76, 78(PP)</b> — плёночные\n"
            "• <b>8 параметров:</b> C<sub>ном</sub> (E3–E192), ΔC, U<sub>ном</sub>, ТКЕ α<sub>C</sub>, β<sub>C</sub>,\n"
            "  tg δ = P<sub>a</sub>/P<sub>r</sub>, Q = 1/tg δ, R<sub>из</sub>  |  <b>Морозост.: Н, М, ПМ, ОМ</b>",
            accent=C_PASS, width=6.4, bsize=11,
        ).move_to([-3.1, -1.65, 0])

        # Выровненные слоты для всех 5 УГО конденсаторов
        def cap_sym(label, kind="std"):
            slot = Rectangle(width=1.18, height=1.10, stroke_opacity=0, fill_opacity=0)
            cy_s = 0.14
            l1 = Line([-0.50, cy_s, 0], [-0.09, cy_s, 0], stroke_width=2.2)
            p1 = Line([-0.09, cy_s - 0.24, 0], [-0.09, cy_s + 0.24, 0], color=C_PASS, stroke_width=2.8)
            p2 = Line([0.09, cy_s - 0.24, 0], [0.09, cy_s + 0.24, 0], color=C_PASS, stroke_width=2.8)
            l2 = Line([0.09, cy_s, 0], [0.50, cy_s, 0], stroke_width=2.2)
            g = VGroup(l1, p1, p2, l2)
            if kind == "pol":
                p1.set_stroke(C_GOLD, width=5.0)
                g.add(Text("+", font_size=12, color=C_GOLD, weight=BOLD).move_to([-0.26, cy_s + 0.20, 0]))
            elif kind == "var":
                g.add(Arrow([-0.32, cy_s - 0.28, 0], [0.32, cy_s + 0.28, 0], buff=0, color=C_SOFT, stroke_width=2.0, tip_length=0.10))
            elif kind == "trim":
                g.add(Line([-0.28, cy_s - 0.26, 0], [0.28, cy_s + 0.26, 0], color=C_SOFT, stroke_width=2.0))
                g.add(Line([0.20, cy_s + 0.34, 0], [0.36, cy_s + 0.18, 0], color=C_SOFT, stroke_width=2.0))
            elif kind == "varicond":
                g.add(Line([-0.32, cy_s - 0.24, 0], [-0.15, cy_s - 0.24, 0], color=C_ACT, stroke_width=2.0))
                g.add(Line([-0.15, cy_s - 0.24, 0], [0.28, cy_s + 0.26, 0], color=C_ACT, stroke_width=2.0))
                g.add(Text("U", font_size=11, color=C_ACT, weight=BOLD).move_to([0.35, cy_s + 0.24, 0]))
            t = self.rich(label, size=11, color=C_MUTED, align=ORIGIN).move_to([0, -0.38, 0])
            return VGroup(slot, g, t)

        ugo_row = VGroup(
            cap_sym("Пост.", "std"),
            cap_sym("Электрол.", "pol"),
            cap_sym("Перем.", "var"),
            cap_sym("Подстр.", "trim"),
            cap_sym("Вариконд", "varicond"),
        ).arrange(RIGHT, buff=0.06)
        if ugo_row.width > 5.85:
            ugo_row.scale_to_fit_width(5.85)

        c_warn = self.make_pill(
            "Конструкции (5) и различие вариконд / варикап",
            "• 5 видов: плоские, трубчатые, секционные, дисковые, рулонные\n"
            "• <b>Вариконд</b> — нелинейный конденсатор (C от поля E)\n"
            "• <b>Варикап</b> — полупроводниковый диод переменной ёмкости",
            accent=C_GOLD, width=5.9, bsize=11,
        )
        right_c = VGroup(ugo_row, c_warn).arrange(DOWN, buff=0.20).move_to([3.3, -1.65, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(p_c), LaggedStart(*[FadeIn(x) for x in c_c], lag_ratio=0.14), run_time=2.3)
        self.play(FadeIn(c_grp, shift=RIGHT * 0.15), run_time=1.3)
        self.play(FadeIn(right_c, shift=LEFT * 0.15), run_time=1.3)
        self.wait_rest(t0, dur)
        self.clear_all()
