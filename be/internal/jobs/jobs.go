package jobs

import (
	"net/http"
	"time"

	"smartsplit/internal/httpx"
	usecasenotif "smartsplit/internal/usecase/notification"
)

// MessageCleaner deletes old group messages.
type MessageCleaner interface {
	DeleteOlderThan(cutoff time.Time) (int64, error)
}

// Handler exposes cron endpoints protected by a shared secret.
type Handler struct {
	Secret   string
	Messages MessageCleaner
	Retain   time.Duration
	Notify   *usecasenotif.Service
	Tokens   Sweeper
}

func (h *Handler) auth(r *http.Request) bool {
	return h.Secret != "" && r.Header.Get("X-Cron-Secret") == h.Secret
}

func (h *Handler) RemindDebts(w http.ResponseWriter, r *http.Request) {
	if !h.auth(r) {
		httpx.JSON(w, http.StatusUnauthorized, httpx.ErrorBody{Error: "unauthorized"})
		return
	}
	if h.Notify == nil {
		httpx.JSON(w, http.StatusNotImplemented, httpx.ErrorBody{Error: "not configured"})
		return
	}
	result, err := h.Notify.RemindDebts(r.Context())
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, result)
}

func (h *Handler) CleanupPushSubscriptions(w http.ResponseWriter, r *http.Request) {
	if !h.auth(r) {
		httpx.JSON(w, http.StatusUnauthorized, httpx.ErrorBody{Error: "unauthorized"})
		return
	}
	if h.Notify == nil {
		httpx.JSON(w, http.StatusNotImplemented, httpx.ErrorBody{Error: "not configured"})
		return
	}
	result, err := h.Notify.CleanupPush(r.Context())
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, result)
}

func (h *Handler) CleanupOldMessages(w http.ResponseWriter, r *http.Request) {
	if !h.auth(r) {
		httpx.JSON(w, http.StatusUnauthorized, httpx.ErrorBody{Error: "unauthorized"})
		return
	}
	if h.Messages == nil {
		httpx.JSON(w, http.StatusNotImplemented, httpx.ErrorBody{Error: "not configured"})
		return
	}
	retain := h.Retain
	if retain <= 0 {
		retain = 90 * 24 * time.Hour
	}
	cutoff := time.Now().UTC().Add(-retain)
	n, err := h.Messages.DeleteOlderThan(cutoff)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"deleted": n, "cutoff": cutoff})
}
