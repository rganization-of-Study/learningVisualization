"""Фрагмент 00: НЧ магнитомягкие материалы и алфавит сплавов."""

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
    "title": "НЧ магнитомягкие материалы и алфавит сплавов",
    "summary": "Буквы элементов в марках, чистое железо, кремнистая сталь, пермаллои 79НМ/77НМД и супермаллой.",
    "narration": "Модуль три: магнитные материалы и радиоэлектронные компоненты. В марках магнитных сплавов буквы обозначают химические элементы. Гэ — марганец, ха — хром, эн — никель, дэ — медь, ка — кобальт. Эм — молибден, ю — алюминий, эф — ванадий, бэ — ниобий и чэ — редкоземельные металлы. В низкочастотных магнитомягких материалах выделяют четыре ориентира. Технически чистое железо даёт рекордную индукцию две целых восемнадцать сотых тесла, но страдает от вихревых токов. Электротехническая сталь с добавкой кремния повышает сопротивление и снижает потери в трансформаторах. Молибденовые пермаллои семьдесят девять эн эм и семьдесят семь эн эм дэ дают высокую проницаемость в слабых полях. Легирование молибденом улучшает технологичность, прочность и сопротивление, но снижает индукцию насыщения. Рекордная проницаемость до полутора миллионов и коэрцитивная сила три десятых ампера на метр у супермаллоя."
}


class LowFreqSoftMagnetics(Scene):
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
        t0, dur = self.start_audio("m3_s1_01", fallback=32.0)
        title = self.make_title("Магнитомягкие материалы (НЧ): алфавит марок и пермаллои", C_SOFT)

        alpha_bar = self.make_pill(
            "Алфавит букв в марках магнитных сплавов",
            "<b>Г</b>-Mn · <b>Х</b>-Cr · <b>Н</b>-Ni · <b>Д</b>-Cu · <b>А</b>-N · <b>Ф</b>-V · <b>Б</b>-Nb · <b>В</b>-W · "
            "<b>Е</b>-Se · <b>К</b>-Co · <b>Л</b>-Be · <b>М</b>-Mo · <b>Р</b>-B · <b>Ю</b>-Al · <b>Ч</b>-РЗМ",
            accent=C_SOFT, width=12.6, bsize=13,
        ).move_to([0.0, 2.08, 0])

        lf_cards = VGroup(
            self.make_pill("1. Технически чистое железо", "Макс. B<sub>s</sub> ≈ <b>2,18 Тл</b> · низкое ρ · H<sub>c</sub> ~ 50–100 А/м → постоянные магнитопроводы", C_GOLD, 6.2, 12),
            self.make_pill("2. Электротехническая сталь (Fe–Si)", "B<sub>s</sub> ≈ 2 Тл · μ<sub>макс</sub> ~ 3–8 тыс. · Si повышает ρ (↓ вихревые токи) → НЧ-трансформаторы", C_SOFT, 6.2, 12),
            self.make_pill("3. Мо-пермаллои: 79НМ и 77НМД", "μ<sub>макс</sub> до 3·10<sup>5</sup> · H<sub>c</sub> ~ 1–5 А/м · B<sub>s</sub> ≈ 0,7–1 Тл → экраны, импульсные трансф.", C_PASS, 6.2, 12),
            self.make_pill("4. Супермаллой (~79% Ni, 5% Mo)", "<b>РЕКОРД:</b> μ<sub>макс</sub> до <b>1,5·10<sup>6</sup></b> · мин. H<sub>c</sub> ≈ <b>0,3 А/м</b> → прецизионные датчики", C_ACT, 6.2, 12),
        ).arrange(DOWN, buff=0.16).move_to([-3.2, -0.78, 0])

        p_77, c_77 = self.make_decoder([
            ("77", "~77%\nникеля", C_SOFT),
            ("Н", "Ni", C_SOFT),
            ("М", "Mo (~4%)", C_GOLD),
            ("Д", "Cu (~5%)", C_PASS),
        ], token_size=25, max_w=5.9, max_h=1.95)
        dec_77 = VGroup(p_77, c_77).move_to([3.3, 0.40, 0])

        mo_box = self.make_pill(
            "Эффект добавки молибдена (Mo) в пермаллоях",
            "• <b>Плюсы:</b> ↑ технологичность, ↑ мех. стойкость, ↑ удельное сопротивление ρ\n"
            "• <b>Минус:</b> ↓ снижается индукция насыщения <b>B<sub>s</sub></b>\n"
            "• <b>79НМ:</b> ~79% Ni, 4% Mo, ост. Fe (макс. μ среди пермаллоев)",
            accent=C_GOLD, width=6.0, bsize=12,
        ).move_to([3.3, -2.00, 0])

        self.play(FadeIn(title, shift=DOWN * 0.1), FadeIn(alpha_bar, shift=DOWN * 0.1), run_time=1.1)
        for cd in lf_cards:
            self.play(FadeIn(cd, shift=RIGHT * 0.18), run_time=1.0)
        self.play(FadeIn(p_77), LaggedStart(*[FadeIn(x) for x in c_77], lag_ratio=0.18), run_time=2.0)
        self.play(FadeIn(mo_box, shift=UP * 0.12), Indicate(lf_cards[3][0], color=C_GOLD), run_time=1.2)
        self.wait_rest(t0, dur)
        self.clear_all()
