"""Фрагмент 13: Диоды: ВАХ, системы обозначений и УГО."""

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
    "title": "Диоды: ВАХ, системы обозначений и УГО",
    "summary": "Вольт-амперная характеристика, ОСТ, зарубежная система Pro Electron и УГО диодов.",
    "narration": "Активные электрорадиоэлементы усиливают и преобразуют сигналы за счёт дополнительного источника энергии. Полупроводниковый диод имеет два вывода и несимметричную вольт-амперную характеристику. Его пять параметров — прямые и обратные токи и напряжения, напряжение пробоя, мощность и время обратного восстановления. Старая система до шестьдесят четвёртого года начиналась с буквы дэ и числа подгруппы. В отраслевом стандарте ост из пяти элементов первый символ задаёт материал. Гэ или один — германий, ка или два — кремний, а или три — арсенид галлия, и или четыре — соединения индия. Второй символ задаёт подкласс: дэ — выпрямительные, вэ — варикапы, эс — стабилитроны, и — туннельные, эл — светодиоды. Буква о обозначает оптопары, далее идут параметры, номер и буква разброса. В зарубежной системе про-электрон первая буква также задаёт материал, а вторая — класс прибора. Например, бэ зэт вай восемьдесят восемь цэ, шесть вэ восемь — кремниевый стабилитрон на шесть целых восемь десятых вольта."
}


class DiodesAndMarkingSystems(Scene):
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
        t0, dur = self.start_audio("m3_s5_02", fallback=30.0)
        title = self.make_title("Активные ЭРЭ. Диоды: ВАХ, 3 системы обозначений и УГО", C_ACT)

        # Слева вверху: исправленная ВАХ (обратная ветвь рисуется ОТ 0 ВЛЕВО в пробой + подписи ветвей!)
        ax = Axes(
            x_range=[-3, 3, 1], y_range=[-2, 3, 1],
            x_length=4.7, y_length=2.45,
            axis_config={"include_tip": True, "color": C_MUTED, "stroke_width": 1.6},
        ).move_to([-3.65, 1.15, 0])
        xu = Text("U", font_size=14, color=C_GOLD, weight=BOLD).next_to(ax.x_axis, RIGHT, buff=0.06)
        yi = Text("I", font_size=14, color=C_ACT, weight=BOLD).next_to(ax.y_axis, UP, buff=0.06)

        vac_fwd = ParametricFunction(
            lambda u: ax.c2p(u, 0.08 * (np.exp(1.6 * u) - 1)),
            t_range=[0.0, 2.2, 0.04], color=C_PASS, stroke_width=3.2,
        )
        vac_rev = ParametricFunction(
            lambda u: ax.c2p(-u, -0.08 if u < 2.25 else -0.08 - 3.6 * ((u - 2.25) ** 2)),
            t_range=[0.0, 2.90, 0.04], color=C_HARD, stroke_width=3.0,
        )
        uprob_ln = DashedLine(ax.c2p(-2.25, 0), ax.c2p(-2.25, -1.8), color=C_GOLD, stroke_width=1.4)
        lbl_fwd = self.rich("Прямая", size=11, color=C_PASS, bold=True).move_to(ax.c2p(1.45, 2.35))
        lbl_rev = self.rich("Обратная", size=11, color=C_HARD, bold=True).move_to(ax.c2p(-1.25, 0.42))
        lbl_prb = self.rich("U<sub>проб</sub>", size=11, color=C_GOLD, bold=True).move_to(ax.c2p(-1.55, -1.35))
        v_cap = self.rich("5 параметров: U<sub>пр</sub>/U<sub>обр</sub>, I<sub>пр</sub>/I<sub>обр</sub>, U<sub>проб</sub>, P<sub>пр</sub>, <b>t<sub>восст</sub></b> (ВЧ)", size=12, color=C_GOLD).move_to([-3.35, -0.45, 0])

        c_sys = self.make_pill(
            "ОСТ 11.336.919-81 (5 эл.) и старая система (Д...)",
            "• <b>1) Материал:</b> Г(1)-Ge · К(2)-Si · А(3)-GaAs · И(4)-In\n"
            "• <b>2) Подкласс:</b> Д-выпр./имп., Ц-столбы, В-варикап, И-тунн.,\n"
            "  А-СВЧ, Ж-стаб. тока, С-стабилитрон, Г-шум, Л-свет., О-оптопара\n"
            "• <b>Pro Electron:</b> 1-я A(Ge)/B(Si)/C(GaAs)/D(In) · 2-я A/B/C/E/Q/Y/Z",
            accent=C_ACT, width=6.4, bsize=11,
        ).move_to([-3.15, -2.15, 0])

        p_pe, c_pe = self.make_decoder([
            ("B", "Si\n(кремний)", C_SOFT),
            ("Z", "Стабили-\nтрон", C_GOLD),
            ("Y88C", "Серия ·\nразброс", C_MUTED),
            ("6V8", "U<sub>стаб</sub> =\n6,8 В", C_PASS),
        ], token_size=22, max_w=5.8, max_h=1.90)
        dec_pe = VGroup(p_pe, c_pe).move_to([3.3, 1.15, 0])

        # Выровненные слоты для всех 5 УГО диодов и тиристора!
        def d_sym(label, kind="std"):
            slot = Rectangle(width=1.68, height=1.12, stroke_opacity=0, fill_opacity=0)
            cy_s = 0.12
            w1 = Line([-0.60, cy_s, 0], [-0.20, cy_s, 0], stroke_width=2.0)
            tri = Polygon([-0.20, cy_s + 0.20, 0], [-0.20, cy_s - 0.20, 0], [0.18, cy_s, 0], color=C_GOLD, stroke_width=2.2)
            bar = Line([0.18, cy_s - 0.20, 0], [0.18, cy_s + 0.20, 0], color=C_GOLD, stroke_width=2.5)
            w2 = Line([0.18, cy_s, 0], [0.60, cy_s, 0], stroke_width=2.0)
            g = VGroup(w1, tri, bar, w2)
            if kind == "zener":
                g.add(Line([0.18, cy_s + 0.20, 0], [0.32, cy_s + 0.20, 0], color=C_GOLD, stroke_width=2.5))
                g.add(Line([0.04, cy_s - 0.20, 0], [0.18, cy_s - 0.20, 0], color=C_GOLD, stroke_width=2.5))
            elif kind == "varicap":
                g.add(Line([0.30, cy_s - 0.20, 0], [0.30, cy_s + 0.20, 0], color=C_SOFT, stroke_width=2.5))
                w2.put_start_and_end_on([0.30, cy_s, 0], [0.60, cy_s, 0])
            elif kind == "led":
                g.add(Arrow([0.02, cy_s + 0.22, 0], [0.22, cy_s + 0.44, 0], buff=0, color=C_PASS, stroke_width=1.8, tip_length=0.08))
                g.add(Arrow([-0.12, cy_s + 0.22, 0], [0.08, cy_s + 0.44, 0], buff=0, color=C_PASS, stroke_width=1.8, tip_length=0.08))
            elif kind == "thyristor":
                g.add(Line([0.18, cy_s - 0.20, 0], [0.34, cy_s - 0.36, 0], color=C_ACT, stroke_width=2.0))
                g.add(Line([0.34, cy_s - 0.36, 0], [0.54, cy_s - 0.36, 0], color=C_ACT, stroke_width=2.0))
            t = self.rich(label, size=11, color=C_MUTED, align=ORIGIN).move_to([0, -0.42, 0])
            return VGroup(slot, g, t)

        d_grid = VGroup(
            d_sym("Диод", "std"),
            d_sym("Стабилитрон", "zener"),
            d_sym("Варикап", "varicap"),
            d_sym("Светодиод", "led"),
            d_sym("Тиристор", "thyristor"),
        ).arrange_in_grid(rows=2, cols=3, buff=0.14)
        d_ugo = VGroup(self.rich("УГО диодов и тиристора (ГОСТ 2.730-73)", size=13, color=C_GOLD, bold=True), d_grid).arrange(DOWN, buff=0.10).move_to([3.3, -1.75, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), Create(ax), FadeIn(xu, yi), run_time=1.0)
        self.play(Create(vac_fwd), FadeIn(lbl_fwd), run_time=1.0)
        self.play(Create(vac_rev), Create(uprob_ln), FadeIn(lbl_rev, lbl_prb, v_cap), run_time=1.2)
        self.play(FadeIn(c_sys, shift=UP * 0.12), run_time=1.2)
        self.play(FadeIn(p_pe), LaggedStart(*[FadeIn(x) for x in c_pe], lag_ratio=0.16), run_time=2.0)
        self.play(FadeIn(d_ugo, shift=UP * 0.12), run_time=1.2)
        self.wait_rest(t0, dur)
        self.clear_all()
