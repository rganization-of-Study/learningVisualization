"""Фрагмент 11: Трансформаторы и дроссели."""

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
    "title": "Трансформаторы и дроссели",
    "summary": "Классификация по частоте и напряжению, типы сердечников, декодеры ТА24 и Д8.",
    "narration": "Трансформатор представляет собой статическое устройство с индуктивно связанными обмотками для переменного тока. Высокочастотными считают трансформаторы свыше десяти килогерц, а высоковольтными — свыше тысячи вольт. По конструкции сердечники бывают броневого, стержневого и тороидального типа. По технологии изготовления различают пластинчатые, ленточные и прессованные сердечники. Восемь параметров включают напряжения и токи обмоток, частоту сети, напряжение холостого хода и коэффициент трансформации. Номинальная мощность трансформатора равна сумме мощностей его вторичных обмоток. В обозначении трансформатора тэ а двадцать четыре буква тэ — трансформатор, а — анодный, эн — накальный, эс — силовой. Далее указывают номер разработки, напряжение сети, частоту и климат. Дроссель дэ восемь задаёт номер, индуктивность ноль целых восемь сотых генри и ток подмагничивания ноль пятьдесят шесть ампера."
}


class TransformersAndChokes(Scene):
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
        t0, dur = self.start_audio("m3_s4_03", fallback=26.0)
        title = self.make_title("Трансформаторы и дроссели: классификация, сердечники и маркировка", C_PASS)

        p_t, c_t = self.make_decoder([
            ("Т", "Трансф.", C_PASS),
            ("А", "Анодный\n(Н/АН/ПП/С)", C_GOLD),
            ("24", "№ раз-\nработки", C_SOFT),
            ("-127/220", "U<sub>ном</sub> сети", C_ACT),
            ("-50", "f = 50 Гц", C_EKB),
            ("-УХЛ", "Климат", C_CONN),
        ], token_size=21, max_w=12.4, max_h=2.0)
        dec_t = VGroup(p_t, c_t).move_to([0.0, 1.50, 0])

        p_d, c_d = self.make_decoder([
            ("Д", "Дроссель", C_SOFT),
            ("8", "№ разраб.", C_MUTED),
            ("-0,08", "L = 0,08 Гн", C_PASS),
            ("-0,56", "I<sub>подм</sub> = 0,56 А", C_GOLD),
        ], token_size=19, max_w=6.0, max_h=1.80)
        dec_d = VGroup(p_d, c_d).move_to([-3.25, -0.78, 0])

        c_lim = self.make_pill(
            "Классификация и 8 параметров",
            "• <b>Высоковольтный:</b> > 1000 В  ·  <b>Высокочастотный:</b> > 10 кГц\n"
            "• <b>P<sub>ном</sub> = Σ P<sub>втор</sub></b> · параметры: U<sub>1</sub>, I<sub>1</sub>, f, U<sub>2</sub>, I<sub>2</sub>, U<sub>0</sub>, P<sub>ном</sub>, k",
            accent=C_GOLD, width=6.1, bsize=12,
        ).move_to([-3.25, -2.65, 0])

        c_cores = self.make_pill(
            "Конструкции и 3 типа сердечников",
            "• По конструкции: броневые, стержневые, тороидальные\n"
            "• По технологии: <b>пластинчатый</b> (шихтованный), <b>ленточный</b>\n"
            "  (витой), <b>прессованный</b> (ферриты, магнитодиэлектрики)",
            accent=C_PASS, width=6.0, bsize=12,
        ).move_to([3.25, -0.58, 0])

        # Полноценное УГО трансформатора по ГОСТ: обмотки + горизонтальные выводы + компактный зазор до сердечника!
        tx, ty = 3.25, -2.25
        w1 = VGroup(*[Arc(radius=0.14, start_angle=-PI / 2, angle=PI, color=C_PASS, stroke_width=2.6).move_to([tx - 0.30, ty - 0.42 + i * 0.28, 0]) for i in range(4)])
        w1_leads = VGroup(
            Line([tx - 0.37, ty + 0.56, 0], [tx - 1.10, ty + 0.56, 0], color=C_PASS, stroke_width=2.2),
            Line([tx - 0.37, ty - 0.56, 0], [tx - 1.10, ty - 0.56, 0], color=C_PASS, stroke_width=2.2),
            self.rich("U<sub>1</sub>", size=13, color=C_PASS, bold=True).move_to([tx - 1.32, ty, 0]),
        )
        core_l = Line([tx, ty - 0.62, 0], [tx, ty + 0.62, 0], color=C_SOFT, stroke_width=3.6)
        w2 = VGroup(*[Arc(radius=0.14, start_angle=PI / 2, angle=PI, color=C_GOLD, stroke_width=2.6).move_to([tx + 0.30, ty - 0.42 + i * 0.28, 0]) for i in range(4)])
        w2_leads = VGroup(
            Line([tx + 0.37, ty + 0.56, 0], [tx + 1.10, ty + 0.56, 0], color=C_GOLD, stroke_width=2.2),
            Line([tx + 0.37, ty - 0.56, 0], [tx + 1.10, ty - 0.56, 0], color=C_GOLD, stroke_width=2.2),
            self.rich("U<sub>2</sub>", size=13, color=C_GOLD, bold=True).move_to([tx + 1.32, ty, 0]),
        )
        t_ugo_lbl = self.rich("УГО трансформатора (сплошная — ферромагнитный сердечник)", size=12, color=C_MUTED).move_to([tx, ty - 0.90, 0])
        tr_ugo = VGroup(w1, w1_leads, core_l, w2, w2_leads, t_ugo_lbl)

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(p_t), LaggedStart(*[FadeIn(x) for x in c_t], lag_ratio=0.14), run_time=2.2)
        self.play(FadeIn(c_cores, tr_ugo, shift=LEFT * 0.15), run_time=1.3)
        self.play(ShowPassingFlash(core_l.copy().set_stroke(C_GOLD, width=6), time_width=0.5), Indicate(w2, color=C_GOLD), run_time=1.0)
        self.play(FadeIn(p_d), LaggedStart(*[FadeIn(x) for x in c_d], lag_ratio=0.16), FadeIn(c_lim, shift=UP * 0.12), run_time=2.0)
        self.wait_rest(t0, dur)
        self.clear_all()
