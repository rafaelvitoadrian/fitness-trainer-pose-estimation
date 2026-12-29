package main

import (
	"net/http/httptest"
	"strings"
	"testing"
)

func TestAPI(t *testing.T) {
	for _, c := range []struct {
		path, method, body, expected string
		code                         int
	}{
		{"/health", "GET", "", "\"exercises\":18", 200}, {"/api/exercises", "GET", "", "bicep_curl", 200}, {"/api/analyze", "POST", `{"exercise":"plank","ratio":1,"frames":[]}`, "\"Score\":null", 200}, {"/api/analyze", "POST", `{"exercise":"squat","ratio":1,"frames":[{"t":2},{"t":1}]}`, "urutan", 400}, {"/api/analyze", "POST", "oops", "JSON", 400}} {
		w := httptest.NewRecorder()
		handler().ServeHTTP(w, httptest.NewRequest(c.method, c.path, strings.NewReader(c.body)))
		if w.Code != c.code || !strings.Contains(w.Body.String(), c.expected) {
			t.Errorf("%s %d %s", c.path, w.Code, w.Body.String())
		}
	}
}

func TestRejectTrailingAndPrivateCache(t *testing.T) {
	req := httptest.NewRequest("POST", "/api/analyze", strings.NewReader(`{"exercise":"plank","ratio":1,"frames":[]} {}`))
	w := httptest.NewRecorder()
	handler().ServeHTTP(w, req)
	if w.Code != 400 || w.Header().Get("Cache-Control") != "no-store" || w.Header().Get("Referrer-Policy") != "no-referrer" || w.Header().Get("Content-Security-Policy") == "" {
		t.Fatal(w.Code, w.Header())
	}
}

func TestBrowserPolicy(t *testing.T) {
	for _, path := range []string{"/", "/health", "/api/exercises", "/api/sessions"} {
		w := httptest.NewRecorder()
		handler().ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		h := w.Header()
		policy := h.Get("Content-Security-Policy")
		for _, v := range []string{"default-src 'self'", "script-src 'self' 'wasm-unsafe-eval';", "frame-ancestors 'none'", "object-src 'none'", "connect-src 'self' blob: data:;"} {
			if !strings.Contains(policy, v) || strings.Contains(policy, "'unsafe-eval'") {
				t.Fatal(path, policy)
			}
		}
		if h.Get("X-Content-Type-Options") != "nosniff" || h.Get("Permissions-Policy") != "camera=(self), microphone=()" || (strings.HasPrefix(path, "/api/") && h.Get("Cache-Control") != "no-store") {
			t.Fatal(path, h)
		}
	}
}
