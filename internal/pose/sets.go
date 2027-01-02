package pose

import (
	"fmt"
	"math"
	"sort"
)

// SetReview indexes are one-based, matching the UI and exported CSV.
// Only reliable observations contribute to comparisons. Grade remains
// the score of all completed repetitions, exactly as in the session.
type SetReview struct {
	Set, First, Count, Reliable, Score int
	Grade, Focus                       string
	Review, Reference                  int
	Tracks                             []Track
	Gap                                *float64 `json:",omitempty"`
	Balance                            string   `json:",omitempty"`
}
type Track struct {
	Side                string
	Count, Score        int
	Arc, Seconds, Speed float64
	Change              *Change `json:",omitempty"`
}
type Change struct {
	Score      int
	Speed, Arc float64
}

type observation struct {
	score, form int
	arc, speed  float64
}
type trend struct {
	first, last [3]observation
	n           int
	end         float64
}

func median3(x, y, z float64) float64 { return max(min(x, y), min(max(x, y), z)) }
func (t trend) change() *Change {
	if t.n < 6 {
		return nil
	}
	a, b := t.first, t.last
	speed := median3(a[0].speed, a[1].speed, a[2].speed)
	delta := 0.
	if speed > 0 {
		delta = math.Round(100 * (median3(b[0].speed, b[1].speed, b[2].speed)/speed - 1))
	}
	return &Change{
		Score: int(math.Round(float64(b[0].score+b[1].score+b[2].score-a[0].score-a[1].score-a[2].score) / 3)),
		Speed: delta,
		Arc:   round(median3(b[0].arc, b[1].arc, b[2].arc) - median3(a[0].arc, a[1].arc, a[2].arc)),
	}
}

// The first and last three samples must be distinct. A slow rep on its
// own can be intentional. Never infer fatigue from velocity alone.
func (t *trend) record(rep *Rep) bool {
	if rep.Confidence < 80 || rep.Start-t.end > 5 {
		*t = trend{}
	}
	if rep.Confidence < 80 {
		return false
	}
	t.end = rep.End
	// Do not treat deliberate slowing (Tempo, Konsistensi) as loss of form.
	form, n := 0, 0
	for _, key := range []string{"Postur", "Stabilitas", "Simetri"} {
		if score, ok := rep.Parts[key]; ok {
			form += score
			n++
		}
	}
	if n > 0 {
		form = int(math.Round(float64(form) / float64(n)))
	} else {
		form = rep.Score
	}
	v := observation{rep.Score, form, rep.Arc, rep.Speed}
	if t.n < 3 {
		t.first[t.n] = v
	}
	t.last[t.n%3] = v
	t.n++
	if t.n < 6 {
		return false
	}
	base := t.first[0].form + t.first[1].form + t.first[2].form
	for _, recent := range t.last {
		if base-3*recent.form < 36 {
			return false
		}
	}
	return true
}

type setTracker struct {
	goal, number, count int
	end                 float64
	sides               [2]trend
}

func (s *setTracker) add(rep *Rep, hold bool) {
	// A hold must be released to begin a new set. When a rep goal is
	// specified, preserve the counter's grouping even for simultaneous curls.
	if s.number == 0 || hold && rep.Start > s.end || !hold && (s.goal > 0 && s.count >= s.goal || s.goal <= 0 && rep.Start-s.end > 5) {
		*s = setTracker{goal: s.goal, number: s.number + 1}
	}
	s.count++
	s.end = rep.End
	rep.Set = s.number
	i := 0
	if rep.Side == "Kanan" {
		i = 1
	}
	series := &s.sides[i]
	rep.Decline = series.record(rep)
	if rep.Decline {
		rep.Cue = "Tiga nilai teknik terakhir turun minimal 12 poin dari acuan awal. Periksa posisi."
	} else if d := series.change(); d != nil && !hold && d.Speed <= -20 && d.Arc <= -10 && rep.Kind != "assisted" {
		rep.Slowdown = true
		rep.Cue = fmt.Sprintf("Laju turun %.0f%% dan rentang berkurang %.0f° dibanding awal set.", -d.Speed, -d.Arc)
	}
}
func median(values []float64) float64 {
	sort.Float64s(values)
	return round((values[len(values)/2] + values[(len(values)-1)/2]) / 2)
}

func reviewSets(reps []Rep) []SetReview {
	var result []SetReview
	for start := 0; start < len(reps); {
		end := start + 1
		for end < len(reps) && reps[end].Set == reps[start].Set {
			end++
		}
		r := SetReview{Set: reps[start].Set, First: start + 1, Count: end - start, Tracks: []Track{}}
		groups := map[string][]int{}
		var order []string
		var gaps []float64
		total := 0
		warning := -1
		for i := start; i < end; i++ {
			rep := reps[i]
			total += rep.Score
			if _, ok := groups[rep.Side]; !ok {
				order = append(order, rep.Side)
			}
			groups[rep.Side] = append(groups[rep.Side], i)
			if rep.Confidence < 80 {
				continue
			}
			r.Reliable++
			if rep.Gap != nil {
				gaps = append(gaps, *rep.Gap)
			}
			if rep.Decline || rep.Slowdown {
				warning = i
			}
			if r.Review == 0 || rep.Score < reps[r.Review-1].Score {
				r.Review = i + 1
			}
		}
		r.Score = int(math.Round(float64(total) / float64(r.Count)))
		r.Grade = Grade(r.Score)
		for _, side := range order {
			var arc, speed, duration []float64
			var t trend
			sum := 0
			for _, i := range groups[side] {
				rep := reps[i]
				t.record(&rep)
				if rep.Confidence < 80 {
					continue
				}
				arc = append(arc, rep.Arc)
				speed = append(speed, rep.Speed)
				duration = append(duration, rep.End-rep.Start)
				sum += rep.Score
			}
			if len(arc) > 0 {
				r.Tracks = append(r.Tracks, Track{side, len(arc), int(math.Round(float64(sum) / float64(len(arc)))), median(arc), median(duration), median(speed), t.change()})
			}
		}
		if len(gaps) >= 3 {
			diff := median(gaps)
			r.Gap = &diff
			if diff >= 15 {
				r.Balance = "Periksa keselarasan kedua sisi dan posisi kamera."
			}
		}
		if len(r.Tracks) == 2 {
			a, b := r.Tracks[0], r.Tracks[1]
			if min(a.Count, b.Count) >= 3 {
				diff := round(math.Abs(a.Arc - b.Arc))
				r.Gap = &diff
				if diff >= 12 {
					r.Balance = "Periksa perbedaan rentang gerak kiri dan kanan."
				} else if math.Max(a.Seconds, b.Seconds) > 1.25*min(a.Seconds, b.Seconds) {
					r.Balance = "Coba samakan tempo kiri dan kanan."
				}
			}
		}
		if warning >= 0 {
			r.Review = warning + 1
		}
		if r.Review == 0 {
			r.Focus = "Sinyal pose lemah. Perlihatkan sendi ke kamera untuk membandingkan teknik."
		} else {
			target := reps[r.Review-1]
			r.Focus = target.Cue
			if warning < 0 && r.Balance != "" {
				r.Focus = r.Balance
			}
			if warning < 0 && r.Balance == "" && target.Score >= 90 && target.Kind != "assisted" {
				r.Focus = "Pertahankan teknik dan tempo ini."
			}
			for _, i := range groups[target.Side] {
				rep := reps[i]
				if rep.Confidence >= 80 && rep.Score > target.Score && rep.Kind != "assisted" && (r.Reference == 0 || rep.Score > reps[r.Reference-1].Score) {
					r.Reference = i + 1
				}
			}
		}
		result = append(result, r)
		start = end
	}
	return result
}
