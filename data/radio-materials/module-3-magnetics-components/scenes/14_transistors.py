"""Фрагмент 14: Транзисторы: физика переноса, марки и УГО."""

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
    "title": "Транзисторы: физика переноса, марки и УГО",
    "summary": "Биполярные и полевые транзисторы, декодер 2Т808А и УГО с выводами Б/К/Э и З/С/И.",
    "narration": "Транзистор — трёхвыводной прибор для усиления мощности. В биполярном транзисторе пэ эн пэ или эн пэ эн ток переносят носители обоих знаков. Работа основана на инжекции и экстракции неосновных носителей через два перехода. В полевом, или униполярном транзисторе ток создают только основные носители в канале. Проводимостью этого канала управляет поперечное электрическое поле затвора. Обозначение транзисторов состоит из пяти элементов: материал, подкласс, назначение, номер разработки и разброс. Буква тэ означает биполярный транзистор, а буква пэ — полевой, как в два тэ восемьсот восемь а и ка пэ триста три а. На схемах по госту у биполярного эн пэ эн стрелка эмиттера направлена наружу, а у пэ эн пэ — внутрь. У полевых с изолированным затвором сплошная линия канала означает встроенный канал обеднённого типа. А пунктирная линия с разрывами означает индуцированный канал обогащённого типа."
}


class TransistorsPhysicsAndUgo(Scene):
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
        t0, dur = self.start_audio("m3_s5_03", fallback=28.0)
        title = self.make_title("Транзисторы: физика переноса, обозначения и УГО (ГОСТ 2.730-73)", C_ACT)

        p_tr, c_tr = self.make_decoder([
            ("2 / К", "Si\n(Г/1-Ge, А/3-GaAs)", C_SOFT),
            ("Т", "Биполярный\n(П-полевой)", C_ACT),
            ("8", "Назначение\n(мощн. ВЧ)", C_GOLD),
            ("08", "№ раз-\nработки", C_MUTED),
            ("А", "Группа\nразброса", C_PASS),
        ], token_size=21, max_w=6.2, max_h=1.95)
        dec_tr = VGroup(p_tr, c_tr).move_to([-3.2, 1.38, 0])

        c_phys = self.make_pill(
            "Фундаментальное различие принципа работы",
            "• <b>Биполярный (p–n–p, n–p–n):</b> инжекция и экстракция\n"
            "  неосновных носителей — работают носители ОБОИХ знаков\n"
            "• <b>Полевой / униполярный (n/p-канал):</b> только ОСНОВНЫЕ\n"
            "  носители в канале, управляемом электрическим полем затвора\n"
            "• Примеры: <b>2Т808А, КП101, КП302, КП303А, 3П324Б-2</b>",
            accent=C_ACT, width=6.1, bsize=12,
        ).move_to([3.25, 1.38, 0])

        # 4 УГО с чёткой маркировкой выводов Б/К/Э и З/С/И!
        def bjt_card(title_s, npn=True):
            circ = Circle(radius=0.64, color=C_MUTED, stroke_width=1.6)
            bar = Line([-0.15, 0.34, 0], [-0.15, -0.34, 0], stroke_width=3.0, color=C_TEXT)
            bl = Line([-0.84, 0, 0], [-0.15, 0, 0], stroke_width=2.0)
            cl = Line([-0.15, 0.15, 0], [0.32, 0.44, 0], stroke_width=2.0)
            co = Line([0.32, 0.44, 0], [0.32, 0.78, 0], stroke_width=2.0)
            es, ee = np.array([-0.15, -0.15, 0]), np.array([0.32, -0.44, 0])
            ea = Arrow(es, ee, buff=0, color=C_GOLD, stroke_width=2.5, tip_length=0.14) if npn else Arrow(ee, es, buff=0, color=C_GOLD, stroke_width=2.5, tip_length=0.14)
            eo = Line(ee, [0.32, -0.78, 0], stroke_width=2.0)
            lb_b = Text("Б", font_size=12, color=C_MUTED, weight=BOLD).move_to([-0.96, 0.14, 0])
            lb_c = Text("К", font_size=12, color=C_MUTED, weight=BOLD).move_to([0.48, 0.72, 0])
            lb_e = Text("Э", font_size=12, color=C_MUTED, weight=BOLD).move_to([0.48, -0.72, 0])
            sym = VGroup(circ, bar, bl, cl, co, ea, eo, lb_b, lb_c, lb_e)
            t = self.rich(title_s, size=14, color=C_PASS if npn else C_HARD, bold=True)
            n = self.rich("стрелка НАРУЖУ" if npn else "стрелка ВНУТРЬ", size=12, color=C_GOLD)
            return VGroup(t, sym, n).arrange(DOWN, buff=0.09)

        def mos_card(title_s, depletion=True):
            circ = Circle(radius=0.64, color=C_MUTED, stroke_width=1.6)
            gate = Line([-0.26, 0.34, 0], [-0.26, -0.34, 0], stroke_width=2.4, color=C_TEXT)
            gl = Line([-0.84, 0, 0], [-0.26, 0, 0], stroke_width=2.0)
            if depletion:
                ch = Line([-0.05, 0.36, 0], [-0.05, -0.36, 0], stroke_width=3.4, color=C_GOLD)
            else:
                ch = VGroup(
                    Line([-0.05, 0.36, 0], [-0.05, 0.15, 0], stroke_width=3.4, color=C_GOLD),
                    Line([-0.05, 0.08, 0], [-0.05, -0.08, 0], stroke_width=3.4, color=C_GOLD),
                    Line([-0.05, -0.15, 0], [-0.05, -0.36, 0], stroke_width=3.4, color=C_GOLD),
                )
            dl = Line([-0.05, 0.26, 0], [0.34, 0.26, 0], stroke_width=2.0)
            do = Line([0.34, 0.26, 0], [0.34, 0.78, 0], stroke_width=2.0)
            sl = Line([-0.05, -0.26, 0], [0.34, -0.26, 0], stroke_width=2.0)
            so = Line([0.34, -0.26, 0], [0.34, -0.78, 0], stroke_width=2.0)
            lb_g = Text("З", font_size=12, color=C_MUTED, weight=BOLD).move_to([-0.96, 0.14, 0])
            lb_d = Text("С", font_size=12, color=C_MUTED, weight=BOLD).move_to([0.50, 0.72, 0])
            lb_s = Text("И", font_size=12, color=C_MUTED, weight=BOLD).move_to([0.50, -0.72, 0])
            sym = VGroup(circ, gate, gl, ch, dl, do, sl, so, lb_g, lb_d, lb_s)
            t = self.rich(title_s, size=13, color=C_SOFT if depletion else C_EKB, bold=True)
            n = self.rich("сплошной (обедн.)" if depletion else "пунктир (обогащ.)", size=12, color=C_GOLD)
            return VGroup(t, sym, n).arrange(DOWN, buff=0.09)

        row_ugo = VGroup(
            bjt_card("n–p–n (БПТ)", True),
            bjt_card("p–n–p (БПТ)", False),
            mos_card("МДП встроенный", True),
            mos_card("МДП индуциров.", False),
        ).arrange(RIGHT, buff=0.62).move_to([0.0, -1.78, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(c_phys, shift=LEFT * 0.15), run_time=1.3)
        self.play(FadeIn(p_tr), LaggedStart(*[FadeIn(x) for x in c_tr], lag_ratio=0.14), run_time=2.1)
        self.play(LaggedStart(*[FadeIn(s, scale=0.9) for s in row_ugo], lag_ratio=0.18), run_time=2.0)
        self.wait_rest(t0, dur)
        self.clear_all()
