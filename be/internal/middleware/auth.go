package middleware

import (
	"context"
	"net/http"

	"smartsplit/internal/domain"
	"smartsplit/internal/httpx"
)

const UserIDKey ctxKey = "user_id"

// Authenticator validates access token from cookie/header and returns user id.
type Authenticator interface {
	UserIDFromRequest(r *http.Request) (string, error)
}

func Auth(auth Authenticator) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			userID, err := auth.UserIDFromRequest(r)
			if err != nil {
				httpx.Error(w, domain.ErrUnauthenticated)
				return
			}
			ctx := context.WithValue(r.Context(), UserIDKey, userID)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

func UserID(ctx context.Context) (string, bool) {
	v, ok := ctx.Value(UserIDKey).(string)
	return v, ok && v != ""
}
