package controller

import (
	"net/http"
	"strconv"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"

	"smartsplit/internal/controller/dto"
	"smartsplit/internal/domain"
	"smartsplit/internal/httpx"
	"smartsplit/internal/middleware"
	"smartsplit/internal/usecase/message"
)

type MessageController struct {
	svc           *message.Service
	limiter       *messageLimiter
	typingLimiter *messageLimiter
}

func NewMessageController(svc *message.Service) *MessageController {
	return &MessageController{
		svc:           svc,
		limiter:       newMessageLimiter(20, time.Minute),
		typingLimiter: newMessageLimiter(40, time.Minute),
	}
}

func (c *MessageController) List(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	var before *time.Time
	if raw := r.URL.Query().Get("before"); raw != "" {
		t, err := time.Parse(time.RFC3339Nano, raw)
		if err != nil {
			t, err = time.Parse(time.RFC3339, raw)
		}
		if err != nil {
			httpx.Error(w, domain.NewError(domain.ErrValidation, "Cursor không hợp lệ"))
			return
		}
		before = &t
	}
	limit := 30
	if raw := r.URL.Query().Get("limit"); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil {
			limit = n
		}
	}
	res, err := c.svc.List(r.Context(), actorID, chi.URLParam(r, "groupID"), before, limit)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	out := make([]dto.GroupMessageResponse, 0, len(res.Messages))
	for _, m := range res.Messages {
		out = append(out, dto.GroupMessageFrom(m))
	}
	httpx.JSON(w, http.StatusOK, dto.MessageListResponse{Messages: out, NextCursor: res.Next})
}

func (c *MessageController) Send(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	if !c.limiter.allow(actorID) {
		httpx.Error(w, domain.NewError(domain.ErrInvalidState, "Gửi quá nhanh, thử lại sau một phút"))
		return
	}
	var req dto.SendMessageRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	msg, err := c.svc.Send(r.Context(), actorID, chi.URLParam(r, "groupID"), message.SendInput{
		Body:       req.Body,
		MentionIDs: req.MentionIDs,
	})
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, dto.GroupMessageFrom(*msg))
}

func (c *MessageController) Typing(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	if !c.typingLimiter.allow(actorID) {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if err := c.svc.Typing(r.Context(), actorID, chi.URLParam(r, "groupID")); err != nil {
		httpx.Error(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

type messageLimiter struct {
	mu       sync.Mutex
	limit    int
	window   time.Duration
	hits     map[string][]time.Time
}

func newMessageLimiter(limit int, window time.Duration) *messageLimiter {
	return &messageLimiter{limit: limit, window: window, hits: map[string][]time.Time{}}
}

func (l *messageLimiter) allow(userID string) bool {
	now := time.Now()
	cutoff := now.Add(-l.window)
	l.mu.Lock()
	defer l.mu.Unlock()
	kept := l.hits[userID][:0]
	for _, t := range l.hits[userID] {
		if t.After(cutoff) {
			kept = append(kept, t)
		}
	}
	if len(kept) >= l.limit {
		l.hits[userID] = kept
		return false
	}
	l.hits[userID] = append(kept, now)
	return true
}
