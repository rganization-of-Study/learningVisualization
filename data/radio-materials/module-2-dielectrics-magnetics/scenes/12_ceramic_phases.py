"""Фрагмент 12: Технология и три фазы керамики."""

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
    "title": "Технология и три фазы керамики",
    "summary": "Порошковая технология обжига, кристаллическая, стекловидная и газовая фазы пробоя.",
    "narration": "Керамика объединяет неорганические материалы с общей технологией: смешивание порошков, формование и обжиг. В структуре любой керамики присутствуют три фазы. Кристаллическая фаза задаёт основные физические свойства, а стекловидная обеспечивает технологичность и связку. Газовая фаза в виде микропор резко снижает механическую прочность и становится очагом электрического пробоя."
}


class CeramicTechnologyAndPhases(Scene):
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
        t0, dur = self.start_audio("m2_s5_01", fallback=16.0)
        title = self.make_title("Керамические материалы: технология и 3 фазы структуры", C_TEAL)

        # Верх: 3 шага технологии керамики
        t_steps = ["1. Подбор и\nсмешивание порошков", "2. Формование\nзаготовки", "3. Высокотемпературный\nобжиг (спекание)"]
        t_cols = [C_BLUE, C_TEAL, C_HOT]
        tech_row = VGroup()
        for idx, (st, col) in enumerate(zip(t_steps, t_cols)):
            b = RoundedRectangle(width=3.45, height=0.88, corner_radius=0.10, color=col, fill_color=C_PANEL, fill_opacity=0.95, stroke_width=2.0)
            t = self.rich(st, size=14, color=col, bold=True, align=ORIGIN).move_to(b)
            tech_row.add(VGroup(b, t))
        tech_row.arrange(RIGHT, buff=0.65).move_to([0, 1.90, 0])
        a1 = Arrow(tech_row[0].get_right(), tech_row[1].get_left(), buff=0.08, color=C_GOLD, stroke_width=2.6, tip_length=0.14)
        a2 = Arrow(tech_row[1].get_right(), tech_row[2].get_left(), buff=0.08, color=C_GOLD, stroke_width=2.6, tip_length=0.14)

        # Нижняя левая зона: микроструктура 3 фаз (кристаллы + стекловидная матрица + поры -> искра пробоя в поре!)
        mic = RoundedRectangle(width=5.4, height=3.4, corner_radius=0.14, color=C_BLUE, fill_color="#17253B", fill_opacity=0.90, stroke_width=2.0).move_to([-3.3, -1.15, 0])
        crysts = VGroup(
            Polygon([-5.3, -0.2, 0], [-4.1, 0.2, 0], [-3.8, -0.8, 0], [-5.1, -1.0, 0], color=C_TEAL, fill_color=C_TEAL, fill_opacity=0.45, stroke_width=2),
            Polygon([-3.3, 0.1, 0], [-1.7, 0.25, 0], [-1.4, -0.75, 0], [-3.0, -0.85, 0], color=C_TEAL, fill_color=C_TEAL, fill_opacity=0.45, stroke_width=2),
            Polygon([-5.1, -1.5, 0], [-3.6, -1.35, 0], [-3.4, -2.55, 0], [-5.0, -2.5, 0], color=C_TEAL, fill_color=C_TEAL, fill_opacity=0.45, stroke_width=2),
            Polygon([-2.7, -1.35, 0], [-1.2, -1.25, 0], [-1.3, -2.55, 0], [-2.9, -2.45, 0], color=C_TEAL, fill_color=C_TEAL, fill_opacity=0.45, stroke_width=2),
        )
        pore = Circle(radius=0.34, color=C_RED, fill_color=C_BG, fill_opacity=0.95, stroke_width=2.4).move_to([-3.30, -1.15, 0])
        pore_t = Text("Пора", font_size=12, color=C_RED, weight=BOLD).move_to(pore)
        spark = VMobject(color=C_GOLD, stroke_width=3.2).set_points_as_corners([
            [-3.30, -0.82, 0], [-3.42, -1.02, 0], [-3.18, -1.22, 0], [-3.30, -1.48, 0],
        ])

        # Нижняя правая зона: расшифровка 3 фаз
        ph_cards = VGroup(
            self.make_pill("1. Кристаллическая фаза", "Задаёт основные физические и диэлектрические свойства", C_TEAL, 6.0, 14),
            self.make_pill("2. Стекловидная фаза", "Связывает зёрна, определяет технологичность обжига", C_BLUE, 6.0, 14),
            self.make_pill("3. Газовая фаза (микропоры)", "Снижает прочность и E<sub>пр</sub> — очаг пробоя!", C_RED, 6.0, 14),
        ).arrange(DOWN, buff=0.22).move_to([3.25, -1.15, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(tech_row[0]), run_time=0.8)
        self.play(GrowArrow(a1), FadeIn(tech_row[1]), run_time=0.8)
        self.play(GrowArrow(a2), FadeIn(tech_row[2]), run_time=0.8)
        self.play(FadeIn(mic, crysts), FadeIn(ph_cards[0], ph_cards[1]), run_time=1.3)
        self.play(FadeIn(pore, pore_t, ph_cards[2]), run_time=1.0)
        # Электрический пробой внутри газовой поры!
        self.play(FadeOut(pore_t), Create(spark), Flash(pore.get_center(), color=C_GOLD, line_length=0.20), run_time=0.8)
        self.wait_rest(t0, dur)
        self.clear_all()
