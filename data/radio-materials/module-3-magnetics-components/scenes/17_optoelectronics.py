"""Фрагмент 17: Оптоэлектронные приборы."""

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
    "title": "Оптоэлектронные приборы",
    "summary": "Схема УПВС–ИД–ОС–ФП–УОВС, декодер излучателя ИП, оптопара с гальванической развязкой и ОЭ ИМС.",
    "narration": "Завершаем курс оптоэлектронными приборами: излучателями, оптопарами и оптоэлектронными микросхемами. В структурной схеме входной сигнал преобразуется и подаётся на излучатель. Оптический поток проходит через оптическую среду, на которую влияют устройство управления и внешняя среда. Далее сигнал попадает на фотоприёмник и обрабатывается на выходе. В обозначении излучателя видимого диапазона и пэ сначала идёт буква цвета: ка — красный, жэ — жёлтый, эл — зелёный. Далее указывают силу света в милликанделах, рабочее напряжение, вид тока, диаметр и тип корпуса. Корпус бывает рефлекторным, сферическим или винтовым; в конце указывают материал корпуса и тип выводов. Оптопара объединяет излучатель и фотоприёмник, передавая сигнал при полной гальванической развязке цепей. По тому же принципу строят оптоэлектронные микросхемы: переключатели, коммутаторы сигналов и твердотельные опто-релэ."
}


class OptoelectronicDevices(Scene):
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
        t0, dur = self.start_audio("m3_s6_03", fallback=30.0)
        title = self.make_title("Оптоэлектронные приборы: схема, излучатели ИП и оптопары", C_GOLD)

        blocks_spec = [
            ("УПВС", "преобр.\nвхода", C_SOFT),
            ("ИД", "излуча-\nтель", C_GOLD),
            ("ОС", "оптич.\nсреда", C_CONN),
            ("ФП", "фото-\nприёмник", C_PASS),
            ("УОВС", "обраб.\nвыхода", C_ACT),
        ]
        b_mobs = VGroup()
        for h, sub, col in blocks_spec:
            r = RoundedRectangle(width=1.85, height=0.82, corner_radius=0.10, color=col, fill_color=C_PANEL, fill_opacity=0.95, stroke_width=2.0)
            t = self.rich(f"<b>{h}</b>\n{sub}", size=12, color=col, align=ORIGIN).move_to(r)
            b_mobs.add(VGroup(r, t))
        b_mobs.arrange(RIGHT, buff=0.58).move_to([0.0, 1.72, 0])

        ars = VGroup(*[Arrow(b_mobs[i].get_right(), b_mobs[i + 1].get_left(), buff=0.06, color=C_GOLD if i in (1, 2) else C_SLATE, stroke_width=2.6, tip_length=0.13) for i in range(4)])
        uupos = self.rich("УУПОС (управление ОС)", size=12, color=C_EKB, bold=True).next_to(b_mobs[2], UP, buff=0.30)
        a_uu = Arrow(uupos.get_bottom(), b_mobs[2].get_top(), buff=0.04, color=C_EKB, stroke_width=2.0, tip_length=0.11)
        vs_t = self.rich("ВС (внешняя среда)", size=12, color=C_HARD, bold=True).next_to(b_mobs[2], DOWN, buff=0.30)
        a_vs = Arrow(vs_t.get_top(), b_mobs[2].get_bottom(), buff=0.04, color=C_HARD, stroke_width=2.0, tip_length=0.11)

        # Анти-коллизионный декодер ИП К 100.005.Д-14Р-П-1 (высота строго <= 1.65 -> не касается ни vs_t, ни opto_box!)
        p_ip, c_ip = self.make_decoder([
            ("ИП", "Излучат.\nп/п", C_GOLD),
            ("К", "Цвет\nК/Ж/Л", C_HARD),
            ("100", "Сила света\nмкд", C_ACT),
            (".005", "U<sub>раб</sub>\nВ", C_SOFT),
            (".Д", "Ток\nА/В/Д/П", C_PASS),
            ("-14", "Ø мм\n08/14/22/27", C_CONN),
            ("Р", "Корпус\nР/С/СВ", C_EKB),
            ("-П-1", "П/М ·\nвыв. 1/2/3", C_SLATE),
        ], token_size=18, max_w=12.4, max_h=1.65)
        dec_ip = VGroup(p_ip, c_ip).move_to([0.0, -0.58, 0])

        # Низ слева: чистая схема оптопары (без наезда текста на пунктир! Полноценный светодиод + фотодиод!)
        opto_box = RoundedRectangle(width=5.9, height=1.42, corner_radius=0.12, color=C_GOLD, fill_color=C_PANEL, fill_opacity=0.94, stroke_width=1.8).move_to([-3.25, -2.62, 0])
        iso_t = self.rich("Гальваническая развязка (оптопара)", size=12, color=C_HARD, bold=True).move_to(opto_box.get_top() + DOWN * 0.22)
        bar_iso = DashedLine([-3.25, -2.24, 0], [-3.25, -3.22, 0], color=C_HARD, stroke_width=2.2)

        # Светодиод слева (выводы + треугольник + катод)
        led_m = VGroup(
            Line([-5.65, -2.72, 0], [-5.20, -2.72, 0], color=C_GOLD, stroke_width=2.2),
            Polygon([-5.20, -2.50, 0], [-5.20, -2.94, 0], [-4.76, -2.72, 0], color=C_GOLD, fill_color=C_GOLD, fill_opacity=0.35, stroke_width=2.2),
            Line([-4.76, -2.50, 0], [-4.76, -2.94, 0], color=C_GOLD, stroke_width=2.5),
            Line([-4.76, -2.72, 0], [-4.40, -2.72, 0], color=C_GOLD, stroke_width=2.2),
        )
        # Фотодиод справа (анод + треугольник + катод + выводы)
        phot_m = VGroup(
            Line([-2.10, -2.72, 0], [-1.74, -2.72, 0], color=C_PASS, stroke_width=2.2),
            Line([-1.74, -2.50, 0], [-1.74, -2.94, 0], color=C_PASS, stroke_width=2.5),
            Polygon([-1.30, -2.50, 0], [-1.30, -2.94, 0], [-1.74, -2.72, 0], color=C_PASS, fill_color=C_PASS, fill_opacity=0.35, stroke_width=2.2),
            Line([-1.30, -2.72, 0], [-0.85, -2.72, 0], color=C_PASS, stroke_width=2.2),
        )
        opt_rays = VGroup(
            Arrow([-4.35, -2.56, 0], [-2.15, -2.56, 0], color=C_GOLD, stroke_width=2.4, tip_length=0.12),
            Arrow([-4.35, -2.86, 0], [-2.15, -2.86, 0], color=C_GOLD, stroke_width=2.4, tip_length=0.12),
        )

        c_oeic = self.make_pill(
            "Оптоэлектронные ИМС (ОЭ ИМС)",
            "Оптическая связь между узлами внутри ИМС для гальванической\nразвязки: <b>переключатели, коммутаторы сигналов, оптореле</b>",
            accent=C_CONN, width=6.0, bsize=12,
        ).move_to([3.25, -2.62, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), LaggedStart(*[FadeIn(b, shift=UP * 0.1) for b in b_mobs], lag_ratio=0.14), run_time=1.7)
        self.play(LaggedStart(*[GrowArrow(a) for a in ars], lag_ratio=0.12), FadeIn(uupos, vs_t), GrowArrow(a_uu), GrowArrow(a_vs), run_time=1.4)
        # Оптический импульс аккуратно проходит по стрелкам с подсветкой блока ОС (не режет текст!)
        self.play(ShowPassingFlash(ars[1].copy().set_stroke(WHITE, width=5), time_width=0.6), Indicate(b_mobs[2][0], color=C_GOLD, scale_factor=1.06), run_time=0.65)
        self.play(ShowPassingFlash(ars[2].copy().set_stroke(WHITE, width=5), time_width=0.6), Indicate(b_mobs[3][0], color=C_PASS, scale_factor=1.06), run_time=0.65)

        self.play(FadeIn(p_ip), LaggedStart(*[FadeIn(x) for x in c_ip], lag_ratio=0.10), run_time=2.3)
        self.play(FadeIn(opto_box, iso_t, bar_iso, led_m, phot_m, c_oeic), run_time=1.3)
        self.play(LaggedStart(*[GrowArrow(r) for r in opt_rays], lag_ratio=0.2), run_time=1.0)
        self.wait_rest(t0, dur, pad=0.6)
        self.clear_all()
