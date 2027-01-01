package pose

import (
	"encoding/json"
	"os"
	"testing"
)

func mixedWorkout(pause bool) Request {
	q := Request{Exercise: "squat", Ratio: 1}
	add := func(points []Point) { q.Frames = append(q.Frames, Frame{T: float64(len(q.Frames)) * .1, P: points}) }
	for _, name := range []string{"squat", "push_up", "plank"} {
		if pause {
			for i := 0; i < 12; i++ {
				add(nil)
			}
		}
		for i := 0; i < 3; i++ {
			for _, angle := range []float64{170, 150, 130, 110, 90, 90, 110, 130, 150, 170} {
				if name == "plank" {
					angle = 175
				}
				for j := 0; j < 2; j++ {
					add(testPose(name, angle))
				}
			}
		}
	}
	return q
}
func TestSequence(t *testing.T) {
	for _, pause := range []bool{false, true} {
		q := mixedWorkout(pause)
		result, err := Review(q, 10)
		t.Log(result.Sequence)
		if err != nil || len(result.Sequence) != 3 {
			t.Errorf("missing transition %v %v", pause, err)
			continue
		}
		for i, id := range []string{"squat", "push_up", "plank"} {
			seg := result.Sequence[i]
			if seg.ID != id || seg.Count < 2 || seg.End <= seg.Start || (i > 0 && seg.Start < result.Sequence[i-1].End-.05) {
				t.Error(seg)
			}
		}
	}
}
func TestSampleSequence(t *testing.T) {
	data, err := os.ReadFile("../../web/src/sample.json")
	var frames []Frame
	if err != nil || json.Unmarshal(data, &frames) != nil {
		t.Fatal(err)
	}
	r, _ := Review(Request{"squat", 920. / 556, frames}, 0)
	t.Log(r.Sequence)
	if len(r.Sequence) != 1 || r.Sequence[0].ID != "bicep_curl" || r.Sequence[0].Count != 19 {
		t.Fatal(r.Sequence)
	}
}

func TestLiveTransitionsAndUncertainFrames(t *testing.T) {
	q := mixedWorkout(true)
	s, _ := NewSession(q)
	s.Configure(false, 0)
	var last string
	var seen []string
	for _, f := range q.Frames {
		r, err := s.Push(f)
		if err != nil {
			t.Fatal(err)
		}
		if id := r.Coach.Detected; id != "" && id != last {
			seen = append(seen, id)
			last = id
		}
	}
	if len(seen) != 3 || seen[0] != "squat" || seen[1] != "push_up" || seen[2] != "plank" {
		t.Fatal(seen)
	}
	for _, f := range q.Frames {
		for _, p := range f.P {
			if len(p) > 2 {
				p[2] = .61
			}
		}
	}
	r, _ := Review(q, 0)
	if len(r.Sequence) > 0 {
		t.Fatal(r.Sequence)
	}
}
