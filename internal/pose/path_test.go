package pose

import (
	"math"
	"testing"
)

func TestTraceCalibration(t *testing.T) {
	p := PathInput{Width: 1000, Ratio: 2, CM: 100, Marks: []Marker{
		{0, 0, 0}, {0, 1, 0}, {0, 0, 1}, {.5, 0, 2}, {.5, 1, 4}, {0, 1, 5},
	}}
	r := p.Measure()
	if !r.Valid || r.Distance != 3 || r.Speed != .75 || r.Peak != 1 || r.Horizontal != 1 || r.Vertical != 1 || r.Points != 4 {
		t.Fatal(r)
	}
	for _, change := range []func(*PathInput){
		func(p *PathInput) { p.Marks[3].T = 1 },
		func(p *PathInput) { p.Marks[4].T = 1 },
		func(p *PathInput) { p.Marks[1].Y = .0001 },
		func(p *PathInput) { p.Marks[1].Y = math.NaN() },
		func(p *PathInput) { p.Marks[1].X = -.01 },
		func(p *PathInput) { p.Marks = p.Marks[:3] },
		func(p *PathInput) { p.Marks = make([]Marker, 35) },
		func(p *PathInput) { p.CM = 0 },
	} {
		copy := p
		copy.Marks = append([]Marker(nil), p.Marks...)
		change(&copy)
		if copy.Measure().Valid {
			t.Fatal(copy)
		}
	}
}
