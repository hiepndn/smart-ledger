package security

import (
	"net/http"
	"time"
)

type CookieSettings struct {
	Domain string
	Secure bool
}

func (s CookieSettings) domain() string {
	if s.Domain == "localhost" {
		return ""
	}
	return s.Domain
}

func (s CookieSettings) Set(w http.ResponseWriter, name, value string, maxAge time.Duration, path string) {
	s.set(w, name, value, maxAge, path, true)
}

func (s CookieSettings) SetReadable(w http.ResponseWriter, name, value string, maxAge time.Duration, path string) {
	s.set(w, name, value, maxAge, path, false)
}

func (s CookieSettings) Clear(w http.ResponseWriter, name, path string) {
	s.clear(w, name, path, true)
}

func (s CookieSettings) ClearReadable(w http.ResponseWriter, name, path string) {
	s.clear(w, name, path, false)
}

func (s CookieSettings) set(w http.ResponseWriter, name, value string, maxAge time.Duration, path string, httpOnly bool) {
	// Set both MaxAge and Expires — iOS standalone PWA is flaky with MaxAge-only.
	secs := int(maxAge.Seconds())
	http.SetCookie(w, &http.Cookie{
		Name:     name,
		Value:    value,
		Path:     path,
		Domain:   s.domain(),
		MaxAge:   secs,
		Expires:  time.Now().Add(maxAge),
		HttpOnly: httpOnly,
		Secure:   s.Secure,
		SameSite: http.SameSiteLaxMode,
	})
}

func (s CookieSettings) clear(w http.ResponseWriter, name, path string, httpOnly bool) {
	http.SetCookie(w, &http.Cookie{
		Name:     name,
		Value:    "",
		Path:     path,
		Domain:   s.domain(),
		MaxAge:   -1,
		Expires:  time.Unix(0, 0),
		HttpOnly: httpOnly,
		Secure:   s.Secure,
		SameSite: http.SameSiteLaxMode,
	})
}
