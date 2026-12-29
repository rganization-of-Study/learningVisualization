"""Фрагмент 04: Линейные неполярные полимеры."""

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
    "title": "Линейные неполярные полимеры",
    "summary": "Геометрия цепи полиэтилена, сравнение PE, PP, PS и фторопласта-4 (ПТФЭ).",
    "narration": "У линейных неполярных полимеров мономерные звенья симметричны и не обладают дипольным моментом. Поэтому они имеют малую проницаемость около двух и рекордно малые потери порядка десяти в минус четвёртой. Полиэтилен — самый дешёвый высокочастотный диэлектрик для кабелей; у полиэтилена высокого давления выше удлинение. Полипропилен превосходит его по нагревостойкости и стойкости к перегибам. Полистирол жёсткий и хрупкий, с рабочей температурой до семидесяти шести градусов — идёт на каркасы и плёнки. Лидер класса — политетрафторэтилен, или фторопласт четыре: проницаемость два и прочность двести мегавольт на метр. Он стоек ко всем кислотам и работает до двухсот шестидесяти градусов. Но при перегреве выше трёхсот градусов он разлагается с выделением токсичного фтороводорода."
}


class NonpolarPolymers(Scene):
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
        t0, dur = self.start_audio("m2_s2_02", fallback=28.0)
        title = self.make_title("Линейные неполярные полимеры (ε ≈ 2–2,5 · tg δ ~ 10<sup>−4</sup>)", C_GREEN)

        # Слева вверху: геометрия зигзагообразной цепи полиэтилена (109°28', 1,54 Å, 2,52 Å)
        c_pts = [np.array([-5.35 + k * 0.92, 1.50 + (0.42 if k % 2 == 0 else -0.42), 0]) for k in range(5)]
        chain_pe = VMobject(color=C_GREEN, stroke_width=4.0).set_points_as_corners(c_pts)
        c_atoms = VGroup(*[Circle(radius=0.15, color=C_SLATE, fill_color=C_SLATE, fill_opacity=0.85, stroke_width=2).move_to(p) for p in c_pts])
        h_atoms = VGroup()
        for k, p in enumerate(c_pts):
            dy = 0.36 if k % 2 == 0 else -0.36
            for dx in (-0.17, 0.17):
                hp = p + np.array([dx, dy, 0])
                h_atoms.add(Line(p, hp, color=C_MUTED, stroke_width=1.6), Circle(radius=0.075, color=C_TEXT, fill_color=C_TEXT, fill_opacity=0.9, stroke_width=0).move_to(hp))

        ang_lbl = self.rich("109°28'", size=14, color=C_GOLD, bold=True).move_to(c_pts[1] + UP * 0.44)
        d1_lbl = self.rich("1,54 Å", size=13, color=C_BLUE).move_to((c_pts[2] + c_pts[3]) / 2 + RIGHT * 0.46)
        d2_brace = Brace(Line(c_pts[1] + DOWN * 0.52, c_pts[3] + DOWN * 0.52), DOWN, color=C_GOLD, buff=0.05)
        d2_lbl = self.rich("2,52 Å", size=13, color=C_GOLD).next_to(d2_brace, DOWN, buff=0.05)
        pe_cap = self.rich("Симметричная цепь [−CH<sub>2</sub>−CH<sub>2</sub>−]<sub>n</sub> → дипольный момент = 0", size=13, color=C_GREEN, bold=True).move_to([-3.35, -0.68, 0])

        # Справа: анимированная гонка 4 представителей (T_раб и E_пр)
        poly_data = [
            ("Полиэтилен (PE)", 110, 100, "ε≈2,35 · самый дешёвый ВЧ-кабель", C_BLUE),
            ("Полипропилен (PP)", 115, 30, "ε≈2,4 · стойкий к перегибам, корпуса", C_TEAL),
            ("Полистирол (PS)", 76, 80, "ε≈2,55 · жёсткий, каркасы и плёнки", C_PURPLE),
            ("ПТФЭ (фторопласт-4)", 260, 200, "ε≈2,0 · tgδ 2·10<sup>−4</sup> · СВЧ, химстойкий!", C_GOLD),
        ]
        max_w = 3.85
        bars_g = VGroup()
        fills_g = []
        for idx, (nm, t_r, e_pr, note, col) in enumerate(poly_data):
            y = 1.95 - idx * 1.40
            lbl = self.rich(nm, size=16, color=col, bold=True).move_to([0.45, y + 0.30, 0], aligned_edge=LEFT)
            bg = RoundedRectangle(width=max_w, height=0.34, corner_radius=0.06, color=C_BORDER, fill_color=C_PANEL, fill_opacity=0.9).move_to([0.45 + max_w / 2.0, y - 0.08, 0])
            wf = max_w * (t_r / 280.0)
            fl = RoundedRectangle(width=wf, height=0.28, corner_radius=0.05, color=col, fill_color=col, fill_opacity=0.88, stroke_width=0).align_to(bg, LEFT).shift(RIGHT * 0.03).set_y(bg.get_y())
            t_v = self.rich(f"до {t_r} °C · E<sub>пр</sub>={e_pr}", size=13, color=col, bold=True).next_to(fl, RIGHT, buff=0.10)
            desc = self.rich(note, size=12, color=C_MUTED).move_to([0.45, y - 0.44, 0], aligned_edge=LEFT)
            bars_g.add(VGroup(lbl, bg, desc))
            fills_g.append(VGroup(fl, t_v))

        # Предупреждение про ПТФЭ внизу слева
        ptfe_warn = self.make_pill(
            "Фторопласт-4 [−CF<sub>2</sub>−CF<sub>2</sub>−]<sub>n</sub>",
            "• Не действуют H<sub>2</sub>SO<sub>4</sub>, HNO<sub>3</sub>, HCl, HF\n"
            "• Работа до 260 °C (кратковр. 300 °C)\n"
            "• <b>При перегреве выделяет токсичный HF!</b>",
            accent=C_RED, width=5.9, bsize=13,
        ).move_to([-3.35, -2.15, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), Create(chain_pe), FadeIn(c_atoms, h_atoms), run_time=1.4)
        self.play(FadeIn(ang_lbl, d1_lbl, d2_brace, d2_lbl, pe_cap), run_time=1.2)
        self.play(FadeIn(bars_g), run_time=0.9)
        for fg in fills_g:
            self.play(GrowFromEdge(fg[0], LEFT), FadeIn(fg[1]), run_time=1.05)
        self.play(FadeIn(ptfe_warn, shift=UP * 0.12), run_time=1.1)
        self.wait_rest(t0, dur)
        self.clear_all()
