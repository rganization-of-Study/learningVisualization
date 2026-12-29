"""Фрагмент 13: Флюсы: физика смачивания и группы активности."""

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
C_CU = "#E07A5F"
C_AL = "#94A3B8"
C_NI = "#38BDF8"
C_CR = "#34D399"
C_MN = "#A78BFA"
C_FE = "#64748B"
C_GOLD = "#FACC15"
C_HOT = "#FB923C"
C_RED = "#F87171"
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
    "title": "Флюсы: физика смачивания и группы активности",
    "summary": "Снятие оксидной плёнки флюсом, пять групп активности и расшифровка букв марок.",
    "narration": "При нагреве на металле возникает оксидная плёнка, и расплавленный припой собирается в шарик, не смачивая площадку. Флюсы — вспомогательные непроводящие вещества для очистки от оксидов и защиты от окисления. Они снижают поверхностное натяжение и обеспечивают ровное растекание припоя. По активности различают пять групп флюсов. Некоррозионные канифольные ка, эф ка э и эф гэ ка, а также эл тэ и сто двадцать безопасны для печатных плат. Антикоррозионные вэ тэ эс и эф тэ ка а подходят для меди, серебра и алюминия. Активные флюсы с хлористым цинком и кислотой — ка э цэ, эф пэ и цэ эс ка — требуют тщательной отмывки. Для твёрдых припоев применяют составы на основе буры, а также марки эф тридцать четыре а и эф двести десять."
}


class FluxesAndWetting(Scene):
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

    def make_title(self, text: str, accent=C_NI) -> VGroup:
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
        accent=C_NI,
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

    def make_comp_bar(
        self,
        segments: list[tuple[float, str, str]],
        width: float = 5.4,
        height: float = 0.44,
    ) -> VGroup:
        bar_grp = VGroup()
        x_cur = -width / 2.0
        for frac, label, col in segments:
            w = max(0.06, width * frac)
            rect = Rectangle(
                width=w, height=height, color=C_BG, stroke_width=1.5,
                fill_color=col, fill_opacity=0.88,
            ).move_to([x_cur + w / 2.0, 0, 0])
            bar_grp.add(rect)
            if label and w > 0.55:
                t = self.rich(label, size=14, color=C_BG if col in (C_GOLD, C_NI, C_CR) else C_TEXT, bold=True)
                if t.width > w - 0.12:
                    t.scale_to_fit_width(w - 0.12)
                t.move_to(rect)
                bar_grp.add(t)
            x_cur += w
        return bar_grp

    def make_decoder(
        self,
        parts: list[tuple[str, str, str]],
        token_size: int = 26,
    ) -> tuple[VGroup, VGroup]:
        pills = VGroup()
        for tok, _, col in parts:
            t = self.rich(tok, size=token_size, color=C_TEXT, bold=True)
            b = RoundedRectangle(
                width=max(0.60, t.width + 0.28),
                height=0.66,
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
        t0, dur = self.start_audio("s4_02", fallback=24.0)
        title = self.make_title("Флюсы: физика смачивания и 5 групп активности", C_CR)

        pad = Rectangle(width=4.8, height=0.62, color=C_CU, fill_color=C_CU, fill_opacity=0.50, stroke_width=2).move_to([-3.4, -0.75, 0])
        pad_lbl = Text("Медь (контактная площадка)", font_size=14, color=C_TEXT).move_to(pad)
        ox = Rectangle(width=4.8, height=0.16, color=C_RED, fill_color=C_RED, fill_opacity=0.85, stroke_width=0).next_to(pad, UP, buff=0)
        ox_lbl = self.rich("Оксидная плёнка", size=13, color=C_RED, bold=True).next_to(ox, UP, buff=0.14).align_to(ox, LEFT)

        drop_top = ox.get_top() + UP * 1.45
        ball = Circle(radius=0.40, color=C_AL, fill_color=C_AL, fill_opacity=0.92).move_to(drop_top)
        ball_landed = Circle(radius=0.40, color=C_AL, fill_color=C_AL, fill_opacity=0.92).next_to(ox, UP, buff=0.02)

        flux_wave = RoundedRectangle(width=4.7, height=0.45, corner_radius=0.18, color=C_CR, fill_color=C_CR, fill_opacity=0.30, stroke_width=1.8).next_to(pad, UP, buff=0)
        fillet = Polygon(
            pad.get_top() + LEFT * 1.9,
            pad.get_top() + LEFT * 1.0 + UP * 0.30,
            pad.get_top() + RIGHT * 1.0 + UP * 0.30,
            pad.get_top() + RIGHT * 1.9,
            color=C_GOLD, fill_color=C_GOLD, fill_opacity=0.92, stroke_width=1.8,
        )
        cap_st = self.rich("1. Оксид мешает смачиванию (высокий угол)", size=14, color=C_RED, bold=True).next_to(pad, DOWN, buff=0.22)
        cap_ok = self.rich("2. Флюс снял оксид → припой ровно растёкся", size=14, color=C_CR, bold=True).move_to(cap_st)

        c_code = self.make_pill("Буквы флюсов", "<b>Ф</b>-флюс · <b>К</b>-канифоль · <b>С</b>-спирт · <b>Г</b>-глицерин · <b>П</b>-смола · <b>Ц</b>-ZnCl<sub>2</sub> · <b>А</b>-NH<sub>4</sub>Cl", C_NI, width=6.1, bsize=13)
        c_grp = self.make_pill(
            "Группы активности и марки",
            "1) Бескислотные: <b>К, ФКЭ, ФГК</b> (промывка спиртом)\n"
            "2) Слабоактивир.: <b>ЛТИ-120</b> (канифоль + активатор)\n"
            "3) Антикоррозионные: <b>ВТС, ФТКА</b> (Cu, Ag, Pt, Al)\n"
            "4) Активные: <b>КЭЦ, ФП, ЦСК</b> (ZnCl<sub>2</sub>/HCl — жёсткая отмывка)\n"
            "5) Для твёрдых припоев: <b>бура (Na<sub>2</sub>B<sub>4</sub>O<sub>7</sub>), Ф-34А, Ф-210</b>",
            C_CR, width=6.1, bsize=13,
        )
        right_f = VGroup(c_code, c_grp).arrange(DOWN, buff=0.24).move_to([3.3, -0.15, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(pad, pad_lbl), GrowFromEdge(ox, LEFT), FadeIn(ox_lbl), run_time=1.2)
        self.play(FadeIn(ball), run_time=0.4)
        self.play(Transform(ball, ball_landed), FadeIn(cap_st), run_time=0.75, rate_func=rush_into)
        self.wait(0.8)

        self.play(FadeIn(flux_wave, shift=DOWN * 0.15), run_time=0.7)
        self.play(FadeOut(ox, ox_lbl), ReplacementTransform(ball, fillet), ReplacementTransform(cap_st, cap_ok), run_time=1.5)
        self.play(FadeOut(flux_wave), run_time=0.5)

        self.play(FadeIn(c_code, shift=LEFT * 0.2), run_time=1.0)
        self.play(FadeIn(c_grp, shift=LEFT * 0.2), run_time=1.3)
        self.wait_rest(t0, dur)
        self.clear_all()
