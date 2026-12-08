package message

import (
	"context"
	"strings"
	"time"
	"unicode/utf8"

	"smartsplit/internal/domain"
	"smartsplit/internal/usecase"
)

type GroupGuard interface {
	IsMember(ctx context.Context, groupID, userID string) (bool, error)
	ListMembers(ctx context.Context, groupID string) ([]domain.MemberProfile, error)
	FindMemberByUser(ctx context.Context, groupID, userID string) (*domain.GroupMember, error)
}

type MessageStore interface {
	Create(ctx context.Context, msg *domain.GroupMessage) error
	ListByGroup(ctx context.Context, groupID string, before *time.Time, limit int) ([]domain.GroupMessage, error)
}

type Service struct {
	groups  GroupGuard
	msgs    MessageStore
	notify  usecase.Notifier
	hub     usecase.EventHub
	ids     usecase.IDGenerator
	clock   usecase.Clock
}

func NewService(
	groups GroupGuard,
	msgs MessageStore,
	notify usecase.Notifier,
	hub usecase.EventHub,
	ids usecase.IDGenerator,
	clock usecase.Clock,
) *Service {
	return &Service{groups: groups, msgs: msgs, notify: notify, hub: hub, ids: ids, clock: clock}
}

type SendInput struct {
	Body       string
	MentionIDs []string
}

func (s *Service) Send(ctx context.Context, actorID, groupID string, in SendInput) (*domain.GroupMessage, error) {
	ok, err := s.groups.IsMember(ctx, groupID, actorID)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, domain.ErrNotFound
	}
	body := strings.TrimSpace(in.Body)
	if n := utf8.RuneCountInString(body); n < 1 || n > 1000 {
		return nil, domain.NewError(domain.ErrValidation, "Tin nhắn 1–1000 ký tự")
	}
	me, err := s.groups.FindMemberByUser(ctx, groupID, actorID)
	if err != nil {
		return nil, err
	}
	members, err := s.groups.ListMembers(ctx, groupID)
	if err != nil {
		return nil, err
	}
	byID := make(map[string]domain.MemberProfile, len(members))
	userIDs := make([]string, 0, len(members))
	for _, m := range members {
		byID[m.ID] = m
		userIDs = append(userIDs, m.UserID)
	}
	mentions := uniqueNonEmpty(in.MentionIDs)
	for _, mid := range mentions {
		if _, ok := byID[mid]; !ok {
			return nil, domain.NewError(domain.ErrValidation, "Thành viên được nhắc không thuộc nhóm")
		}
		if mid == me.ID {
			return nil, domain.NewError(domain.ErrValidation, "Không thể tự nhắc mình")
		}
	}

	msg := &domain.GroupMessage{
		ID:        s.ids.New(),
		GroupID:   groupID,
		MemberID:  me.ID,
		Body:      body,
		Mentions:  mentions,
		CreatedAt: s.clock.Now(),
	}
	if err := s.msgs.Create(ctx, msg); err != nil {
		return nil, err
	}

	payload := map[string]any{
		"messageId":  msg.ID,
		"groupId":    groupID,
		"memberId":   msg.MemberID,
		"nickname":   me.Nickname,
		"body":       msg.Body,
		"mentions":   msg.Mentions,
		"createdAt":  msg.CreatedAt,
	}
	if s.hub != nil {
		s.hub.PublishToUsers(userIDs, msg.ID, "message.created", payload)
	}
	if s.notify != nil {
		for _, mid := range mentions {
			target := byID[mid]
			_ = s.notify.Notify(ctx, target.UserID, string(domain.NotificationTypeMention), map[string]any{
				"title":     "Bạn được nhắc trong nhóm",
				"body":      me.Nickname + ": " + truncateRunes(body, 80),
				"groupId":   groupID,
				"messageId": msg.ID,
				"memberId":  me.ID,
				"link":      "/groups/" + groupID + "/discussion",
			})
		}
	}
	return msg, nil
}

type ListResult struct {
	Messages []domain.GroupMessage
	Next     *time.Time
}

// Typing broadcasts an ephemeral "user is typing" signal over SSE (no DB write).
func (s *Service) Typing(ctx context.Context, actorID, groupID string) error {
	ok, err := s.groups.IsMember(ctx, groupID, actorID)
	if err != nil {
		return err
	}
	if !ok {
		return domain.ErrNotFound
	}
	if s.hub == nil {
		return nil
	}
	me, err := s.groups.FindMemberByUser(ctx, groupID, actorID)
	if err != nil {
		return err
	}
	members, err := s.groups.ListMembers(ctx, groupID)
	if err != nil {
		return err
	}
	others := make([]string, 0, len(members))
	for _, m := range members {
		if m.UserID == actorID {
			continue
		}
		others = append(others, m.UserID)
	}
	if len(others) == 0 {
		return nil
	}
	eventID := "typing-" + me.ID + "-" + s.ids.New()
	s.hub.PublishToUsers(others, eventID, "message.typing", map[string]any{
		"groupId":  groupID,
		"memberId": me.ID,
		"nickname": me.Nickname,
	})
	return nil
}

func (s *Service) List(ctx context.Context, actorID, groupID string, before *time.Time, limit int) (*ListResult, error) {
	ok, err := s.groups.IsMember(ctx, groupID, actorID)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, domain.ErrNotFound
	}
	if limit <= 0 || limit > 50 {
		limit = 30
	}
	rows, err := s.msgs.ListByGroup(ctx, groupID, before, limit+1)
	if err != nil {
		return nil, err
	}
	var next *time.Time
	if len(rows) > limit {
		t := rows[limit-1].CreatedAt
		next = &t
		rows = rows[:limit]
	}
	// reverse to chronological for UI
	for i, j := 0, len(rows)-1; i < j; i, j = i+1, j-1 {
		rows[i], rows[j] = rows[j], rows[i]
	}
	return &ListResult{Messages: rows, Next: next}, nil
}

func uniqueNonEmpty(ids []string) []string {
	seen := map[string]struct{}{}
	var out []string
	for _, id := range ids {
		id = strings.TrimSpace(id)
		if id == "" {
			continue
		}
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		out = append(out, id)
	}
	return out
}

func truncateRunes(s string, max int) string {
	if utf8.RuneCountInString(s) <= max {
		return s
	}
	runes := []rune(s)
	return string(runes[:max]) + "…"
}
