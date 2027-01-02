package pose

import (
	"math"
	"sort"
)

// Feedback uses bundled voice IDs. Only Ready frames enter the counter and history.
type Feedback struct {
	TrendSet                     int `json:",omitempty"`
	Ready                        bool
	Visibility                   int
	Level, Text, Voice, Detected string
}
type Advice struct {
	Set, Count  int
	Text, Voice string
}
type Coach struct {
	planned, muted            bool
	alerted                   int
	ready                     bool
	aspect, legRatio, torso   float64
	since, last, cx, cy, span float64
	goal                      int
	candidates                recognizer
	detected                  string
	nextCheck                 float64
	lastSet                   int
	holdWaiting               bool
	lastCue                   Feedback
	cueUntil                  float64
}

func (s *Session) Configure(check bool, goal int) {
	s.tracker.goal = goal
	s.coach = &Coach{aspect: s.ratio, ready: !check, since: -1, last: -1, goal: goal}
}

func (s *Session) TrendOptions(planned, muted bool) {
	if s.coach != nil {
		s.coach.planned = planned
		s.coach.muted = muted
	}
}

// One live reminder per set, regardless of side. Keep reviewing both sides.
func (c *Coach) reminder(rep Rep) bool {
	if c.muted || rep.Set <= c.alerted || rep.Confidence < 80 || (!rep.Decline && (!rep.Slowdown || c.planned)) {
		return false
	}
	c.alerted = rep.Set
	return true
}

func point(f Frame, i int) Point {
	if i >= len(f.P) {
		return nil
	}
	p := f.P[i]
	if len(p) < 3 || p[2] < .5 || p[0] < 0 || p[0] > 1 || p[1] < 0 || p[1] > 1 {
		return nil
	}
	return p
}
func (c *Coach) calibration(f Frame) Feedback {
	if c.ready {
		return Feedback{Ready: true}
	}
	wait := func(text, voice string) Feedback {
		c.since = -1
		return Feedback{Level: "frame", Text: text, Voice: voice}
	}
	nose := point(f, 0)
	if nose == nil {
		return wait("Pastikan kepala terlihat.", "head")
	}
	x0, x1, y0, y1 := nose[0], nose[0], nose[1], nose[1]
	// Allow profile views where the far side is occluded.
	for _, i := range []int{11, 13, 15, 23, 25, 27} {
		seen := false
		for j := i; j <= i+1; j++ {
			p := point(f, j)
			if p == nil {
				continue
			}
			seen = true
			x0, x1, y0, y1 = min(x0, p[0]), max(x1, p[0]), min(y0, p[1]), max(y1, p[1])
		}
		if !seen {
			return wait("Masukkan seluruh tubuh, dari kepala hingga kaki.", "frame")
		}
	}
	cx, cy, span := (x0+x1)/2, (y0+y1)/2, max(x1-x0, y1-y0)
	if min(x0, y0, 1-x1, 1-y1) < .012 || span > .96 {
		return wait("Mundur sedikit dari kamera.", "back")
	}
	if span < .34 {
		return wait("Dekati kamera sedikit.", "near")
	}
	if math.Abs(cx-.5) > .24 || math.Abs(cy-.5) > .24 {
		return wait("Geser tubuh ke tengah bingkai.", "center")
	}
	// Learn projected proportions while still. Restart on a large change in
	// leg/torso ratio (turning or moving), without imposing a population norm.
	torso, ratio := proportions(f, c.aspect)
	if c.since < 0 || (ratio > 0 && c.legRatio > 0 && math.Abs(ratio/c.legRatio-1) > .35) || f.T-c.last > .75 || math.Abs(cx-c.cx) > .09 || math.Abs(cy-c.cy) > .09 || math.Abs(span-c.span) > .14 {
		c.legRatio, c.torso = ratio, torso
		c.since, c.cx, c.cy, c.span = f.T, cx, cy, span
	}
	c.last = f.T
	if f.T-c.since < .55 {
		return Feedback{Level: "frame", Text: "Tahan sebentar untuk kalibrasi.", Voice: "still"}
	}
	c.ready = true
	return Feedback{Ready: true, Level: "good", Text: "Posisi siap. Mulai latihan.", Voice: "start"}
}

func advice(rule Rule, reps []Rep, set int) Advice {
	a := Advice{set, len(reps), "Pertahankan kontrol gerakan ini.", "good"}
	lowest := 80.
	for i, key := range dimensions {
		sum, n := 0, 0
		for _, rep := range reps {
			if v, ok := rep.Parts[key]; ok {
				sum += v
				n++
			}
		}
		if n == 0 {
			continue
		}
		if avg := float64(sum) / float64(n); avg < lowest {
			lowest = avg
			a.Text = cues(rule)[i]
			a.Voice = []string{"range", rule.ID, "steady", "tempo", "balance", "steady", "tempo"}[i]
		}
	}
	return a
}

// Summaries respect the release between hold sets, rather than splitting a
// single long hold into multiple completed targets.
func summaries(rule Rule, reps []Rep, goal int) []Advice {
	var result []Advice
	for start := 0; start < len(reps); {
		end := len(reps)
		if reps[start].Set > 0 {
			end = start + 1
			for end < len(reps) && reps[end].Set == reps[start].Set {
				end++
			}
		} else if rule.Mode == "hold" {
			for i := start + 1; i < end; i++ {
				if reps[i].Start > reps[i-1].End {
					end = i
					break
				}
			}
		} else if goal > 0 {
			end = start + min(goal, end-start)
		}
		result = append(result, advice(rule, reps[start:end], len(result)+1))
		start = end
	}
	return result
}

func (c *Coach) guide(s *Session, f Frame, delta Report, fb Feedback) Feedback {
	if !fb.Ready {
		return fb
	}
	c.candidates.update(f, s.ratio)
	if f.T >= c.nextCheck {
		c.detected = c.candidates.window.current
		c.nextCheck = f.T + 1
	}
	fb.Detected = c.detected
	cue := func(level, text, voice string) Feedback {
		return Feedback{Ready: true, Level: level, Text: text, Voice: voice, Detected: c.detected}
	}
	reps := s.out.Reps
	hold := s.rule.Mode == "hold"
	if hold && delta.Current == 0 {
		c.holdWaiting = false
	}
	for _, rep := range delta.Reps {
		if hold && c.goal > 0 && delta.Current >= c.goal {
			break
		}
		trend := len(delta.Readings) > 0 && delta.Readings[0].Valid && delta.Readings[0].Confidence >= 80 && c.reminder(rep)
		if trend || rep.Kind == "assisted" {
			c.lastCue = cue("warn", rep.Cue, "steady")
			c.cueUntil = f.T + 2
			if trend {
				c.lastCue.TrendSet = rep.Set
				c.lastCue.Text = rep.Cue + " Pertimbangkan jeda."
				c.cueUntil = f.T + 5
			}
			if !hold && c.goal > 0 && len(reps)/c.goal > c.lastSet {
				c.lastSet = len(reps) / c.goal
				c.lastCue.Level = "set"
			}
			return c.lastCue
		}
	}
	if c.goal > 0 && len(delta.Reps) > 0 {
		if hold && !c.holdWaiting && delta.Current >= c.goal {
			c.holdWaiting = true
			c.lastSet++
			a := advice(s.rule, reps[len(reps)-c.goal:], c.lastSet)
			c.lastCue = cue("set", "Lepas posisi. "+a.Text, a.Voice)
			c.cueUntil = f.T + 3
		} else if !hold && len(reps)/c.goal > c.lastSet {
			c.lastSet = len(reps) / c.goal
			end := c.lastSet * c.goal
			a := advice(s.rule, reps[end-c.goal:end], c.lastSet)
			c.lastCue = cue("set", "Set selesai. "+a.Text, a.Voice)
			c.cueUntil = f.T + 3
		}
	}
	if c.lastCue.TrendSet != 0 {
		if len(delta.Readings) == 0 || !delta.Readings[0].Valid || delta.Readings[0].Confidence < 80 {
			c.cueUntil = 0
		}
		if c.cueUntil > f.T {
			once := c.lastCue
			once.Voice = ""
			return once
		}
	}
	if c.cueUntil > f.T && c.lastCue.Level == "set" {
		return c.lastCue
	}
	for _, a := range delta.Skipped {
		if a.Kind == "uncertain" && len(delta.Reps) == 0 {
			c.lastCue = cue("frame", resetCue, "frame")
			c.cueUntil = f.T + 1.2
			return c.lastCue
		}
	}
	if fb.Voice == "start" {
		return fb
	}
	l, _ := measure(f, s.ratio, s.rule, 0)
	r, _ := measure(f, s.ratio, s.rule, 1)
	if !l.valid && !r.valid {
		return cue("frame", "Perlihatkan sendi dan periksa arah kamera.", "frame")
	}
	if t, _ := proportions(f, c.aspect); c.torso > 0 && t > 0 && (t > c.torso*1.8 || t < c.torso*.45) {
		return cue("frame", "Kembali ke jarak awal dan periksa arah kamera.", "frame")
	}
	if read := delta.Readings[0]; read.Fault != "" {
		if s.held.sustained == read.Fault || s.cycles[0].signal.sustained == read.Fault || s.cycles[1].signal.sustained == read.Fault {
			return cue("warn", read.Fault, s.rule.ID)
		}
	}
	if max(l.post, r.post) > 12 || hold && s.hold < 0 {
		return cue("warn", s.rule.Cue, s.rule.ID)
	}
	if l.valid && r.valid && s.rule.Mode == "both" && math.Abs(l.a-r.a) > 22 {
		return cue("warn", "Seimbangkan sisi kiri dan kanan.", "balance")
	}
	if len(delta.Reps) > 0 {
		a := advice(s.rule, delta.Reps, 0)
		level := "warn"
		if a.Voice == "good" {
			level = "good"
		}
		c.lastCue = cue(level, a.Text, a.Voice)
		c.cueUntil = f.T + 1.8
	}
	if c.cueUntil > f.T {
		return c.lastCue
	}
	if c.holdWaiting {
		return cue("set", "Lepas posisi sebelum set berikutnya.", "release")
	}
	return cue("good", "Jaga posisi dan kendalikan gerakan.", "")
}

// Rank complete movement cycles only. A moving limb alone isn't sufficient:
// filter by orientation, torso angle and limb geometry over the sample window.
type recognizer struct {
	sessions []*Session
	last     float64
	orientation
	window sequence
}

func (d *recognizer) update(f Frame, ratio float64) {
	if d.sessions == nil {

		for _, r := range Rules {
			s, _ := NewSession(Request{r.ID, ratio, nil})
			d.sessions = append(d.sessions, s)
		}
	} else if f.T-d.last < .085 {
		return
	}
	d.last = f.T
	for side := 0; side < 2; side++ {
		sh, hip := point(f, 11+side), point(f, 23+side)
		if sh == nil || hip == nil {
			continue
		}
		d.samples++
		if math.Abs(sh[0]-hip[0])*ratio > math.Abs(sh[1]-hip[1]) {
			d.horizontal++
		}
		if w := point(f, 15+side); w != nil && w[1] < sh[1] {
			d.overhead++
		}
		l, r := point(f, 27), point(f, 28)
		if l != nil && r != nil && math.Abs(l[0]-r[0])*ratio > 1.9*math.Hypot((sh[0]-hip[0])*ratio, sh[1]-hip[1]) {
			d.wide++
		}
		left, right := measure(f, ratio, Rules[1], 0)
		_, other := measure(f, ratio, Rules[1], 1)
		if left.valid && other.Valid && math.Abs(right.Knee-other.Knee) > 28 {
			d.split++
		}
		if right.Back > 35 {
			d.bent++
		}
		break
	}
	for _, s := range d.sessions {
		_ = s.step(f)
		s.out.Readings = s.out.Readings[:0]
	}
	d.observe(f)
}
func (d *recognizer) rank(view orientation, since float64, recent bool) *Session {
	if view.samples < 3 {
		return nil
	}
	var best *Session
	score := 0.
	for _, s := range d.sessions {
		reps := s.out.Reps
		sum := s.sum
		if recent {
			i := len(reps)
			sum = 0
			for i > 0 && reps[i-1].Start >= since-.01 {
				i--
				sum += reps[i].Score
			}
			reps = reps[i:]
			if len(reps) < 2 || d.last-reps[len(reps)-1].End > 3 {
				continue
			}
		}
		if len(reps) == 0 {
			continue
		}
		if s.rule.Mode == "hold" && len(reps) < 2 {
			continue
		}
		v := float64(sum) / float64(len(reps))
		if v < 55 {
			continue
		}
		weight := v + float64(min(len(reps), 4)*4)
		floor := view.horizontal*2 > view.samples
		switch s.rule.ID {
		case "glute_bridge", "leg_raise", "plank", "mountain_climber", "push_up":
			if !floor {
				continue
			}
		default:
			if floor {
				continue
			}
		}
		switch s.rule.ID {
		case "plank":
			if recent && d.floorMotion() {
				continue
			}
		case "shoulder_press", "jumping_jack":
			if view.overhead == 0 {
				continue
			}
		case "tricep_dip":
			if view.overhead > 0 {
				continue
			}
			weight -= 8
		case "lunge", "side_lunge":
			if recent && view.split*10 < view.samples {
				continue
			}
			if view.split*10 < view.samples {
				weight -= 22
			}
			if (s.rule.ID == "side_lunge") != (view.wide*5 > view.samples) {
				weight -= 12
			}
		case "squat":
			if view.split*10 > view.samples {
				weight -= 22
			}
		case "high_knees", "deadlift":
			if (s.rule.ID == "deadlift") != (view.bent*8 > view.samples) {
				weight -= 24
			}
		}
		if s.rule.Mode == "hold" {
			weight -= 14
		}
		if s.rule.ID == "hammer_curl" {
			weight -= 6
		}
		if weight > score {
			best, score = s, weight
		}
	}
	return best
}

func Review(q Request, goal int) (Report, error) {
	out, err := analyze(q, goal)
	if err != nil {
		return out, err
	}
	var d recognizer
	for _, f := range q.Frames {
		d.update(f, q.Ratio)
	}
	out.Detected = d.best()
	if len(q.Frames) > 0 && len(d.window.history) > 0 {
		d.window.next = 0
		d.observe(q.Frames[len(q.Frames)-1])
	}
	out.Sequence = d.timeline()
	for _, r := range Rules {
		if r.ID == q.Exercise {
			out.Advice = summaries(r, out.Reps, goal)
			break
		}
	}
	return out, nil
}

// Select once after warm-up, using measured inference latency instead of device names.
func Model(times []float64) string {
	if len(times) < 4 {
		return "lite"
	}
	sort.Float64s(times)
	p := times[len(times)*3/4]
	if p <= 0 || p > 42 {
		return "lite"
	}
	if p <= 16 {
		return "heavy"
	}
	return "full"
}

// Configuration is local to the camera. Keep it out of the journal schema.
type Input struct {
	Request
	Planned, MuteTrend bool
	Goal               int  `json:"goal"`
	Calibrate          bool `json:"calibrate"`
	Coach              bool `json:"coach"`
}

func (i Input) Analyze() (Report, error) {
	var r Report
	var err error
	if i.Coach {
		r, err = Review(i.Request, i.Goal)
	} else {
		r, err = analyze(i.Request, i.Goal)
	}
	if err != nil {
		return r, err
	}
	// Compute these once per saved workout, never per video frame.
	r.Parts = map[string]int{}
	n := map[string]int{}
	for _, rep := range r.Reps {
		for k, v := range rep.Parts {
			r.Parts[k] += v
			n[k]++
		}
	}
	for k, v := range r.Parts {
		r.Parts[k] = int(math.Round(float64(v) / float64(n[k])))
	}
	if i.Goal > 0 {
		if r.Unit == "rep" {
			r.Completed = len(r.Reps) / i.Goal
		} else {
			held := 0
			for j, rep := range r.Reps {
				if j > 0 && rep.Start > r.Reps[j-1].End {
					held = 0
				}
				held++
				if held == i.Goal {
					r.Completed++
				}
			}
		}
	}
	return r, nil
}

// Visibility is landmark coverage weighted by MediaPipe visibility. It
// describes framing, never the probability of a correct rep or grade.
func visibility(f Frame) int {
	sum := 0.
	for _, i := range []int{11, 13, 15, 23, 25, 27} {
		best := 0.
		for _, j := range []int{i, i + 1} {
			if p := point(f, j); p != nil {
				best = max(best, min(1, p[2]))
			}
		}
		sum += best
	}
	return int(math.Round(sum * 100 / 6))
}

func proportions(f Frame, aspect float64) (torso, ratio float64) {
	if aspect <= 0 {
		aspect = 1
	}
	length := func(a, b Point) float64 { return math.Hypot((a[0]-b[0])*aspect, a[1]-b[1]) }
	for i := 0; i < 2; i++ {
		a, b, c, d := point(f, 11+i), point(f, 23+i), point(f, 25+i), point(f, 27+i)
		if a == nil || b == nil || c == nil || d == nil {
			continue
		}
		if n := length(a, b); n > max(.02, torso) {
			torso, ratio = n, (length(b, c)+length(c, d))/n
		}
	}
	return
}
