"""Фрагмент 13: Установочная керамика (НЧ, ВЧ, СВЧ)."""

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
C_BLUE = "#38BDF8"
C_TEAL = "#2DD4BF"
C_GREEN = "#34D399"
C_PURPLE = "#A78BFA"
C_GOLD = "#FACC15"
C_HOT = "#FB923C"
C_RED = "#F87171"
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
    "title": "Установочная керамика (НЧ, ВЧ, СВЧ)",
    "summary": "Фарфор, ультрафарфор, стеатит, форстерит, корундовый поликор и бериллиевый брокерит.",
    "narration": "Установочную керамику делят на низкочастотную и высокочастотную. Классический фарфор эм двадцать три и радиофарфор с оксидом бария работают на низких и средних частотах. Ультрафарфор содержит свыше восьмидесяти процентов оксида алюминия и обеспечивает малые потери на высоких частотах. Для тех же задач применяют цельзиановую и стеатитовую керамику марок цэ эм три и эс пэ ка. Форстеритовая керамика эф пятьдесят восемь и эл эф одиннадцать отличается вакуумплотностью и высоким сопротивлением. Для подложек микросхем сверхвысоких частот применяют корундовый поликор из девяноста девяти процентов оксида алюминия. Рекордную теплопроводность до двухсот ватт на метр-кельвин даёт бериллиевая керамика брокерит. Однако при её обработке требуется особая защита, поскольку пыль оксида бериллия канцерогенна."
}


class InstallationCeramics(Scene):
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

    def make_title(self, text: str, accent=C_BLUE) -> VGroup:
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
        accent=C_BLUE,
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

    def make_decoder(
        self,
        parts: list[tuple[str, str, str]],
        token_size: int = 24,
    ) -> tuple[VGroup, VGroup]:
        pills = VGroup()
        for tok, _, col in parts:
            t = self.rich(tok, size=token_size, color=C_TEXT, bold=True)
            b = RoundedRectangle(
                width=max(0.60, t.width + 0.28),
                height=0.64,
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
        t0, dur = self.start_audio("m2_s5_02", fallback=26.0)
        title = self.make_title("Установочная керамика: НЧ, ВЧ и подложки СВЧ", C_TEAL)

        # 6 видов установочной керамики с наглядной полосой класса (от НЧ до СВЧ-лидеров)
        items = [
            ("Фарфор / радиофарфор", "М-23, РФ-34/42", "Глина, кварц, шпат (+BaO) · ε≈6–7 · НЧ/СЧ изоляторы", 1.2, C_SLATE),
            ("Ультрафарфор", "УФ-46, УФ-50, УФ-53", ">80% Al<sub>2</sub>O<sub>3</sub> + BaO · ε≈8, tgδ~7·10<sup>−4</sup> · прочный ВЧ", 2.0, C_BLUE),
            ("Цельзиан / Стеатит", "ЦМ-3, СПК, С-4", "tgδ~5·10<sup>−4</sup>, ε≈5,7–6 · обтекатели, каркасы, патроны", 2.4, C_TEAL),
            ("Форстеритовая", "Ф-58, ЛФ-11", "ρ > 10<sup>14</sup> Ом·м, E<sub>пр</sub> = 15–25 МВ/м · вакуумплотная", 2.8, C_GREEN),
            ("Поликор (корунд)", "99% Al<sub>2</sub>O<sub>3</sub>", "Низкие потери, высокая λ и прочность → подложки СВЧ", 3.6, C_GOLD),
            ("Брокерит (BeO)", "λ до 200 Вт/(м·К)!", "tgδ~3·10<sup>−4</sup> · рекордный теплоотвод · ПЫЛЬ КАНЦЕРОГЕННА!", 5.0, C_RED),
        ]
        rows = VGroup()
        bars = []
        for idx, (nm, mk, desc, score, col) in enumerate(items):
            y = 1.95 - idx * 0.94
            t_nm = self.rich(f"{nm}", size=15, color=col, bold=True)
            if t_nm.width > 3.25:
                t_nm.scale_to_fit_width(3.25)
            t_nm.move_to([-6.3, y + 0.16, 0], aligned_edge=LEFT)
            t_mk = self.rich(mk, size=13, color=C_GOLD if col != C_RED else C_RED, bold=True).move_to([-6.3, y - 0.18, 0], aligned_edge=LEFT)
            bg = RoundedRectangle(width=3.2, height=0.30, corner_radius=0.06, color=C_BORDER, fill_color=C_PANEL, fill_opacity=0.9).move_to([-1.25, y, 0])
            fl = RoundedRectangle(width=3.1 * (score / 5.2), height=0.24, corner_radius=0.05, color=col, fill_color=col, fill_opacity=0.88, stroke_width=0).align_to(bg, LEFT).shift(RIGHT * 0.03).set_y(y)
            t_ds = self.rich(desc, size=13, color=C_TEXT)
            if t_ds.width > 5.85:
                t_ds.scale_to_fit_width(5.85)
            t_ds.move_to([0.65, y, 0], aligned_edge=LEFT)
            rows.add(VGroup(t_nm, t_mk, bg, t_ds))
            bars.append(fl)

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(rows), run_time=1.0)
        for idx, fl in enumerate(bars):
            self.play(GrowFromEdge(fl, LEFT), run_time=0.95)
            if idx == 5:
                self.play(Indicate(rows[5][0], color=C_RED, scale_factor=1.08), run_time=0.6)
        self.wait_rest(t0, dur)
        self.clear_all()
