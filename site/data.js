// Сгенерировано tools/build_site.py. Не редактируйте этот файл вручную:
// измените данные в data/ и выполните `python tools/build_site.py`.
window.LEARNING_DATA = {
  "schema": 1,
  "subjects": [
    {
      "id": "mathematics",
      "dir": "data/mathematics",
      "title": "Математика",
      "description": "Пределы, производные, интегралы и другие темы школьной и вузовской программы.",
      "conspectuses": [
        {
          "id": "limits-introduction",
          "dir": "data/mathematics/limits-introduction",
          "title": "Предел последовательности: введение",
          "description": "Интуиция предела, формальное определение и разобранный пример. Первый конспект проекта, показывающий устройство структуры data/.",
          "status": "draft",
          "tags": [
            "пределы",
            "последовательности",
            "начало анализа"
          ],
          "scenes": [
            {
              "id": "00_title",
              "file": "data/mathematics/limits-introduction/scenes/00_title.py",
              "class": "Title",
              "title": "Титульный экран",
              "summary": "Название конспекта, подзаголовок и разделительная линия.",
              "narration": "Предел последовательности. Введение в тему за несколько минут.",
              "code": "\"\"\"Фрагмент 00: титульный экран конспекта.\"\"\"\n\nfrom manim import *\n\nSCENE_META = {\n    \"title\": \"Титульный экран\",\n    \"summary\": \"Название конспекта, подзаголовок и разделительная линия.\",\n    \"narration\": \"Предел последовательности. Введение в тему за несколько минут.\",\n}\n\n\nclass Title(Scene):\n    def construct(self):\n        title = Text(\"Предел последовательности\", font_size=64)\n        subtitle = Text(\"введение\", font_size=32, color=GREY_B)\n        line = Line(LEFT * 4, RIGHT * 4, color=BLUE)\n\n        self.play(Write(title))\n        self.play(Create(line))\n        self.play(FadeIn(subtitle, shift=UP * 0.3))\n        self.wait(2)\n        self.play(FadeOut(VGroup(title, subtitle, line)))\n\n",
              "comments": []
            },
            {
              "id": "01_sequence",
              "file": "data/mathematics/limits-introduction/scenes/01_sequence.py",
              "class": "NumberSequence",
              "title": "Что такое последовательность",
              "summary": "Члены последовательности a_n = 1/n приближаются к нулю.",
              "narration": "Последовательность — это занумерованный набор чисел. На примере a_n = 1/n видно, что с ростом n члены становятся всё меньше и подходят к нулю.",
              "code": "\"\"\"Фрагмент 01: последовательность и её члены.\"\"\"\n\nfrom manim import *\n\nSCENE_META = {\n    \"title\": \"Что такое последовательность\",\n    \"summary\": \"Члены последовательности a_n = 1/n приближаются к нулю.\",\n    \"narration\": \"Последовательность — это занумерованный набор чисел. \"\n    \"На примере a_n = 1/n видно, что с ростом n члены становятся всё меньше \"\n    \"и подходят к нулю.\",\n}\n\n\nclass NumberSequence(Scene):\n    def construct(self):\n        formula = MathTex(r\"a_n = \\frac{1}{n}\").scale(1.1).to_edge(UP, buff=0.6)\n        axes = Axes(\n            x_range=[0, 9, 1],\n            y_range=[0, 1.1, 0.25],\n            x_length=9,\n            y_length=4.2,\n            axis_config={\"include_numbers\": True},\n        ).next_to(formula, DOWN, buff=0.8)\n        dots = VGroup(\n            *[Dot(axes.c2p(n, 1 / n), radius=0.08, color=BLUE) for n in range(1, 9)]\n        )\n\n        self.play(Write(formula))\n        self.play(Create(axes))\n        self.play(LaggedStart(*[FadeIn(dot, scale=0.5) for dot in dots], lag_ratio=0.15))\n        self.wait(2)\n        self.play(FadeOut(VGroup(formula, axes, dots)))\n\n",
              "comments": []
            },
            {
              "id": "02_definition",
              "file": "data/mathematics/limits-introduction/scenes/02_definition.py",
              "class": "LimitDefinition",
              "title": "Определение предела",
              "summary": "Для любого ε > 0 найдётся номер N, после которого все члены попадают в ε-окрестность.",
              "narration": "Число a называют пределом последовательности, если для любого положительного эпсилон существует такой номер N, что все члены с номерами больше N отличаются от a меньше чем на эпсилон.",
              "code": "\"\"\"Фрагмент 02: формальное определение предела.\"\"\"\n\nfrom manim import *\n\nSCENE_META = {\n    \"title\": \"Определение предела\",\n    \"summary\": \"Для любого ε > 0 найдётся номер N, после которого все члены попадают в ε-окрестность.\",\n    \"narration\": \"Число a называют пределом последовательности, если для любого \"\n    \"положительного эпсилон существует такой номер N, что все члены с номерами \"\n    \"больше N отличаются от a меньше чем на эпсилон.\",\n}\n\n\nclass LimitDefinition(Scene):\n    def construct(self):\n        definition = Text(\n            \"Число a называют пределом последовательности, если\",\n            font_size=34,\n        ).to_edge(UP, buff=0.6)\n        formula = MathTex(\n            r\"\\forall \\varepsilon > 0 \\quad \\exists N \\in \\mathbb{N} \\quad\"\n            r\"\\forall n > N: \\quad |a_n - a| < \\varepsilon\",\n        ).scale(0.8)\n\n        self.play(Write(definition))\n        self.play(FadeIn(formula, shift=DOWN * 0.3))\n        self.wait(1.5)\n\n        # Схема: ε-окрестность точки a на числовой прямой.\n        line = NumberLine(x_range=[0, 10, 1], length=9)\n        line.next_to(formula, DOWN, buff=1.3)\n        band = Rectangle(\n            width=line.n2p(6)[0] - line.n2p(4)[0],\n            height=0.9,\n            color=YELLOW,\n            fill_opacity=0.2,\n            stroke_width=2,\n        ).move_to(line.n2p(5))\n        center_dot = Dot(line.n2p(5), color=YELLOW)\n        center_label = MathTex(\"a\").next_to(center_dot, DOWN, buff=0.3)\n        epsilon_label = MathTex(r\"\\varepsilon\").next_to(band, UP, buff=0.2)\n\n        self.play(Create(line))\n        self.play(FadeIn(band), FadeIn(center_dot), Write(center_label), Write(epsilon_label))\n\n        outside = VGroup(\n            *[Dot(line.n2p(5 + dx), color=RED) for dx in (-2.2, 2.4)]\n        )\n        inside = VGroup(\n            *[Dot(line.n2p(5 + dx), color=BLUE) for dx in (-0.75, -0.35, 0.4, 0.8)]\n        )\n        self.play(LaggedStart(*[FadeIn(dot) for dot in outside], lag_ratio=0.2))\n        self.play(LaggedStart(*[FadeIn(dot) for dot in inside], lag_ratio=0.2))\n        self.wait(2)\n",
              "comments": []
            },
            {
              "id": "03_example",
              "file": "data/mathematics/limits-introduction/scenes/03_example.py",
              "class": "Example",
              "title": "Пример: предел равен 2",
              "summary": "Последовательность a_n = (2n + 1)/n стремится к 2: точки на графике подходят к прямой y = 2.",
              "narration": "Разберём пример: a_n равно два n плюс один, делённое на n. Это то же самое, что два плюс один делённый на n. С ростом n добавка исчезает, и все члены подходят к числу два.",
              "code": "\"\"\"Фрагмент 03: разобранный пример предела.\"\"\"\n\nfrom manim import *\n\nSCENE_META = {\n    \"title\": \"Пример: предел равен 2\",\n    \"summary\": \"Последовательность a_n = (2n + 1)/n стремится к 2: точки на графике подходят к прямой y = 2.\",\n    \"narration\": \"Разберём пример: a_n равно два n плюс один, делённое на n. \"\n    \"Это то же самое, что два плюс один делённый на n. С ростом n добавка \"\n    \"исчезает, и все члены подходят к числу два.\",\n}\n\n\nclass Example(Scene):\n    def construct(self):\n        formula = (\n            MathTex(r\"a_n = \\frac{2n + 1}{n} = 2 + \\frac{1}{n}\")\n            .scale(0.9)\n            .to_edge(UP, buff=0.5)\n        )\n        axes = Axes(\n            x_range=[0, 9, 1],\n            y_range=[0, 3.2, 1],\n            x_length=9,\n            y_length=4.2,\n            axis_config={\"include_numbers\": True},\n        ).next_to(formula, DOWN, buff=0.6)\n        limit_line = DashedLine(axes.c2p(0, 2), axes.c2p(8.6, 2), color=YELLOW)\n        limit_label = Text(\"предел = 2\", font_size=26, color=YELLOW)\n        limit_label.next_to(limit_line, UP, buff=0.1)\n        dots = VGroup(\n            *[\n                Dot(axes.c2p(n, 2 + 1 / n), radius=0.08, color=BLUE)\n                for n in range(1, 9)\n            ]\n        )\n\n        self.play(Write(formula))\n        self.play(Create(axes))\n        self.play(Create(limit_line), FadeIn(limit_label))\n        self.play(LaggedStart(*[FadeIn(dot, scale=0.5) for dot in dots], lag_ratio=0.15))\n        self.wait(2)\n        self.play(FadeOut(VGroup(formula, axes, limit_line, limit_label, dots)))\n\n",
              "comments": []
            }
          ]
        }
      ]
    }
  ]
};
