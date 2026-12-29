"""Фрагмент 16: Пироэлектрики и электреты."""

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
    "title": "Пироэлектрики и электреты",
    "summary": "Термоиндуцированный заряд в пироэлектриках и постоянное поле электретов.",
    "narration": "Третий класс активных диэлектриков — пироэлектрики, такие как танталат и ниобат лития. При изменении температуры кристалла его спонтанная поляризация меняется, и на обкладках возникает электрический заряд. На этом эффекте работают инфракрасные детекторы и тепловизоры. Четвёртый класс — электреты из тефлона или полиэтилена. После предварительной поляризации они годами сохраняют замороженный заряд и создают собственное внешнее поле. Это явление служит основой электростатических микрофонов и датчиков давления."
}


class PyroelectricsAndElectrets(Scene):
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
        t0, dur = self.start_audio("m2_s6_02", fallback=18.0)
        title = self.make_title("Пироэлектрики и электреты", C_HOT)

        # --- СЛЕВА: ПИРОЭЛЕКТРИК (нагрев ΔT -> возникает заряд!) ---
        heat_v = ValueTracker(0.0)
        pc = np.array([-3.35, 0.55, 0])
        pyro_cryst = always_redraw(lambda: RoundedRectangle(
            width=2.8, height=1.45, corner_radius=0.10,
            color=self.heat_color(0.2 + 0.8 * heat_v.get_value()),
            fill_color=self.heat_color(0.2 + 0.8 * heat_v.get_value()),
            fill_opacity=0.32, stroke_width=2.6,
        ).move_to(pc))
        p_t = self.rich("LiTaO<sub>3</sub> / LiNbO<sub>3</sub>", size=15, color=C_TEXT, bold=True).move_to(pc)
        ir_rays = VGroup(*[Arrow([-5.2 + k * 0.45, 2.15, 0], [-4.2 + k * 0.45, 1.32, 0], color=C_RED, stroke_width=2.8, tip_length=0.14) for k in range(3)])
        ir_t = self.rich("ИК / нагрев ΔT", size=14, color=C_RED, bold=True).move_to([-4.6, 2.38, 0])
        p_charge = self.rich("+Q  /  −Q → сигнал!", size=15, color=C_GOLD, bold=True).move_to([pc[0], -0.50, 0])
        pyro_box = self.make_pill(
            "Пироэлектрики",
            "• Заряд возникает при <b>изменении температуры ΔT</b>\n• Материалы: танталат лития, ниобат лития\n• Применение: ИК-детекторы, тепловизоры, пиросенсоры",
            accent=C_HOT, width=5.9, bsize=13,
        ).move_to([-3.35, -2.15, 0])

        # --- СПРАВА: ЭЛЕКТРЕТ (замороженные диполи + силовые линии внешнего поля!) ---
        ec = np.array([3.35, 0.55, 0])
        el_slab = RoundedRectangle(width=3.6, height=1.10, corner_radius=0.10, color=C_BLUE, fill_color=C_BLUE, fill_opacity=0.28, stroke_width=2.4).move_to(ec)
        el_dips = VGroup(*[
            Arrow([ec[0] - 1.2 + k * 0.6, ec[1] - 0.35, 0], [ec[0] - 1.2 + k * 0.6, ec[1] + 0.35, 0], color=C_GOLD, stroke_width=2.6, tip_length=0.14)
            for k in range(5)
        ])
        # Силовые линии внешнего поля огибают электрет СНАРУЖИ (края пластины ±1.80; петли выходят на ±2.36!)
        field_arcs = VGroup(
            CubicBezier(
                ec + [-1.20, 0.58, 0],
                ec + [-2.75, 1.15, 0],
                ec + [-2.75, -1.15, 0],
                ec + [-1.20, -0.58, 0],
                color=C_TEAL, stroke_width=2.3,
            ),
            CubicBezier(
                ec + [1.20, 0.58, 0],
                ec + [2.75, 1.15, 0],
                ec + [2.75, -1.15, 0],
                ec + [1.20, -0.58, 0],
                color=C_TEAL, stroke_width=2.3,
            ),
        )
        el_cap = self.rich("Постоянное внешнее поле E", size=14, color=C_TEAL, bold=True).move_to([ec[0], 1.75, 0])
        el_box = self.make_pill(
            "Электреты (аналог постоянного магнита)",
            "• Создают внешнее поле за счёт предварительной поляризации\n• Материалы: <b>тефлон (ПТФЭ), полиэтилен</b>\n• Применение: электростатические микрофоны, датчики давления",
            accent=C_BLUE, width=5.9, bsize=13,
        ).move_to([3.35, -2.15, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(pyro_cryst, p_t, pyro_box), run_time=1.0)
        self.play(LaggedStart(*[GrowArrow(r) for r in ir_rays], lag_ratio=0.15), FadeIn(ir_t), heat_v.animate.set_value(1.0), run_time=1.8)
        self.play(FadeIn(p_charge, shift=UP * 0.1), run_time=0.7)

        self.play(FadeIn(el_slab, el_box), LaggedStart(*[GrowArrow(d) for d in el_dips], lag_ratio=0.10), run_time=1.5)
        self.play(Create(field_arcs), FadeIn(el_cap), run_time=1.2)
        self.wait_rest(t0, dur)
        self.clear_all()
