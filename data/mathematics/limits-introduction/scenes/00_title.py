"""Фрагмент 00: титульный экран конспекта."""

from manim import *

SCENE_META = {
    "title": "Титульный экран",
    "summary": "Название конспекта, подзаголовок и разделительная линия.",
    "narration": "Предел последовательности. Введение в тему за несколько минут.",
}


class Title(Scene):
    def construct(self):
        title = Text("Предел последовательности", font_size=64)
        subtitle = Text("введение", font_size=32, color=GREY_B)
        line = Line(LEFT * 4, RIGHT * 4, color=BLUE)

        self.play(Write(title))
        self.play(Create(line))
        self.play(FadeIn(subtitle, shift=UP * 0.3))
        self.wait(2)
        self.play(FadeOut(VGroup(title, subtitle, line)))

