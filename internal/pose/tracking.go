package pose

import "math"

// Use only required landmarks for reliability. Missing optional depth never
// invalidates a 2D recording. MediaPipe normalized z uses the same scale as x.
func observe(f Frame, ratio float64, r Rule, side int, d *Reading) {
	triple := [3]int{11, 23, 25}
	extra := -1
	switch r.Joint {
	case "elbow", "press":
		triple = [3]int{11, 13, 15}
	case "knee":
		triple = [3]int{23, 25, 27}
	case "raise":
		triple = [3]int{23, 11, 13}
	case "ankle":
		triple = [3]int{25, 27, 31}
	case "line":
		triple = [3]int{11, 23, 27}
	}
	switch r.ID {
	case "push_up", "plank", "mountain_climber", "leg_raise", "deadlift", "glute_bridge", "jumping_jack":
		extra = 27
		if r.ID == "plank" {
			extra = 13
		}
	}
	visibility := 1.
	for _, j := range [...]int{11, 23, triple[0], triple[1], triple[2], extra} {
		if j < 0 {
			continue
		}
		p := point(f, j+side)
		if p == nil {
			d.Valid = false
			return
		}
		visibility = min(visibility, p[2])
	}
	if visibility < .55 {
		d.Valid = false
		return
	}
	d.Confidence = int(math.Round(100 * visibility))
	a, b, c := point(f, triple[0]+side), point(f, triple[1]+side), point(f, triple[2]+side)
	if len(a) >= 4 && len(b) >= 4 && len(c) >= 4 {
		u, v, w := (a[0]-b[0])*ratio, a[1]-b[1], (a[3]-b[3])*ratio
		x, y, z := (c[0]-b[0])*ratio, c[1]-b[1], (c[3]-b[3])*ratio
		n := math.Sqrt((u*u + v*v + w*w) * (x*x + y*y + z*z))
		if n > 0 && !math.IsInf(n, 0) {
			deg := round(math.Acos(min(1, max(-1, (u*x+v*y+w*z)/n))) * 180 / math.Pi)
			// Suppress incompatible projections instead of presenting false precision.
			if math.Abs(deg-anatomical(r, d.Angle)) <= 30 {
				d.Angle3D = &deg
			}
		}
	}
}

// Extra camera-dependent checks are cues, never independent penalties.
// Avoid inferring frontal knee motion or elbow flare from a side profile.
func technique(f Frame, ratio float64, r Rule, i int, d Reading, post float64) string {
	get := func(j int) Point { return point(f, j+i) }
	s, h, k, a, e := get(11), get(23), get(25), get(27), get(13)
	length := func(a, b Point) float64 { return math.Hypot((a[0]-b[0])*ratio, a[1]-b[1]) }
	torso := length(s, h)
	other := point(f, 12-i)
	front := other != nil && math.Abs(other[0]-s[0])*ratio > .55*torso
	switch r.ID {
	case "squat", "lunge", "side_lunge":
		if d.Knee < 135 {
			if across := point(f, 28-i); front && across != nil && math.Abs(across[0]-a[0])*ratio > .5*torso && (k[0]-a[0])*ratio*math.Copysign(1, across[0]-a[0]) > .18*torso {
				return "Arahkan lutut searah ujung kaki."
			}
			if heel, toe := get(29), get(31); r.ID == "squat" && !front && heel != nil && toe != nil && min(heel[2], toe[2]) >= .75 && math.Abs(heel[0]-toe[0])*ratio > .18*torso && toe[1]-heel[1] > .12*torso {
				return "Periksa tumpuan tumit saat turun."
			}
		}
		if post > 8 {
			return "Kurangi kemiringan badan saat turun."
		}
	case "wall_sit":
		if math.Abs(k[1]-h[1]) > .32*length(k, h) {
			return "Atur tinggi pinggul agar paha mendatar."
		}
	case "push_up", "plank", "mountain_climber":
		if math.Abs(a[0]-s[0])*ratio > torso {
			offset := h[1] - s[1] - (h[0]-s[0])*(a[1]-s[1])/(a[0]-s[0])
			if offset > .15*torso {
				return "Angkat sedikit pinggul agar segaris dengan badan."
			}
			if offset < -.15*torso {
				return "Turunkan sedikit pinggul agar segaris dengan badan."
			}
		}
		if r.ID == "push_up" && front && d.Elbow < 125 && (e[0]-s[0])*math.Copysign(1, s[0]-other[0])*ratio > .4*torso {
			return "Dekatkan siku sedikit ke badan saat turun."
		}
		if r.ID == "plank" && post > 8 {
			return "Posisikan siku di bawah bahu."
		}
	case "deadlift":
		if post > 7 {
			if 180-d.Knee > .5*(180-d.Angle) {
				return "Dorong pinggul ke belakang dan kurangi tekukan lutut."
			}
			return "Tekuk sedikit lutut saat menekuk pinggul."
		}
	case "lateral_raise":
		if d.Elbow >= 0 && d.Elbow < 125 {
			return "Pertahankan sedikit tekukan siku saat mengangkat lengan."
		}
	case "bicep_curl", "hammer_curl":
		if post > 10 {
			return "Stabilkan lengan atas agar siku tidak bergeser."
		}
	case "jumping_jack":
		if d.Angle < 48 && math.Abs(a[0]-h[0])*ratio < .36*torso {
			return "Buka kaki sedikit lebih lebar bersama lengan."
		}
	}
	if post > 10 {
		return r.Cue
	}
	return ""
}

type evidence struct {
	seconds, weighted, since float64
	current, sustained       string
}

func (v *evidence) add(d Reading, dt float64) {
	v.seconds += dt
	v.weighted += float64(d.Confidence) * dt
	if d.Fault != v.current {
		v.since = v.seconds
		v.current = d.Fault
	}
	if d.Fault != "" && v.seconds-v.since >= .15-1e-8 {
		v.sustained = d.Fault
	}
}
func (v evidence) apply(rep *Rep) {
	if v.seconds > 0 {
		rep.Confidence = int(math.Round(v.weighted / v.seconds))
	}
	if v.sustained != "" {
		rep.Cue = v.sustained
	}
}

func reflected(r Rule) bool {
	return r.Joint == "raise" || r.Joint == "bridge" || r.Joint == "press" || r.Joint == "ankle"
}
func anatomical(r Rule, value float64) float64 {
	if reflected(r) {
		return 180 - value
	}
	return value
}

// Learn a fixed target for this side and set, never chase deteriorating form.
type calibration struct {
	peaks [3]float64
	n     int
}

func (a *calibration) learn(rep *Rep, low float64) {
	if a.n < len(a.peaks) && rep.Confidence >= 80 && rep.Parts["Postur"] >= 80 && rep.Parts["Kontrol"] >= 80 && rep.Kind != "assisted" {
		a.peaks[a.n] = low
		a.n++
	}
}
func (a calibration) target(r Rule) (float64, bool) {
	if a.n < 3 {
		return r.Ideal, false
	}
	x, y, z := a.peaks[0], a.peaks[1], a.peaks[2]
	median := max(min(x, y), min(max(x, y), z))
	return min(r.Bottom, r.Ideal+6, max(r.Ideal-6, median)), true
}
