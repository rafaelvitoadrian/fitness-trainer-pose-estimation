package pose

import (
	"encoding/json"
	"fmt"
	"os"
	"reflect"
	"strings"
	"testing"
)

func occlusion(t *testing.T, a, b float64) Request {
	t.Helper()
	buf, e := os.ReadFile("../../web/src/sample.json")
	if e != nil {
		t.Fatal(e)
	}
	q := Request{Exercise: "bicep_curl", Ratio: 920. / 556}
	if e = json.Unmarshal(buf, &q.Frames); e != nil {
		t.Fatal(e)
	}
	for i, f := range q.Frames {
		if f.T >= a && f.T < b {
			q.Frames[i].P = nil
		}
	}
	return q
}
func TestInterruptedCurl(t *testing.T) {
	for _, tc := range []struct {
		a, b float64
		want int
	}{{8, 9, 19}, {8, 9.3, 17}, {7.3, 9, 18}, {0, 50, 0}} {
		q := occlusion(t, tc.a, tc.b)
		r, err := Review(q, 10)
		if err != nil || len(r.Reps) != tc.want {
			t.Fatalf("%v got %d %v %v", tc, len(r.Reps), err, r.Skipped)
		}
		t.Log(tc, r.Grade, r.Skipped)
		if tc.want == 19 {
			recovered := 0
			for _, rep := range r.Reps {
				if strings.Contains(rep.Cue, "dipulihkan") {
					recovered++
					if rep.Confidence >= 70 || rep.Side != "Kiri" {
						t.Fatal(rep)
					}
				}
			}
			if recovered != 1 {
				t.Fatal(recovered)
			}
		}
		if tc.want == 0 && (r.Score != nil || r.Grade != "N/A") {
			t.Fatal("phantom score")
		}
	}
}
func TestReturnBoundary(t *testing.T) {
	for _, dt := range []float64{.74, .75, .76, 1.2, 1.21} {
		for _, shift := range []bool{false, true} {
			var c cycle
			var sk []Attempt
			var h series
			read := Reading{Confidence: 95, anchor: Point{.4, .3, .4, .6}}
			for n, a := range []float64{169, 125, 100, 70, 45, 42, 43} {
				c.step(sample{a: a, valid: true}, float64(n)/5, read, Rules[0], "Kiri", &sk, &h)
			}
			c.step(sample{}, 1.3, Reading{}, Rules[0], "Kiri", &sk, &h)
			if shift {
				read.anchor = Point{.8, .3, .8, .6}
			}
			got := c.step(sample{a: 169, valid: true}, 1.2+dt, read, Rules[0], "Kiri", &sk, &h)
			if (got != nil) != (dt <= 1.2 && !shift) || h.n != 0 || h.profile.n != 0 {
				t.Fatal(dt, shift, got, h)
			}
			if got == nil && (len(sk) != 1 || sk[0].Kind != "uncertain") {
				t.Fatal(sk)
			}
			if c.step(sample{a: 169, valid: true}, 1.3+dt, read, Rules[0], "Kiri", &sk, &h) != nil {
				t.Fatal("duplicate")
			}
		}
	}
}

type parityCase struct {
	Name            string
	Input           Input
	Count           int
	Score           *int
	Grade, Detected string
	Sequence        []Segment
}

func TestRecoveryParity(t *testing.T) {
	var all []parityCase
	add := func(name string, q Request) {
		in := Input{Request: q, Coach: true, Goal: 10}
		r, e := in.Analyze()
		if e != nil {
			t.Fatal(e)
		}
		all = append(all, parityCase{name, in, len(r.Reps), r.Score, r.Grade, r.Detected, r.Sequence})
	}
	add("mixed", mixedWorkout(false))
	add("paused", mixedWorkout(true))
	q := mixedWorkout(false)
	q.Frames = q.Frames[:18]
	add("short", q)
	q = occlusion(t, 8, 9)
	add("return", q)
	q = occlusion(t, 0, 50)
	q.Frames = q.Frames[:20]
	add("absent", q)
	q = occlusion(t, 0, 0)
	var frames []Frame
	for i, f := range q.Frames {
		if i%3 == 0 {
			frames = append(frames, f)
		}
	}
	q.Frames = frames
	add("sparse", q)
	q.Exercise = "hammer_curl"
	add("similar", q)
	q = occlusion(t, 0, 0)
	for _, f := range q.Frames {
		for i := 11; i+1 < len(f.P); i += 2 {
			f.P[i], f.P[i+1] = f.P[i+1], f.P[i]
		}
	}
	add("swap", q)
	for _, v := range []struct {
		id         string
		dt, bottom float64
		score      int
	}{
		{"mountain_climber", .4, 108, 59}, {"mountain_climber", .38, 108, 60},
		{"deadlift", .25, 93, 69}, {"deadlift", .3, 95, 70},
		{"mountain_climber", .35, 98, 74}, {"high_knees", .3, 109, 75},
		{"bicep_curl", .1, 66, 79}, {"lunge", .1, 110, 80},
		{"bicep_curl", .1, 60, 84}, {"squat", .15, 106, 85},
		{"bicep_curl", .1, 54, 89}, {"squat", .1, 100, 90},
		{"squat", .25, 100, 94}, {"bicep_curl", .15, 42, 95},
	} {
		r, _ := NewSession(Request{Exercise: v.id, Ratio: 1})
		q := Request{Exercise: v.id, Ratio: 1}
		for j, x := range []float64{r.rule.Ready + 4, r.rule.Bottom + 4, v.bottom, v.bottom, r.rule.Bottom + 4, r.rule.Ready + 4} {
			q.Frames = append(q.Frames, Frame{float64(j) * v.dt, testPose(v.id, x)})
		}
		add(fmt.Sprintf("grade-%d", v.score), q)
		got := all[len(all)-1]
		if got.Score == nil || *got.Score != v.score || got.Grade != Grade(v.score) {
			t.Fatal(v, got.Grade)
		}
	}
	file := "../../android/app/src/androidTest/assets/recovery.json"
	buf, e := json.Marshal(all)
	if e != nil {
		t.Fatal(e)
	}
	if os.Getenv("UPDATE_RECOVERY") == "1" {
		if e = os.WriteFile(file, buf, 0644); e != nil {
			t.Fatal(e)
		}
	}
	var saved []parityCase
	b, e := os.ReadFile(file)
	if e != nil {
		t.Fatal(e)
	}
	if e = json.Unmarshal(b, &saved); e != nil {
		t.Fatal(e)
	}
	if !reflect.DeepEqual(saved, all) {
		t.Fatal("recovery fixtures changed")
	}
}
