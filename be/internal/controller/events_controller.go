package controller

import (
	"log/slog"
	"net/http"
	"strings"
	"time"

	"smartsplit/internal/domain"
	"smartsplit/internal/httpx"
	"smartsplit/internal/infra/sse"
	"smartsplit/internal/middleware"
	usecasenotif "smartsplit/internal/usecase/notification"
)

type EventsController struct {
	hub    *sse.Hub
	notify *usecasenotif.Service
}

func NewEventsController(hub *sse.Hub, notify *usecasenotif.Service) *EventsController {
	return &EventsController{hub: hub, notify: notify}
}

func (c *EventsController) Stream(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	lastID := strings.TrimSpace(r.Header.Get("Last-Event-ID"))
	if lastID == "" {
		lastID = strings.TrimSpace(r.URL.Query().Get("lastEventId"))
	}

	var replay []sse.Event
	if lastID != "" && c.notify != nil {
		rows, err := c.notify.ListSince(r.Context(), actorID, lastID, 50)
		if err != nil {
			slog.Warn("sse replay failed", "user_id", actorID, "err", err)
		} else {
			replay = make([]sse.Event, 0, len(rows))
			for _, n := range rows {
				payload := map[string]any{
					"id":        n.ID,
					"type":      string(n.Type),
					"payload":   n.Payload,
					"createdAt": n.CreatedAt.UTC().Format(time.RFC3339Nano),
					"replayed":  true,
				}
				if n.ReadAt != nil {
					payload["readAt"] = n.ReadAt.UTC().Format(time.RFC3339Nano)
				}
				replay = append(replay, sse.Event{
					ID:      n.ID,
					Type:    "notification.created",
					Payload: payload,
				})
			}
		}
	}

	c.hub.Serve(actorID, w, r, replay)
}
