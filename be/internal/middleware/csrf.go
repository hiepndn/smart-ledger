package middleware

import (
	"net/http"
	"strings"

	"smartsplit/internal/domain"
	"smartsplit/internal/httpx"
	"smartsplit/internal/infra/security"
)

func CSRF(cookies security.CookieSettings) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if csrfExempt(r) {
				next.ServeHTTP(w, r)
				return
			}
			// Bearer is not sent automatically by the browser (unlike cookies), so CSRF
			// does not apply. Needed after iOS PWA kills wipe the readable csrf cookie.
			if strings.HasPrefix(r.Header.Get("Authorization"), "Bearer ") {
				next.ServeHTTP(w, r)
				return
			}
			if csrfSafeMethod(r.Method) {
				ensureCSRFCookie(w, r, cookies)
				next.ServeHTTP(w, r)
				return
			}
			cookie, _ := r.Cookie(security.CSRFCookie)
			header := r.Header.Get(security.CSRFHeader)
			token := ""
			if cookie != nil {
				token = cookie.Value
			}
			if !security.ValidCSRF(token, header) {
				httpx.Error(w, domain.NewError(domain.ErrForbidden, "Phiên không hợp lệ. Tải lại trang rồi thử lại."))
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func csrfSafeMethod(method string) bool {
	switch method {
	case http.MethodGet, http.MethodHead, http.MethodOptions, http.MethodTrace:
		return true
	default:
		return false
	}
}

func csrfExempt(r *http.Request) bool {
	path := r.URL.Path
	if path == "/health" || strings.HasPrefix(path, "/internal/cron") {
		return true
	}
	if r.Method == http.MethodGet && (path == "/auth/google" || path == "/auth/google/callback") {
		return true
	}
	if r.Method != http.MethodPost {
		return false
	}
	switch path {
	case "/auth/login", "/auth/register", "/auth/forgot-password", "/auth/reset-password", "/auth/verify-email",
		// Refresh cookie is the credential; requiring CSRF breaks resume on mobile when
		// the readable csrf cookie is missing/partitioned after backgrounding.
		"/auth/refresh":
		return true
	default:
		return false
	}
}

func ensureCSRFCookie(w http.ResponseWriter, r *http.Request, cookies security.CookieSettings) {
	if c, err := r.Cookie(security.CSRFCookie); err == nil && c.Value != "" {
		return
	}
	token, err := security.NewCSRFToken()
	if err != nil {
		return
	}
	cookies.SetReadable(w, security.CSRFCookie, token, security.CSRFTTL, "/")
}
