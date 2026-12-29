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
	last, low, duration float64
	n, baseline         int
	recent              [3]int
}

func (h *series) record(rep *Rep) bool {
	if h.n < 3 {
		h.baseline += rep.Score
	}
	h.recent[h.n%3] = rep.Score
	h.n++
	h.last = rep.End
	h.duration = rep.End - rep.Start
	h.low = rep.Angle
	if h.n < 6 {
		return false
	}
	// A single outlier cannot trigger a warning.
	for _, score := range h.recent {
		if h.baseline-3*score < 36 {
			return false
		}
	}
	return true
}

type cycle struct {
	last, ext, start, peak, low, post, sym, travel, first, prev float64
	pauseEnd, minBack, maxBack                                  float64
	n                                                           int
	active                                                      bool
}

func (c *cycle) step(p sample, t, back float64, r Rule, side string, skipped *[]Attempt, h *series) *Rep {
	reject := func(kind, cue string) {
		if c.active {
			*skipped = append(*skipped, Attempt{round(c.start), round(t), side, kind, cue})
		}
		*c = cycle{}
	}
	if t-c.last > .75 || !p.valid {
		reject("uncertain", "Pelacakan terputus. Pastikan sendi tetap terlihat.")
		if !p.valid {
			return nil
		}
	}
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
		c.low = p.a
		c.peak = t
		c.pauseEnd = t
		c.first = c.prev
		c.maxBack = c.minBack
	}
	c.minBack = min(c.minBack, back)
	c.maxBack = max(c.maxBack, back)
	if p.a < c.low {
		c.low = p.a
		c.peak = t
	}
	if p.a <= c.low+4 {
		c.pauseEnd = t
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
	extra := c.travel - (c.first + p.a - 2*c.low)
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
		if r.Joint == "raise" || r.Joint == "bridge" || r.Joint == "press" || r.Joint == "ankle" {
			consistency = (quality(d/h.duration-1, .2, .65) + quality(180-c.low-h.low, 7, 32)) / 2
		}
	}
	metrics := []float64{quality(c.low-r.Ideal, 8, min(30, r.Ready-r.Bottom)), quality(c.post, 0, 30), quality(extra, 9, 45), quality(max(0, r.Min-d, d-r.Max), 0, max(.45, r.Min)), quality(c.sym, 9, 28), control, consistency}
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
	rep.Inbound, rep.Pause, rep.Return = round(before), round(c.pauseEnd-c.peak), round(after)
	rep.Kind = "good"
	if rep.Score >= 95 {
		rep.Kind = "perfect"
	}
	if rep.Score < 75 {
		rep.Kind = "review"
	}
	if assisted {
		rep.Kind = "assisted"
		rep.Cue = "Kemungkinan ayunan badan. Stabilkan badan dan perlambat gerakan."
	}
	rep.Decline = h.record(rep)
	if rep.Decline {
		rep.Cue = "Skor tiga rep terakhir turun. Jeda dan periksa teknik."
	}
	return rep
}
