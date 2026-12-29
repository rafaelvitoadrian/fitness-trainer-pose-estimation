package main

import (
	"encoding/json"
	"gerak/internal/training"
	"io"
	"net/http"
	"os"
	"path/filepath"
)

type program struct {
	Revision int64          `json:"revision"`
	Plan     *training.Plan `json:"plan"`
}

// A plan is a single versioned resource, never a row in the workout index.
func (j *journal) plan(w http.ResponseWriter, r *http.Request) {
	var next, old program
	if r.Method == http.MethodPut {
		d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
		d.DisallowUnknownFields()
		if d.Decode(&next) != nil || d.Decode(&struct{}{}) != io.EOF || next.Revision < 0 || next.Plan == nil || !training.ValidPlan(*next.Plan) {
			http.Error(w, "invalid plan", 400)
			return
		}
	} else if r.Method != http.MethodGet {
		w.WriteHeader(405)
		return
	}
	j.mu.Lock()
	defer j.mu.Unlock()
	if j.load() != nil {
		http.Error(w, "storage unavailable", 500)
		return
	}
	raw, err := os.ReadFile(filepath.Join(j.dir, "plan.json"))
	if !os.IsNotExist(err) && (err != nil || json.Unmarshal(raw, &old) != nil || old.Revision <= 0 || old.Plan == nil || !training.ValidPlan(*old.Plan)) {
		http.Error(w, "invalid program storage", 500)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	if r.Method == http.MethodGet {
		json.NewEncoder(w).Encode(old)
		return
	}
	if next.Plan.Custom == nil {
		next.Plan.Custom = map[int][]string{}
	}
	if next.Revision != old.Revision {
		w.WriteHeader(409)
		return
	}
	next.Revision++
	if j.save(revision{ID: "plan"}, next) != nil {
		http.Error(w, "save failed", 500)
		return
	}
	w.WriteHeader(204)
}
