package pose

import (
	"math"
	"testing"
)

func pattern(grid []byte, x, y int) {
	for j := -4; j <= 4; j++ {
		for i := -4; i <= 4; i++ {
			grid[(y+j)*tw+x+i] = byte(70 + (i+4)*13 + (j+4)*7)
		}
	}
}
func TestBarJourney(t *testing.T) {
	for _, mode := range []byte{0, 2} {
		p := PathInput{Width: tw, Ratio: float64(tw) / th, CM: 100, Marks: []Marker{{}, {X: .5}}}
		b := make([]byte, 5+pixels)
		b[0] = mode
		if mode == 2 {
			b = append(b, make([]byte, pixels)...)
			b[1] = 70
			b[2] = 40
			pattern(b[5:], 70, 40)
		}
		grid := b[len(b)-pixels:]
		for i := 0; i < 20; i++ {
			clear(grid)
			pattern(grid, 70, 40+3*i)
			if i > 0 && mode == 0 {
				b[0] = 1
			}
			b[3] = 70
			b[4] = byte(40 + 3*(i-1))
			r := TrackBar(b)
			if !r.Found || math.Abs(r.X*tw-70.5) > .01 || math.Abs(r.Y*th-40.5-float64(3*i)) > .01 {
				t.Fatal(mode, i, r)
			}
			p.Marks = append(p.Marks, Marker{X: r.X, Y: r.Y, T: float64(i) / 10})
		}
		if m := p.Measure(); !m.Valid || math.Abs(m.Speed-30./96) > .00001 {
			t.Fatal(m)
		}
		pattern(grid, 86, 97)
		if TrackBar(b).Found {
			t.Fatal("two targets")
		}
		clear(grid)
		if TrackBar(b).Found {
			t.Fatal("occlusion")
		}
		pattern(grid, 140, 98)
		if TrackBar(b).Found {
			t.Fatal("jump")
		}
	}
}
func TestMissingBar(t *testing.T) {
	for _, n := range []int{0, 4, 5, 5 + pixels, 5 + pixels*2} {
		b := make([]byte, n)
		if TrackBar(b).Found {
			t.Fatal("invalid marker")
		}
		if n >= 5 {
			b[0] = 2
			b[1] = 80
			b[2] = 50
			b[3] = 80
			b[4] = 50
			if TrackBar(b).Found {
				t.Fatal("flat patch")
			}
		}
	}
}
func BenchmarkBar(b *testing.B) {
	for _, mode := range []byte{0, 2} {
		data := make([]byte, pixels+5)
		data[0] = mode
		pattern(data[5:], 80, 60)
		if mode == 2 {
			data = append(data, data[5:]...)
			data[1] = 80
			data[2] = 60
			data[3] = 80
			data[4] = 60
		}
		b.Run([]string{"marker", "", "patch"}[mode], func(b *testing.B) {
			for i := 0; i < b.N; i++ {
				if !TrackBar(data).Found {
					b.Fatal()
				}
			}
		})
	}
}
