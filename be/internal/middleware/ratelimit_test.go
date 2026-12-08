package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestFixedWindowAllowsThenBlocks(t *testing.T) {
	fw := NewFixedWindow(2, time.Minute)
	if !fw.Allow("a") || !fw.Allow("a") {
		t.Fatal("first two should pass")
	}
	if fw.Allow("a") {
		t.Fatal("third should block")
	}
	if !fw.Allow("b") {
		t.Fatal("other key should pass")
	}
}

func TestRateLimitMiddleware(t *testing.T) {
	fw := NewFixedWindow(1, time.Minute)
	h := RateLimit(fw, func(r *http.Request) string { return "k" })(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}))

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/", nil))
	if rec.Code != http.StatusNoContent {
		t.Fatalf("want 204, got %d", rec.Code)
	}

	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/", nil))
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("want 429, got %d", rec.Code)
	}
}
