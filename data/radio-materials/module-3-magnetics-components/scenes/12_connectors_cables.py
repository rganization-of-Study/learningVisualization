"""Фрагмент 12: Радиочастотные соединители и кабели."""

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
    "title": "Радиочастотные соединители и кабели",
    "summary": "Декодер СРГ-50-312ФВ, мощные СРМ, разрез коаксиального кабеля и типы РК/РД/РС/РИ.",
    "narration": "Радиочастотные соединители работают на частотах от трёх до десяти гигагерц с полиэтиленовой или фторопластовой изоляцией. Разберём розетку эс эр гэ пятьдесят, триста двенадцать, эф вэ. Эс эр — радиочастотный соединитель, гэ — герметичный, пятьдесят — волновое сопротивление пятьдесят ом. Триста двенадцать — номер разработки, эф — фторопласт, вэ — всеклиматическое исполнение. В мощных соединителях эс эр эм добавляют прямую или угловую форму, диаметры и тип сочленения. В разъёмах эр эс и эр эс гэ число в конце равно числу контактов. Пять параметров соединителей: входная мощность, волновое сопротивление, частоты, коэффициент отражения и затухание. Кабель отличается от провода наличием защитной оболочки или брони, допускающей прокладку в грунте и под водой. Коаксиальный кабель состоит из центральной жилы, диэлектрика, медной оплётки и внешней оболочки. Радиочастотные кабели делят на четыре типа: эр ка, эр дэ, эр эс и эр и. Также выделяют четыре габаритные группы и пороги теплостойкости сто двадцать пять и двести пятьдесят градусов. Основные параметры кабеля — волновое сопротивление, затухание, сопротивление изоляции и погонная ёмкость."
}


class ConnectorsAndCables(Scene):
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
        t0, dur = self.start_audio("m3_s5_01", fallback=32.0)
        title = self.make_title("Радиочастотные соединители, кабели и провода", C_CONN)

        p_sr, c_sr = self.make_decoder([
            ("СР", "РЧ-соед.\n(3–10 ГГц)", C_CONN),
            ("Г", "Герме-\nтичный", C_GOLD),
            ("-50", "Z<sub>0</sub>\n(50/75 Ом)", C_SOFT),
            ("-312", "№ раз-\nработки", C_MUTED),
            ("Ф", "Фторопласт\n(П-ПЭ)", C_PASS),
            ("В", "Всекли-\nматич.", C_ACT),
        ], token_size=20, max_w=12.4, max_h=1.95)
        dec_sr = VGroup(p_sr, c_sr).move_to([0.0, 1.55, 0])

        # Левый низ: чистый 4-слойный разрез коаксиального кабеля с перекрёстной оплёткой и выносками!
        kx, ky = -3.3, -0.78
        sh4 = Rectangle(width=1.40, height=1.20, color=C_SLATE, fill_color="#1E293B", fill_opacity=0.96, stroke_width=2.0).move_to([kx + 1.55, ky, 0])  # [0.85, 2.25]
        sh3 = Rectangle(width=1.20, height=0.88, color=C_ACT, fill_color="#7C2D12", fill_opacity=0.92, stroke_width=2.0).move_to([kx + 0.25, ky, 0])    # [-0.35, 0.85]
        sh2 = Rectangle(width=1.20, height=0.58, color=C_SLATE, fill_color="#CBD5E1", fill_opacity=0.90, stroke_width=1.5).move_to([kx - 0.95, ky, 0])  # [-1.55, -0.35]
        sh1 = Rectangle(width=1.10, height=0.18, color=C_GOLD, fill_color=C_GOLD, fill_opacity=0.96, stroke_width=0).move_to([kx - 2.10, ky, 0])        # [-2.65, -1.55]

        # Перекрёстная оплётка СТРОГО внутри sh3 ([kx-0.32 .. kx+0.82]) — не налезает на sh4!
        braid = VGroup()
        for k in range(4):
            x0 = kx - 0.28 + k * 0.28
            braid.add(Line([x0, ky - 0.40, 0], [x0 + 0.24, ky + 0.40, 0], color=C_ACT, stroke_width=1.2))
            braid.add(Line([x0 + 0.24, ky - 0.40, 0], [x0, ky + 0.40, 0], color=C_ACT, stroke_width=1.2))

        def callout_pin(px, py, tx, ty, txt, col):
            d = Dot([px, py, 0], radius=0.045, color=col)
            ln = Line([px, py, 0], [tx, ty, 0], color=col, stroke_width=1.4)
            lb = self.rich(txt, size=11, color=col, bold=True).next_to([tx, ty, 0], UP if ty > py else DOWN, buff=0.05)
            return VGroup(d, ln, lb)

        k_lbs = VGroup(
            callout_pin(kx - 2.10, ky - 0.09, kx - 2.10, ky - 0.72, "1. Жила", C_GOLD),
            callout_pin(kx - 0.95, ky + 0.29, kx - 0.95, ky + 0.74, "2. Изоляция", C_TEXT),
            callout_pin(kx + 0.25, ky - 0.44, kx + 0.25, ky - 0.72, "3. Оплётка", C_ACT),
            callout_pin(kx + 1.55, ky + 0.60, kx + 1.55, ky + 0.74, "4. Оболочка", C_SLATE),
        )

        c_diff = self.make_pill(
            "Кабель vs Провод и типы РЧ-кабелей",
            "• <b>Кабель</b> — оболочка/броня (грунт, вода); <b>провод</b> — не для земли\n"
            "• Типы: <b>РК, РД, РС, РИ</b> · Теплостойкость: ≤125 / 125–250 / >250 °C\n"
            "• 4 параметра: Z<sub>0</sub> (Ом), затухание (дБ/м), R<sub>из</sub>, C<sub>пог</sub> (пФ/м)",
            accent=C_CONN, width=6.2, bsize=11,
        ).move_to([-3.2, -2.68, 0])

        c_srm = self.make_pill(
            "Мощные СРМ, разъёмы РС и климат",
            "• <b>СРМ</b> (ВП 75-44-17/24-Г-В): В/Р (вилка/розетка), П/У (прямая/угл.),\n"
            "  Z<sub>0</sub>, диаметры сочленения, Г/Р/Ф (гайка/резьба/фланец), климат\n"
            "• <b>Разъёмы РС, РСГ:</b> Г — герметичный, число = контакты (РС4, РСГ32)\n"
            "• <b>Климат:</b> У (−45..+40), ХЛ/УХЛ (−60..+40), Т, М, ОМ, В\n"
            "• <b>5 параметров:</b> P<sub>вх</sub>, Z<sub>0</sub>, диапазон f, коэф. отражения, затухание",
            accent=C_GOLD, width=6.1, bsize=11,
        ).move_to([3.25, -1.65, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(p_sr), LaggedStart(*[FadeIn(x) for x in c_sr], lag_ratio=0.14), run_time=2.2)
        self.play(FadeIn(c_srm, shift=LEFT * 0.15), run_time=1.3)
        self.play(LaggedStart(FadeIn(sh4), FadeIn(sh3, braid), FadeIn(sh2), FadeIn(sh1), lag_ratio=0.22), FadeIn(k_lbs), run_time=2.0)
        self.play(FadeIn(c_diff, shift=UP * 0.12), run_time=1.2)
        self.wait_rest(t0, dur)
        self.clear_all()
