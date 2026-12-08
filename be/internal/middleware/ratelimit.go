package middleware

import (
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"smartsplit/internal/domain"
	"smartsplit/internal/httpx"
)

type bucket struct {
	count int
	reset time.Time
}

// FixedWindow limits requests per key within a sliding fixed window.
type FixedWindow struct {
	mu      sync.Mutex
	buckets map[string]*bucket
	limit   int
	window  time.Duration
}

func NewFixedWindow(limit int, window time.Duration) *FixedWindow {
	fw := &FixedWindow{
		buckets: make(map[string]*bucket),
		limit:   limit,
		window:  window,
	}
	go fw.cleanup()
	return fw
}

func (fw *FixedWindow) Allow(key string) bool {
	if key == "" {
		key = "unknown"
	}
	now := time.Now()
	fw.mu.Lock()
	defer fw.mu.Unlock()
	b, ok := fw.buckets[key]
	if !ok || now.After(b.reset) {
		fw.buckets[key] = &bucket{count: 1, reset: now.Add(fw.window)}
		return true
	}
	if b.count >= fw.limit {
		return false
	}
	b.count++
	return true
}

func (fw *FixedWindow) cleanup() {
	ticker := time.NewTicker(5 * time.Minute)
	defer ticker.Stop()
	for range ticker.C {
		now := time.Now()
		fw.mu.Lock()
		for k, b := range fw.buckets {
			if now.After(b.reset.Add(fw.window)) {
				delete(fw.buckets, k)
			}
		}
		fw.mu.Unlock()
	}
}

// RateLimit rejects with 429 when the key exceeds limit in the window.
func RateLimit(fw *FixedWindow, keyFn func(*http.Request) string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			key := keyFn(r)
			if !fw.Allow(key) {
				w.Header().Set("Retry-After", "60")
				httpx.Error(w, domain.NewError(domain.ErrRateLimited, "Thử quá nhiều lần. Đợi một phút rồi thử lại."))
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// ClientIP prefers X-Forwarded-For / X-Real-IP when present (behind proxy), else RemoteAddr.
func ClientIP(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		parts := strings.Split(xff, ",")
		if ip := strings.TrimSpace(parts[0]); ip != "" {
			return ip
		}
	}
	if xr := strings.TrimSpace(r.Header.Get("X-Real-IP")); xr != "" {
		return xr
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}
