package pose

import (
	"encoding/json"
	"os"
	"testing"
)

func TestCoachSample(t *testing.T) {
	b, e := os.ReadFile("../../web/src/sample.json")
	if e != nil {
		t.Fatal(e)
	}
	var frames []Frame
	if err := json.Unmarshal(b, &frames); err != nil {
		t.Fatal(err)
	}
	q := Request{"bicep_curl", 920.0 / 556, frames}
	r, err := (Input{Request: q, Goal: 10, Coach: true}).Analyze()
	compact, e := (Input{Request: q, Goal: 10}).Analyze()
	if e != nil || r.Completed != 1 || compact.Completed != 1 || len(r.Parts) == 0 || r.Parts["Postur"] != compact.Parts["Postur"] {
		t.Fatal(e, r.Parts, compact.Parts, r.Completed)
	}
	if err != nil || r.Detected != "bicep_curl" || len(r.Advice) != 2 || r.Advice[1].Count != 9 || *r.Score != 88 {
		t.Fatal(err, r.Detected, r.Advice)
	}
	s, _ := NewSession(q)
	s.Configure(true, 10)
	var replay []Frame
	var last Report
	for _, f := range frames {
		last, err = s.Push(f)
		if err != nil {
			t.Fatal(err)
		}
		if !last.Coach.Ready {
			f.P = nil
		}
		replay = append(replay, f)
	}
	q.Frames = replay
	a, _ := Analyze(q)
	if !last.Coach.Ready || last.Coach.Detected != "bicep_curl" || len(a.Reps) < 17 || *last.Score != *a.Score || len(a.Reps) != len(s.out.Reps) {
		t.Fatal(last.Coach, len(a.Reps))
	}
}
func TestCalibration(t *testing.T) {
	p := testPose("squat", 170)
	p[0] = Point{.3, .1, 1}
	c := Coach{since: -1}
	if c.calibration(Frame{0, p}).Ready {
		t.Fatal("early")
	}
	p[27], p[28] = nil, nil
	if c.calibration(Frame{.6, p}).Voice != "frame" {
		t.Fatal("missing feet")
	}
	p[27] = Point{.3, .7, 1}
	if c.calibration(Frame{.7, p}).Ready || !c.calibration(Frame{1.3, p}).Ready {
		t.Fatal("stability")
	}
	for ms, want := range map[float64]string{14: "heavy", 34: "full", 70: "lite"} {
		if Model([]float64{ms, ms, ms, ms, 240}) != want {
			t.Fatal(ms)
		}
	}
}
func TestSetAdvice(t *testing.T) {
	var reps []Rep
	for _, v := range []float64{0, 1, 2, 4, 5} {
		reps = append(reps, Rep{Start: v, End: v + 1, Parts: map[string]int{"Postur": 61}})
	}
	a := summaries(Rules[4], reps, 2)
	if len(a) != 2 || a[0].Count != 3 || a[1].Voice != "plank" {
		t.Fatal(a)
	}
}

func TestCoachWarnAndRejectUncertain(t *testing.T) {
	q := Request{Exercise: "bicep_curl", Ratio: 1}
	s, err := NewSession(q)
	if err != nil {
		t.Fatal(err)
	}
	s.Configure(false, 2)
	p := testPose("bicep_curl", 120)
	p[13] = Point{.47, .2, 1}
	r, err := s.Push(Frame{0, p})
	if err != nil || r.Coach.Level != "warn" || r.Coach.Voice != "bicep_curl" {
		t.Fatal(err, r.Coach)
	}
	r, err = s.Push(Frame{1, nil})
	if err != nil || r.Coach.Level != "frame" || r.Coach.Detected != "" {
		t.Fatal(err, r.Coach)
	}
}

func TestContinuousHoldSets(t *testing.T) {
	p := testPose("plank", 180)
	for _, breaks := range []bool{true, false} {
		var frames []Frame
		for i := 0; i <= 14; i++ {
			f := Frame{float64(i) / 2, p}
			if i == 7 || breaks && (i == 3 || i == 11) {
				f.P = nil
			}
			frames = append(frames, f)
		}
		r, err := (Input{Request: Request{"plank", 1, frames}, Goal: 2}).Analyze()
		if err != nil || len(r.Reps) < 4 || breaks && r.Completed != 0 || !breaks && r.Completed != 2 {
			t.Fatal(err, breaks, r.Completed, len(r.Reps))
		}
	}
}

func TestVisibilityProfileAndCalibration(t *testing.T) {
	f := Frame{P: make([]Point, 33)}
	for i, y := range map[int]float64{0: .1, 11: .2, 13: .3, 15: .4, 23: .5, 25: .65, 27: .9} {
		f.P[i] = Point{.5, y, .9, 0}
	}
	c := Coach{since: -1}
	if visibility(f) != 90 || c.calibration(f).Ready {
		t.Fatal("profile")
	}
	f.P[23][1] = .37
	f.T = .6
	if c.calibration(f).Ready {
		t.Fatal("unstable")
	}
	f.T = 1.2
	if !c.calibration(f).Ready || c.legRatio < 3 {
		t.Fatal("personal reference")
	}
	f.P[27] = nil
	if visibility(f) != 75 || visibility(Frame{}) != 0 {
		t.Fatal("occlusion")
	}
}
