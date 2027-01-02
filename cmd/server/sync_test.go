package main

import (
	"bytes"
	"encoding/json"
	"gerak/internal/pose"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestPersonalLog(t *testing.T) {
	const secret = "test-only-12345678901234567890123456"
	const base = "/api/sessions"
	const path = base + "/1-2-3-4"
	const record = `{"id":"1-2-3-4","updated":100,"exercise":"squat","date":99,"kg":15,"duration":1,"width":720,"ratio":1.5,"frames":[{"t":0,"p":[]}]}`
	t.Setenv("FORMLAB_SYNC_DIR", t.TempDir())
	t.Setenv("FORMLAB_SYNC_KEY", "")
	h := handler()
	request := func(method, url, body, key string, want int) string {
		t.Helper()
		r := httptest.NewRequest(method, url, strings.NewReader(body))
		r.Header.Set("Authorization", "Bearer "+key)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != want || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("%s %s: got %d %s", method, url, w.Code, w.Body)
		}
		return w.Body.String()
	}
	request("GET", base, "", secret, 503)
	t.Setenv("FORMLAB_SYNC_KEY", secret)
	h = handler()
	request("GET", base, "", "wrong", 401)
	request("PUT", path, record, "", 401)
	request("PUT", path, strings.Replace(record, "squat", "unknown", 1), secret, 400)
	request("PUT", path, strings.Replace(record, `"kg":15`, `"blob":"video"`, 1), secret, 400)
	request("PUT", path, strings.Replace(record, `"kg":15`, `"model":"invalid"`, 1), secret, 400)
	request("PUT", path, strings.Replace(record, `"kg":15`, `"kg":15,"model":"heavy"`, 1), secret, 204)
	request("PUT", path, record, secret, 204)
	h = handler()
	if strings.Contains(request("GET", base, "", secret, 200), "frames") {
		t.Error("large index")
	}
	if !strings.Contains(request("GET", path, "", secret, 200), `"kg":15`) {
		t.Error("missing weight")
	}
	request("PUT", path, strings.Replace(record, "100", "110", 1), secret, 204)
	request("PUT", path, record, secret, 409)
	request("DELETE", path, "", secret, 204)
	h = handler()
	request("GET", path, "", secret, 404)
	request("PUT", path, record, secret, 409)
	if !strings.Contains(request("GET", base, "", secret, 200), `"deleted":true`) {
		t.Error("lost delete")
	}
}

func TestAndroidOrigin(t *testing.T) {
	for _, origin := range []string{"https://appassets.androidplatform.net", "https://another.example"} {
		r := httptest.NewRequest("OPTIONS", "/api/sessions/1-2-3-4", nil)
		r.Header.Set("Origin", origin)
		w := httptest.NewRecorder()
		handler().ServeHTTP(w, r)
		if w.Code != 204 || (w.Header().Get("Access-Control-Allow-Origin") == origin) != (origin == "https://appassets.androidplatform.net") {
			t.Fatal(origin)
		}
	}
}

func TestMarkerMigration(t *testing.T) {
	const key = "test-only-12345678901234567890123456"
	t.Setenv("FORMLAB_SYNC_DIR", t.TempDir())
	t.Setenv("FORMLAB_SYNC_KEY", key)
	h := handler()
	call := func(method, base string, n, rev, want int) {
		t.Helper()
		w := workout{revision: revision{ID: "1-2-3-4", Updated: int64(rev)}, Width: 720, Date: 1, Duration: 1, Marks: make([]marker, n)}
		w.Exercise = "squat"
		w.Ratio = 1
		w.Frames = []pose.Frame{{P: []pose.Point{}}}
		b, _ := json.Marshal(w)
		req := httptest.NewRequest(method, "/api/sessions/1-2-3-4", bytes.NewReader(b))
		req.Header.Set("Authorization", "Bearer "+key)
		if base != "" {
			req.Header.Set("X-Formlab-Base", base)
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("base %s, marks %d: %d %s", base, n, rec.Code, rec.Body)
		}
		if method == "GET" {
			var got workout
			if json.Unmarshal(rec.Body.Bytes(), &got) != nil || len(got.Marks) != n || got.Updated != int64(rev) {
				t.Fatal("lost markers")
			}
		}
	}
	call("PUT", "", 4, 10, 204)
	call("PUT", "10", 5, 11, 204)
	call("PUT", "10", 34, 12, 409)
	call("PUT", "11", 34, 13, 204)
	call("PUT", "", 4, 14, 409)
	call("PUT", "13", 35, 15, 400)
	call("GET", "", 34, 13, 200)
	call("PUT", "13", 5, 16, 204)
	call("GET", "", 5, 16, 200)
}
