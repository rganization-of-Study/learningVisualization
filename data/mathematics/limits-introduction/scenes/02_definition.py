"""Фрагмент 02: формальное определение предела."""

from manim import *

SCENE_META = {
    "title": "Определение предела",
    "summary": "Для любого ε > 0 найдётся номер N, после которого все члены попадают в ε-окрестность.",
    "narration": "Число a называют пределом последовательности, если для любого "
    "положительного эпсилон существует такой номер N, что все члены с номерами "
    "больше N отличаются от a меньше чем на эпсилон.",
}


class LimitDefinition(Scene):
    def construct(self):
        definition = Text(
            "Число a называют пределом последовательности, если",
            font_size=34,
        ).to_edge(UP, buff=0.6)
        formula = MathTex(
            r"\forall \varepsilon > 0 \quad \exists N \in \mathbb{N} \quad"
            r"\forall n > N: \quad |a_n - a| < \varepsilon",
        ).scale(0.8)

        self.play(Write(definition))
        self.play(FadeIn(formula, shift=DOWN * 0.3))
        self.wait(1.5)

        # Схема: ε-окрестность точки a на числовой прямой.
        line = NumberLine(x_range=[0, 10, 1], length=9)
        line.next_to(formula, DOWN, buff=1.3)
        band = Rectangle(
            width=line.n2p(6)[0] - line.n2p(4)[0],
            height=0.9,
            color=YELLOW,
            fill_opacity=0.2,
            stroke_width=2,
        ).move_to(line.n2p(5))
        center_dot = Dot(line.n2p(5), color=YELLOW)
        center_label = MathTex("a").next_to(center_dot, DOWN, buff=0.3)
        epsilon_label = MathTex(r"\varepsilon").next_to(band, UP, buff=0.2)

        self.play(Create(line))
        self.play(FadeIn(band), FadeIn(center_dot), Write(center_label), Write(epsilon_label))

        outside = VGroup(
            *[Dot(line.n2p(5 + dx), color=RED) for dx in (-2.2, 2.4)]
        )
        inside = VGroup(
            *[Dot(line.n2p(5 + dx), color=BLUE) for dx in (-0.75, -0.35, 0.4, 0.8)]
        )
        self.play(LaggedStart(*[FadeIn(dot) for dot in outside], lag_ratio=0.2))
        self.play(LaggedStart(*[FadeIn(dot) for dot in inside], lag_ratio=0.2))
        self.wait(2)
