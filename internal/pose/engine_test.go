package pose

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"testing"
)

func TestGrade(t *testing.T) {
	for n, g := range map[int]string{-1: "N/A", 0: "F", 59: "F", 60: "D", 69: "D", 70: "C", 74: "C", 75: "C+", 79: "C+", 80: "B", 84: "B", 85: "B+", 89: "B+", 90: "A", 94: "A", 95: "A+", 100: "A+"} {
		t.Run(fmt.Sprint(n), func(t *testing.T) {
			if Grade(n) != g {
				t.Fatal(n)
			}
		})
	}
}
func TestSample(t *testing.T) {
	b, e := os.ReadFile("../../web/src/sample.json")
	if e != nil {
		t.Fatal(e)
	}
	var frames []Frame
	if err := json.Unmarshal(b, &frames); err != nil {
		t.Fatal(err)
	}
	a, err := Analyze(Request{"bicep_curl", 920. / 556., frames})
	if err != nil || len(a.Reps) != 19 || a.Score == nil || *a.Score != 91 || a.Grade != "A" {
		t.Fatal(err, len(a.Reps), a.Grade)
	}
	right := 0
	for _, r := range a.Reps {
		if r.Side == "Kanan" {
			right++
		}
		if r.Grade != Grade(r.Score) || r.Start > r.Peak || r.Peak > r.End {
			t.Fatal(r)
		}
	}
	if right != 10 {
		t.Fatal(right)
	}
}
func TestCycles(t *testing.T) {
	for _, r := range Rules {
		if r.Mode == "hold" {
			continue
		}
		for _, kind := range []string{"complete", "partial", "bounce", "gap", "missing", "fast", "no-start"} {
			t.Run(r.ID+"/"+kind, func(t *testing.T) {
				c := cycle{}
				a := r.Ready + 3
				bottom := r.Ideal
				mid := (r.Ready + r.Bottom) / 2
				dt := r.Min / 4
				if kind == "partial" {
					bottom = mid
				}
				if kind == "fast" {
					dt = .01
				}
				values := []float64{a, mid, bottom, bottom + 5, bottom, mid, a, a}
				if kind == "no-start" {
					values = values[1:]
				}
				count := 0
				for j, v := range values {
					stamp := float64(j) * dt
					if kind == "gap" && j >= 3 {
						stamp += 2
					}
					if x := c.step(sample{v, 0, 0, kind != "missing" || j != 3}, stamp, Reading{}, r, "body", &[]Attempt{}, &series{}); x != nil {
						count++
						if x.Score < 0 || x.Score > 100 || x.Grade != Grade(x.Score) {
							t.Fatal(x)
						}
					}
				}
				want := 0
				if kind == "complete" || kind == "bounce" {
					want = 1
				}
				if count != want {
					t.Fatalf("got %d want %d", count, want)
				}
			})
		}
	}
}
func testPose(name string, a float64) []Point {
	p := make([]Point, 33)
	for i := 0; i < 2; i++ {
		at := func(j int, x, y float64) { p[j+i] = Point{x, y, 1} }
		z := a * math.Pi / 180
		at(11, .3, .2)
		at(23, .3, .4)
		at(25, .3, .58)
		at(27, .3+.13*math.Sin(z), .58-.13*math.Cos(z))
		if name == "plank" || name == "push_up" {
			at(23, .5, .2)
			at(27, .86, .2)
		}
		if name == "mountain_climber" {
			at(11, .3, .3)
			at(23, .6, .3)
			at(25, .6-.14*math.Cos(z), .3+.14*math.Sin(z))
			at(27, .88, .3)
		}
		if name == "deadlift" || name == "high_knees" {
			at(25, .3+.14*math.Sin(z), .4-.14*math.Cos(z))
			at(27, .3+.14*math.Sin(z), .55-.14*math.Cos(z))
		}
		if name == "leg_raise" {
			at(11, .15, .5)
			at(23, .5, .5)
			at(25, .5-.13*math.Cos(z), .5-.13*math.Sin(z))
			at(27, .5-.3*math.Cos(z), .5-.3*math.Sin(z))
		}
		at(13, .3, .35)
		at(15, .3+.1*math.Sin(z), .35-.1*math.Cos(z))
		switch name {
		case "calf_raise":
			at(27, .3, .75)
			at(31, .3+.07*math.Sin(z), .75+.07*math.Cos(z))
		case "shoulder_press":
			at(15, .3+.1*math.Sin(z), .35+.1*math.Cos(z))
		case "lateral_raise", "jumping_jack":
			at(13, .3+.14*math.Sin(z), .2-.14*math.Cos(z))
			at(27, .3+.16*(1-a/180), .75)
		case "glute_bridge":
			at(25, .3+.2*math.Sin(z), .4+.2*math.Cos(z))
			at(27, .48+.2*math.Sin(z), .4+.2*math.Cos(z))
		}
	}
	return p
}
func TestLandmarks(t *testing.T) {
	if len(Rules) != 18 {
		t.Fatal("catalog changed")
	}
	for _, r := range Rules {
		t.Run(r.ID, func(t *testing.T) {
			var frames []Frame
			start := r.Ready + 4
			for j, v := range []float64{start, r.Bottom + 4, r.Ideal, r.Ideal, r.Bottom + 4, start} {
				if r.Mode == "hold" {
					v = r.Ideal
				}
				frames = append(frames, Frame{float64(j) * .4, testPose(r.ID, v)})
			}
			data := Request{r.ID, 1, frames}
			got, err := Analyze(data)
			want := 1
			if r.Mode != "both" {
				want = 2
			}
			if err != nil || len(got.Reps) != want || got.Score == nil {
				t.Fatalf("want %d: %+v %v", want, got, err)
			}
			for _, f := range frames {
				for _, p := range f.P {
					if p != nil {
						p[2] = .15
					}
				}
			}
			got, err = Analyze(data)
			if err != nil || got.Score != nil || got.Grade != "N/A" || len(got.Reps) > 0 {
				t.Fatal("missing pose scored", err)
			}
		})
	}
}
func TestInterrupted(t *testing.T) {
	p := testPose("plank", 180)
	a, _ := Analyze(Request{"plank", 1, []Frame{{0, p}, {.5, p}, {1, p}, {1.5, nil}, {2, p}, {2.5, p}, {4, p}}})
	if len(a.Reps) != 1 || a.Current != 0 || a.Unit != "dtk" {
		t.Fatal(a)
	}
}
func TestRejected(t *testing.T) {
	for _, r := range []Request{{"unknown", 1, nil}, {"plank", 0, nil}, {"squat", 1, []Frame{{1, nil}, {1, nil}}}, {"squat", 1, make([]Frame, 6601)}} {
		if _, err := Analyze(r); err == nil {
			t.Fatal("invalid request accepted")
		}
	}
}

func TestStreamMatchesBatch(t *testing.T) {
	for _, r := range Rules {
		t.Run(r.ID, func(t *testing.T) {
			q := Request{Exercise: r.ID, Ratio: 1}
			s, _ := NewSession(q)
			total := 0
			for i, a := range []float64{r.Ready + 5, r.Bottom + 6, r.Ideal, r.Ideal, r.Bottom + 5, r.Ready + 5} {
				if r.Mode == "hold" {
					a = r.Ideal
				}
				f := Frame{float64(i) * .4, testPose(r.ID, a)}
				q.Frames = append(q.Frames, f)
				d, e := s.Push(f)
				if e != nil || len(d.Readings) != 1 {
					t.Fatal(e)
				}
				total += len(d.Reps)
				snapshot, _ := Analyze(q)
				if total != len(snapshot.Reps) || d.Grade != snapshot.Grade || d.Current != snapshot.Current || d.Visible != snapshot.Visible {
					t.Fatal("batch/live mismatch")
				}
			}
		})
	}
}
