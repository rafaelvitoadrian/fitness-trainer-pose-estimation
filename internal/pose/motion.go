package pose

import "math"

// An attempt is deliberately ungraded. A tracking failure says nothing
// about the athlete. Times and joint angles are in seconds and degrees.
type Attempt struct {
	Start, End      float64
	Side, Kind, Cue string
}

var dimensions = []string{"Rentang", "Postur", "Stabilitas", "Tempo", "Simetri", "Kontrol", "Konsistensi"}

func cues(r Rule) []string {
	return []string{"Sesuaikan rentang gerak dengan target.", r.Cue, "Hindari pantulan di titik balik.", "Jaga tempo sesuai durasi sasaran.", "Seimbangkan sisi kiri dan kanan.", "Kendalikan gerakan saat menuju dan meninggalkan titik balik.", "Samakan kedalaman dan durasi dengan rep sebelumnya."}
}

// Per-side history excludes rejected cycles. Never compare a left curl
// to a right curl, or use a hold second as a dynamic repetition.
type series struct {
	profile             calibration
	last, low, duration float64
	n                   int
}

func (h *series) record(rep *Rep) {
	h.n++
	h.last = rep.End
	h.duration = rep.End - rep.Start
	h.low = rep.Angle
}

type cycle struct {
	peakFrame                                                   Frame
	pending, recovered                                          bool
	anchor                                                      Point
	bottomSamples                                               int
	traceAt, traceAngle                                         float64
	signal                                                      evidence
	depth                                                       *float64
	last, ext, start, peak, low, post, sym, travel, first, prev float64
	pauseEnd, minBack, maxBack                                  float64
	n                                                           int
	active                                                      bool
}

const resetCue = "Pelacakan terputus. Kembali ke posisi siap dan perlihatkan sendi."

func (c *cycle) interrupt(t float64, side string, skipped *[]Attempt, h *series) {
	if c.active {
		*skipped = append(*skipped, Attempt{round(c.start), round(t), side, "uncertain", resetCue})
	}
	*c = cycle{}
	h.profile = calibration{}
}

func (c *cycle) bridge(p sample, t float64, read Reading, r Rule) bool {
	// Never invent the turn. Require observed depth, matching body anchors,
	// and a reliable return on the same side. Only curls get extra time.
	if !c.active || c.recovered || c.bottomSamples < 2 || c.n < 3 ||
		c.signal.weighted < 80*c.signal.seconds || len(c.anchor) != 4 {
		return false
	}
	long := t-c.last > .75+1e-8
	if long && (r.Mode != "arms" || t-c.last > 1.2+1e-8 || c.n < 5) {
		return false
	}
	if !p.valid {
		return true
	}
	if read.Confidence < 80 || len(read.anchor) != 4 || p.a < c.prev-8 || (long && p.a < max(r.Ready, c.ext-12)) {
		return false
	}
	for j := range c.anchor {
		if math.Abs(c.anchor[j]-read.anchor[j]) > .09 {
			return false
		}
	}
	return true
}

func (c *cycle) step(p sample, t float64, read Reading, r Rule, side string, skipped *[]Attempt, h *series) *Rep {
	back := read.Back
	reject := func(kind, cue string) {
		if c.active {
			*skipped = append(*skipped, Attempt{round(c.start), round(t), side, kind, cue})
		}
		*c = cycle{}
	}
	if t-c.last > .75+1e-8 || !p.valid || c.pending {
		if c.bridge(p, t, read, r) {
			if !p.valid {
				c.pending = true
				return nil
			}
			c.pending = false
			c.recovered = true
		} else {
			c.interrupt(t, side, skipped, h)
			if !p.valid {
				return nil
			}
		}
	}
	c.anchor = read.anchor
	previous := c.last
	c.last = t
	if !c.active {
		if p.a >= r.Ready {
			c.ext = max(c.ext, p.a)
		}
		if c.ext == 0 || p.a > c.ext-min(25, (r.Ready-r.Bottom)*.5) {
			c.prev = p.a
			c.minBack = back
			return nil
		}
		c.active = true
		c.start = previous
		c.depth = read.Angle3D
		c.peakFrame = read.frame
		c.low = p.a
		c.peak = t
		c.pauseEnd = t
		c.first = c.prev
		c.traceAt, c.traceAngle = previous, c.prev
		c.maxBack = c.minBack
	}
	c.minBack = min(c.minBack, back)
	c.maxBack = max(c.maxBack, back)
	if p.a < c.low {
		c.depth = read.Angle3D
		c.peakFrame = read.frame
		c.low = p.a
		c.peak = t
	}
	if p.a <= c.low+4 {
		c.pauseEnd = t
	}
	if p.a <= r.Bottom {
		c.bottomSamples++
	}
	c.signal.add(read, t-previous)
	c.n++
	// Compare movement at a common 100 ms cadence. Use original
	// timestamps and extrema for threshold crossings and counting.
	for n := 0; n < 8 && t-c.traceAt >= .1-1e-9; n++ {
		c.traceAt += .1
		angle := c.prev + (p.a-c.prev)*min(1, (c.traceAt-previous)/(t-previous))
		c.travel += math.Abs(angle - c.traceAngle)
		c.traceAngle = angle
	}
	c.prev = p.a
	c.post = max(c.post, p.post)
	if p.sym < 0 || c.sym < 0 {
		c.sym = -1
	} else {
		c.sym = max(c.sym, p.sym)
	}
	d := t - c.start
	if d > max(4, r.Max*3) {
		reject("invalid", "Siklus terlalu lama. Mulai lagi dari posisi awal.")
		return nil
	}
	if p.a < max(r.Ready, c.ext-min(12, (r.Ready-r.Bottom)*.32)) {
		return nil
	}
	defer func() { *c = cycle{ext: p.a, prev: p.a, last: t, minBack: back} }()
	if c.low > r.Bottom {
		reject("partial", "Rentang gerak belum mencapai target.")
		return nil
	}
	if d < min(.5, r.Min*.55) || c.n < 3 {
		reject("invalid", "Gerakan terlalu cepat atau sampel terlalu sedikit.")
		return nil
	}
	if c.start-h.last > 5 {
		*h = series{}
	}
	extra := max(0, c.travel+math.Abs(p.a-c.traceAngle)-(c.first+p.a-2*c.low))
	before, after := c.peak-c.start, t-c.pauseEnd
	balance := min(before, after) / (before + after)
	control := quality(max(0, .28-balance), 0, .28)
	swing := c.maxBack - c.minBack
	assisted := false
	if r.Mode == "arms" {
		control = min(control, quality(swing, 9, 28))
		assisted = swing >= 20 && min(before, after) < .32*r.Min
	}
	consistency := 0.
	if h.n > 0 {
		consistency = (quality(d/h.duration-1, .2, .65) + quality(h.low-c.low, 7, 32)) / 2
		// Stored angles for extension movements are anatomical angles.
		if reflected(r) {
			consistency = (quality(d/h.duration-1, .2, .65) + quality(180-c.low-h.low, 7, 32)) / 2
		}
	}
	target, personal := h.profile.target(r)
	metrics := []float64{quality(c.low-target, 8, min(30, r.Ready-r.Bottom)), quality(c.post, 0, 30), quality(extra, 9, 45), quality(max(0, r.Min-d, d-r.Max), 0, max(.45, r.Min)), quality(c.sym, 9, 28), control, consistency}
	weights := []int{25, 20, 15, 10, 10, 15, 5}
	switch r.ID {
	case "deadlift", "push_up":
		weights = []int{20, 30, 15, 10, 5, 15, 5}
	case "squat":
		weights = []int{30, 20, 10, 10, 10, 15, 5}
	case "bicep_curl", "hammer_curl":
		weights = []int{25, 25, 15, 10, 0, 20, 5}
	}
	if r.Mode != "both" || c.sym < 0 {
		weights[4] = 0
	}
	if h.n == 0 {
		weights[6] = 0
	}
	rep := result(r, side, c.start, t, c.peak, c.low, metrics, weights)
	rep.Arc = round(c.ext - c.low)
	// Mean absolute angular speed across the two measured phases, excluding the pause.
	if before+after > 0 {
		rep.Speed = round((c.first + p.a - 2*c.low) / (before + after))
	}
	if r.Mode == "both" && c.sym >= 0 {
		gap := round(c.sym)
		rep.Gap = &gap
	}
	rep.Inbound, rep.Pause, rep.Return = round(before), round(c.pauseEnd-c.peak), round(after)
	rep.Kind = "good"
	if rep.Score >= 95 {
		rep.Kind = "perfect"
	}
	if rep.Score < 75 {
		rep.Kind = "review"
	}
	rep.Target, rep.Personal, rep.Angle3D = round(anatomical(r, target)), personal, c.depth
	rep.Joints = bilateral(c.peakFrame, read.ratio)
	c.signal.apply(rep)
	if r.Mode == "arms" {
		if after < .32*r.Min {
			rep.Cue = "Perlambat saat menurunkan beban."
		}
		if swing >= 20 {
			rep.Cue = "Stabilkan badan agar tidak ikut mengayun."
		}
	}
	if c.low-r.Ideal > 12 {
		switch r.ID {
		case "squat", "lunge", "side_lunge":
			rep.Cue = "Periksa kedalaman saat turun sesuai rentang yang nyaman."
		case "shoulder_press":
			rep.Cue = "Periksa apakah kedua lengan sudah terulur di atas."
		}
	}
	if assisted {
		rep.Kind = "assisted"
		rep.Cue = "Kemungkinan ayunan badan. Stabilkan badan dan perlambat gerakan."
	}
	if c.recovered {
		rep.Confidence = min(rep.Confidence, 69)
		rep.Kind = "review"
		rep.Cue = "Hitungan dipulihkan setelah jeda. Tinjau gerakan ini."
		return rep
	}
	h.profile.learn(rep, c.low)
	h.record(rep)
	return rep
}
