package dto

import (
	"time"

	"smartsplit/internal/domain"
)

type NotificationResponse struct {
	ID        string         `json:"id"`
	Type      string         `json:"type"`
	Payload   map[string]any `json:"payload"`
	ReadAt    *string        `json:"readAt"`
	CreatedAt string         `json:"createdAt"`
}

type NotificationListResponse struct {
	Notifications []NotificationResponse `json:"notifications"`
	UnreadCount   int64                  `json:"unreadCount"`
}

func NotificationFrom(n domain.Notification) NotificationResponse {
	out := NotificationResponse{
		ID:        n.ID,
		Type:      string(n.Type),
		Payload:   n.Payload,
		CreatedAt: n.CreatedAt.UTC().Format(time.RFC3339),
	}
	if n.ReadAt != nil {
		s := n.ReadAt.UTC().Format(time.RFC3339)
		out.ReadAt = &s
	}
	return out
}

type PushSubscribeRequest struct {
	Endpoint string `json:"endpoint"`
	P256dh   string `json:"p256dh"`
	Auth     string `json:"auth"`
}

type PushUnsubscribeRequest struct {
	Endpoint string `json:"endpoint"`
}

type VapidPublicKeyResponse struct {
	PublicKey string `json:"publicKey"`
}
