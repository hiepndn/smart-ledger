package message

import (
	"context"
	"testing"
	"time"

	"smartsplit/internal/domain"
	"smartsplit/internal/infra/security"
	"smartsplit/internal/usecase"
)

type memGroups struct {
	members []domain.MemberProfile
}

func (m memGroups) IsMember(_ context.Context, _, userID string) (bool, error) {
	for _, mem := range m.members {
		if mem.UserID == userID {
			return true, nil
		}
	}
	return false, nil
}
func (m memGroups) ListMembers(context.Context, string) ([]domain.MemberProfile, error) {
	return m.members, nil
}
func (m memGroups) FindMemberByUser(_ context.Context, _, userID string) (*domain.GroupMember, error) {
	for _, mem := range m.members {
		if mem.UserID == userID {
			cp := mem.GroupMember
			return &cp, nil
		}
	}
	return nil, domain.ErrNotFound
}

type memMsgs struct{ items []domain.GroupMessage }

func (m *memMsgs) Create(_ context.Context, msg *domain.GroupMessage) error {
	cp := *msg
	m.items = append(m.items, cp)
	return nil
}
func (m *memMsgs) ListByGroup(_ context.Context, _ string, before *time.Time, limit int) ([]domain.GroupMessage, error) {
	var out []domain.GroupMessage
	for i := len(m.items) - 1; i >= 0; i-- {
		item := m.items[i]
		if before != nil && !item.CreatedAt.Before(*before) {
			continue
		}
		out = append(out, item)
		if len(out) >= limit {
			break
		}
	}
	return out, nil
}

type memHub struct{ published int }

func (h *memHub) Publish(string, string, string, any)                              {}
func (h *memHub) PublishToUsers([]string, string, string, any)                    { h.published++ }
func (h *memHub) HasConnection(string) bool                                       { return false }

type memNotify struct{ n int }

func (n *memNotify) Notify(context.Context, string, string, map[string]any) error {
	n.n++
	return nil
}

func (n *memNotify) Push(context.Context, string, string, string, map[string]any) error {
	return nil
}

func TestSendWithMention(t *testing.T) {
	groups := memGroups{members: []domain.MemberProfile{
		{GroupMember: domain.GroupMember{ID: "m1", UserID: "u1", Nickname: "Minh"}},
		{GroupMember: domain.GroupMember{ID: "m2", UserID: "u2", Nickname: "Lan"}},
	}}
	store := &memMsgs{}
	hub := &memHub{}
	notify := &memNotify{}
	svc := NewService(groups, store, notify, hub, security.ULIDGenerator{}, usecase.RealClock{})

	msg, err := svc.Send(context.Background(), "u1", "g1", SendInput{
		Body:       "@Lan nhớ CK nhé",
		MentionIDs: []string{"m2"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if msg.MemberID != "m1" || len(msg.Mentions) != 1 || msg.Mentions[0] != "m2" {
		t.Fatalf("got %+v", msg)
	}
	if hub.published != 1 || notify.n != 1 {
		t.Fatalf("hub=%d notify=%d", hub.published, notify.n)
	}
}

func TestSendParsesMentionFromBody(t *testing.T) {
	groups := memGroups{members: []domain.MemberProfile{
		{GroupMember: domain.GroupMember{ID: "m1", UserID: "u1", Nickname: "Minh"}},
		{GroupMember: domain.GroupMember{ID: "m2", UserID: "u2", Nickname: "Lan"}},
	}}
	notify := &memNotify{}
	svc := NewService(groups, &memMsgs{}, notify, &memHub{}, security.ULIDGenerator{}, usecase.RealClock{})
	msg, err := svc.Send(context.Background(), "u1", "g1", SendInput{Body: "@Lan nhớ CK nhé"})
	if err != nil {
		t.Fatal(err)
	}
	if len(msg.Mentions) != 1 || msg.Mentions[0] != "m2" {
		t.Fatalf("got %+v", msg)
	}
	if notify.n != 1 {
		t.Fatalf("notify=%d", notify.n)
	}
}

func TestSendIgnoresUnknownAndSelfMention(t *testing.T) {
	groups := memGroups{members: []domain.MemberProfile{
		{GroupMember: domain.GroupMember{ID: "m1", UserID: "u1", Nickname: "Minh"}},
	}}
	svc := NewService(groups, &memMsgs{}, &memNotify{}, &memHub{}, security.ULIDGenerator{}, usecase.RealClock{})
	msg, err := svc.Send(context.Background(), "u1", "g1", SendInput{Body: "hi", MentionIDs: []string{"x", "m1"}})
	if err != nil {
		t.Fatal(err)
	}
	if len(msg.Mentions) != 0 {
		t.Fatalf("got %+v", msg)
	}
}
