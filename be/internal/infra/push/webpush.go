package push

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"

	webpush "github.com/SherClockHolmes/webpush-go"

	"smartsplit/internal/usecase"
)

// WebPusher sends Web Push notifications via VAPID + RFC8291.
type WebPusher struct {
	PublicKey  string
	PrivateKey string
	Subject    string
}

func (p *WebPusher) Send(ctx context.Context, endpoint, p256dh, auth, title, body string, data map[string]any) error {
	if p.PublicKey == "" || p.PrivateKey == "" {
		return errors.New("push: vapid keys not configured")
	}
	msg := map[string]any{
		"title": title,
		"body":  body,
		"data":  data,
	}
	if data != nil {
		if link, ok := data["link"].(string); ok && link != "" {
			msg["link"] = link
		}
	}
	payload, err := json.Marshal(msg)
	if err != nil {
		return fmt.Errorf("push: marshal payload: %w", err)
	}

	sub := &webpush.Subscription{
		Endpoint: endpoint,
		Keys: webpush.Keys{
			P256dh: p256dh,
			Auth:   auth,
		},
	}
	subject := p.Subject
	if subject == "" {
		subject = "mailto:admin@smartsplit.local"
	}

	resp, err := webpush.SendNotificationWithContext(ctx, payload, sub, &webpush.Options{
		Subscriber:      subject,
		VAPIDPublicKey:  p.PublicKey,
		VAPIDPrivateKey: p.PrivateKey,
		TTL:             60 * 60 * 12,
		Urgency:         webpush.UrgencyNormal,
	})
	if err != nil {
		return fmt.Errorf("push: send: %w", err)
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, resp.Body)

	switch resp.StatusCode {
	case http.StatusOK, http.StatusCreated, http.StatusAccepted:
		return nil
	case http.StatusNotFound, http.StatusGone:
		return fmt.Errorf("%w: status %d", usecase.ErrPushSubscriptionGone, resp.StatusCode)
	default:
		return fmt.Errorf("push: unexpected status %d", resp.StatusCode)
	}
}
