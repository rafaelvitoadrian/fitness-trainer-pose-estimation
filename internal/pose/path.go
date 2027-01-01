package pose

import (
	"encoding/json"
	"math"
)

// Two calibration marks followed by timed positions of one end of the bar.
// All distances and speeds are projections on the calibration plane.
type Marker struct{ X, Y, T float64 }
type PathInput struct {
	Width, Ratio, CM float64
	Marks            []Marker
}
type Path struct {
	Valid                                                 bool
	Distance, Speed, Peak, Horizontal, Vertical, Duration float64
	Points                                                int
	Error                                                 string `json:",omitempty"`
}

func ReadPath(data []byte) Path {
	var p PathInput
	if json.Unmarshal(data, &p) != nil {
		return Path{Error: "Periksa data pengukuran."}
	}
	return p.Measure()
}
func (p PathInput) Measure() Path {
	m := p.Marks
	if p.Width < 1 || p.Width > 32768 || p.Ratio < .1 || p.Ratio > 10 || p.CM <= 0 || p.CM > 500 || len(m) < 4 || len(m) > 34 {
		return Path{Error: "Periksa skala dan jumlah titik."}
	}
	for _, v := range m {
		if !(v.X >= 0 && v.X <= 1 && v.Y >= 0 && v.Y <= 1 && v.T >= 0 && v.T <= 601) {
			return Path{Error: "Titik di luar video."}
		}
	}
	distance := func(a, b Marker) float64 { return math.Hypot((a.X-b.X)*p.Width, (a.Y-b.Y)*p.Width/p.Ratio) }
	ref := distance(m[0], m[1])
	if ref < 3 {
		return Path{Error: "Perbesar jarak kedua titik acuan."}
	}
	scale := p.CM / 100 / ref
	minX, maxX, minY, maxY := m[2].X, m[2].X, m[2].Y, m[2].Y
	r := Path{Valid: true, Points: len(m) - 2, Duration: m[len(m)-1].T - m[2].T}
	for i := 3; i < len(m); i++ {
		a, b := m[i-1], m[i]
		dt := b.T - a.T
		if dt < .03-1e-8 {
			return Path{Error: "Urungkan titik terakhir, lalu maju minimal 0,03 detik."}
		}
		length := distance(a, b) * scale
		r.Distance += length
		r.Peak = max(r.Peak, length/dt)
		minX, maxX = min(minX, b.X), max(maxX, b.X)
		minY, maxY = min(minY, b.Y), max(maxY, b.Y)
	}
	r.Horizontal = (maxX - minX) * p.Width * scale
	r.Vertical = (maxY - minY) * p.Width / p.Ratio * scale
	r.Speed = r.Distance / r.Duration
	return r
}
