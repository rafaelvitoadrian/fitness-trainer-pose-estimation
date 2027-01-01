package pose

import (
	"math"
	"sort"
)

// Segment timestamps use the original video clock. Only completed cycles
// count, so an athlete moving between exercises cannot create a new block.
type Segment struct {
	ID, Name, Unit string
	Start, End     float64
	Count, Score   int
	Grade          string
}
type orientation struct{ samples, horizontal, overhead, split, wide, bent int }
type snapshot struct {
	at     float64
	totals orientation
}

func (o orientation) minus(b orientation) orientation {
	return orientation{o.samples - b.samples, o.horizontal - b.horizontal, o.overhead - b.overhead, o.split - b.split, o.wide - b.wide, o.bent - b.bent}
}

type sequence struct {
	history           []snapshot
	next, lastVisible float64
	current           string
	blocks            []Segment
}

func (d *recognizer) observe(f Frame) {
	w := &d.window
	if len(w.history) > 0 && f.T-w.history[len(w.history)-1].at > .75 {
		w.current = ""
		w.history = nil
		w.next = f.T
	}
	w.history = append(w.history, snapshot{f.T, d.orientation})
	for len(w.history) > 1 && w.history[1].at <= f.T-6 {
		w.history = w.history[1:]
	}
	if point(f, 11) != nil || point(f, 12) != nil {
		w.lastVisible = f.T
	}
	if f.T-w.lastVisible > .75 {
		w.current = ""
		w.history = nil
		return
	}
	if f.T < w.next {
		return
	}
	w.next = f.T + .4
	start := w.history[0]
	picked := d.rank(d.orientation.minus(start.totals), start.at, true)
	if picked == nil {
		w.current = ""
		return
	}
	reps := picked.out.Reps
	last := reps[len(reps)-1]
	if f.T-last.End > 3 {
		w.current = ""
		return
	}
	// A switch needs at least two reliable observations after the last
	// accepted block. Never split a rep at an arbitrary clock boundary.
	var block *Segment
	after := start.at
	if n := len(w.blocks); n > 0 {
		prev := &w.blocks[n-1]
		if prev.ID == picked.rule.ID && last.Start-prev.End <= 5 {
			block = prev
		}
		if block == nil {
			after = max(after, prev.End-.05)
		}
	}
	first := len(reps)
	for first > 0 && reps[first-1].Start >= after-.01 {
		first--
	}
	if block == nil {
		valid := 0
		for _, r := range reps[first:] {
			if r.Confidence >= 70 {
				valid++
			}
		}
		if valid < 2 {
			return
		}
		w.blocks = append(w.blocks, Segment{ID: picked.rule.ID, Name: picked.rule.Name, Unit: picked.out.Unit, Start: reps[first].Start})
		block = &w.blocks[len(w.blocks)-1]
	}
	w.current = block.ID
	block.End = last.End
}

// Keep the ready position that armed the counter. Replaying a truncated
// interval starting at the first inbound sample loses the first repetition.
func (d *recognizer) timeline() []Segment {
	var result []Segment
	for _, b := range d.window.blocks {
		for _, candidate := range d.sessions {
			if candidate.rule.ID != b.ID {
				continue
			}
			sum := 0
			reps := candidate.out.Reps
			start := sort.Search(len(reps), func(i int) bool { return reps[i].End > b.Start })
			for _, rep := range reps[start:] {
				if rep.End > b.End {
					break
				}
				if rep.Start >= b.Start {
					sum += rep.Score
					b.Count++
				}
			}
			if b.Count >= 2 {
				b.Score = int(math.Round(float64(sum) / float64(b.Count)))
				b.Grade = Grade(b.Score)
				result = append(result, b)
			}
		}
	}
	return result
}
func (d *recognizer) best() string {
	if s := d.rank(d.orientation, math.Inf(-1), false); s != nil {
		return s.rule.ID
	}
	return ""
}

// A push-up and a climber share the plank silhouette.
func (d *recognizer) floorMotion() bool {
	for _, s := range d.sessions {
		if s.rule.ID != "push_up" && s.rule.ID != "mountain_climber" {
			continue
		}
		reps := s.out.Reps
		if s.cycles[0].active || s.cycles[1].active || len(reps) > 0 && d.last-reps[len(reps)-1].End < 2 {
			return true
		}
	}
	return false
}
