package pose

import (
	"encoding/json"
	"fmt"
	"math"
)

// Personal references are private client state. They are never passed to the
// standard scorer, the history migration, or the server's workout schema.
type Reference struct {
	Version            int
	Exercise, Side     string
	Ready, Peak, Ratio float64
	Disabled           bool
}
type comparison struct {
	Candidate                       *Reference
	Labels                          [2]string
	Preview, Summary, Detail, Error string
}

func span(angle, ratio float64) float64 {
	// End-to-end distance as a fraction of the sum of two segment lengths.
	return math.Sqrt(max(0, 1+ratio*ratio-2*ratio*math.Cos(angle*math.Pi/180))) / (1 + ratio)
}

func matchRange(a, b Reference, hold bool) string {
	delta := math.Abs(a.Peak - b.Peak)
	if hold {
		return fmt.Sprintf("Selisih posisi tahan %.0f°.", delta)
	}
	start := math.Abs(a.Ready - b.Ready)
	// Endpoint errors include a shifted starting position even for equal arcs.
	distance := func(x, y float64) float64 { return math.Abs(x - y) }
	kind := "sudut"
	if a.Ratio > 0 {
		distance = func(x, y float64) float64 { return math.Abs(span(x, a.Ratio) - span(y, a.Ratio)) }
		kind = "jarak relatif dua segmen"
	}
	width := distance(a.Ready, a.Peak)
	if width < 1e-6 {
		return "Rentang acuan terlalu kecil."
	}
	err := distance(a.Ready, b.Ready) + distance(a.Peak, b.Peak)
	return fmt.Sprintf("Kecocokan %.0f%% berdasarkan %s. Selisih awal %.0f°, titik balik %.0f°.", 100*max(0, 1-err/width), kind, start, delta)
}

func ReferenceJSON(data []byte) any {
	var q struct {
		Exercise      string
		Rep           Rep
		Saved         *Reference
		First, Second float64
	}
	if json.Unmarshal(data, &q) != nil {
		return nil
	}
	var rule Rule
	for _, v := range Rules {
		if v.ID == q.Exercise {
			rule = v
			break
		}
	}
	if rule.ID == "" {
		return nil
	}
	out := comparison{Labels: map[string][2]string{
		"elbow": {"Lengan atas", "Lengan bawah"}, "press": {"Lengan atas", "Lengan bawah"},
		"raise": {"Bahu ke pinggul", "Lengan atas"}, "hip": {"Bahu ke pinggul", "Paha"},
		"bridge": {"Bahu ke pinggul", "Paha"}, "knee": {"Paha", "Tungkai bawah"},
		"ankle": {"Tungkai bawah", "Mata kaki ke ujung kaki"},
	}[rule.Joint]}
	r := q.Rep
	hold := rule.Mode == "hold"
	saved := q.Saved
	describe := func(a Reference) string {
		if hold {
			return fmt.Sprintf("Tahan %.0f°", a.Peak)
		}
		s := fmt.Sprintf("Awal %.0f° · Titik balik %.0f°", a.Ready, a.Peak)
		if a.Ratio > 0 {
			s += fmt.Sprintf(" · Rasio %.2f", a.Ratio)
		}
		return s
	}
	if saved != nil && saved.Version == 1 && saved.Exercise == rule.ID && saved.Side == r.Side {
		out.Summary = describe(*saved)
	} else {
		saved = nil
	}
	if r.Confidence < 80 || r.Kind == "review" || r.Kind == "assisted" || (!hold && r.Arc < 5) || r.Angle < 0 || r.Angle > 180 {
		out.Error = "Pilih gerakan stabil dengan sinyal minimal 80% tanpa bantuan atau penanda tinjauan."
		return out
	}
	a := Reference{Version: 1, Exercise: rule.ID, Side: r.Side, Peak: r.Angle, Ready: r.Angle}
	if !hold {
		if reflected(rule) {
			a.Ready -= r.Arc
		} else {
			a.Ready += r.Arc
		}
		a.Ready = round(max(0, min(180, a.Ready)))
	}
	if saved != nil && !saved.Disabled {
		out.Detail = matchRange(*saved, a, hold)
	}
	if !hold && (q.First != 0 || q.Second != 0) {
		if min(q.First, q.Second) < 1 || max(q.First, q.Second) > 250 {
			out.Error = "Isi kedua panjang 1–250 cm atau kosongkan keduanya."
			return out
		}
		a.Ratio = math.Round(10000*q.First/q.Second) / 10000
	}
	out.Candidate = &a
	out.Preview = describe(a)
	return out
}
