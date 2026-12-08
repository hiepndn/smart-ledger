package notification

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"smartsplit/internal/domain"
	"smartsplit/internal/usecase"
)

type Store interface {
	Create(ctx context.Context, n *domain.Notification) error
	FindByID(ctx context.Context, id string) (*domain.Notification, error)
	ListByUser(ctx context.Context, userID string, limit int) ([]domain.Notification, error)
	ListByUserAfterID(ctx context.Context, userID, afterID string, limit int) ([]domain.Notification, error)
	CountUnread(ctx context.Context, userID string) (int64, error)
	MarkRead(ctx context.Context, userID, id string, at time.Time) error
	MarkAllRead(ctx context.Context, userID string, at time.Time) (int64, error)
	ListPushByUser(ctx context.Context, userID string) ([]domain.PushSubscription, error)
	ListAllPush(ctx context.Context) ([]domain.PushSubscription, error)
	UpsertPush(ctx context.Context, sub *domain.PushSubscription) error
	DeletePush(ctx context.Context, id string) error
	DeletePushByEndpoint(ctx context.Context, userID, endpoint string) error
	DeleteOtherPush(ctx context.Context, userID, keepEndpoint, userAgent string) error
	ListPendingDebtsForUser(ctx context.Context, userID string) ([]domain.PendingDebt, error)
	ListUsersDueForDebtReminder(ctx context.Context, now time.Time) ([]domain.User, error)
	TouchDebtReminder(ctx context.Context, userID string, at time.Time) error
}

type Service struct {
	store Store
	hub   usecase.EventHub
	push  usecase.Pusher
	ids   usecase.IDGenerator
	clock usecase.Clock
}

func NewService(
	store Store,
	hub usecase.EventHub,
	push usecase.Pusher,
	ids usecase.IDGenerator,
	clock usecase.Clock,
) *Service {
	return &Service{store: store, hub: hub, push: push, ids: ids, clock: clock}
}

func (s *Service) Notify(ctx context.Context, userID string, notifType string, payload map[string]any) error {
	n := &domain.Notification{
		ID:        s.ids.New(),
		UserID:    userID,
		Type:      domain.NotificationType(notifType),
		Payload:   payload,
		CreatedAt: s.clock.Now(),
	}
	if err := s.store.Create(ctx, n); err != nil {
		return err
	}

	eventPayload := map[string]any{
		"id":        n.ID,
		"type":      string(n.Type),
		"payload":   n.Payload,
		"createdAt": n.CreatedAt,
	}
	if s.hub != nil && s.hub.HasConnection(userID) {
		s.hub.Publish(userID, n.ID, "notification.created", eventPayload)
	}
	title := "ChiaLẹ"
	body := "Bạn có thông báo mới"
	if t, ok := payload["title"].(string); ok && t != "" {
		title = t
	}
	if b, ok := payload["body"].(string); ok && b != "" {
		body = b
	}
	// Web Push is HTTP to Apple/FCM — never block the request / SSE path.
	pushCtx := context.WithoutCancel(ctx)
	go func() {
		_ = s.Push(pushCtx, userID, title, body, payload)
	}()
	return nil
}

func (s *Service) Push(ctx context.Context, userID, title, body string, payload map[string]any) error {
	if s.push == nil {
		return nil
	}
	subs, err := s.store.ListPushByUser(ctx, userID)
	if err != nil {
		return err
	}
	if title == "" {
		title = "ChiaLẹ"
	}
	if body == "" {
		body = "Bạn có thông báo mới"
	}
	for _, sub := range subs {
		if err := s.push.Send(ctx, sub.Endpoint, sub.P256dh, sub.Auth, title, body, payload); err != nil {
			if errors.Is(err, usecase.ErrPushSubscriptionGone) {
				if delErr := s.store.DeletePushByEndpoint(ctx, userID, sub.Endpoint); delErr != nil {
					slog.Warn("delete gone push sub failed", "user_id", userID, "err", delErr)
				}
				continue
			}
			slog.Warn("web push failed", "user_id", userID, "err", err)
		}
	}
	return nil
}

type PushTestResult struct {
	Subscriptions int      `json:"subscriptions"`
	Delivered     int      `json:"delivered"`
	Gone          int      `json:"gone"`
	Failed        int      `json:"failed"`
	Errors        []string `json:"errors,omitempty"`
}

// TestPush sends through the same Render -> push service path as real alerts,
// but reports each outcome so the client does not mistake permission for delivery.
func (s *Service) TestPush(ctx context.Context, userID string) (*PushTestResult, error) {
	subs, err := s.store.ListPushByUser(ctx, userID)
	if err != nil {
		return nil, err
	}
	out := &PushTestResult{Subscriptions: len(subs)}
	if s.push == nil {
		out.Failed = len(subs)
		out.Errors = []string{"push provider not configured"}
		return out, nil
	}
	payload := map[string]any{"link": "/profile", "type": "push-test"}
	for _, sub := range subs {
		err := s.push.Send(
			ctx,
			sub.Endpoint,
			sub.P256dh,
			sub.Auth,
			"Kiểm tra thông báo",
			"Render đã gửi được thông báo đến thiết bị này.",
			payload,
		)
		if err == nil {
			out.Delivered++
			continue
		}
		if errors.Is(err, usecase.ErrPushSubscriptionGone) {
			out.Gone++
			_ = s.store.DeletePushByEndpoint(ctx, userID, sub.Endpoint)
		} else {
			out.Failed++
		}
		if len(out.Errors) < 3 {
			out.Errors = append(out.Errors, err.Error())
		}
	}
	return out, nil
}

func (s *Service) List(ctx context.Context, userID string, limit int) ([]domain.Notification, error) {
	return s.store.ListByUser(ctx, userID, limit)
}

func (s *Service) UnreadCount(ctx context.Context, userID string) (int64, error) {
	return s.store.CountUnread(ctx, userID)
}

func (s *Service) MarkRead(ctx context.Context, userID, id string) error {
	return s.store.MarkRead(ctx, userID, id, s.clock.Now())
}

func (s *Service) MarkAllRead(ctx context.Context, userID string) (int64, error) {
	return s.store.MarkAllRead(ctx, userID, s.clock.Now())
}

type PushSubscribeInput struct {
	Endpoint  string
	P256dh    string
	Auth      string
	UserAgent string
}

func (s *Service) SubscribePush(ctx context.Context, userID string, in PushSubscribeInput) error {
	endpoint := strings.TrimSpace(in.Endpoint)
	p256dh := strings.TrimSpace(in.P256dh)
	auth := strings.TrimSpace(in.Auth)
	if endpoint == "" || p256dh == "" || auth == "" {
		return domain.NewError(domain.ErrValidation, "Thiếu thông tin đăng ký push")
	}
	now := s.clock.Now()
	var ua *string
	if v := strings.TrimSpace(in.UserAgent); v != "" {
		if len(v) > 512 {
			v = v[:512]
		}
		ua = &v
	}
	if err := s.store.UpsertPush(ctx, &domain.PushSubscription{
		ID:         s.ids.New(),
		UserID:     userID,
		Endpoint:   endpoint,
		P256dh:     p256dh,
		Auth:       auth,
		UserAgent:  ua,
		CreatedAt:  now,
		LastUsedAt: &now,
	}); err != nil {
		return err
	}
	// Same browser often rotates the push endpoint. Drop the old one so one
	// message is not delivered twice a few seconds apart.
	agent := ""
	if ua != nil {
		agent = *ua
	}
	return s.store.DeleteOtherPush(ctx, userID, endpoint, agent)
}

const stalePushAge = 90 * 24 * time.Hour
const maxPushProbesPerRun = 500

func (s *Service) ListSince(ctx context.Context, userID, afterID string, limit int) ([]domain.Notification, error) {
	if strings.TrimSpace(afterID) == "" {
		return nil, nil
	}
	return s.store.ListByUserAfterID(ctx, userID, afterID, limit)
}

type CleanupPushResult struct {
	StaleDeleted int `json:"staleDeleted"`
	GoneDeleted  int `json:"goneDeleted"`
	Probed       int `json:"probed"`
	Failed       int `json:"failed"`
	Kept         int `json:"kept"`
}

func (s *Service) CleanupPush(ctx context.Context) (*CleanupPushResult, error) {
	subs, err := s.store.ListAllPush(ctx)
	if err != nil {
		return nil, err
	}
	out := &CleanupPushResult{}
	now := s.clock.Now()
	cutoff := now.Add(-stalePushAge)

	for _, sub := range subs {
		seen := sub.CreatedAt
		if sub.LastUsedAt != nil {
			seen = *sub.LastUsedAt
		}
		if seen.Before(cutoff) {
			if err := s.store.DeletePush(ctx, sub.ID); err != nil && !errors.Is(err, domain.ErrNotFound) {
				slog.Warn("delete stale push sub failed", "id", sub.ID, "err", err)
				out.Failed++
				continue
			}
			out.StaleDeleted++
			continue
		}
		if s.push == nil || out.Probed >= maxPushProbesPerRun {
			out.Kept++
			continue
		}
		out.Probed++
		err := s.push.Send(ctx, sub.Endpoint, sub.P256dh, sub.Auth, "", "", map[string]any{
			"type":   "probe",
			"silent": true,
		})
		if err == nil {
			out.Kept++
			continue
		}
		if errors.Is(err, usecase.ErrPushSubscriptionGone) {
			if delErr := s.store.DeletePush(ctx, sub.ID); delErr != nil && !errors.Is(delErr, domain.ErrNotFound) {
				slog.Warn("delete gone push sub failed", "id", sub.ID, "err", delErr)
				out.Failed++
				continue
			}
			out.GoneDeleted++
			continue
		}
		slog.Warn("push probe failed", "id", sub.ID, "err", err)
		out.Failed++
	}
	return out, nil
}

func (s *Service) UnsubscribePush(ctx context.Context, userID, endpoint string) error {
	endpoint = strings.TrimSpace(endpoint)
	if endpoint == "" {
		return domain.NewError(domain.ErrValidation, "Thiếu endpoint")
	}
	err := s.store.DeletePushByEndpoint(ctx, userID, endpoint)
	if err != nil && err != domain.ErrNotFound {
		return err
	}
	return nil
}

type RemindDebtsResult struct {
	UsersChecked int `json:"usersChecked"`
	Notified     int `json:"notified"`
	SkippedEmpty int `json:"skippedEmpty"`
}

func (s *Service) RemindDebts(ctx context.Context) (*RemindDebtsResult, error) {
	now := s.clock.Now()
	users, err := s.store.ListUsersDueForDebtReminder(ctx, now)
	if err != nil {
		return nil, err
	}
	out := &RemindDebtsResult{UsersChecked: len(users)}
	for _, user := range users {
		debts, err := s.store.ListPendingDebtsForUser(ctx, user.ID)
		if err != nil {
			return nil, err
		}
		if len(debts) == 0 {
			_ = s.store.TouchDebtReminder(ctx, user.ID, now)
			out.SkippedEmpty++
			continue
		}
		body := formatDebtReminderBody(debts)
		link := "/home"
		if len(debts) == 1 {
			link = "/groups/" + debts[0].GroupID
		}
		payload := map[string]any{
			"title": "Nhắc nợ",
			"body":  body,
			"link":  link,
		}
		if err := s.Notify(ctx, user.ID, string(domain.NotificationTypeDebtReminder), payload); err != nil {
			slog.Warn("debt reminder notify failed", "user_id", user.ID, "err", err)
			continue
		}
		if err := s.store.TouchDebtReminder(ctx, user.ID, now); err != nil {
			return nil, err
		}
		out.Notified++
	}
	return out, nil
}

func formatDebtReminderBody(debts []domain.PendingDebt) string {
	parts := make([]string, 0, len(debts))
	limit := len(debts)
	if limit > 3 {
		limit = 3
	}
	for i := 0; i < limit; i++ {
		d := debts[i]
		parts = append(parts, fmt.Sprintf(
			"trả %s cho %s (%s)",
			formatVnd(d.Amount),
			d.ToNickname,
			d.SessionTitle,
		))
	}
	body := "Còn phải " + strings.Join(parts, "; ")
	if len(debts) > 3 {
		body += fmt.Sprintf("… và %d khoản nữa", len(debts)-3)
	}
	return body
}

func formatVnd(amount int64) string {
	if amount < 0 {
		amount = -amount
	}
	s := fmt.Sprintf("%d", amount)
	var b strings.Builder
	n := len(s)
	for i, c := range s {
		if i > 0 && (n-i)%3 == 0 {
			b.WriteRune('.')
		}
		b.WriteRune(c)
	}
	b.WriteString("đ")
	return b.String()
}
