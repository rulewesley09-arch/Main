from manimlib import *


class SquareToCircle(Scene):
    def construct(self):
        title = Text("manimgl works").to_edge(UP)
        square = Square(color=BLUE, fill_opacity=0.5)
        circle = Circle(color=YELLOW, fill_opacity=0.5)
        self.play(Write(title), ShowCreation(square))
        self.play(ReplacementTransform(square, circle))
