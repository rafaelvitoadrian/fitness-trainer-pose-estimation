package main

import (
	"encoding/json"
	"gerak/internal/pose"
	"io"
	"log"
	"mime"
	"net/http"
	"os"
	"strings"
	"time"
)

func handler() http.Handler {
	mime.AddExtensionType(".wasm", "application/wasm")
	mime.AddExtensionType(".js", "text/javascript")
	mime.AddExtensionType(".mp4", "video/mp4")
	mux := http.NewServeMux()
	journalAPI := &journal{dir: os.Getenv("FORMLAB_SYNC_DIR"), key: os.Getenv("FORMLAB_SYNC_KEY")}
	for _, method := range []string{"GET", "PUT", "DELETE", "OPTIONS"} {
		mux.Handle(method+" /api/sessions", journalAPI)
		mux.Handle(method+" /api/sessions/{id}", journalAPI)
	}
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]any{"status": "ok", "exercises": len(pose.Rules)})
	})
	mux.HandleFunc("GET /api/exercises", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(pose.Rules)
	})
	mux.HandleFunc("POST /api/analyze", func(w http.ResponseWriter, r *http.Request) {
		var data pose.Request
		r.Body = http.MaxBytesReader(w, r.Body, 16<<20)
		decoder := json.NewDecoder(r.Body)
		if err := decoder.Decode(&data); err != nil || decoder.Decode(&struct{}{}) != io.EOF {
			http.Error(w, "JSON tidak valid", 400)
			return
		}
		report, err := pose.Analyze(data)
		if err != nil {
			http.Error(w, err.Error(), 400)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(report)
	})
	mux.Handle("GET /", http.FileServer(http.Dir("web/dist")))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Permissions-Policy", "camera=(self), microphone=()")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("Content-Security-Policy", "base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' blob: data:; worker-src 'self' blob:; media-src 'self' blob: data:; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'")
		if strings.HasPrefix(r.URL.Path, "/api/") {
			w.Header().Set("Cache-Control", "no-store")
		}
		if os.Getenv("FORMLAB_WEB_ONLY") == "1" && strings.HasPrefix(r.URL.Path, "/api/") {
			http.NotFound(w, r)
			return
		}
		mux.ServeHTTP(w, r)
	})
}
func main() {
	addr := os.Getenv("ADDR")
	if addr == "" {
		addr = ":8080"
	}
	server := http.Server{Addr: addr, Handler: handler(), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 30 * time.Second, WriteTimeout: 60 * time.Second, IdleTimeout: 90 * time.Second}
	log.Fatal(server.ListenAndServe())
}
