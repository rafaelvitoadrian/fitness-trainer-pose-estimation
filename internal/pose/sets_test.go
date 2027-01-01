package pose

import (
	"encoding/json"
	"os"
	"reflect"
	"testing"
)

func TestSideComparisonAndSetBoundaries(t *testing.T) {
	data, err := os.ReadFile("../../web/src/sample.json")
	if err != nil {
		t.Fatal(err)
	}
	q := Request{Exercise: "bicep_curl", Ratio: 920. / 556.}
	if err = json.Unmarshal(data, &q.Frames); err != nil {
		t.Fatal(err)
	}
	full, err := Analyze(q)
	if err != nil || len(full.Sets) != 1 {
		t.Fatal(err)
	}
	a := full.Sets[0]
	if a.Review != 6 || a.Reference != 2 || a.Reliable != 19 || a.Gap == nil || *a.Gap != .96 || len(a.Tracks) != 2 {
		t.Fatal(a)
	}
	for _, track := range a.Tracks {
		if track.Change == nil || track.Arc < 100 || track.Speed < 150 {
			t.Fatal(track)
		}
	}
	for _, goal := range []int{1, 3, 10, 50} {
		input := Input{Request: q, Goal: goal, Coach: true}
		report, err := input.Analyze()
		if err != nil || len(report.Sets) != (19+goal-1)/goal || len(report.Advice) != len(report.Sets) || *report.Score != 91 {
			t.Fatal(goal, err)
		}
		for _, set := range report.Sets {
			if set.Reference != 0 {
				best, worst := report.Reps[set.Reference-1], report.Reps[set.Review-1]
				if best.Set != set.Set || worst.Set != set.Set || best.Side != worst.Side || best.Score <= worst.Score {
					t.Fatal(set)
				}
			}
		}
		live, _ := NewSession(q)
		live.Configure(false, goal)
		for _, frame := range q.Frames {
			if _, err := live.Push(frame); err != nil {
				t.Fatal(err)
			}
		}
		if !reflect.DeepEqual(live.Result().Reps, report.Reps) {
			t.Fatal("live/replay mismatch", goal)
		}
	}
}

func TestFormTrendGuardrails(t *testing.T) {
	for _, name := range []string{"drop", "weak", "slow", "outlier", "both", "rest", "new set", "alternating"} {
		t.Run(name, func(t *testing.T) {
			var state setTracker
			if name == "new set" {
				state.goal = 3
			}
			var reps []Rep
			for i := 0; i < 6; i++ {
				r := Rep{Side: "Kiri", Confidence: 96, Start: float64(i * 2), Score: 90, Arc: 100, Speed: 120}
				if name == "alternating" && i%2 == 1 {
					r.Side = "Kanan"
				}
				if i >= 3 {
					r.Speed = 90
					if name == "both" {
						r.Arc = 85
					}
					if name != "slow" && name != "both" && (name != "outlier" || i == 5) {
						r.Score = 70
					}
					if name == "weak" && i == 4 {
						r.Confidence = 72
					}
					if name == "rest" {
						r.Start += 7
					}
				}
				r.End = r.Start + 1.5
				state.add(&r, false)
				reps = append(reps, r)
			}
			r := reps[5]
			if r.Decline != (name == "drop") || r.Slowdown != (name == "both") {
				t.Fatal(name, r)
			}
			sets := reviewSets(reps)
			if (len(sets) == 2) != (name == "rest" || name == "new set") {
				t.Fatal(sets)
			}
			if name == "weak" && (sets[0].Reliable != 5 || sets[0].Tracks[0].Change != nil) {
				t.Fatal(sets)
			}
			if name == "both" {
				d := sets[0].Tracks[0].Change
				if d == nil || d.Speed != -25 || d.Arc != -15 || sets[0].Review != 6 {
					t.Fatal(d)
				}
			}
		})
	}
}

func TestBalanceNeedsBothSidesAndConfidence(t *testing.T) {
	var reps []Rep
	for i := 0; i < 3; i++ {
		reps = append(reps, Rep{Set: 1, Confidence: 85, Side: "Kiri", Arc: 100}, Rep{Set: 1, Confidence: 90, Side: "Kanan", Arc: 115})
	}
	a := reviewSets(reps)[0]
	if a.Gap == nil || *a.Gap != 15 || a.Balance == "" {
		t.Fatal(a)
	}
	reps[0].Confidence = 79
	if reviewSets(reps)[0].Gap != nil {
		t.Fatal("gap with only two reliable pairs")
	}
	for i := range reps {
		reps[i].Confidence = 60
	}
	weak := reviewSets(reps)[0]
	if weak.Review != 0 || weak.Reference != 0 || weak.Gap != nil || weak.Focus == "" {
		t.Fatal(weak)
	}
	if reviewSets(nil) != nil {
		t.Fatal("empty session")
	}
}

func TestHeldSetsAreNotRepSets(t *testing.T) {
	frames := []Frame{}
	for i := 0; i <= 24; i++ {
		f := Frame{T: float64(i) * .5, P: testPose("plank", 180)}
		if i == 14 {
			f.P = nil
		}
		frames = append(frames, f)
	}
	r, err := (Input{Request: Request{"plank", 1, frames}, Goal: 2, Coach: true}).Analyze()
	if err != nil || len(r.Sets) != 2 || r.Completed != 2 || r.Sets[0].Count != 6 || r.Sets[1].Count != 4 || len(r.Advice) != 2 {
		t.Fatal(err, r.Sets)
	}
	if r.Sets[0].Tracks[0].Change == nil || r.Sets[1].Tracks[0].Change != nil {
		t.Fatal(r.Sets)
	}
}
