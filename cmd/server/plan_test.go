package main

import (
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
)

func TestProgramRevisions(t *testing.T) {
	dir := t.TempDir()
	token := strings.Repeat("k", 32)
	j := &journal{dir: dir, key: token}
	send := func(method, path, body, key string) (int, string) {
		req := httptest.NewRequest(method, "/api/sessions"+path, strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+key)
		w := httptest.NewRecorder()
		j.ServeHTTP(w, req)
		return w.Code, w.Body.String()
	}
	good := `{"revision":0,"plan":{"days":[1,5],"custom":{"1":["squat"]},"level":1,"focus":2}}`
	if code, _ := send("GET", "/plan", "", ""); code != 401 {
		t.Fatal(code)
	}
	for _, b := range []string{strings.Replace(good, "1,5", "1,1", 1), strings.Replace(good, "squat", "unknown", 1), strings.Replace(good, "focus", "weight", 1), good + good} {
		if code, _ := send("PUT", "/plan", b, token); code != 400 {
			t.Fatal(code)
		}
	}
	var wg sync.WaitGroup
	ch := make(chan int, 2)
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func() { defer wg.Done(); c, _ := send("PUT", "/plan", good, token); ch <- c }()
	}
	wg.Wait()
	a, b := <-ch, <-ch
	if a+b != 613 {
		t.Fatal(a, b)
	}
	j = &journal{dir: dir, key: token}
	if code, b := send("GET", "/plan", "", token); code != 200 || !strings.Contains(b, `"revision":1`) {
		t.Fatal(code, b)
	}
	if _, b := send("GET", "", "", token); strings.Contains(b, "plan") {
		t.Fatal(b)
	}
}
