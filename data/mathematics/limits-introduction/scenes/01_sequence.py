"""Фрагмент 01: последовательность и её члены."""

from manim import *

SCENE_META = {
    "title": "Что такое последовательность",
    "summary": "Члены последовательности a_n = 1/n приближаются к нулю.",
    "narration": "Последовательность — это занумерованный набор чисел. "
    "На примере a_n = 1/n видно, что с ростом n члены становятся всё меньше "
    "и подходят к нулю.",
}


class NumberSequence(Scene):
    def construct(self):
        formula = MathTex(r"a_n = \frac{1}{n}").scale(1.1).to_edge(UP, buff=0.6)
        axes = Axes(
            x_range=[0, 9, 1],
            y_range=[0, 1.1, 0.25],
            x_length=9,
            y_length=4.2,
            axis_config={"include_numbers": True},
        ).next_to(formula, DOWN, buff=0.8)
        dots = VGroup(
            *[Dot(axes.c2p(n, 1 / n), radius=0.08, color=BLUE) for n in range(1, 9)]
        )

        self.play(Write(formula))
        self.play(Create(axes))
        self.play(LaggedStart(*[FadeIn(dot, scale=0.5) for dot in dots], lag_ratio=0.15))
        self.wait(2)
        self.play(FadeOut(VGroup(formula, axes, dots)))

