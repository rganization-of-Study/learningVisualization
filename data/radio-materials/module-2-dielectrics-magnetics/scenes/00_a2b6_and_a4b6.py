"""Фрагмент 00: Соединения A2B6 и A4B6."""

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
    "title": "Соединения A2B6 и A4B6",
    "summary": "Спектральная шкала A2B6, термоэлектрика A4B6 и фазопеременная память на GeTe.",
    "narration": "Модуль два: диэлектрические и магнитные материалы. Начнём с завершения полупроводников — соединений второй и шестой, а также четвёртой и шестой групп. Широкозонные сульфид и селенид цинка имеют зазор от двух целых семи десятых до трёх целых семи десятых электронвольта. Они идут на люминофоры, ультрафиолетовые детекторы и окна инфракрасной оптики. Среднезонные сульфид и теллурид кадмия имеют зазор от полутора до двух целых четырёх десятых электронвольта. Их применяют в фоторезисторах, тонкоплёночных солнечных элементах и рентгеновских детекторах. Узкозонные ртуть-кадмий-теллур и соединения свинца незаменимы в инфракрасных матрицах и термогенераторах. А теллурид германия используется в фазопеременной памяти благодаря быстрому переключению фаз."
}


class A2B6AndA4B6Semiconductors(Scene):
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
        t0, dur = self.start_audio("m2_s1_01", fallback=26.0)
        title = self.make_title("Полупроводниковые соединения A<sup>II</sup>B<sup>VI</sup> и A<sup>IV</sup>B<sup>VI</sup>", C_PURPLE)

        # Спектральная шкала E_g (от 0 до 4 эВ: ИК -> Видимый -> УФ)
        spec_y = 1.95
        bar_ir = Rectangle(width=4.2, height=0.38, color="#DC2626", fill_color="#DC2626", fill_opacity=0.65, stroke_width=0).move_to([-3.9, spec_y, 0])
        bar_vis = Rectangle(width=3.6, height=0.38, color=C_GOLD, fill_color=C_GREEN, fill_opacity=0.65, stroke_width=0).next_to(bar_ir, RIGHT, buff=0)
        bar_uv = Rectangle(width=4.2, height=0.38, color=C_PURPLE, fill_color=C_PURPLE, fill_opacity=0.65, stroke_width=0).next_to(bar_vis, RIGHT, buff=0)
        t_ir = Text("ИК (0,1–1,0 эВ)", font_size=14, color=C_TEXT, weight=BOLD).move_to(bar_ir)
        t_vis = Text("Видимый / X-ray (1,5–2,4 эВ)", font_size=13, color=C_BG, weight=BOLD).move_to(bar_vis)
        t_uv = Text("УФ / люминофоры (2,7–3,7 эВ)", font_size=13, color=C_TEXT, weight=BOLD).move_to(bar_uv)

        # 3 карточки A2B6 под своими зонами спектра
        c_narrow = self.make_pill(
            "A<sup>II</sup>B<sup>VI</sup> узкозонные",
            "<b>HgCdTe</b> (0,1–1,0 эВ)\n<b>HgTe</b> — полуметалл\nИК-матрицы среднего и\nдальнего диапазона",
            accent=C_RED, width=3.85, bsize=13,
        ).move_to([-4.15, 0.25, 0])

        c_mid = self.make_pill(
            "A<sup>II</sup>B<sup>VI</sup> среднезонные",
            "<b>CdS, CdTe</b> (1,5–2,4 эВ)\nФоторезисторы (CdS),\nсолнечные элементы,\nрентген- и γ-детекторы",
            accent=C_GREEN, width=3.85, bsize=13,
        ).move_to([0.0, 0.25, 0])

        c_wide = self.make_pill(
            "A<sup>II</sup>B<sup>VI</sup> широкозонные",
            "<b>ZnS, ZnSe</b> (2,7–3,7 эВ)\nЛюминофоры, УФ-детекторы,\nокна инфракрасной оптики",
            accent=C_PURPLE, width=3.85, bsize=13,
        ).move_to([4.15, 0.25, 0])

        # Внизу: A4B6 + живая демонстрация фазопеременной памяти GeTe (аморфное <-> кристаллическое)
        c_a4b6 = self.make_pill(
            "A<sup>IV</sup>B<sup>VI</sup> (малая E<sub>g</sub>): PbS, PbSe, PbTe, GeTe, SnTe",
            "• ИК-детекторы · термогенераторы и термоэлектрика\n• <b>GeTe</b> — фазопеременная память (быстрый переход фаз)",
            accent=C_HOT, width=7.2, bsize=13,
        ).move_to([-2.45, -2.15, 0])

        # Мини-ячейка памяти GeTe справа внизу
        pcm_box = RoundedRectangle(width=4.4, height=1.55, corner_radius=0.12, color=C_GOLD, stroke_width=1.8, fill_color=C_PANEL, fill_opacity=0.95).move_to([3.85, -2.15, 0])
        pcm_lbl1 = self.rich("GeTe: аморфная (высокое R, «0»)", size=13, color=C_HOT, bold=True).move_to(pcm_box.get_top() + DOWN * 0.26)
        pcm_lbl2 = self.rich("GeTe: кристалл (низкое R, «1»)", size=13, color=C_GREEN, bold=True).move_to(pcm_lbl1)

        rng = np.random.default_rng(11)
        am_dots = VGroup(*[
            Dot(pcm_box.get_center() + DOWN * 0.16 + [float(rng.uniform(-1.6, 1.6)), float(rng.uniform(-0.35, 0.30)), 0], radius=0.07, color=C_HOT)
            for _ in range(12)
        ])
        cr_dots = VGroup(*[
            Dot(pcm_box.get_center() + DOWN * 0.16 + [-1.35 + i * 0.54, -0.22 + j * 0.44, 0], radius=0.075, color=C_GREEN)
            for i in range(6) for j in range(2)
        ])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(bar_ir, bar_vis, bar_uv, t_ir, t_vis, t_uv), run_time=1.2)
        self.play(FadeIn(c_wide, shift=UP * 0.15), run_time=1.0)
        self.play(FadeIn(c_mid, shift=UP * 0.15), run_time=1.0)
        self.play(FadeIn(c_narrow, shift=UP * 0.15), run_time=1.0)
        self.play(FadeIn(c_a4b6, shift=RIGHT * 0.15), FadeIn(pcm_box, pcm_lbl1, am_dots), run_time=1.2)
        # Импульс переключения фазы GeTe!
        self.play(Flash(pcm_box.get_center() + DOWN * 0.16, color=C_GOLD, line_length=0.25), ReplacementTransform(am_dots, cr_dots), ReplacementTransform(pcm_lbl1, pcm_lbl2), run_time=1.5)
        self.wait_rest(t0, dur)
        self.clear_all()
