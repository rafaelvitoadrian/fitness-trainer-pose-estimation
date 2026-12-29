// Command evaluate compares independent labels with Go analysis of timed landmarks.
package main

import (
	"encoding/json"
	"fmt"
	"gerak/internal/pose"
	"math"
	"os"
	"path/filepath"
)

type Clip struct {
	Exercise, File string
	Ratio          float64
	Count          int
	Score          *float64
}
type Metrics struct {
	Clips, Missing, Pairs   int
	Recognized, Uncertain   int
	RecognitionFraction     float64
	Unit                    string
	CountMAE, ExactFraction float64
	ScoreMAE                *float64
	GradeAgreement          *float64
	CountBias               float64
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
		m.Clips++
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
	results, e := run(os.Args[1])
	if e != nil {
		fmt.Fprintln(os.Stderr, e)
		os.Exit(1)
	}
	json.NewEncoder(os.Stdout).Encode(results)
}
