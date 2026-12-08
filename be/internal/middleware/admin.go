package middleware

import (
	"context"
	"net/http"

	"smartsplit/internal/domain"
	"smartsplit/internal/httpx"
)

type UserFinder interface {
	FindByID(ctx context.Context, id string) (*domain.User, error)
}

func RequireAdmin(users UserFinder) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			userID, ok := UserID(r.Context())
			if !ok {
				httpx.Error(w, domain.ErrUnauthenticated)
				return
			}
			user, err := users.FindByID(r.Context(), userID)
			if err != nil {
				httpx.Error(w, domain.ErrForbidden)
				return
			}
			if user.BannedAt != nil {
				httpx.Error(w, domain.NewError(domain.ErrForbidden, "Tài khoản đã bị tạm khóa"))
				return
			}
			if !user.IsAdmin {
				httpx.Error(w, domain.NewError(domain.ErrForbidden, "Không có quyền quản trị"))
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
