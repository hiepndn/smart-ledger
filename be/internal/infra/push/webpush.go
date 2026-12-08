package push

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"

	webpush "github.com/SherClockHolmes/webpush-go"

	"smartsplit/internal/usecase"
)

// WebPusher sends Web Push notifications via VAPID + RFC8291.
type WebPusher struct {
	PublicKey  string
	PrivateKey string
	Subject    string
}

const defaultVAPIDSubject = "https://chiale.vercel.app"

// webpush-go v1.4 adds "mailto:" itself for non-HTTPS subscribers.
// Passing an already-prefixed value creates mailto:mailto:... and Apple
// rejects the JWT with 403 BadJwtToken. Apple also rejects .local contacts.
func vapidSubscriber(raw string) string {
	subject := strings.TrimSpace(raw)
	if strings.HasPrefix(strings.ToLower(subject), "mailto:") {
		subject = strings.TrimSpace(subject[len("mailto:"):])
	}
	lower := strings.ToLower(subject)
	if subject == "" ||
		strings.Contains(lower, "@localhost") ||
		strings.HasSuffix(lower, ".local") {
		return defaultVAPIDSubject
	}
	return subject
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
	resp, err := webpush.SendNotificationWithContext(ctx, payload, sub, &webpush.Options{
		Subscriber:      vapidSubscriber(p.Subject),
		VAPIDPublicKey:  p.PublicKey,
		VAPIDPrivateKey: p.PrivateKey,
		TTL:             60 * 60 * 12,
		Urgency:         webpush.UrgencyNormal,
	})
	if err != nil {
		return fmt.Errorf("push: send: %w", err)
	}
	defer resp.Body.Close()
	responseBody, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))

	switch resp.StatusCode {
	case http.StatusOK, http.StatusCreated, http.StatusAccepted:
		return nil
	case http.StatusNotFound, http.StatusGone:
		return fmt.Errorf("%w: status %d", usecase.ErrPushSubscriptionGone, resp.StatusCode)
	default:
		reason := strings.TrimSpace(string(responseBody))
		if reason != "" {
			return fmt.Errorf("push: unexpected status %d: %s", resp.StatusCode, reason)
		}
		return fmt.Errorf("push: unexpected status %d", resp.StatusCode)
	}
}
