package pose

import (
	"math"
	"testing"
)

func TestBilateralProjection(t *testing.T) {
	for _, sign := range []float64{-1, 1} {
		for _, theta := range []float64{0, math.Pi / 6} {
			f := Frame{P: make([]Point, 33)}
			for i := 0; i < 2; i++ {
				f.P[13+i] = Point{.5, .5, 1, 0}
				f.P[11+i] = Point{.5 + sign*.1*math.Cos(theta), .5, 1, .1 * math.Sin(theta)}
				f.P[15+i] = Point{.5, .7, 1, 0}
			}
			a := bilateral(f, 2)[1]
			if a.Mode != "3D" || *a.Left != 90 || *a.Difference != 0 {
				t.Fatal(a)
			}
			f.P[16] = Point{.5 + sign*.1*math.Cos(theta), .7, 1, .1 * math.Sin(theta)}
			a = bilateral(f, 2)[1]
			if *a.Left != 90 || *a.Right != 45 || *a.Difference != 45 {
				t.Fatal(a)
			}
			f.P[16][3] = 22
			if bilateral(f, 2)[1].Mode != "2D" {
				t.Fatal("bad depth")
			}
			f.P[16] = f.P[16][:3]
			if bilateral(f, 2)[1].Mode != "2D" {
				t.Fatal("missing depth")
			}
			f.P[16][2] = .4
			a = bilateral(f, 2)[1]
			if a.Right != nil || a.Difference != nil || a.Left == nil {
				t.Fatal(a)
			}
		}
	}
}
