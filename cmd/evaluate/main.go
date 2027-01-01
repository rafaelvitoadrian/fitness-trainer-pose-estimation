// Command evaluate compares independent labels with Go analysis of timed landmarks.
package main

import (
	"encoding/json"
	"fmt"
	"gerak/internal/pose"
	"math"
	"os"
	"path/filepath"
	"sort"
)

type Clip struct {
	Exercise, File string
	Ratio          float64
	Count          int
	Score          *float64
	Ends           []float64
}
type Metrics struct {
	Positive, Negative, FalseAlarms, MissedPositive        int
	F1, EndMAE, FalseAlarmFraction                         *float64
	endError                                               float64
	Clips, Missing, Pairs                                  int
	Recognized, Uncertain                                  int
	RecognitionFraction                                    float64
	Unit                                                   string
	CountMAE, ExactFraction                                float64
	ScoreMAE                                               *float64
	GradeAgreement                                         *float64
	CountBias                                              float64
	TimedClips, TruePositive, FalsePositive, FalseNegative int
	Precision, Recall                                      *float64
}

func run(path string) (map[string]*Metrics, error) {
	var clips []Clip
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	if err = json.Unmarshal(data, &clips); err != nil {
		return nil, err
	}
	results := map[string]*Metrics{}
	for _, clip := range clips {
		if clip.Count < 0 || clip.Score != nil && (*clip.Score < 0 || *clip.Score > 100) {
			return nil, fmt.Errorf("invalid labels for %s", clip.File)
		}
		var frames []pose.Frame
		raw, err := os.ReadFile(filepath.Join(filepath.Dir(path), clip.File))
		if err != nil {
			return nil, err
		}
		if err = json.Unmarshal(raw, &frames); err != nil {
			return nil, err
		}
		r, err := pose.Review(pose.Request{Exercise: clip.Exercise, Ratio: clip.Ratio, Frames: frames}, 0)
		if err != nil {
			return nil, err
		}
		m := results[clip.Exercise]
		if m == nil {
			m = &Metrics{Unit: r.Unit}
			results[clip.Exercise] = m
		}
		if clip.Ends != nil {
			if len(clip.Ends) != clip.Count || len(frames) == 0 {
				return nil, fmt.Errorf("time labels for %s", clip.File)
			}
			for i, end := range clip.Ends {
				if end < 0 || end > frames[len(frames)-1].T+.25 || i > 0 && end < clip.Ends[i-1] {
					return nil, fmt.Errorf("out of order or out of range: %s", clip.File)
				}
			}
			m.match(r.Reps, clip.Ends)
		}
		m.Clips++
		if clip.Count == 0 {
			m.Negative++
			if len(r.Reps) > 0 {
				m.FalseAlarms++
			}
		} else {
			m.Positive++
			if len(r.Reps) == 0 {
				m.MissedPositive++
			}
		}
		if r.Detected == clip.Exercise {
			m.Recognized++
		} else if r.Detected == "" {
			m.Uncertain++
		}
		m.CountBias += float64(len(r.Reps) - clip.Count)
		m.CountMAE += math.Abs(float64(len(r.Reps) - clip.Count))
		if len(r.Reps) == clip.Count {
			m.ExactFraction++
		}
		if r.Score == nil {
			m.Missing++
		} else if clip.Score != nil {
			if m.ScoreMAE == nil {
				m.ScoreMAE = new(float64)
				m.GradeAgreement = new(float64)
			}
			*m.ScoreMAE += math.Abs(float64(*r.Score) - *clip.Score)
			if pose.Grade(int(math.Round(*clip.Score))) == r.Grade {
				*m.GradeAgreement++
			}
			m.Pairs++
		}
	}
	for _, m := range results {
		m.FalseAlarmFraction = fraction(m.FalseAlarms, m.Negative)
		m.F1 = fraction(2*m.TruePositive, 2*m.TruePositive+m.FalsePositive+m.FalseNegative)
		if m.TruePositive > 0 {
			avg := m.endError / float64(m.TruePositive)
			m.EndMAE = &avg
		}
		m.Precision = fraction(m.TruePositive, m.TruePositive+m.FalsePositive)
		m.Recall = fraction(m.TruePositive, m.TruePositive+m.FalseNegative)
		m.RecognitionFraction = float64(m.Recognized) / float64(m.Clips)
		m.CountMAE /= float64(m.Clips)
		m.CountBias /= float64(m.Clips)
		m.ExactFraction /= float64(m.Clips)
		if m.Pairs > 0 {
			*m.ScoreMAE /= float64(m.Pairs)
			*m.GradeAgreement /= float64(m.Pairs)
		}
	}
	return results, nil
}
func main() {
	if len(os.Args) != 2 {
		fmt.Fprintln(os.Stderr, "go run ./cmd/evaluate labels.json")
		os.Exit(2)
	}
	if os.Args[1] == "--template" {
		var rows []map[string]any
		for _, rule := range pose.Rules {
			for _, kind := range []string{"movement", "negative"} {
				rows = append(rows, map[string]any{"exercise": rule.ID, "video": rule.ID + "-" + kind + ".mp4", "coach": "", "angle": "", "consent": false, "count": nil, "ends": []float64{}, "score": nil})
			}
		}
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		if err := enc.Encode(rows); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		return
	}
	results, e := run(os.Args[1])
	if e != nil {
		fmt.Fprintln(os.Stderr, e)
		os.Exit(1)
	}
	json.NewEncoder(os.Stdout).Encode(results)
}

func fraction(n, d int) *float64 {
	if d == 0 {
		return nil
	}
	v := float64(n) / float64(d)
	return &v
}

// Match chronological end events once within a fixed half-second window.
// For holds, the ground truth has one event per completed second.
func (m *Metrics) match(reps []pose.Rep, ends []float64) {
	predicted := make([]float64, len(reps))
	for i, r := range reps {
		predicted[i] = r.End
	}
	sort.Float64s(predicted)
	hit, j := 0, 0
	for _, p := range predicted {
		for j < len(ends) && ends[j] < p-.5 {
			j++
		}
		if j < len(ends) && ends[j] <= p+.5 {
			hit++
			m.endError += math.Abs(p - ends[j])
			j++
		}
	}
	m.TimedClips++
	m.TruePositive += hit
	m.FalsePositive += len(reps) - hit
	m.FalseNegative += len(ends) - hit
}
