package pose

import (
	"math"
	"testing"
)

func TestGradedAndSkippedCycles(t *testing.T) {
	for _, tc := range []struct {
		name, kind       string
		dt, bottom, back float64
		lost             bool
	}{
		{"steady", "perfect", .4, 42, 0, false},
		{"partial", "partial", .4, 81, 0, false},
		{"quick", "invalid", .06, 42, 0, false},
		{"tracking", "uncertain", .4, 42, 0, true},
		{"swing", "assisted", .18, 42, 28, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var c cycle
			var history series
			var skipped []Attempt
			var got *Rep
			for j, v := range []float64{169, 115, tc.bottom, tc.bottom, 115, 169} {
				back := 0.
				if j == 2 {
					back = tc.back
				}
				got = c.step(sample{a: v, valid: !tc.lost || j != 3}, float64(j)*tc.dt, Reading{Back: back}, Rules[0], "Kiri", &skipped, &history)
			}
			if tc.kind == "perfect" || tc.kind == "assisted" {
				if got == nil || got.Kind != tc.kind || history.n != 1 || len(skipped) > 0 {
					t.Fatal(got, history, skipped)
				}
				if _, ok := got.Parts["Simetri"]; ok {
					t.Fatal(got.Parts)
				}
				if _, ok := got.Parts["Konsistensi"]; ok {
					t.Fatal(got.Parts)
				}
				if got.Pause != tc.dt || math.Abs(got.Inbound+got.Pause+got.Return-(got.End-got.Start)) > .01 {
					t.Fatal(got)
				}
			} else if history.n != 0 || got != nil || len(skipped) != 1 || skipped[0].Kind != tc.kind {
				t.Fatal(got, history, skipped)
			}
		})
	}
}

func TestConsistencyAndRest(t *testing.T) {
	var c cycle
	var h series
	var a []Attempt
	for i, start := range []float64{0, 2, 10} {
		var rep *Rep
		for j, v := range []float64{172, 130, 90, 130, 172} {
			rep = c.step(sample{a: v, valid: true}, start+float64(j)*.4, Reading{}, Rules[1], "Tubuh", &a, &h)
		}
		if rep == nil {
			t.Fatal(i, a)
		}
		val, present := rep.Parts["Konsistensi"]
		if present != (i == 1) || present && val != 100 {
			t.Fatal(i, rep)
		}
	}
}
func TestSustainedDrop(t *testing.T) {
	var s trend
	for i, score := range []int{90, 90, 90, 50, 89, 87, 78, 77, 76, 95} {
		if s.record(&Rep{Score: score, Confidence: 95}) != (i == 8) {
			t.Fatal(i)
		}
	}
}

func TestUncertainDeltaOnlyOnce(t *testing.T) {
	s, _ := NewSession(Request{Exercise: "squat", Ratio: 1})
	for i, v := range []float64{170, 125, 0, 0, 170} {
		f := Frame{T: float64(i) * .3}
		if v > 0 {
			f.P = testPose("squat", v)
		}
		d, e := s.Push(f)
		if e != nil || (len(d.Skipped) == 1) != (i == 2) || len(d.Reps) > 0 || d.Score != nil {
			t.Fatal(i, d, e)
		}
	}
	r := s.Result()
	if len(r.Skipped) != 1 || r.Skipped[0].Kind != "uncertain" || r.Grade != "N/A" {
		t.Fatal(r)
	}
}
