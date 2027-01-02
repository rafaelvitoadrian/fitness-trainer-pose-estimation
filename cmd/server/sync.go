package main

import (
	"crypto/subtle"
	"encoding/json"
	"errors"
	"gerak/internal/pose"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
)

// A single personal training log per server. Only the index stays in RAM.
type revision struct {
	ID      string `json:"id"`
	Updated int64  `json:"updated"`
	Deleted bool   `json:"deleted,omitempty"`
}
type marker struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
	T float64 `json:"t"`
}
type workout struct {
	revision
	pose.Request
	Model    string   `json:"model,omitempty"`
	Date     int64    `json:"date"`
	Width    int      `json:"width"`
	Duration float64  `json:"duration"`
	Sets     int      `json:"sets,omitempty"`
	Goal     int      `json:"goal,omitempty"`
	Kg       float64  `json:"kg,omitempty"`
	CM       float64  `json:"cm,omitempty"`
	Marks    []marker `json:"marks,omitempty"`
}

func (s workout) valid() bool {
	if s.Model != "" && s.Model != "lite" && s.Model != "full" && s.Model != "heavy" {
		return false
	}
	if s.Deleted || s.Date <= 0 || s.Updated < s.Date || s.Updated > 8640000000000000 ||
		s.Duration < 0 || s.Duration > 601 || s.Width < 1 || s.Width > 32768 ||
		s.Sets < 0 || s.Sets > 10 || s.Goal < 0 || s.Goal > 150 ||
		s.Kg < 0 || s.Kg > 1500 || s.CM < 0 || s.CM > 10000 || len(s.Marks) > 34 || s.Frames == nil {
		return false
	}
	for _, m := range s.Marks {
		if m.X < 0 || m.X > 1 || m.Y < 0 || m.Y > 1 || m.T < 0 || m.T > s.Duration+.01 {
			return false
		}
	}
	for _, f := range s.Frames {
		if f.T > s.Duration+.01 || (len(f.P) != 0 && len(f.P) != 33) || f.P == nil {
			return false
		}
		for _, p := range f.P {
			if len(p) != 4 {
				return false
			}
		}
	}
	_, err := pose.Analyze(s.Request)
	return err == nil
}

var sessionID = regexp.MustCompile(`^[0-9]{1,10}(-[0-9]{1,10}){3}$`)

type journal struct {
	mu       sync.Mutex
	dir, key string
	index    map[string]revision
}

func (j *journal) load() error {
	if j.index != nil {
		return nil
	}
	if err := os.MkdirAll(j.dir, 0700); err != nil {
		return err
	}
	files, err := os.ReadDir(j.dir)
	if err != nil {
		return err
	}
	index := make(map[string]revision)
	for _, f := range files {
		id, ok := strings.CutSuffix(f.Name(), ".json")
		if !ok || !sessionID.MatchString(id) {
			continue
		}
		data, err := os.ReadFile(filepath.Join(j.dir, f.Name()))
		if err != nil {
			return err
		}
		var rev revision
		if json.Unmarshal(data, &rev) != nil || rev.ID != id {
			return errors.New("invalid journal")
		}
		index[id] = rev
	}
	j.index = index
	return nil
}

// Atomic replacement prevents partial writes. A delete retains only the ID and
// deletion flag, so a phone returning after months offline cannot restore it.
func (j *journal) save(rev revision, value any) error {
	f, err := os.CreateTemp(j.dir, ".pending-")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	err = json.NewEncoder(f).Encode(value)
	if err == nil {
		err = f.Sync()
	}
	closeErr := f.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	if err = os.Rename(f.Name(), filepath.Join(j.dir, rev.ID+".json")); err != nil {
		return err
	}
	if rev.ID != "plan" {
		j.index[rev.ID] = rev
	}
	return nil
}

func (j *journal) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h := w.Header()
	h.Set("Cache-Control", "no-store")
	h.Set("Vary", "Origin")
	if r.Header.Get("Origin") == "https://appassets.androidplatform.net" {
		h.Set("Access-Control-Allow-Origin", "https://appassets.androidplatform.net")
		h.Set("Access-Control-Allow-Methods", "GET, PUT, DELETE, OPTIONS")
		h.Set("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Formlab-Base")
	}
	if r.Method == http.MethodOptions {
		w.WriteHeader(204)
		return
	}
	if len(j.key) < 32 || j.dir == "" {
		http.Error(w, "sync disabled", 503)
		return
	}
	if subtle.ConstantTimeCompare([]byte(r.Header.Get("Authorization")), []byte("Bearer "+j.key)) != 1 {
		http.Error(w, "unauthorized", 401)
		return
	}
	id := strings.TrimPrefix(r.URL.Path, "/api/sessions")
	if id == "/plan" {
		j.plan(w, r)
		return
	}
	if id != "" {
		if !strings.HasPrefix(id, "/") || !sessionID.MatchString(id[1:]) {
			http.NotFound(w, r)
			return
		}
		id = id[1:]
	}
	var s workout
	if id != "" && r.Method == http.MethodPut {
		d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<20))
		d.DisallowUnknownFields()
		if d.Decode(&s) != nil || d.Decode(&struct{}{}) != io.EOF || s.ID != id || !s.valid() {
			http.Error(w, "invalid session", 400)
			return
		}
	}
	j.mu.Lock()
	defer j.mu.Unlock()
	fail := func() { http.Error(w, "storage unavailable", 500) }
	if j.load() != nil {
		fail()
		return
	}
	h.Set("Content-Type", "application/json")
	old, exists := j.index[id]
	switch {
	case id == "" && r.Method == http.MethodGet:
		json.NewEncoder(w).Encode(j.index)
	case id != "" && r.Method == http.MethodGet:
		if !exists || old.Deleted {
			http.NotFound(w, r)
			return
		}
		b, err := os.ReadFile(filepath.Join(j.dir, id+".json"))
		if err != nil {
			fail()
			return
		}
		w.Write(b)
	case id != "" && r.Method == http.MethodDelete:
		rev := revision{ID: id, Deleted: true}
		if !old.Deleted && j.save(rev, rev) != nil {
			fail()
			return
		}
		w.WriteHeader(204)
	case id != "" && r.Method == http.MethodPut:
		// Compare under the journal lock. A legacy writer cannot represent
		// trajectories with more than four markers.
		base := r.Header.Get("X-Formlab-Base")
		if base != "" && base != strconv.FormatInt(old.Updated, 10) {
			w.WriteHeader(409)
			return
		}
		if exists && !old.Deleted && base == "" && old.Updated < s.Updated {
			b, err := os.ReadFile(filepath.Join(j.dir, id+".json"))
			var prior struct{ Marks []marker }
			if err != nil || json.Unmarshal(b, &prior) != nil {
				fail()
				return
			}
			if len(prior.Marks) > 4 && len(s.Marks) < len(prior.Marks) {
				w.WriteHeader(409)
				return
			}
		}
		if old.Deleted || old.Updated > s.Updated {
			w.WriteHeader(409)
			return
		}
		if old.Updated < s.Updated && j.save(s.revision, s) != nil {
			fail()
			return
		}
		w.WriteHeader(204)
	default:
		w.WriteHeader(405)
	}
}
