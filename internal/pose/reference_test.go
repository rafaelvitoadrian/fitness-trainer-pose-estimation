package pose

import (
	"encoding/json"
	"math"
	"strings"
	"testing"
)

func TestReference(t *testing.T) {
	q := struct {
		Exercise      string
		Rep           Rep
		Saved         *Reference
		First, Second float64
	}{"squat", Rep{Angle: 90, Arc: 75, Confidence: 90, Side: "Tubuh"}, nil, 0, 0}
	run := func() comparison { b, _ := json.Marshal(q); return ReferenceJSON(b).(comparison) }
	a := run().Candidate
	if a == nil || a.Ready != 165 || a.Version != 1 || a.Ratio != 0 {
		t.Fatal(a)
	}
	q.Saved = a
	if !strings.Contains(run().Detail, "100%") {
		t.Fatal(run())
	}
	q.Rep.Angle = 105
	if !strings.Contains(run().Detail, "60%") {
		t.Fatal(run())
	}
	a.Disabled = true
	if run().Detail != "" {
		t.Fatal("disabled")
	}
	a.Disabled = false
	q.First = 32
	if run().Candidate != nil {
		t.Fatal("missing segment")
	}
	q.Second = 40
	q.Saved = run().Candidate
	if q.Saved.Ratio != .8 || !strings.Contains(run().Detail, "100%") {
		t.Fatal(run())
	}
	if math.Abs(span(90, 1)-math.Sqrt(.5)) > 1e-8 || math.Abs(span(60, .5)-span(60, 2)) > 1e-8 {
		t.Fatal("geometry")
	}
	q.Rep.Side = "Kanan"
	if run().Detail != "" {
		t.Fatal("wrong side")
	}
	q.Rep.Confidence = 79
	if run().Candidate != nil {
		t.Fatal("weak signal")
	}
	q.Rep.Confidence = 90
	q.Rep.Kind = "review"
	if run().Candidate != nil {
		t.Fatal("review")
	}
	q.Rep.Kind = ""
	q.Exercise = "lateral_raise"
	if run().Candidate.Ready != 30 {
		t.Fatal("reflected")
	}
	q.Exercise = "plank"
	q.Rep.Arc = 0
	q.Saved = run().Candidate
	if !strings.Contains(run().Detail, "tahan 0°") {
		t.Fatal(run())
	}
}
