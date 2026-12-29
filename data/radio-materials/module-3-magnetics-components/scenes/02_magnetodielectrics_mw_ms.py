"""Фрагмент 02: Магнитодиэлектрики, СВЧ-ферриты и магнитострикция."""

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
    "title": "Магнитодиэлектрики, СВЧ-ферриты и магнитострикция",
    "summary": "Структура МП60, три эффекта СВЧ-ферритов и деформация стержня при магнитострикции.",
    "narration": "Второй класс высокочастотных сердечников — магнитодиэлектрики. Это прессованная смесь порошка ферромагнетика и изолирующей связки из бакелитового лака, смол или стёкол. Диэлектрическая прослойка изолирует зёрна, подавляет вихревые токи и повышает термостабильность. Типовая серия из молибденового пермаллоя — эм пэ шестьдесят со стабильной проницаемостью около шестидесяти. Сверхвысокочастотные ферриты управляют волнами в волноводах с помощью внешнего магнитного поля. Они работают на трёх эффектах: эффекте Фарадея, ферромагнитном резонансе и изменении проницаемости. По структуре различают гранаты, шпинели и гексаферриты. Магнитострикционные материалы меняют размеры в магнитном поле и проявляют обратный магнитоупругий эффект. Никель выше ста десяти килогерц даёт потери. Из сплавов применяют пермендюр сорок девять ка два эф и альфэр двенадцать ю. А на высоких частотах берут магнитострикционные ферриты, которые не требуется расслаивать на пластины."
}


class MagnetodielectricsAndMagnetostriction(Scene):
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
        t0, dur = self.start_audio("m3_s1_03", fallback=32.0)
        title = self.make_title("Магнитодиэлектрики, СВЧ-ферриты и магнитострикция", C_PASS)

        # 1) СЛЕВА ВВЕРХУ: Зёрна (x in [-5.7, -3.7]) и текст (x in [-3.3, -0.5]) — чистый зазор 0.4!
        md_box = RoundedRectangle(width=5.9, height=2.25, corner_radius=0.14, color=C_SOFT, fill_color=C_PANEL, fill_opacity=0.92, stroke_width=1.8).move_to([-3.25, 1.15, 0])
        md_h = self.rich("Магнитодиэлектрики (серия МП60)", size=15, color=C_SOFT, bold=True).move_to(md_box.get_top() + DOWN * 0.26)
        grains = VGroup()
        for px, py in [(-5.55, 1.20), (-4.75, 1.28), (-4.05, 1.05), (-5.20, 0.55), (-4.35, 0.48)]:
            grains.add(
                Circle(radius=0.25, color=C_GOLD, stroke_width=1.4).move_to([px, py, 0]),
                Circle(radius=0.19, color=C_SOFT, fill_color=C_SOFT, fill_opacity=0.55, stroke_width=1.5).move_to([px, py, 0]),
            )
        md_txt = self.rich(
            "Порошок Fe/пермаллой\n+ связка (лак, смола)\n↓ вихревые токи\n<b>МП60:</b> μ≈60 (−60..+155 °C)",
            size=12, color=C_TEXT,
        )
        if md_txt.width > 2.85:
            md_txt.scale_to_fit_width(2.85)
        md_txt.move_to([-3.40, 0.88, 0], aligned_edge=LEFT)

        # 2) СЛЕВА ВНИЗУ: СВЧ-ферриты
        mw_card = self.make_pill(
            "СВЧ-ферриты (волноводы · управление ПОЛЕМ H)",
            "• <b>3 эффекта:</b> 1) эффект Фарадея; 2) ФМР; 3) изменение μ(H)\n"
            "• <b>3 решётки:</b> ферриты-гранаты, шпинели, гексаферриты\n"
            "• Формы: подложки (R<sub>a</sub>=0,04 мкм), пластины, кольца, стержни",
            accent=C_GOLD, width=5.9, bsize=12,
        ).move_to([-3.25, -1.75, 0])

        # 3) СПРАВА: МАГНИТОСТРИКЦИЯ — соленоид + логичный текст внутри стержня!
        ms_box = RoundedRectangle(width=6.0, height=2.45, corner_radius=0.14, color=C_PASS, fill_color=C_PANEL, fill_opacity=0.92, stroke_width=1.8).move_to([3.25, 1.05, 0])
        ms_h = self.rich("Магнитострикция (Δl в поле H)", size=15, color=C_PASS, bold=True).move_to(ms_box.get_top() + DOWN * 0.26)
        stretch = ValueTracker(0.0)
        field_on = ValueTracker(0.0)
        rod_c = np.array([3.25, 0.72, 0])

        # Витки соленоида сверху и снизу от стержня
        solenoid = always_redraw(lambda: VGroup(*[
            VGroup(
                Circle(radius=0.10, color=C_GOLD if field_on.get_value() > 0.5 else C_MUTED, fill_color=C_GOLD if field_on.get_value() > 0.5 else C_MUTED, fill_opacity=0.75, stroke_width=1.5).move_to([2.05 + k * 0.48, 1.26, 0]),
                Circle(radius=0.10, color=C_GOLD if field_on.get_value() > 0.5 else C_MUTED, fill_color=C_GOLD if field_on.get_value() > 0.5 else C_MUTED, fill_opacity=0.75, stroke_width=1.5).move_to([2.05 + k * 0.48, 0.18, 0]),
            )
            for k in range(6)
        ]))

        def _make_rod():
            s = stretch.get_value()
            on = field_on.get_value() > 0.5
            w = 3.1 + 0.75 * s
            col = C_PASS if s >= 0 else C_HARD
            rect = Rectangle(width=w, height=0.54, color=col, fill_color=col, fill_opacity=0.38, stroke_width=2.4).move_to(rod_c)
            if not on:
                lbl_s, lcol = "H = 0", C_MUTED
            elif s > 0.15:
                lbl_s, lcol = "+Δl (удлинение)", C_GOLD
            elif s < -0.15:
                lbl_s, lcol = "−Δl (сжатие у Ni)", C_HARD
            else:
                lbl_s, lcol = "Поле H →", C_GOLD
            txt = Text(lbl_s, font_size=13, color=lcol, weight=BOLD).move_to(rod_c)
            return VGroup(rect, txt)

        rod_mob = always_redraw(_make_rod)
        h_arr = Arrow([1.45, 1.56, 0], [4.95, 1.56, 0], color=C_GOLD, stroke_width=2.8, tip_length=0.14)
        h_lbl = self.rich("H", size=13, color=C_GOLD, bold=True).next_to(h_arr, RIGHT, buff=0.08)

        ms_card = self.make_pill(
            "Магнитострикционные материалы",
            "• <b>Никель:</b> прочный, малый ТК упругости, но потери при f > 110 кГц\n"
            "• <b>Сплавы:</b> пермендюр <b>49К2Ф</b>, альфер <b>12Ю</b>, Pt–Fe\n"
            "• <b>Ферриты (ВЧ):</b> малые вихревые токи — не требуют расслоения",
            accent=C_PASS, width=6.0, bsize=12,
        ).move_to([3.25, -1.75, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(md_box, md_h, grains, md_txt), run_time=1.2)
        self.play(FadeIn(mw_card, shift=UP * 0.12), run_time=1.1)
        self.play(FadeIn(ms_box, ms_h, solenoid, rod_mob, ms_card), run_time=1.1)
        # 1) Включаем поле H -> положительная магнитострикция (+Δl)
        self.play(field_on.animate.set_value(1.0), GrowArrow(h_arr), FadeIn(h_lbl), stretch.animate.set_value(1.0), run_time=1.5)
        # 2) Показываем отрицательную магнитострикцию никеля (−Δl) ПРИ ВКЛЮЧЁННОМ ПОЛЕ!
        self.play(stretch.animate.set_value(-0.45), run_time=1.2)
        # 3) Выключаем поле -> возврат к H = 0
        self.play(FadeOut(h_arr, h_lbl), field_on.animate.set_value(0.0), stretch.animate.set_value(0.0), run_time=1.0)
        self.wait_rest(t0, dur)
        self.clear_all()
