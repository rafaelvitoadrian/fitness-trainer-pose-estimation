package pose

import (
	"math"
	"strings"
	"testing"
)

func TestProfileWindow(t *testing.T) {
	r := Rules[1]
	var h series
	var c cycle
	var skipped []Attempt
	for j, low := range []float64{90, 103, 99, 91, 98, 98} {
		var rep *Rep
		start := float64(j) * 2.5
		if j == 5 {
			start += 6
		}
		for n, v := range []float64{170, 125, low, low, 125, 170} {
			conf := 100
			if j == 0 {
				conf = 70
			}
			rep = c.step(sample{a: v, valid: true}, start+float64(n)*.4, Reading{Confidence: conf}, r, "Tubuh", &skipped, &h)
		}
		if rep == nil || rep.Personal != (j == 4) || (j == 4 && rep.Target != 96) || (j != 4 && rep.Target != 90) {
			t.Fatal(j, rep, h)
		}
	}
	if len(skipped) != 0 {
		t.Fatal(skipped)
	}
	profile := calibration{[3]float64{20, 4, 11}, 3}
	if goal, ok := profile.target(Rules[13]); !ok || anatomical(Rules[13], goal) != 169 {
		t.Fatal(goal)
	}
}

func TestSideContinuityAndSignal(t *testing.T) {
	for _, id := range []string{"plank", "squat"} {
		var frames []Frame
		for n, a := range []float64{170, 125, 90, 125, 170} {
			p := testPose(id, a)
			if n != 2 {
				side := n / 3
				p[11+side][2] = .54
			}
			frames = append(frames, Frame{float64(n) * .3, p})
		}
		out, err := Analyze(Request{id, 1, frames})
		if err != nil || len(out.Reps) > 0 || out.Score != nil || out.Visible != 5 {
			t.Fatal(id, out, err)
		}
		if id == "squat" && (len(out.Skipped) != 1 || out.Skipped[0].Kind != "uncertain") {
			t.Fatal(out.Skipped)
		}
	}
	p := testPose("squat", 90)
	p[25][2] = .52
	p[26][2] = .78
	out, _ := Analyze(Request{"squat", 1, []Frame{{0, p}, {.2, nil}}})
	if out.Confidence != 39 || !out.Readings[0].Right || out.Readings[1].Valid {
		t.Fatal(out)
	}
}

func TestOptionalDepth(t *testing.T) {
	p := testPose("squat", 90)
	for i := range p {
		if p[i] != nil {
			p[i] = append(p[i], 0)
		}
	}
	for j := 0; j < 3; j++ {
		_, d := measure(Frame{0, p}, 1, Rules[1], 0)
		if !d.Valid || d.Angle != 90 || (d.Angle3D != nil) != (j == 0) || j == 0 && *d.Angle3D != 90 {
			t.Fatal(j, d)
		}
		p[25][3] = 1
		p[27] = p[27][:3]
		if j == 0 {
			p[27] = append(p[27], 0)
		}
	}
}

func TestCadence(t *testing.T) {
	for _, hz := range []int{5, 10, 30, 60} {
		var frames []Frame
		for i := 0; i <= 2*hz; i++ {
			stamp := float64(i) / float64(hz)
			frames = append(frames, Frame{stamp, testPose("plank", 180)})
		}
		out, err := Analyze(Request{"plank", 1, frames})
		if err != nil || len(out.Reps) != 2 || out.Reps[0].End != 1 || out.Reps[1].End != 2 || *out.Score != 100 {
			t.Fatal(hz, out.Score, err)
		}
		for i := range frames {
			frames[i].P = testPose("squat", 90+80*math.Abs(1-frames[i].T))
		}
		out, err = Analyze(Request{"squat", 1, frames})
		if err != nil || len(out.Reps) != 1 || out.Reps[0].Parts["Stabilitas"] != 100 {
			t.Fatal(hz, out.Reps, err)
		}
	}
}

func TestObservableFaults(t *testing.T) {
	p := testPose("squat", 90)
	p[29], p[31] = Point{.35, .5, .9}, Point{.45, .56, .9}
	f := Frame{0, p}
	_, d := measure(f, 1, Rules[1], 0)
	if !strings.Contains(d.Fault, "tumit") {
		t.Fatal(d)
	}
	p[29][2] = .51
	_, d = measure(f, 1, Rules[1], 0)
	if d.Fault != "" {
		t.Fatal(d)
	}
	p[12][0] = .65
	p[28][0] = .8
	p[25][0] = .50
	if fault := technique(f, 1, Rules[1], 0, Reading{Knee: 95}, 0); !strings.Contains(fault, "lutut") {
		t.Fatal(fault)
	}
	p = testPose("push_up", 90)
	p[23][1] = .25
	_, d = measure(Frame{0, p}, 1, Rules[2], 0)
	if !strings.Contains(d.Fault, "pinggul") {
		t.Fatal(d)
	}
	var signal evidence
	signal.add(d, .4)
	if signal.sustained != "" {
		t.Fatal("one-frame warning")
	}
	signal.add(d, .16)
	if signal.sustained != d.Fault {
		t.Fatal(signal)
	}
}
