package pose

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestBench(t *testing.T) {
	b := Benchmark{Intervals: 59, ActiveMS: 5900}
	for i := 0; i < 60; i++ {
		ms := 10.
		if i >= 30 {
			ms = 15
		}
		if i >= 57 {
			ms = 100
		}
		b.Latency = append(b.Latency, ms)
	}
	data, _ := json.Marshal(b)
	s := BenchmarkJSON(data)
	for _, key := range []string{"10.0 FPS", "Median 10.0 ms", "p95 15.0 ms", "+50%", "melambat"} {
		if !strings.Contains(s, key) {
			t.Fatal(s)
		}
	}
	if BenchmarkJSON([]byte("{}")) != "Sampel belum cukup" {
		t.Fatal("empty")
	}
}
func TestPlannedAndDismissed(t *testing.T) {
	var state setTracker
	var c Coach
	c.planned = true
	var r Rep
	for i := 0; i < 6; i++ {
		r = Rep{Score: 95, Speed: 120, Arc: 110, Confidence: 95, Start: float64(i * 2), End: float64(i*2 + 1), Side: "Kiri", Parts: map[string]int{"Postur": 95, "Stabilitas": 95, "Tempo": 100}}
		if i >= 3 {
			r.Speed = 75
			r.Arc = 92
			r.Score = 75
			r.Parts["Tempo"] = 0
		}
		state.add(&r, false)
	}
	if r.Decline || !r.Slowdown || c.reminder(r) {
		t.Fatal(r)
	}
	c.planned = false
	if !c.reminder(r) || c.reminder(r) {
		t.Fatal("one per set")
	}
	r.Set++
	r.Confidence = 78
	if c.reminder(r) {
		t.Fatal("weak")
	}
	r.Confidence = 95
	c.muted = true
	if c.reminder(r) {
		t.Fatal("muted")
	}
	c.planned = true
	c.muted = false
	r.Decline = true
	if !c.reminder(r) {
		t.Fatal("form drop")
	}
}
