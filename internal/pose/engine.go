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
	Start, End, Peak, Angle float64
	Side, Grade, Cue        string
	Score                   int
	Parts                   map[string]int
}
type Reading struct {
	Angle, Knee, Back, Elbow float64
	Right                    bool
	Valid                    bool
}
type Report struct {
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
			post = max(0, angle(e, s, Point{s[0], s[1] + 1})-8)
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
	return sample{value, post, 0, read.Valid}, read
}

type cycle struct {
	last, ext, start, peak, low, post, sym, travel, first, prev float64
	n                                                           int
	active                                                      bool
}

func (c *cycle) step(p sample, t float64, r Rule, side string) *Rep {
	if t-c.last > .75 {
		*c = cycle{}
	}
	c.last = t
	if !p.valid {
		*c = cycle{}
		return nil
	}
	if !c.active {
		if p.a >= r.Ready {
			c.ext = max(c.ext, p.a)
		}
		if c.ext == 0 || p.a > c.ext-min(25, (r.Ready-r.Bottom)*.5) {
			return nil
		}
		c.active = true
		c.start = t
		c.low = p.a
		c.peak = t
		c.first = p.a
		c.prev = p.a
	}
	if p.a < c.low {
		c.low = p.a
		c.peak = t
	}
	c.n++
	c.travel += math.Abs(c.prev - p.a)
	c.prev = p.a
	c.post = max(c.post, p.post)
	if p.sym < 0 || c.sym < 0 {
		c.sym = -1
	} else {
		c.sym = max(c.sym, p.sym)
	}
	d := t - c.start
	if d > max(4, r.Max*3) {
		*c = cycle{}
		return nil
	}
	if p.a < max(r.Ready, c.ext-min(12, (r.Ready-r.Bottom)*.32)) {
		return nil
	}
	defer func() { *c = cycle{ext: p.a, last: t} }()
	if c.low > r.Bottom || d < min(.5, r.Min*.55) || c.n < 3 {
		return nil
	}
	extra := c.travel - (c.first + p.a - 2*c.low)
	metrics := []float64{quality(c.low-r.Ideal, 8, min(30, r.Ready-r.Bottom)), quality(c.post, 0, 30), quality(extra, 9, 45), quality(max(0, r.Min-d, d-r.Max), 0, max(.45, r.Min)), quality(c.sym, 9, 28)}
	weights := []int{30, 25, 15, 15, 15}
	if r.Mode != "both" || c.sym < 0 {
		weights[4] = 0
	}
	return result(r, side, c.start, t, c.peak, c.low, metrics, weights)
}
func result(r Rule, side string, start, end, peak, low float64, m []float64, w []int) *Rep {
	rep := &Rep{Start: round(start), End: round(end), Peak: round(peak), Angle: round(low), Side: side, Parts: map[string]int{}}
	if r.Joint == "raise" || r.Joint == "bridge" || r.Joint == "press" || r.Joint == "ankle" {
		rep.Angle = round(180 - low)
	}
	var total, weight float64
	worst := 75.
	for i, label := range []string{"Rentang", "Postur", "Stabilitas", "Tempo", "Simetri"} {
		if w[i] == 0 {
			continue
		}
		rep.Parts[label] = int(math.Round(m[i]))
		total += float64(w[i]) * m[i]
		weight += float64(w[i])
		if m[i] < worst {
			worst = m[i]
			rep.Cue = []string{"Sesuaikan rentang gerak dengan target.", r.Cue, "Hindari pantulan di titik balik.", "Jaga tempo sesuai durasi sasaran.", "Seimbangkan sisi kiri dan kanan."}[i]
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
	coach                   *Coach
	rule                    Rule
	ratio, last, hold, prev float64
	cycles                  [2]cycle
	sum, n                  int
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
			out.Reps = append(out.Reps, *rep)
			s.sum += rep.Score
			out.Hint = rep.Cue
		}
	}
	if f.T < 0 || f.T <= s.last || len(f.P) > 33 {
		return errors.New("urutan frame tidak valid")
	}
	if s.last >= 0 && f.T-s.last > .75 {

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
	if p.valid {
		out.Visible++
		if len(out.Reps) == 0 {
			out.Hint = "Mulai dari posisi awal, lalu selesaikan satu siklus."
		}
	} else {
		out.Hint = "Posisikan tubuh agar sendi terlihat."
	}
	if r.Joint == "press" || r.Joint == "bridge" || r.Joint == "raise" || r.Joint == "ankle" {
		read.Angle = 180 - read.Angle
	}
	out.Readings = append(out.Readings, read)
	switch r.Mode {
	case "single", "arms":
		add(s.cycles[0].step(l, f.T, r, "Kiri"))
		add(s.cycles[1].step(b, f.T, r, "Kanan"))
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
			s.n = 0
		}
		s.n++
		s.accum[0] += quality(p.a-r.Ideal, 5, 25)
		s.accum[1] += quality(p.post, 0, 32)
		s.accum[2] += quality(p.a-s.prev, 2, 12)
		if p.sym < 0 || s.accum[4] < 0 {
			s.accum[4] = -1
		} else {
			s.accum[4] += quality(p.sym, 5, 20)
		}
		s.prev = p.a
		if f.T-s.hold >= float64(out.Current+1)-.00001 {
			out.Current++
			for j := range s.accum {
				s.accum[j] /= float64(s.n)
			}
			sw := 10
			if s.accum[4] < 0 {
				sw = 0
			}
			add(result(r, "Tahan", s.hold+float64(out.Current-1), f.T, f.T, p.a, s.accum[:], []int{45, 25, 20, 0, sw}))
			s.n = 0
			s.accum = [5]float64{}
		}
	default:
		add(s.cycles[0].step(p, f.T, r, "Tubuh"))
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
	start := len(s.out.Reps)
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
	if s.coach != nil {
		fb := s.coach.guide(s, f, out, feedback)
		fb.Visibility = visibility(raw)
		out.Coach = &fb
	}
	return out, nil
}
func Analyze(req Request) (Report, error) {
	s, err := NewSession(req)
	if err != nil {
		return Report{}, err
	}
	for _, f := range req.Frames {
		if err := s.step(f); err != nil {
			return Report{}, err
		}
	}
	return s.Result(), nil
}
