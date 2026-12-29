"""Фрагмент 07: Слоистые пластики и материалы печатных плат."""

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
    "title": "Слоистые пластики и материалы печатных плат",
    "summary": "Сборка фольгированного пластика: гетинакс, текстолит, FR-4, ФАФ-4 и Rogers.",
    "narration": "Слоистые пластики — главная основа печатных плат и силовых изоляторов. Гетинакс — бумага с фенолоформальдегидной смолой: дешёвый, с проницаемостью около шести и потерями пять сотых. Текстолит на хлопчатобумажной ткани прочнее и дороже, применяется в конструкционных деталях. Базовый стандарт печатных плат — стеклотекстолит эф эр четыре из стеклоткани и эпоксидной смолы. Он отличается высокой прочностью и малым влагопоглощением. Для сверхвысоких частот используют фторопластовые пластики эф эф четыре и эф а эф четыре с потерями порядка тысячной. Также применяют подложки Роджерс на керамически наполненных углеводородах со стабильной проницаемостью три с половиной."
}


class LayeredPlasticsAndPcb(Scene):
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
        t0, dur = self.start_audio("m2_s3_02", fallback=26.0)
        title = self.make_title("Слоистые пластики и материалы печатных плат", C_GREEN)

        # Слева: анимированный «сэндвич» печатной платы (медь + наполнитель + смола + медь)
        cx = -3.65
        l_core = Rectangle(width=4.2, height=1.24, color=C_GREEN, fill_color=C_GREEN, fill_opacity=0.30, stroke_width=2.2).move_to([cx, 0.72, 0])
        l_cu_t = Rectangle(width=4.2, height=0.18, color=C_HOT, fill_color=C_HOT, fill_opacity=0.92).next_to(l_core, UP, buff=0)
        l_cu_b = Rectangle(width=4.2, height=0.18, color=C_HOT, fill_color=C_HOT, fill_opacity=0.92).next_to(l_core, DOWN, buff=0)
        # Сетка стеклоткани внутри ядра
        mesh = VGroup(
            *[Line([cx - 2.0, 0.26 + k * 0.30, 0], [cx + 2.0, 0.26 + k * 0.30, 0], color=C_GREEN, stroke_width=1.2).set_opacity(0.6) for k in range(4)],
            *[Line([cx - 1.8 + k * 0.45, 0.14, 0], [cx - 1.8 + k * 0.45, 1.30, 0], color=C_GREEN, stroke_width=1.2).set_opacity(0.6) for k in range(9)],
        )
        t_cu = Text("Медная фольга", font_size=14, color=C_HOT, weight=BOLD).next_to(l_cu_t, UP, buff=0.12)
        t_core = self.rich("Основа: стеклоткань + смола", size=14, color=C_GREEN, bold=True).next_to(l_cu_b, DOWN, buff=0.16)

        pcb_note = self.make_pill(
            "СВЧ-спецматериалы Rogers",
            "<b>RO-4003C / RO-4350B</b>\nКерамически наполненный углеводород + стеклоткань\nСтабильная ε ≈ <b>3,4–3,5</b> · tg δ ≈ <b>0,003</b> (10 ГГц)",
            accent=C_GOLD, width=5.6, bsize=13,
        ).move_to([-3.55, -2.15, 0])

        # Справа: 4 ступени эволюции слоистых пластиков (от дешёвых НЧ до СВЧ)
        steps = VGroup(
            self.make_pill("1. Гетинакс (бумага + ФФС)", "Дешёвый; ε ≈ 6, tg δ ≈ 0,05 → простые печатные платы", C_SLATE, 6.2, 13),
            self.make_pill("2. Текстолит (х/б ткань + ФФС)", "Прочнее и дороже гетинакса → конструкционные детали", C_HOT, 6.2, 13),
            self.make_pill("3. Стеклотекстолит FR-4 (стеклоткань + эпокс.)", "Высокая прочность, малое влагопоглощение → база ПП", C_GREEN, 6.2, 13),
            self.make_pill("4. Фторопластовые (ФФ-4, ФАФ-4)", "Фторопласт-4 (+ стеклоткань в ФАФ-4) · ε≈2, tgδ~10<sup>−3</sup> → СВЧ", C_BLUE, 6.2, 13),
        ).arrange(DOWN, buff=0.22).move_to([3.2, -0.20, 0])

        # Сэндвич собирается из слоёв (разъехались -> сжались в плату!)
        l_cu_t.shift(UP * 0.45)
        l_cu_b.shift(DOWN * 0.45)
        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(l_cu_t, l_core, mesh, l_cu_b), run_time=1.0)
        self.play(l_cu_t.animate.shift(DOWN * 0.45), l_cu_b.animate.shift(UP * 0.45), run_time=0.9)
        self.play(FadeIn(t_cu, shift=DOWN * 0.08), FadeIn(t_core, shift=UP * 0.08), run_time=0.5)

        for st in steps:
            self.play(FadeIn(st, shift=LEFT * 0.18), run_time=1.1)
        self.play(FadeIn(pcb_note, shift=UP * 0.12), Indicate(steps[3], color=C_BLUE, scale_factor=1.02), run_time=1.1)
        self.wait_rest(t0, dur)
        self.clear_all()
