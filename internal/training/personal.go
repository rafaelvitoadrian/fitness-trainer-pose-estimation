package training

import (
	"math"
)

// ValidPlan is also enforced at the server boundary. Monday is zero.
func ValidPlan(p Plan) bool {
	if p.Focus < 0 || p.Focus >= len(programs) || p.Level < 0 || p.Level > 2 || len(p.Days) < 1 || len(p.Days) > 7 || len(p.Custom) > 7 {
		return false
	}
	var used [7]bool
	for _, d := range p.Days {
		if d < 0 || d > 6 || used[d] {
			return false
		}
		used[d] = true
	}
	for d, list := range p.Custom {
		if d < 0 || d > 6 || len(list) < 1 || len(list) > 6 {
			return false
		}
		seen := map[string]bool{}
		for _, id := range list {
			if seen[id] || rules[id].ID == "" {
				return false
			}
			seen[id] = true
		}
	}
	return true
}

type Coaching struct {
	Focus, Advice         string
	Samples, Mean, Change int
	Learned               bool
}

// Fit a separate recency-weighted linear model per technique component.
// Order is newest first. Ridge shrinkage on the slope limits sensitivity to
// one noisy exercise. Rank next-session estimates, display observed means only.
func estimate(values []int) (float64, int) {
	var w, x, y, xx, xy float64
	for i, v := range values {
		a := math.Pow(.8, float64(i))
		b := -float64(i)
		w += a
		x += a * b
		y += a * float64(v)
		xx += a * b * b
		xy += a * b * float64(v)
	}
	slope := (xy - x*y/w) / (xx - x*x/w + 4)
	return y/w + slope*(1-x/w), int(math.Round(y / w))
}

func personalize(id string, rows []Entry) Coaching {
	cue := rules[id].Cue
	tips := map[string]string{
		"Postur":      cue,
		"Tempo":       "Jaga tempo dari awal sampai akhir. Hindari mempercepat repetisi terakhir.",
		"Rentang":     "Gunakan rentang yang nyaman dan konsisten. " + cue,
		"Kontrol":     "Perlambat titik balik dan kendalikan kedua fase gerakan.",
		"Konsistensi": "Ulangi rentang dan durasi yang sama selama satu set.",
		"Simetri":     "Periksa posisi kiri dan kanan di depan kamera. Hindari bertumpu pada satu sisi.",
		"Stabilitas":  "Kurangi ayunan dan kendalikan titik balik. Bila perlu, kurangi beban.",
	}
	if unit(id) == "dtk" {
		tips["Stabilitas"] = "Jaga posisi tetap stabil sambil bernapas teratur. Akhiri set bila posisi mulai berubah."
	}
	out := Coaching{Focus: "Fokus awal", Advice: cue}
	var best = math.Inf(1)
	for _, key := range []string{"Postur", "Rentang", "Stabilitas", "Tempo", "Simetri", "Kontrol", "Konsistensi"} {
		var v []int
		for _, row := range rows {
			if row.Exercise != id || row.Score == nil {
				continue
			}
			if n, ok := row.Parts[key]; ok && n >= 0 && n <= 100 {
				v = append(v, n)
			}
			if len(v) == 8 {
				break
			}
		}
		if len(v) < 3 {
			continue
		}
		predicted, mean := estimate(v)
		if predicted >= best {
			continue
		}
		best = predicted
		out = Coaching{key, tips[key], len(v), mean, v[0] - v[len(v)-1], true}
	}
	if best >= 90 && out.Learned {
		out.Advice = "Pertahankan teknik yang konsisten. " + cue
	}
	return out
}
