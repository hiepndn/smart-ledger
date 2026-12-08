package jobs

import (
	"context"
	"net/http"
	"time"

	"smartsplit/internal/httpx"
)

const (
	sweepBatch       = 200
	usedTokenKeepFor = 24 * time.Hour
)

// SweepResult is what one light cron tick removed.
type SweepResult struct {
	RefreshTokens int64 `json:"refreshTokens"`
	AuthTokens    int64 `json:"authTokens"`
}

// Sweeper deletes a small batch of dead session and email tokens.
type Sweeper interface {
	Sweep(ctx context.Context, now time.Time) (SweepResult, error)
}

type expiredRefresh interface {
	DeleteExpired(ctx context.Context, before time.Time, limit int) (int64, error)
}

type staleAuth interface {
	DeleteStale(ctx context.Context, expiredBefore, usedBefore time.Time, limit int) (int64, error)
}

// TokenSweep is the default Sweeper. Each call deletes at most sweepBatch rows per table.
type TokenSweep struct {
	Refresh expiredRefresh
	Auth    staleAuth
	Limit   int
}

func (s TokenSweep) Sweep(ctx context.Context, now time.Time) (SweepResult, error) {
	limit := s.Limit
	if limit <= 0 {
		limit = sweepBatch
	}
	var out SweepResult
	if s.Refresh != nil {
		n, err := s.Refresh.DeleteExpired(ctx, now, limit)
		if err != nil {
			return out, err
		}
		out.RefreshTokens = n
	}
	if s.Auth != nil {
		n, err := s.Auth.DeleteStale(ctx, now, now.Add(-usedTokenKeepFor), limit)
		if err != nil {
			return out, err
		}
		out.AuthTokens = n
	}
	return out, nil
}

func (h *Handler) Sweep(w http.ResponseWriter, r *http.Request) {
	if !h.auth(r) {
		httpx.JSON(w, http.StatusUnauthorized, httpx.ErrorBody{Error: "unauthorized"})
		return
	}
	if h.Tokens == nil {
		httpx.JSON(w, http.StatusNotImplemented, httpx.ErrorBody{Error: "not configured"})
		return
	}
	result, err := h.Tokens.Sweep(r.Context(), time.Now().UTC())
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, result)
}
