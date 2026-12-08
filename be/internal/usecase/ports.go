package usecase

import (
	"context"
	"errors"
	"io"
	"time"

	"smartsplit/internal/domain"
)

// ErrPushSubscriptionGone is returned by Pusher when the endpoint is 404/410.
var ErrPushSubscriptionGone = errors.New("push subscription gone")

// TxManager runs fn inside a DB transaction.
type TxManager interface {
	WithTx(ctx context.Context, fn func(ctx context.Context) error) error
}

// Clock abstracts time for tests.
type Clock interface {
	Now() time.Time
}

type RealClock struct{}

func (RealClock) Now() time.Time { return time.Now().UTC() }

// IDGenerator creates entity IDs (cuid/ulid/uuid).
type IDGenerator interface {
	New() string
}

// Storage uploads/downloads objects via S3-compatible API.
type Storage interface {
	PresignPut(ctx context.Context, key string, contentType string, expires time.Duration) (url string, err error)
	PresignGet(ctx context.Context, key string, expires time.Duration) (url string, err error)
	Put(ctx context.Context, key, contentType string, body io.Reader, size int64) error
	Delete(ctx context.Context, key string) error
}

// Mailer sends transactional email.
type Mailer interface {
	Send(ctx context.Context, to, subject, htmlBody string) error
}

// Pusher sends Web Push notifications.
type Pusher interface {
	Send(ctx context.Context, endpoint, p256dh, auth, title, body string, data map[string]any) error
}

// EventHub pushes in-app realtime events over SSE.
type EventHub interface {
	Publish(userID string, eventID string, eventType string, payload any)
	PublishToUsers(userIDs []string, eventID string, eventType string, payload any)
	HasConnection(userID string) bool
}

// Notifier persists inbox notifications and fans out to SSE / Web Push.
type Notifier interface {
	Notify(ctx context.Context, userID string, notifType string, payload map[string]any) error
	// Push sends a device notification without writing an inbox row.
	Push(ctx context.Context, userID, title, body string, payload map[string]any) error
}

// Auditor records money-related mutations on a durable audit log.
type Auditor interface {
	Write(ctx context.Context, log *domain.AuditLog) error
}
