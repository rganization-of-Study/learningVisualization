"""Фрагмент 03: разобранный пример предела."""

from manim import *

SCENE_META = {
    "title": "Пример: предел равен 2",
    "summary": "Последовательность a_n = (2n + 1)/n стремится к 2: точки на графике подходят к прямой y = 2.",
    "narration": "Разберём пример: a_n равно два n плюс один, делённое на n. "
    "Это то же самое, что два плюс один делённый на n. С ростом n добавка "
    "исчезает, и все члены подходят к числу два.",
}


class Example(Scene):
    def construct(self):
        formula = (
            MathTex(r"a_n = \frac{2n + 1}{n} = 2 + \frac{1}{n}")
            .scale(0.9)
            .to_edge(UP, buff=0.5)
        )
        axes = Axes(
            x_range=[0, 9, 1],
            y_range=[0, 3.2, 1],
            x_length=9,
            y_length=4.2,
            axis_config={"include_numbers": True},
        ).next_to(formula, DOWN, buff=0.6)
        limit_line = DashedLine(axes.c2p(0, 2), axes.c2p(8.6, 2), color=YELLOW)
        limit_label = Text("предел = 2", font_size=26, color=YELLOW)
        limit_label.next_to(limit_line, UP, buff=0.1)
        dots = VGroup(
            *[
                Dot(axes.c2p(n, 2 + 1 / n), radius=0.08, color=BLUE)
                for n in range(1, 9)
            ]
        )

        self.play(Write(formula))
        self.play(Create(axes))
        self.play(Create(limit_line), FadeIn(limit_label))
        self.play(LaggedStart(*[FadeIn(dot, scale=0.5) for dot in dots], lag_ratio=0.15))
        self.wait(2)
        self.play(FadeOut(VGroup(formula, axes, limit_line, limit_label, dots)))

