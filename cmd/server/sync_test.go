package main

import (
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
