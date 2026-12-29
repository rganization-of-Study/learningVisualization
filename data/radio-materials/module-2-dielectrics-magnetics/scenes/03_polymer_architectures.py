"""Фрагмент 03: Строение макромолекул полимеров."""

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
    "title": "Строение макромолекул полимеров",
    "summary": "Линейные, разветвлённые термопласты и сетчатые термореактивные полимеры.",
    "narration": "Полимеры — это высокомолекулярные соединения из множества повторяющихся звеньев-мономеров. Линейные и разветвлённые полимеры состоят из отдельных цепочек. Они гибкие, эластичные и термопластичные: при нагревании размягчаются и плавятся. Пространственные, или сетчатые полимеры имеют прочные поперечные сшивки между цепями. Они жёсткие и термореактивные: при нагревании не плавятся, а при сильном перегреве необратимо разрушаются."
}


class PolymerArchitectures(Scene):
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
        t0, dur = self.start_audio("m2_s2_01", fallback=18.0)
        title = self.make_title("Полимерные диэлектрики: строение макромолекул", C_BLUE)

        # 3 структуры: Линейная, Разветвлённая, Сетчатая (термореактивная)
        boxes = VGroup()
        specs = [
            (-4.25, "Линейная (термопласт)", "Гибкая, при нагреве\nразмягчается и плавится", C_GREEN),
            (0.0, "Разветвлённая", "Боковые ветви;\nтермопластична", C_BLUE),
            (4.25, "Пространственная (сетчатая)", "Сшивки между цепями;\nжёсткая, термореактивная", C_HOT),
        ]
        for x, h, b, col in specs:
            bg = RoundedRectangle(width=3.9, height=4.4, corner_radius=0.14, color=col, stroke_width=1.8, fill_color=C_PANEL, fill_opacity=0.92).move_to([x, -0.30, 0])
            th = self.rich(h, size=15, color=col, bold=True).move_to(bg.get_top() + DOWN * 0.34)
            tb = self.rich(b, size=13, color=C_TEXT, align=ORIGIN).move_to(bg.get_bottom() + UP * 0.48)
            boxes.add(VGroup(bg, th, tb))

        # 1) Линейные цепочки (3 параллельные линии из бусин)
        lin_chains = VGroup()
        for row_y in (0.65, -0.05, -0.75):
            pts = [[-5.55 + k * 0.44, row_y + (0.14 if k % 2 == 0 else -0.14), 0] for k in range(7)]
            ln = VMobject(color=C_GREEN, stroke_width=2.6).set_points_as_corners(pts)
            dots = VGroup(*[Dot(p, radius=0.075, color=C_GREEN) for p in pts])
            lin_chains.add(VGroup(ln, dots))

        # 2) Разветвлённая цепь
        main_pts = [[-1.3 + k * 0.44, 0.15 + (0.12 if k % 2 == 0 else -0.12), 0] for k in range(7)]
        br1 = [main_pts[2], [-0.42, 0.72, 0], [-0.08, 1.05, 0]]
        br2 = [main_pts[4], [0.46, -0.55, 0], [0.85, -0.82, 0]]
        br3 = [main_pts[1], [-0.86, -0.48, 0]]
        branch_mob = VGroup(
            VMobject(color=C_BLUE, stroke_width=2.6).set_points_as_corners(main_pts),
            VMobject(color=C_BLUE, stroke_width=2.4).set_points_as_corners(br1),
            VMobject(color=C_BLUE, stroke_width=2.4).set_points_as_corners(br2),
            VMobject(color=C_BLUE, stroke_width=2.4).set_points_as_corners(br3),
            *[Dot(p, radius=0.075, color=C_BLUE) for p in main_pts + br1[1:] + br2[1:] + br3[1:]],
        )

        # 3) Сетчатая структура (горизонтальные цепи + жёсткие поперечные сшивки!)
        net_rows = []
        net_mob = VGroup()
        for ry in (0.75, 0.0, -0.75):
            pts = [[3.05 + k * 0.60, ry, 0] for k in range(5)]
            net_rows.append(pts)
            net_mob.add(VMobject(color=C_HOT, stroke_width=2.6).set_points_as_corners(pts))
            net_mob.add(*[Dot(p, radius=0.075, color=C_HOT) for p in pts])
        cross_links = VGroup(
            Line(net_rows[0][1], net_rows[1][1], color=C_GOLD, stroke_width=3.2),
            Line(net_rows[0][3], net_rows[1][3], color=C_GOLD, stroke_width=3.2),
            Line(net_rows[1][2], net_rows[2][2], color=C_GOLD, stroke_width=3.2),
            Line(net_rows[1][4], net_rows[2][4], color=C_GOLD, stroke_width=3.2),
        )

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(boxes), run_time=1.0)
        self.play(Create(lin_chains), run_time=1.4)
        # Показываем гибкость термопласта — цепи слегка скользят друг относительно друга
        self.play(lin_chains[0].animate.shift(RIGHT * 0.28), lin_chains[2].animate.shift(LEFT * 0.28), run_time=0.9)
        self.play(Create(branch_mob), run_time=1.3)
        self.play(Create(net_mob), run_time=1.1)
        # Загораются жёсткие сшивки!
        self.play(LaggedStart(*[Create(cl) for cl in cross_links], lag_ratio=0.18), run_time=1.3)
        self.wait_rest(t0, dur)
        self.clear_all()
