package auth

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"testing"
	"time"

	"smartsplit/internal/domain"
	"smartsplit/internal/infra/security"
)

type memUsers struct {
	byID       map[string]*domain.User
	byEmail    map[string]*domain.User
	byUsername map[string]*domain.User
	byGoogle   map[string]*domain.User
}

func newMemUsers() *memUsers {
	return &memUsers{
		byID:       map[string]*domain.User{},
		byEmail:    map[string]*domain.User{},
		byUsername: map[string]*domain.User{},
		byGoogle:   map[string]*domain.User{},
	}
}

func (m *memUsers) clone(u *domain.User) *domain.User {
	cp := *u
	return &cp
}

func (m *memUsers) FindByID(_ context.Context, id string) (*domain.User, error) {
	u, ok := m.byID[id]
	if !ok {
		return nil, domain.ErrNotFound
	}
	return m.clone(u), nil
}

func (m *memUsers) FindByEmail(_ context.Context, email string) (*domain.User, error) {
	u, ok := m.byEmail[strings.ToLower(email)]
	if !ok {
		return nil, domain.ErrNotFound
	}
	return m.clone(u), nil
}

func (m *memUsers) FindByGoogleID(_ context.Context, googleID string) (*domain.User, error) {
	u, ok := m.byGoogle[googleID]
	if !ok {
		return nil, domain.ErrNotFound
	}
	return m.clone(u), nil
}

func (m *memUsers) FindByUsername(_ context.Context, username string) (*domain.User, error) {
	u, ok := m.byUsername[strings.ToLower(username)]
	if !ok {
		return nil, domain.ErrNotFound
	}
	return m.clone(u), nil
}

func (m *memUsers) Create(_ context.Context, user *domain.User) error {
	if _, ok := m.byEmail[strings.ToLower(user.Email)]; ok {
		return domain.ErrConflict
	}
	if _, ok := m.byUsername[strings.ToLower(user.Username)]; ok {
		return domain.ErrConflict
	}
	cp := m.clone(user)
	m.byID[user.ID] = cp
	m.byEmail[strings.ToLower(user.Email)] = cp
	m.byUsername[strings.ToLower(user.Username)] = cp
	if user.GoogleID != nil {
		m.byGoogle[*user.GoogleID] = cp
	}
	return nil
}

func (m *memUsers) Update(_ context.Context, user *domain.User) error {
	if _, ok := m.byID[user.ID]; !ok {
		return domain.ErrNotFound
	}
	cp := m.clone(user)
	m.byID[user.ID] = cp
	m.byEmail[strings.ToLower(user.Email)] = cp
	m.byUsername[strings.ToLower(user.Username)] = cp
	if user.GoogleID != nil {
		m.byGoogle[*user.GoogleID] = cp
	}
	return nil
}

type memRefresh struct {
	n    int
	byID map[string]*domain.RefreshToken
}

func (m *memRefresh) Create(_ context.Context, tok *domain.RefreshToken) error {
	m.n++
	if m.byID == nil {
		m.byID = map[string]*domain.RefreshToken{}
	}
	cp := *tok
	m.byID[tok.ID] = &cp
	return nil
}

func (m *memRefresh) FindByID(_ context.Context, id string) (*domain.RefreshToken, error) {
	tok, ok := m.byID[id]
	if !ok {
		return nil, domain.ErrNotFound
	}
	cp := *tok
	return &cp, nil
}

func (m *memRefresh) Revoke(_ context.Context, id string, at time.Time) error {
	tok, ok := m.byID[id]
	if !ok || tok.RevokedAt != nil {
		return domain.ErrNotFound
	}
	tok.RevokedAt = &at
	return nil
}

type seqID struct{ n int }

func (s *seqID) New() string {
	s.n++
	return fmt.Sprintf("id%d", s.n)
}

type fixedClock struct{ t time.Time }

func (c fixedClock) Now() time.Time { return c.t }

func testService(users *memUsers) *Service {
	return NewService(
		users,
		&memRefresh{},
		&seqID{},
		fixedClock{t: time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)},
		security.Tokens{
			AccessSecret:  []byte("access-secret-for-tests-32bytes!!"),
			RefreshSecret: []byte("refresh-secret-for-tests-32byte!!"),
			AccessTTL:     time.Minute,
			RefreshTTL:    time.Hour,
		},
		nil,
		"http://localhost:5173",
	)
}

func TestRegisterAndLogin(t *testing.T) {
	ctx := context.Background()
	svc := testService(newMemUsers())

	user, _, _, err := svc.Register(ctx, RegisterInput{
		Name:     "  Hiệp  ",
		Email:    "Hiep@Example.com",
		Username: "hiep.dev",
		Password: "password1",
	}, "test-agent")
	if err != nil {
		t.Fatal(err)
	}
	if user.Email != "hiep@example.com" || user.Name != "Hiệp" || user.Username != "hiep.dev" {
		t.Fatalf("normalized user: %+v", user)
	}

	if _, _, _, err := svc.Register(ctx, RegisterInput{
		Name: "Other", Email: "hiep@example.com", Username: "other", Password: "password1",
	}, ""); !errors.Is(err, domain.ErrConflict) {
		t.Fatalf("want email conflict, got %v", err)
	}

	if _, _, _, err := svc.Register(ctx, RegisterInput{
		Name: "Other", Email: "other@example.com", Username: "Hiep.dev", Password: "password1",
	}, ""); !errors.Is(err, domain.ErrConflict) {
		t.Fatalf("want username conflict, got %v", err)
	}

	if _, _, _, err := svc.Login(ctx, LoginInput{Identifier: "hiep@example.com", Password: "wrong-pass"}, ""); !errors.Is(err, domain.ErrUnauthenticated) {
		t.Fatalf("want bad password, got %v", err)
	}

	got, _, _, err := svc.Login(ctx, LoginInput{Identifier: "Hiep.dev", Password: "password1"}, "")
	if err != nil {
		t.Fatal(err)
	}
	if got.ID != user.ID {
		t.Fatalf("login username got %s want %s", got.ID, user.ID)
	}

	got, _, _, err = svc.Login(ctx, LoginInput{Identifier: "hiep@example.com", Password: "password1"}, "")
	if err != nil {
		t.Fatal(err)
	}
	if got.ID != user.ID {
		t.Fatalf("login email got %s want %s", got.ID, user.ID)
	}
}

func TestRefreshRotatesToken(t *testing.T) {
	ctx := context.Background()
	users := newMemUsers()
	store := &memRefresh{byID: map[string]*domain.RefreshToken{}}
	svc := NewService(
		users,
		store,
		&seqID{},
		fixedClock{t: time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)},
		security.Tokens{
			AccessSecret:  []byte("access-secret-for-tests-32bytes!!"),
			RefreshSecret: []byte("refresh-secret-for-tests-32byte!!"),
			AccessTTL:     time.Minute,
			RefreshTTL:    time.Hour,
		},
		nil,
		"http://localhost:5173",
	)

	_, _, refresh, err := svc.Register(ctx, RegisterInput{
		Name: "Hiệp", Email: "hiep@example.com", Username: "hiep.dev", Password: "password1",
	}, "ua")
	if err != nil {
		t.Fatal(err)
	}

	access2, refresh2, err := svc.Refresh(ctx, refresh, "ua")
	if err != nil {
		t.Fatal(err)
	}
	if access2 == "" || refresh2 == "" || refresh2 == refresh {
		t.Fatalf("expected rotated tokens, got access=%q refresh equal=%v", access2, refresh2 == refresh)
	}

	if _, _, err := svc.Refresh(ctx, refresh, "ua"); !errors.Is(err, domain.ErrUnauthenticated) {
		t.Fatalf("old refresh should be rejected, got %v", err)
	}

	if _, _, err := svc.Refresh(ctx, refresh2, "ua"); err != nil {
		t.Fatalf("new refresh should work: %v", err)
	}
}

func TestLoginGoogleOnly(t *testing.T) {
	ctx := context.Background()
	users := newMemUsers()
	gid := "google-sub"
	_ = users.Create(ctx, &domain.User{
		ID:       "g1",
		Email:    "gg@example.com",
		Username: "gguser",
		GoogleID: &gid,
		Name:     "Google",
	})
	svc := testService(users)
	_, _, _, err := svc.Login(ctx, LoginInput{Identifier: "gg@example.com", Password: "password1"}, "")
	if err == nil || !strings.Contains(err.Error(), "Google") {
		t.Fatalf("want google-only message, got %v", err)
	}
}

func TestNormalizeRegister(t *testing.T) {
	_, err := normalizeRegister(RegisterInput{Name: "A", Email: "a@b.co", Username: "abc", Password: "password1"})
	if err == nil {
		t.Fatal("want short name")
	}
	_, err = normalizeRegister(RegisterInput{Name: "An", Email: "not-an-email", Username: "abc", Password: "password1"})
	if err == nil {
		t.Fatal("want bad email")
	}
	_, err = normalizeRegister(RegisterInput{Name: "An", Email: "a@b.co", Username: "ab", Password: "password1"})
	if err == nil {
		t.Fatal("want short username")
	}
	_, err = normalizeRegister(RegisterInput{Name: "An", Email: "a@b.co", Username: "abc", Password: "short"})
	if err == nil {
		t.Fatal("want short password")
	}
}

type memAuthTokens struct {
	byID   map[string]*domain.AuthToken
	byHash map[string]*domain.AuthToken
	raw    map[string]string // hash -> raw for tests that issue via service
}

func newMemAuthTokens() *memAuthTokens {
	return &memAuthTokens{
		byID:   map[string]*domain.AuthToken{},
		byHash: map[string]*domain.AuthToken{},
		raw:    map[string]string{},
	}
}

func (m *memAuthTokens) Create(_ context.Context, tok *domain.AuthToken) error {
	cp := *tok
	m.byID[tok.ID] = &cp
	m.byHash[tok.TokenHash] = &cp
	return nil
}

func (m *memAuthTokens) FindByHash(_ context.Context, typ domain.AuthTokenType, hash string) (*domain.AuthToken, error) {
	tok, ok := m.byHash[hash]
	if !ok || tok.Type != typ {
		return nil, domain.ErrNotFound
	}
	cp := *tok
	return &cp, nil
}

func (m *memAuthTokens) FindValidByHash(_ context.Context, typ domain.AuthTokenType, hash string, now time.Time) (*domain.AuthToken, error) {
	tok, ok := m.byHash[hash]
	if !ok || tok.Type != typ || tok.UsedAt != nil || !tok.ExpiresAt.After(now) {
		return nil, domain.ErrNotFound
	}
	cp := *tok
	return &cp, nil
}

func (m *memAuthTokens) MarkUsed(_ context.Context, id string, at time.Time) error {
	tok, ok := m.byID[id]
	if !ok || tok.UsedAt != nil {
		return domain.ErrNotFound
	}
	tok.UsedAt = &at
	return nil
}

func (m *memAuthTokens) InvalidateUnused(_ context.Context, userID string, typ domain.AuthTokenType, at time.Time) error {
	for _, tok := range m.byID {
		if tok.UserID == userID && tok.Type == typ && tok.UsedAt == nil {
			tok.UsedAt = &at
		}
	}
	return nil
}

type captureMailer struct {
	mu          sync.Mutex
	lastTo      string
	lastSubject string
	lastBody    string
	sent        chan struct{}
}

func newCaptureMailer() *captureMailer {
	return &captureMailer{sent: make(chan struct{}, 8)}
}

func (m *captureMailer) Send(_ context.Context, to, subject, htmlBody string) error {
	m.mu.Lock()
	m.lastTo = to
	m.lastSubject = subject
	m.lastBody = htmlBody
	m.mu.Unlock()
	select {
	case m.sent <- struct{}{}:
	default:
	}
	return nil
}

func (m *captureMailer) wait(t *testing.T) (subject, body string) {
	t.Helper()
	select {
	case <-m.sent:
	case <-time.After(2 * time.Second):
		t.Fatal("timed out waiting for mail")
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.lastSubject, m.lastBody
}

func extractTokenFromBody(body string) string {
	const marker = "token="
	i := strings.Index(body, marker)
	if i < 0 {
		return ""
	}
	rest := body[i+len(marker):]
	end := strings.IndexAny(rest, `"<& `)
	if end < 0 {
		return rest
	}
	return rest[:end]
}

func TestVerifyEmailAndPasswordReset(t *testing.T) {
	ctx := context.Background()
	users := newMemUsers()
	tokens := newMemAuthTokens()
	mail := newCaptureMailer()
	svc := testService(users).WithMailer(tokens, mail)

	user, _, _, err := svc.Register(ctx, RegisterInput{
		Name: "Hiệp", Email: "hiep@example.com", Username: "hiep.dev", Password: "password1",
	}, "ua")
	if err != nil {
		t.Fatal(err)
	}
	if user.EmailVerifiedAt != nil {
		t.Fatal("expected unverified after register")
	}
	subject, body := mail.wait(t)
	verifyTok := extractTokenFromBody(body)
	if verifyTok == "" || !strings.Contains(subject, "Xác thực") {
		t.Fatalf("expected verify mail, got subject=%q body=%q", subject, body)
	}
	if err := svc.VerifyEmail(ctx, verifyTok); err != nil {
		t.Fatal(err)
	}
	got, err := users.FindByID(ctx, user.ID)
	if err != nil || got.EmailVerifiedAt == nil {
		t.Fatalf("expected verified, err=%v user=%+v", err, got)
	}

	if err := svc.RequestPasswordReset(ctx, "hiep@example.com"); err != nil {
		t.Fatal(err)
	}
	_, resetBody := mail.wait(t)
	resetTok := extractTokenFromBody(resetBody)
	if resetTok == "" {
		t.Fatalf("expected reset mail body, got %q", resetBody)
	}
	if err := svc.ResetPassword(ctx, resetTok, "password2"); err != nil {
		t.Fatal(err)
	}
	if _, _, _, err := svc.Login(ctx, LoginInput{Identifier: "hiep@example.com", Password: "password2"}, ""); err != nil {
		t.Fatal(err)
	}
	if _, _, _, err := svc.Login(ctx, LoginInput{Identifier: "hiep@example.com", Password: "password1"}, ""); !errors.Is(err, domain.ErrUnauthenticated) {
		t.Fatalf("old password should fail, got %v", err)
	}
}
