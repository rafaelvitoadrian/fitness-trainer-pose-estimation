// Package pose scores timed MediaPipe landmarks in the browser and on the server.
package pose

import (
	"errors"
	"math"
)

type Rule struct {
	ID, Name, Joint                string
	Ready, Bottom, Ideal, Min, Max float64
	Mode, Cue                      string
}

// Angles for extension movements are reflected around 90 degrees before counting.
var Rules = []Rule{
	{"bicep_curl", "Bicep Curl", "elbow", 148, 68, 42, 1.5, 4, "arms", "Jaga siku tetap dekat badan."},
	{"squat", "Squat", "knee", 158, 112, 90, 2, 4, "both", "Jaga dada stabil saat menekuk lutut."},
	{"push_up", "Push Up", "elbow", 150, 108, 88, 1.5, 4, "both", "Luruskan bahu, pinggul, dan kaki."},
	{"deadlift", "Deadlift", "hip", 157, 110, 85, 2, 5, "both", "Seimbangkan tekukan lutut dan pinggul."},
	{"plank", "Plank", "line", 150, 180, 180, 0, 0, "hold", "Jaga garis tubuh lurus dan siku di bawah bahu."},
	{"wall_sit", "Wall Sit", "knee", 73, 115, 90, 0, 0, "hold", "Jaga punggung tegak dan paha mendatar."},
	{"hammer_curl", "Hammer Curl", "elbow", 148, 70, 48, 1.5, 4, "arms", "Hindari mengayun lengan atas."},
	{"lunge", "Lunge", "knee", 156, 112, 90, 1.5, 4, "single", "Jaga badan tegak ketika turun."},
	{"side_lunge", "Side Lunge", "knee", 155, 123, 102, 1.5, 4, "single", "Jaga badan stabil saat berpindah sisi."},
	{"high_knees", "High Knees", "hip", 152, 112, 87, .25, 1, "single", "Angkat lutut sambil menjaga badan tegak."},
	{"mountain_climber", "Mountain Climber", "hip", 145, 110, 70, .35, 1.5, "single", "Jaga bahu dan pinggul tetap sejajar."},
	{"jumping_jack", "Jumping Jack", "raise", 148, 48, 15, .5, 1.8, "both", "Rapatkan kaki saat menurunkan kedua lengan."},
	{"lateral_raise", "Lateral Raise", "raise", 153, 103, 90, 1.5, 4, "both", "Jaga badan tetap tegak saat mengangkat lengan."},
	{"shoulder_press", "Shoulder Press", "press", 75, 32, 10, 1.5, 4, "both", "Hindari memiringkan badan saat mendorong."},
	{"tricep_dip", "Tricep Dip", "elbow", 150, 112, 90, 1.5, 4, "both", "Jaga siku dekat dengan badan."},
	{"glute_bridge", "Glute Bridge", "bridge", 45, 22, 8, 1.5, 4, "both", "Dorong pinggul tanpa mengubah tekukan lutut berlebihan."},
	{"leg_raise", "Leg Raise", "hip", 152, 112, 90, 1.5, 4, "both", "Pertahankan lutut tetap lurus."},
	{"calf_raise", "Calf Raise", "ankle", 67, 50, 37, 1, 3, "both", "Jaga lutut lurus saat menaikkan tumit."},
}

type Point []float64
type Frame struct {
	T float64 `json:"t"`
	P []Point `json:"p"`
}
type Request struct {
	Exercise string  `json:"exercise"`
	Ratio    float64 `json:"ratio"`
	Frames   []Frame `json:"frames"`
}
type Rep struct {
	Joints                  []JointPair `json:",omitempty"`
	Set                     int
	Arc, Speed              float64
	Gap                     *float64 `json:",omitempty"`
	Slowdown                bool     `json:",omitempty"`
	Confidence              int
	Target                  float64  `json:",omitempty"`
	Personal                bool     `json:",omitempty"`
	Angle3D                 *float64 `json:",omitempty"`
	Kind                    string   `json:",omitempty"`
	Decline                 bool     `json:",omitempty"`
	Inbound, Pause, Return  float64
	Start, End, Peak, Angle float64
	Side, Grade, Cue        string
	Score                   int
	Parts                   map[string]int
}
type Reading struct {
	frame                    Frame
	ratio                    float64
	anchor                   Point
	Confidence               int
	Angle3D                  *float64 `json:",omitempty"`
	Fault                    string   `json:",omitempty"`
	Angle, Knee, Back, Elbow float64
	Right                    bool
	Valid                    bool
}
type Report struct {
	Sequence          []Segment   `json:",omitempty"`
	Sets              []SetReview `json:",omitempty"`
	Confidence        int
	Skipped           []Attempt      `json:",omitempty"`
	Parts             map[string]int `json:",omitempty"`
	Completed         int            `json:",omitempty"`
	Coach             *Feedback      `json:",omitempty"`
	Detected          string         `json:",omitempty"`
	Advice            []Advice       `json:",omitempty"`
	Reps              []Rep
	Score             *int
	Grade, Unit, Hint string
	Current, Visible  int
	Readings          []Reading
}

func Grade(n int) string {
	for i, v := range []int{95, 90, 85, 80, 75, 70, 60, 0} {
		if n >= v {
			return []string{"A+", "A", "B+", "B", "C+", "C", "D", "F"}[i]
		}
	}
	return "N/A"
}
func quality(d, tol, span float64) float64 { return max(0, 100-100*max(0, math.Abs(d)-tol)/span) }
func round(n float64) float64              { return math.Round(n*100) / 100 }

type sample struct {
	a, post, sym float64
	valid        bool
}

func measure(f Frame, ratio float64, r Rule, i int) (sample, Reading) {
	get := func(j int) Point {
		if j+i >= len(f.P) {
			return nil
		}
		p := f.P[j+i]
		if len(p) < 3 || p[2] < .5 || p[0] < 0 || p[0] > 1 || p[1] < 0 || p[1] > 1 {
			return nil
		}
		return Point{p[0] * ratio, p[1]}
	}
	s, e, w, h, k, a, foot := get(11), get(13), get(15), get(23), get(25), get(27), get(31)
	angle := func(a, b, c Point) float64 {
		if a == nil || b == nil || c == nil {
			return -1
		}
		x, y, u, v := a[0]-b[0], a[1]-b[1], c[0]-b[0], c[1]-b[1]
		if min(math.Hypot(x, y), math.Hypot(u, v)) < .003 {
			return -1
		}
		return math.Atan2(math.Abs(x*v-y*u), x*u+y*v) * 180 / math.Pi
	}
	if s == nil || h == nil {
		return sample{}, Reading{}
	}
	knee, elbow, hip, line := angle(h, k, a), angle(s, e, w), angle(s, h, k), angle(s, h, a)
	back := angle(s, h, Point{h[0], h[1] - 1})
	read := Reading{Knee: round(knee), Elbow: round(elbow), Back: round(back)}
	if back < 0 {
		return sample{}, read
	}
	var value, post float64
	switch r.Joint {
	case "elbow":
		value = elbow
		post = angle(h, s, e)
		if post < 0 {
			return sample{}, read
		}
		post = max(0, post-15)
	case "knee":
		value = knee
		post = max(0, back-35)
	case "hip":
		value = hip
		post = max(0, back-18)
	case "line":
		value = line
	case "press":
		if elbow < 0 {
			return sample{}, read
		}
		value = 180 - elbow
		post = max(0, back-12)
	case "raise":
		v := angle(h, s, e)
		if v < 0 {
			return sample{}, read
		}
		value = 180 - v
		post = max(0, back-12)
	case "bridge":
		if hip < 0 || knee < 0 {
			return sample{}, read
		}
		value = 180 - hip
		post = max(0, math.Abs(knee-90)-25)
	case "ankle":
		v := angle(k, a, foot)
		if v < 0 || knee < 0 {
			return sample{}, read
		}
		value = 180 - v
		post = max(0, 165-knee)
	}
	horizontal := a != nil && math.Abs(a[0]-s[0]) > math.Abs(a[1]-s[1])
	switch r.ID {
	case "push_up", "plank", "mountain_climber":
		if !horizontal || line < 0 {
			return sample{}, read
		}
		post = max(0, 168-line)
		if r.ID == "plank" {
			if e == nil || e[1] <= s[1] {
				return sample{}, read
			}
			post = max(post, angle(e, s, Point{s[0], s[1] + 1})-8)
		}
	case "leg_raise":
		if knee < 0 || math.Abs(s[0]-h[0]) < math.Abs(s[1]-h[1]) {
			return sample{}, read
		}
		post = max(0, 165-knee)
	case "deadlift":
		if knee < 0 {
			return sample{}, read
		}
		post = max(0, math.Abs(180-knee-.5*(180-hip))-18)
	case "wall_sit":
		post = max(0, back-10)
	case "jumping_jack":
		if a == nil {
			return sample{}, read
		}
		// Legs should open with the arms.
		spread := math.Abs(a[0]-h[0]) / math.Hypot(s[0]-h[0], s[1]-h[1])
		if value < 48 && spread < .28 {
			return sample{}, read
		}
		if value > 148 && spread > .5 {
			return sample{}, read
		}
	}
	read.Angle = round(value)
	read.Valid = value >= 0
	if read.Valid {
		observe(f, ratio, r, i, &read)
		if s != nil && h != nil {
			read.anchor = Point{s[0], s[1], h[0], h[1]}
		}
	}
	if read.Valid {
		read.Fault = technique(f, ratio, r, i, read, post)
	}
	return sample{value, post, 0, read.Valid}, read
}

func result(r Rule, side string, start, end, peak, low float64, m []float64, w []int) *Rep {
	rep := &Rep{Start: round(start), End: round(end), Peak: round(peak), Angle: round(low), Side: side, Parts: map[string]int{}}
	if r.Joint == "raise" || r.Joint == "bridge" || r.Joint == "press" || r.Joint == "ankle" {
		rep.Angle = round(180 - low)
	}
	var total, weight float64
	worst := 75.
	for i, label := range dimensions[:len(w)] {
		if w[i] == 0 {
			continue
		}
		rep.Parts[label] = int(math.Round(m[i]))
		total += float64(w[i]) * m[i]
		weight += float64(w[i])
		if m[i] < worst {
			worst = m[i]
			rep.Cue = cues(r)[i]
		}
	}
	rep.Score = int(math.Round(total / weight))
	rep.Grade = Grade(rep.Score)
	if rep.Cue == "" {
		rep.Cue = "Pertahankan kontrol gerakan ini."
	}
	return rep
}

type Session struct {
	tracker                 setTracker
	holdGap                 float64
	coach                   *Coach
	rule                    Rule
	ratio, last, hold, prev float64
	cycles                  [2]cycle
	history                 [2]series
	sum, frames, signal     int
	mask                    int
	held                    evidence
	accum                   [5]float64
	out                     Report
}

func NewSession(req Request) (*Session, error) {
	out := Report{Grade: "N/A", Unit: "rep", Reps: []Rep{}, Hint: "Posisikan tubuh agar sendi terlihat."}
	var r Rule
	for _, v := range Rules {
		if v.ID == req.Exercise {
			r = v
		}
	}
	if r.ID == "" || req.Ratio < .1 || req.Ratio > 10 || len(req.Frames) > 6600 {
		return nil, errors.New("latihan, rasio atau jumlah frame tidak valid")
	}
	if r.Mode == "hold" {
		out.Unit = "dtk"
	}
	return &Session{rule: r, ratio: req.Ratio, last: -1, hold: -1, out: out}, nil
}
func (s *Session) step(f Frame) error {
	out := &s.out
	r := s.rule
	add := func(rep *Rep) {
		if rep != nil {
			s.tracker.add(rep, r.Mode == "hold")
			out.Reps = append(out.Reps, *rep)
			s.sum += rep.Score
			out.Hint = rep.Cue
		}
	}
	if f.T < 0 || f.T <= s.last || len(f.P) > 33 {
		return errors.New("urutan frame tidak valid")
	}
	dt := f.T - s.last
	if s.last >= 0 && dt > .75 {
		s.mask = 0
		s.hold = -1
	}
	s.last = f.T
	l, lr := measure(f, s.ratio, r, 0)
	b, br := measure(f, s.ratio, r, 1)
	read := lr
	if !l.valid || b.valid && b.a < l.a {
		read = br
		read.Right = true
	}
	p := l
	if l.valid && b.valid {
		p = sample{(l.a + b.a) / 2, max(l.post, b.post), math.Abs(l.a - b.a), true}
	} else if !l.valid {
		p = b
	}
	// Single-side profiles can be tracked, but symmetry cannot be inferred.
	if !l.valid || !b.valid {
		p.sym = -1
	}
	mask := 0
	if l.valid {
		mask |= 1
	}
	if b.valid {
		mask |= 2
	}
	if r.Mode == "hold" || r.Mode == "both" {
		if mask&s.mask == 0 && s.mask != 0 && (mask != 0 || r.Mode == "hold") {
			s.hold = -1
			if r.Mode == "both" && mask != 0 {
				s.cycles[0].interrupt(f.T, "Tubuh", &out.Skipped, &s.history[0])
			}
			s.mask = 0
		}
		if s.mask == 0 || (r.Mode == "both" && !s.cycles[0].active && s.cycles[0].ext == 0) || (r.Mode == "hold" && s.hold < 0) {
			s.mask = mask
		} else if mask != 0 {
			s.mask &= mask
		}
		if mask == 3 {
			read.Confidence = min(lr.Confidence, br.Confidence)
			read.Angle3D = nil
			if lr.Angle3D != nil && br.Angle3D != nil {
				deg := round((*lr.Angle3D + *br.Angle3D) / 2)
				read.Angle3D = &deg
			}
			if lr.Fault != "" {
				read.Fault = lr.Fault
			}
			if br.Fault != "" && (lr.Fault == "" || b.post > l.post) {
				read.Fault = br.Fault
			}
			if p.sym > 22 && r.Mode == "both" {
				read.Fault = "Seimbangkan rentang gerak kiri dan kanan."
			}
		}
	}
	s.frames++
	s.signal += read.Confidence
	out.Confidence = int(math.Round(float64(s.signal) / float64(s.frames)))
	if p.valid {
		out.Visible++
		if len(out.Reps) == 0 {
			out.Hint = "Mulai dari posisi awal, lalu selesaikan satu siklus."
		}
	} else {
		out.Hint = "Posisikan tubuh agar sendi terlihat."
	}
	if reflected(r) {
		read.Angle = 180 - read.Angle
	}
	out.Readings = append(out.Readings, read)
	read.frame, lr.frame, br.frame = f, f, f
	read.ratio, lr.ratio, br.ratio = s.ratio, s.ratio, s.ratio
	switch r.Mode {
	case "single", "arms":
		add(s.cycles[0].step(l, f.T, lr, r, "Kiri", &out.Skipped, &s.history[0]))
		add(s.cycles[1].step(b, f.T, br, r, "Kanan", &out.Skipped, &s.history[1]))
	case "hold":
		if !p.valid || p.a < r.Ready || p.a > r.Bottom || p.post > 35 {
			s.hold = -1
			out.Current = 0
			out.Hint = r.Cue
			return nil
		}
		if s.hold < 0 {
			s.hold = f.T
			out.Current = 0
			s.prev = p.a
			s.accum = [5]float64{}
			s.held = evidence{}
			s.holdGap = 0
			return nil
		}
		// Integrate actual time, splitting intervals at second boundaries.
		stability := quality((p.a-s.prev)*.1/dt, 2, 12)
		s.prev = p.a
		for left := f.T - dt; left < f.T-1e-9; {
			end := s.hold + float64(out.Current+1)
			part := min(f.T, end) - left
			s.held.add(read, part)
			s.accum[0] += part * quality(p.a-r.Ideal, 5, 25)
			s.accum[1] += part * quality(p.post, 0, 32)
			s.accum[2] += part * stability
			if p.sym < 0 || s.accum[4] < 0 {
				s.accum[4] = -1
			} else {
				s.holdGap = max(s.holdGap, p.sym)
				s.accum[4] += part * quality(p.sym, 5, 20)
			}
			left += part
			if left < end-1e-9 {
				break
			}
			out.Current++
			sw := 10
			if s.accum[4] < 0 {
				sw = 0
			}
			rep := result(r, "Tahan", end-1, end, end, p.a, s.accum[:], []int{45, 25, 20, 0, sw})
			if sw > 0 {
				gap := round(s.holdGap)
				rep.Gap = &gap
			}
			rep.Angle3D = read.Angle3D
			rep.Joints = bilateral(f, s.ratio)
			s.held.apply(rep)
			add(rep)
			s.held = evidence{}
			s.holdGap = 0
			s.accum = [5]float64{}
		}
	default:
		add(s.cycles[0].step(p, f.T, read, r, "Tubuh", &out.Skipped, &s.history[0]))
		if !s.cycles[0].active && p.a >= r.Ready {
			s.mask = mask
		}
	}
	return nil
}
func (s *Session) Result() Report {
	out := s.out
	if len(out.Reps) > 0 {
		v := int(math.Round(float64(s.sum) / float64(len(out.Reps))))
		out.Score = &v
		out.Grade = Grade(v)
	}
	return out
}

// Push returns just the latest reading and the reps added since the last call.
func (s *Session) Push(f Frame) (Report, error) {
	start, skipped := len(s.out.Reps), len(s.out.Skipped)
	var feedback Feedback
	raw := f
	if s.coach != nil {
		if f.T < 0 || f.T <= s.last || len(f.P) > 33 {
			return Report{}, errors.New("urutan frame tidak valid")
		}
		feedback = s.coach.calibration(f)
		if !feedback.Ready {
			f.P = nil
		}
	}
	if err := s.step(f); err != nil {
		return Report{}, err
	}
	out := s.Result()
	out.Readings = out.Readings[len(out.Readings)-1:]
	out.Reps = out.Reps[start:]
	out.Skipped = out.Skipped[skipped:]
	if s.coach != nil {
		fb := s.coach.guide(s, f, out, feedback)
		fb.Visibility = visibility(raw)
		out.Coach = &fb
	}
	return out, nil
}
func Analyze(req Request) (Report, error) { return analyze(req, 0) }
func analyze(req Request, goal int) (Report, error) {
	s, err := NewSession(req)
	if err != nil {
		return Report{}, err
	}
	s.tracker.goal = goal
	for _, f := range req.Frames {
		if err := s.step(f); err != nil {
			return Report{}, err
		}
	}
	for i := range s.cycles {
		if s.cycles[i].pending {
			side := "Tubuh"
			if s.rule.Mode != "both" {
				side = []string{"Kiri", "Kanan"}[i]
			}
			s.cycles[i].interrupt(s.last, side, &s.out.Skipped, &s.history[i])
		}
	}
	out := s.Result()
	out.Sets = reviewSets(out.Reps)
	return out, nil
}
