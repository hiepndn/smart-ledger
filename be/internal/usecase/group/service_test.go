package group

import (
	"context"
	"errors"
	"strings"
	"testing"

	"smartsplit/internal/domain"
	"smartsplit/internal/infra/security"
	"smartsplit/internal/usecase"
)

type memUsers struct {
	u     *domain.User
	byName map[string]*domain.User
}

func (m memUsers) FindByID(_ context.Context, id string) (*domain.User, error) {
	if m.u != nil && m.u.ID == id {
		cp := *m.u
		return &cp, nil
	}
	for _, u := range m.byName {
		if u.ID == id {
			cp := *u
			return &cp, nil
		}
	}
	return nil, domain.ErrNotFound
}

func (m memUsers) FindByUsername(_ context.Context, username string) (*domain.User, error) {
	if m.byName != nil {
		if u, ok := m.byName[strings.ToLower(username)]; ok {
			cp := *u
			return &cp, nil
		}
	}
	if m.u != nil && strings.EqualFold(m.u.Username, username) {
		cp := *m.u
		return &cp, nil
	}
	return nil, domain.ErrNotFound
}

type memGroups struct {
	groups  map[string]*domain.Group
	members map[string][]*domain.GroupMember
}

func newMemGroups() *memGroups {
	return &memGroups{groups: map[string]*domain.Group{}, members: map[string][]*domain.GroupMember{}}
}

func (m *memGroups) Create(_ context.Context, g *domain.Group) error {
	for _, existing := range m.groups {
		if existing.InviteCode == g.InviteCode {
			return domain.ErrConflict
		}
	}
	cp := *g
	m.groups[g.ID] = &cp
	return nil
}

func (m *memGroups) CreateMember(_ context.Context, mem *domain.GroupMember) error {
	for _, existing := range m.members[mem.GroupID] {
		if existing.DeletedAt == nil && existing.UserID == mem.UserID {
			return domain.ErrConflict
		}
	}
	cp := *mem
	m.members[mem.GroupID] = append(m.members[mem.GroupID], &cp)
	return nil
}

func (m *memGroups) FindByID(_ context.Context, id string) (*domain.Group, error) {
	g, ok := m.groups[id]
	if !ok || g.DeletedAt != nil {
		return nil, domain.ErrNotFound
	}
	cp := *g
	return &cp, nil
}

func (m *memGroups) FindByInviteCode(_ context.Context, code string) (*domain.Group, error) {
	for _, g := range m.groups {
		if g.InviteCode == code && g.DeletedAt == nil {
			cp := *g
			return &cp, nil
		}
	}
	return nil, domain.ErrNotFound
}

func (m *memGroups) IsMember(_ context.Context, groupID, userID string) (bool, error) {
	for _, mem := range m.members[groupID] {
		if mem.UserID == userID && mem.DeletedAt == nil && mem.IsActive() {
			return true, nil
		}
	}
	return false, nil
}

func (m *memGroups) UpdateMemberStatus(_ context.Context, id string, status domain.MemberStatus) error {
	for _, members := range m.members {
		for _, mem := range members {
			if mem.ID == id && mem.DeletedAt == nil {
				mem.Status = status
				return nil
			}
		}
	}
	return domain.ErrNotFound
}

func (m *memGroups) ListMembers(_ context.Context, groupID string) ([]domain.MemberProfile, error) {
	var out []domain.MemberProfile
	for _, mem := range m.members[groupID] {
		if mem.DeletedAt != nil {
			continue
		}
		out = append(out, domain.MemberProfile{GroupMember: *mem})
	}
	return out, nil
}

func (m *memGroups) FindMemberByUser(_ context.Context, groupID, userID string) (*domain.GroupMember, error) {
	for _, mem := range m.members[groupID] {
		if mem.UserID == userID && mem.DeletedAt == nil {
			cp := *mem
			return &cp, nil
		}
	}
	return nil, domain.ErrNotFound
}

func (m *memGroups) FindMemberByID(_ context.Context, id string) (*domain.GroupMember, error) {
	for _, members := range m.members {
		for _, mem := range members {
			if mem.ID == id && mem.DeletedAt == nil {
				cp := *mem
				return &cp, nil
			}
		}
	}
	return nil, domain.ErrNotFound
}

func (m *memGroups) SoftDeleteMember(_ context.Context, id string) error {
	now := usecase.RealClock{}.Now()
	for gid, members := range m.members {
		for i, mem := range members {
			if mem.ID == id {
				m.members[gid][i].DeletedAt = &now
				return nil
			}
		}
	}
	return domain.ErrNotFound
}

func (m *memGroups) SoftDelete(_ context.Context, id string, freedInviteCode string) error {
	g, ok := m.groups[id]
	if !ok || g.DeletedAt != nil {
		return domain.ErrNotFound
	}
	now := usecase.RealClock{}.Now()
	g.DeletedAt = &now
	g.InviteCode = freedInviteCode
	g.UpdatedAt = now
	return nil
}

func (m *memGroups) UpdateGroup(_ context.Context, g *domain.Group) error {
	cp := *g
	m.groups[g.ID] = &cp
	return nil
}

func (m *memGroups) CountAdmins(_ context.Context, groupID string) (int, error) {
	n := 0
	for _, mem := range m.members[groupID] {
		if mem.DeletedAt == nil && mem.IsActive() && mem.Role == domain.MemberRoleAdmin {
			n++
		}
	}
	return n, nil
}

func (m *memGroups) ListForUser(_ context.Context, userID string) ([]domain.GroupListItem, error) {
	var out []domain.GroupListItem
	for gid, members := range m.members {
		g := m.groups[gid]
		if g == nil || g.DeletedAt != nil {
			continue
		}
		ok := false
		active := 0
		for _, mem := range members {
			if mem.DeletedAt != nil {
				continue
			}
			if !mem.IsActive() {
				continue
			}
			active++
			if mem.UserID == userID {
				ok = true
			}
		}
		if !ok {
			continue
		}
		out = append(out, domain.GroupListItem{Group: *g, MemberCount: active, SessionCount: 0})
	}
	return out, nil
}

type nopTx struct{}

func (nopTx) WithTx(ctx context.Context, fn func(ctx context.Context) error) error {
	return fn(ctx)
}

func TestCreateGroup(t *testing.T) {
	svc := NewService(
		newMemGroups(),
		memUsers{u: &domain.User{ID: "u1", Name: "Hiệp", Username: "hiep"}},
		nil,
		nopTx{},
		security.ULIDGenerator{},
		usecase.RealClock{},
	)
	g, err := svc.Create(context.Background(), "u1", CreateInput{Name: "  Lẩu tối  "})
	if err != nil {
		t.Fatal(err)
	}
	if g.Name != "Lẩu tối" || g.RoundingUnit != 1000 || len(g.InviteCode) != inviteCodeLen {
		t.Fatalf("got %+v", g)
	}
	for _, c := range g.InviteCode {
		if !strings.ContainsRune(inviteAlphabet, c) {
			t.Fatalf("invite has invalid char %q in %s", c, g.InviteCode)
		}
	}

	_, err = svc.Create(context.Background(), "u1", CreateInput{Name: "x"})
	if err == nil {
		t.Fatal("want short name error")
	}
	_, err = svc.Create(context.Background(), "u1", CreateInput{Name: "Ok", RoundingUnit: 7})
	if err == nil {
		t.Fatal("want rounding error")
	}
}

func TestRandomInviteCode(t *testing.T) {
	a, err := randomInviteCode()
	if err != nil {
		t.Fatal(err)
	}
	b, err := randomInviteCode()
	if err != nil {
		t.Fatal(err)
	}
	if len(a) != inviteCodeLen || len(b) != inviteCodeLen {
		t.Fatalf("len a=%d b=%d", len(a), len(b))
	}
	if a == b {
		t.Fatal("expected different codes")
	}
}

func TestAddByUsername(t *testing.T) {
	store := newMemGroups()
	users := memUsers{
		u: &domain.User{ID: "u1", Name: "Hiệp", Username: "hiep"},
		byName: map[string]*domain.User{
			"hiep":   {ID: "u1", Name: "Hiệp", Username: "hiep"},
			"chatqa": {ID: "u2", Name: "Chat QA", Username: "chatqa"},
		},
	}
	svc := NewService(store, users, nil, nopTx{}, security.ULIDGenerator{}, usecase.RealClock{})
	g, err := svc.Create(context.Background(), "u1", CreateInput{Name: "Nhóm test"})
	if err != nil {
		t.Fatal(err)
	}

	m, err := svc.AddByUsername(context.Background(), "u1", g.ID, AddByUsernameInput{Username: "@chatqa"})
	if err != nil {
		t.Fatal(err)
	}
	if m.UserID != "u2" || m.Nickname != "Chat QA" || m.Status != domain.MemberStatusPending {
		t.Fatalf("got %+v", m)
	}
	ok, err := store.IsMember(context.Background(), g.ID, "u2")
	if err != nil || ok {
		t.Fatalf("pending invite must not count as member, ok=%v err=%v", ok, err)
	}

	_, err = svc.AddByUsername(context.Background(), "u1", g.ID, AddByUsernameInput{Username: "chatqa"})
	if err == nil {
		t.Fatal("want already invited")
	}

	_, err = svc.AddByUsername(context.Background(), "u1", g.ID, AddByUsernameInput{Username: "nobody"})
	if err == nil {
		t.Fatal("want not found")
	}

	joined, err := svc.AcceptInvite(context.Background(), "u2", g.ID)
	if err != nil {
		t.Fatal(err)
	}
	if joined.ID != g.ID {
		t.Fatalf("got %+v", joined)
	}
	ok, err = store.IsMember(context.Background(), g.ID, "u2")
	if err != nil || !ok {
		t.Fatalf("accepted invite must be member, ok=%v err=%v", ok, err)
	}

	if err := svc.DeclineInvite(context.Background(), "u2", g.ID); err == nil {
		t.Fatal("want decline error after accept")
	}
}

func TestDeclineInvite(t *testing.T) {
	store := newMemGroups()
	users := memUsers{
		u: &domain.User{ID: "u1", Name: "Hiệp", Username: "hiep"},
		byName: map[string]*domain.User{
			"hiep":   {ID: "u1", Name: "Hiệp", Username: "hiep"},
			"chatqa": {ID: "u2", Name: "Chat QA", Username: "chatqa"},
		},
	}
	svc := NewService(store, users, nil, nopTx{}, security.ULIDGenerator{}, usecase.RealClock{})
	g, err := svc.Create(context.Background(), "u1", CreateInput{Name: "Nhóm test"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := svc.AddByUsername(context.Background(), "u1", g.ID, AddByUsernameInput{Username: "chatqa"}); err != nil {
		t.Fatal(err)
	}
	if err := svc.DeclineInvite(context.Background(), "u2", g.ID); err != nil {
		t.Fatal(err)
	}
	ok, err := store.IsMember(context.Background(), g.ID, "u2")
	if err != nil || ok {
		t.Fatalf("declined invite must not be member, ok=%v err=%v", ok, err)
	}
	if _, err := store.FindMemberByUser(context.Background(), g.ID, "u2"); !errors.Is(err, domain.ErrNotFound) {
		t.Fatalf("declined invite should remove pending row, err=%v", err)
	}
	if err := svc.DeclineInvite(context.Background(), "u2", g.ID); err == nil {
		t.Fatal("want missing invite error")
	}
}
