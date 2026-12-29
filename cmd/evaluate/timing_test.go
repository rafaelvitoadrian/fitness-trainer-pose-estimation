package main

import (
	"gerak/internal/pose"
	"testing"
)

func TestEqualCountsCanMissEvents(t *testing.T) {
	var m Metrics
	m.match([]pose.Rep{{End: 4}, {End: 1.5}, {End: 1.2}}, []float64{1, 3, 4.5})
	if m.TruePositive != 2 || m.FalsePositive != 1 || m.FalseNegative != 1 {
		t.Fatal(m)
	}
	m.match([]pose.Rep{{End: 1}}, []float64{})
	m.match(nil, []float64{2})
	if m.TimedClips != 3 || m.FalsePositive != 2 || m.FalseNegative != 2 || fraction(0, 0) != nil {
		t.Fatal(m)
	}
}
