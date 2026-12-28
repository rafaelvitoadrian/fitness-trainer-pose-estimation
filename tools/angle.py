"""Silent final chapter, illustrating elbow flexion in Manim Community."""
from manim import *

class Elbow(Scene):
    def construct(self):
        self.camera.background_color = "#17201b"
        title = Text("FORMLAB   /   03", color="#c1fa50", font_size=25, weight=BOLD).move_to([-4.5,2.4,0])
        body = Text("Pilih satu repetisi.\nPeriksa sudut siku.",font_size=36,weight=BOLD,line_spacing=1.1).move_to([-3.1,.75,0]).align_to(title, LEFT)
        detail = Text("Bandingkan dengan repetisi lain\nmenggunakan tombol lapisan.",font_size=22,color="#cfdbd2").move_to([-3,-1.25,0]).align_to(title,LEFT)
        value=ValueTracker(165)
        center=RIGHT*3.2+DOWN*.6
        def diagram():
            theta=value.get_value()*DEGREES
            end=center+2.5*np.array([np.sin(theta),np.cos(theta),0])
            start=center+UP*2.5
            return VGroup(Line(start,center,stroke_width=9),Line(center,end,stroke_width=9),Arc(radius=.85,start_angle=PI/2-theta,angle=theta,arc_center=center,color="#c1fa50"),*[Dot(p,radius=.13,color="#c1fa50") for p in (start,center,end)])
        self.add(title,body,detail,always_redraw(diagram))
        self.play(value.animate.set_value(45),run_time=2)
        self.play(value.animate.set_value(165),run_time=2)
