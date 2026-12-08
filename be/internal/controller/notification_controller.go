package controller

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"smartsplit/internal/controller/dto"
	"smartsplit/internal/domain"
	"smartsplit/internal/httpx"
	"smartsplit/internal/middleware"
	usecasenotif "smartsplit/internal/usecase/notification"
)

type NotificationController struct {
	svc         *usecasenotif.Service
	vapidPublic string
}

func NewNotificationController(svc *usecasenotif.Service, vapidPublic string) *NotificationController {
	return &NotificationController{svc: svc, vapidPublic: vapidPublic}
}

func (c *NotificationController) List(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	rows, err := c.svc.List(r.Context(), actorID, 50)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	unread, err := c.svc.UnreadCount(r.Context(), actorID)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	out := make([]dto.NotificationResponse, 0, len(rows))
	for _, n := range rows {
		out = append(out, dto.NotificationFrom(n))
	}
	httpx.JSON(w, http.StatusOK, dto.NotificationListResponse{
		Notifications: out,
		UnreadCount:   unread,
	})
}

func (c *NotificationController) MarkRead(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	id := chi.URLParam(r, "notificationID")
	if err := c.svc.MarkRead(r.Context(), actorID, id); err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.MessageResponse{Message: "Đã đọc"})
}

func (c *NotificationController) MarkAllRead(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	n, err := c.svc.MarkAllRead(r.Context(), actorID)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"updated": n})
}

func (c *NotificationController) UnreadCount(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	n, err := c.svc.UnreadCount(r.Context(), actorID)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"unreadCount": n})
}

func (c *NotificationController) VapidPublicKey(w http.ResponseWriter, r *http.Request) {
	httpx.JSON(w, http.StatusOK, dto.VapidPublicKeyResponse{PublicKey: c.vapidPublic})
}

func (c *NotificationController) TestPush(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	result, err := c.svc.TestPush(r.Context(), actorID)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, result)
}

func (c *NotificationController) SubscribePush(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	var req dto.PushSubscribeRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	if err := c.svc.SubscribePush(r.Context(), actorID, usecasenotif.PushSubscribeInput{
		Endpoint:  req.Endpoint,
		P256dh:    req.P256dh,
		Auth:      req.Auth,
		UserAgent: r.UserAgent(),
	}); err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.MessageResponse{Message: "Đã bật thông báo đẩy"})
}

func (c *NotificationController) UnsubscribePush(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	var req dto.PushUnsubscribeRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	if err := c.svc.UnsubscribePush(r.Context(), actorID, req.Endpoint); err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.MessageResponse{Message: "Đã tắt thông báo đẩy"})
}
