package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestMetrics(t *testing.T) {
	d := t.TempDir()
	b, e := os.ReadFile("../../web/src/sample.json")
	if e != nil {
		t.Fatal(e)
	}
	for k, v := range map[string][]byte{"sample.json": b, "empty.json": []byte("[]"), "labels.json": []byte(`[{"exercise":"bicep_curl","file":"sample.json","ratio":1.654676,"count":19,"score":80},{"exercise":"bicep_curl","file":"empty.json","ratio":1.654676,"count":2,"score":70}]`)} {
		if err := os.WriteFile(filepath.Join(d, k), v, 0600); err != nil {
			t.Fatal(err)
		}
	}
	results, e := run(filepath.Join(d, "labels.json"))
	if e != nil {
		t.Fatal(e)
	}
	m := results["bicep_curl"]
	if m.Recognized != 1 || m.Uncertain != 1 || m.RecognitionFraction != .5 || m.Clips != 2 || m.CountMAE != 1 || m.ExactFraction != .5 || m.Missing != 1 || m.Pairs != 1 || m.ScoreMAE == nil || *m.ScoreMAE != 11 || *m.GradeAgreement != 0 || m.CountBias != -1 {
		t.Fatal(m)
	}
}

func TestNegativeControlAndTiming(t *testing.T) {
	d := t.TempDir()
	data, err := os.ReadFile("../../web/src/sample.json")
	if err != nil {
		t.Fatal(err)
	}
	for name, raw := range map[string][]byte{"curl.json": data, "labels.json": []byte(`[{"exercise":"bicep_curl","file":"curl.json","ratio":1.654676,"count":0,"ends":[]}]`)} {
		if err := os.WriteFile(filepath.Join(d, name), raw, 0600); err != nil {
			t.Fatal(err)
		}
	}
	results, err := run(filepath.Join(d, "labels.json"))
	if err != nil {
		t.Fatal(err)
	}
	m := results["bicep_curl"]
	if m.FalseAlarmFraction == nil || *m.FalseAlarmFraction != 1 || m.FalsePositive != 19 || m.EndMAE != nil || m.F1 == nil || *m.F1 != 0 {
		t.Fatal(m)
	}
}
