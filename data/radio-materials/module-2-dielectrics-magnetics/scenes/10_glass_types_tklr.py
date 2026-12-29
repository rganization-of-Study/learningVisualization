"""Фрагмент 10: Классы стёкол и согласование ТКЛР."""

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
    "title": "Классы стёкол и согласование ТКЛР",
    "summary": "Пять классов стёкол, вакуумплотный спай стекло–металл и декодер марки С52-1.",
    "narration": "По назначению стёкла делят на пять классов. Электровакуумные боросиликатные и алюмосиликатные стёкла идут на колбы ламп и трубок. Их коэффициент линейного расширения обязан совпадать с металлом выводов, иначе спай треснет. Различают платиновую группу девяносто, молибденовую пятьдесят и вольфрамовую сорок на десять в минус седьмой. В марках вроде эс пятьдесят два один буква эс означает стекло, первое число — коэффициент расширения, второе — номер. Изоляторные свинцовые стёкла герметизируют кристаллы, а светотехнические управляют спектром. Лазерные стёкла с ионами неодима служат активными средами, а тонкие нити стекловолокна образуют стеклотекстолиты."
}


class GlassTypesAndTklr(Scene):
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
        t0, dur = self.start_audio("m2_s4_02", fallback=26.0)
        title = self.make_title("Виды стёкол по назначению и согласование ТКЛР", C_TEAL)

        # Слева вверху: АНИМАЦИЯ СОГЛАСОВАНИЯ ТКЛР (металл + стекло в спае при нагреве!)
        seal_y = 1.15
        glass_w = ValueTracker(3.4)
        metal_w = ValueTracker(3.4)

        seal_mob = always_redraw(lambda: VGroup(
            Rectangle(width=glass_w.get_value(), height=0.52, color=C_BLUE, fill_color=C_BLUE, fill_opacity=0.35, stroke_width=2.2).move_to([-3.35, seal_y + 0.28, 0]),
            Rectangle(width=metal_w.get_value(), height=0.46, color=C_SLATE, fill_color=C_SLATE, fill_opacity=0.72, stroke_width=2.0).move_to([-3.35, seal_y - 0.22, 0]),
        ))
        s_lbl_g = Text("Стекло", font_size=14, color=C_BLUE, weight=BOLD).move_to([-3.35, seal_y + 0.78, 0])
        s_lbl_m = Text("Металл ввода", font_size=14, color=C_SLATE, weight=BOLD).move_to([-3.35, seal_y - 0.72, 0])
        s_stat1 = self.rich("Разный ТКЛР → спай трескается!", size=14, color=C_RED, bold=True).move_to([-3.35, -0.10, 0])
        s_stat2 = self.rich("Согласованный ТКЛР → вакуумплотный спай", size=14, color=C_GREEN, bold=True).move_to(s_stat1)
        crack = VMobject(color=C_RED, stroke_width=3.2).set_points_as_corners([[-3.9, seal_y + 0.04, 0], [-3.6, seal_y + 0.28, 0], [-3.75, seal_y + 0.50, 0]])

        # Слева внизу: декодер электровакуумных стёкол С52-1
        p_gl, c_gl = self.make_decoder([
            ("С", "Стекло", C_BLUE),
            ("52", "ТКЛР\n×10<sup>−7</sup> 1/К", C_GOLD),
            ("-1", "Номер\nразработки", C_TEAL),
        ], token_size=26)
        dec_gl = VGroup(p_gl, c_gl).scale(0.88).move_to([-3.35, -2.05, 0])

        # Справа: 5 классов стёкол
        classes_g = VGroup(
            self.make_pill("1. Электровакуумные (С52-1, С78-5, С93-1)", "Платиновая 90 · молибденовая 50 · вольфрамовая 40 (×10<sup>−7</sup> 1/К)", C_BLUE, 6.2, 13),
            self.make_pill("2. Изоляторные (свинцово-силикатные)", "Изоляторы, герметизация, защита кристаллов", C_GOLD, 6.2, 13),
            self.make_pill("3. Светотехнические", "Алюмо-/боросиликатные, фосфатные → цветная оптика", C_GREEN, 6.2, 13),
            self.make_pill("4. Лазерные (баритовый крон + ионы Nd)", "Активные среды лазеров; дешевле монокристаллов, ниже λ", C_RED, 6.2, 13),
            self.make_pill("5. Стекловолокно", "Тонкие нити → стеклоткани, стеклотекстолиты", C_TEAL, 6.2, 13),
        ).arrange(DOWN, buff=0.14).move_to([3.2, -0.25, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(seal_mob, s_lbl_g, s_lbl_m), run_time=1.0)
        # Несогласованный нагрев: металл вырос сильнее стекла -> трещина!
        self.play(metal_w.animate.set_value(4.5), glass_w.animate.set_value(3.7), run_time=1.3)
        self.play(Create(crack), FadeIn(s_stat1), run_time=0.6)
        self.wait(0.6)
        # Согласование ТКЛР: расширяются синхронно!
        self.play(FadeOut(crack), glass_w.animate.set_value(3.4), metal_w.animate.set_value(3.4), run_time=0.6)
        self.play(glass_w.animate.set_value(4.4), metal_w.animate.set_value(4.4), ReplacementTransform(s_stat1, s_stat2), run_time=1.2)

        self.play(FadeIn(p_gl), LaggedStart(*[FadeIn(x) for x in c_gl], lag_ratio=0.18), run_time=2.0)
        for cg in classes_g:
            self.play(FadeIn(cg, shift=LEFT * 0.18), run_time=0.95)
        self.wait_rest(t0, dur)
        self.clear_all()
