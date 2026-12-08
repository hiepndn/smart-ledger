package jobs

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

type fakeRefresh struct {
	n   int64
	err error
	got time.Time
	lim int
}

func (f *fakeRefresh) DeleteExpired(_ context.Context, before time.Time, limit int) (int64, error) {
	f.got = before
	f.lim = limit
	return f.n, f.err
}

type fakeAuth struct {
	n       int64
	err     error
	expired time.Time
	used    time.Time
	lim     int
}

func (f *fakeAuth) DeleteStale(_ context.Context, expiredBefore, usedBefore time.Time, limit int) (int64, error) {
	f.expired = expiredBefore
	f.used = usedBefore
	f.lim = limit
	return f.n, f.err
}

func TestTokenSweepDeletesSmallBatch(t *testing.T) {
	refresh := &fakeRefresh{n: 3}
	auth := &fakeAuth{n: 1}
	now := time.Date(2026, 12, 8, 15, 0, 0, 0, time.UTC)
	out, err := (TokenSweep{Refresh: refresh, Auth: auth}).Sweep(context.Background(), now)
	if err != nil {
		t.Fatal(err)
	}
	if out.RefreshTokens != 3 || out.AuthTokens != 1 {
		t.Fatalf("result %+v", out)
	}
	if refresh.lim != sweepBatch || auth.lim != sweepBatch {
		t.Fatalf("limits refresh=%d auth=%d", refresh.lim, auth.lim)
	}
	if !auth.used.Equal(now.Add(-usedTokenKeepFor)) {
		t.Fatalf("used cutoff %s", auth.used)
	}
}

func TestSweepRequiresSecret(t *testing.T) {
	h := &Handler{Secret: "s", Tokens: TokenSweep{Refresh: &fakeRefresh{}, Auth: &fakeAuth{}}}
	rec := httptest.NewRecorder()
	h.Sweep(rec, httptest.NewRequest(http.MethodPost, "/internal/cron/sweep", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status %d", rec.Code)
	}

	req := httptest.NewRequest(http.MethodPost, "/internal/cron/sweep", nil)
	req.Header.Set("X-Cron-Secret", "s")
	rec = httptest.NewRecorder()
	h.Sweep(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status %d body %s", rec.Code, rec.Body.String())
	}
	var body SweepResult
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
}
