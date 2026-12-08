package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"smartsplit/internal/infra/security"
)

func csrfHandler() http.Handler {
	ok := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})
	return CSRF(security.CookieSettings{})(ok)
}

func TestCSRFGETSetsReadableCookie(t *testing.T) {
	rec := httptest.NewRecorder()
	csrfHandler().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/v1/groups", nil))
	if rec.Code != http.StatusNoContent {
		t.Fatalf("status %d", rec.Code)
	}
	var cookie *http.Cookie
	for _, c := range rec.Result().Cookies() {
		if c.Name == security.CSRFCookie {
			cookie = c
			break
		}
	}
	if cookie == nil || cookie.Value == "" || cookie.HttpOnly {
		t.Fatalf("csrf cookie %+v", cookie)
	}
}

func TestCSRFRejectsMutatingWithoutToken(t *testing.T) {
	rec := httptest.NewRecorder()
	csrfHandler().ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/v1/groups", nil))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("want 403, got %d", rec.Code)
	}
}

func TestCSRFAllowsMatchingCookieAndHeader(t *testing.T) {
	req := httptest.NewRequest(http.MethodPost, "/api/v1/groups", nil)
	req.AddCookie(&http.Cookie{Name: security.CSRFCookie, Value: "abc123"})
	req.Header.Set(security.CSRFHeader, "abc123")
	rec := httptest.NewRecorder()
	csrfHandler().ServeHTTP(rec, req)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("want 204, got %d", rec.Code)
	}
}

func TestCSRFRejectsMismatchedHeader(t *testing.T) {
	req := httptest.NewRequest(http.MethodPost, "/api/v1/groups", nil)
	req.AddCookie(&http.Cookie{Name: security.CSRFCookie, Value: "abc123"})
	req.Header.Set(security.CSRFHeader, "other")
	rec := httptest.NewRecorder()
	csrfHandler().ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("want 403, got %d", rec.Code)
	}
}

func TestCSRFExemptsLogin(t *testing.T) {
	rec := httptest.NewRecorder()
	csrfHandler().ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/auth/login", nil))
	if rec.Code != http.StatusNoContent {
		t.Fatalf("want 204, got %d", rec.Code)
	}
}

func TestCSRFExemptsBearerAuthorization(t *testing.T) {
	req := httptest.NewRequest(http.MethodPost, "/api/v1/groups", nil)
	req.Header.Set("Authorization", "Bearer test-token")
	rec := httptest.NewRecorder()
	csrfHandler().ServeHTTP(rec, req)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("want 204, got %d", rec.Code)
	}
}

func TestCSRFExemptsRefresh(t *testing.T) {
	rec := httptest.NewRecorder()
	csrfHandler().ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/auth/refresh", nil))
	if rec.Code != http.StatusNoContent {
		t.Fatalf("want 204, got %d", rec.Code)
	}
}

func TestCSRFExemptsCron(t *testing.T) {
	rec := httptest.NewRecorder()
	csrfHandler().ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/internal/cron/cleanup-push", nil))
	if rec.Code != http.StatusNoContent {
		t.Fatalf("want 204, got %d", rec.Code)
	}
}
