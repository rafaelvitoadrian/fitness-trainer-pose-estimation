package pose

import (
	"encoding/json"
	"fmt"
	"math"
	"sort"
)

// Samples are active camera frames only. Keep timestamps out of the report.
type Benchmark struct {
	Latency   []float64
	ActiveMS  float64
	Intervals int
}

func percentile(raw []float64, p float64) float64 {
	vals := append([]float64(nil), raw...)
	sort.Float64s(vals)
	return vals[int(math.Ceil(float64(len(vals))*p))-1]
}
func BenchmarkJSON(data []byte) string {
	var b Benchmark
	if json.Unmarshal(data, &b) != nil || len(b.Latency) < 2 || b.ActiveMS <= 0 || b.Intervals <= 0 || b.Intervals >= len(b.Latency) {
		return "Sampel belum cukup"
	}
	for _, ms := range b.Latency {
		if ms < 0 {
			return "Sampel tidak valid"
		}
	}
	a := b.Latency
	status := "Perubahan belum terukur"
	if len(a) >= 60 {
		first, last := percentile(a[:30], .5), percentile(a[len(a)-30:], .5)
		if first > 0 {
			delta := 100 * (last/first - 1)
			status = fmt.Sprintf("Median akhir %+.0f%% dari awal", delta)
			if delta >= 20 {
				status += " (melambat)"
			}
		}
	}
	return fmt.Sprintf("%.1f FPS · Median %.1f ms · p95 %.1f ms · %d sampel · %.1f dtk aktif · %s", 1000*float64(b.Intervals)/b.ActiveMS, percentile(a, .5), percentile(a, .95), len(a), b.ActiveMS/1000, status)
}
