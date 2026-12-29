package main

import (
	"crypto/tls"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// android/emulator.sh forwards an emulator loopback port to this ephemeral
// HTTPS listener. Both the journal and certificate are disposable test data.
func TestAndroidHTTPSFixture(t *testing.T) {
	root := os.Getenv("FORMLAB_EMULATOR_DIR")
	if root == "" {
		t.Skip("run android/emulator.sh for device integration")
	}
	t.Setenv("FORMLAB_SYNC_DIR", t.TempDir())
	t.Setenv("FORMLAB_SYNC_KEY", "local-emulator-only-12345678901234567890")
	t.Setenv("FORMLAB_WEB_ONLY", "0")
	pair, err := tls.LoadX509KeyPair(filepath.Join(root, "cert.pem"), filepath.Join(root, "key.pem"))
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewUnstartedServer(handler())
	server.TLS = &tls.Config{Certificates: []tls.Certificate{pair}, MinVersion: tls.VersionTLS12}
	server.StartTLS()
	defer server.Close()
	port := server.Listener.Addr().String()
	if err := os.WriteFile(filepath.Join(root, "address"), []byte(port), 0600); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 5400; i++ {
		if _, err := os.Stat(filepath.Join(root, "done")); err == nil {
			return
		}
		time.Sleep(100 * time.Millisecond)
	}
	t.Fatal("emulator integration timed out")
}
