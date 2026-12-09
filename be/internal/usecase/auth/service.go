package auth

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/mail"
	"net/url"
	"path"
	"regexp"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"golang.org/x/oauth2"

	"smartsplit/internal/domain"
	"smartsplit/internal/infra/security"
	"smartsplit/internal/mailtpl"
	"smartsplit/internal/usecase"
)

const (
	emailVerifyTTL   = 48 * time.Hour
	passwordResetTTL = time.Hour
)

type RegisterInput struct {
	Name     string
	Email    string
	Username string
	Password string
}

type LoginInput struct {
	Identifier string
	Password   string
}

var usernameRe = regexp.MustCompile(`^[a-zA-Z0-9._]{3,24}$`)

var errBadCredentials = domain.NewError(domain.ErrUnauthenticated, "Email, tên đăng nhập hoặc mật khẩu không đúng")
var errAccountLocked = domain.NewError(domain.ErrForbidden, "Tài khoản đã bị tạm khóa")

type UserRepository interface {
	FindByID(ctx context.Context, id string) (*domain.User, error)
	FindByEmail(ctx context.Context, email string) (*domain.User, error)
	FindByGoogleID(ctx context.Context, googleID string) (*domain.User, error)
	FindByUsername(ctx context.Context, username string) (*domain.User, error)
	Create(ctx context.Context, user *domain.User) error
	Update(ctx context.Context, user *domain.User) error
}

type RefreshTokenRepository interface {
	Create(ctx context.Context, tok *domain.RefreshToken) error
	FindByID(ctx context.Context, id string) (*domain.RefreshToken, error)
	Revoke(ctx context.Context, id string, at time.Time) error
}

type AuthTokenRepository interface {
	Create(ctx context.Context, tok *domain.AuthToken) error
	FindValidByHash(ctx context.Context, typ domain.AuthTokenType, hash string, now time.Time) (*domain.AuthToken, error)
	FindByHash(ctx context.Context, typ domain.AuthTokenType, hash string) (*domain.AuthToken, error)
	MarkUsed(ctx context.Context, id string, at time.Time) error
	InvalidateUnused(ctx context.Context, userID string, typ domain.AuthTokenType, at time.Time) error
}

type FileStore interface {
	Create(ctx context.Context, f *domain.StorageFile) error
	FindByID(ctx context.Context, id string) (*domain.StorageFile, error)
}

type Service struct {
	users      UserRepository
	refresh    RefreshTokenRepository
	authTokens AuthTokenRepository
	mailer     usecase.Mailer
	files      FileStore
	storage    usecase.Storage
	ids        usecase.IDGenerator
	clock      usecase.Clock
	tokens     security.Tokens
	google     *oauth2.Config
	feOrigin   string
}

func NewService(
	users UserRepository,
	refresh RefreshTokenRepository,
	ids usecase.IDGenerator,
	clock usecase.Clock,
	tokens security.Tokens,
	google *oauth2.Config,
	feOrigin string,
) *Service {
	return &Service{
		users:    users,
		refresh:  refresh,
		ids:      ids,
		clock:    clock,
		tokens:   tokens,
		google:   google,
		feOrigin: strings.TrimRight(feOrigin, "/"),
	}
}

func (s *Service) WithMailer(tokens AuthTokenRepository, mailer usecase.Mailer) *Service {
	s.authTokens = tokens
	s.mailer = mailer
	return s
}

func (s *Service) WithStorage(files FileStore, storage usecase.Storage) *Service {
	s.files = files
	s.storage = storage
	return s
}

func (s *Service) GoogleEnabled() bool {
	return s.google != nil && s.google.ClientID != "" && s.google.ClientSecret != ""
}

func (s *Service) LoginRedirect(query string) string {
	if query == "" {
		return s.feOrigin + "/login"
	}
	return s.feOrigin + "/login?" + query
}

func (s *Service) HomeRedirect() string {
	return s.feOrigin + "/home"
}

func (s *Service) BeginGoogle() (authURL, state, verifier string, err error) {
	if !s.GoogleEnabled() {
		return "", "", "", domain.NewError(domain.ErrInvalidState, "google oauth not configured")
	}
	state, err = randomHex(16)
	if err != nil {
		return "", "", "", err
	}
	verifier = oauth2.GenerateVerifier()
	authURL = s.google.AuthCodeURL(
		state,
		oauth2.AccessTypeOffline,
		oauth2.S256ChallengeOption(verifier),
	)
	return authURL, state, verifier, nil
}

func (s *Service) CompleteGoogle(ctx context.Context, code, verifier, userAgent string) (user *domain.User, access, refresh string, err error) {
	if !s.GoogleEnabled() {
		return nil, "", "", domain.NewError(domain.ErrInvalidState, "google oauth not configured")
	}
	if code == "" || verifier == "" {
		return nil, "", "", domain.NewError(domain.ErrValidation, "missing oauth code")
	}

	tok, err := s.google.Exchange(ctx, code, oauth2.VerifierOption(verifier))
	if err != nil {
		return nil, "", "", domain.NewError(domain.ErrValidation, "google token exchange failed")
	}
	profile, err := security.FetchGoogleProfile(ctx, s.google, tok)
	if err != nil {
		return nil, "", "", domain.NewError(domain.ErrValidation, "google profile failed")
	}
	if profile.Sub == "" || profile.Email == "" {
		return nil, "", "", domain.NewError(domain.ErrValidation, "google account missing email")
	}

	user, err = s.upsertGoogleUser(ctx, profile)
	if err != nil {
		return nil, "", "", err
	}
	if user.BannedAt != nil {
		return nil, "", "", errAccountLocked
	}
	access, refresh, err = s.issueSession(ctx, user.ID, userAgent)
	if err != nil {
		return nil, "", "", err
	}
	return user, access, refresh, nil
}

func (s *Service) Me(ctx context.Context, userID string) (*domain.User, error) {
	return s.users.FindByID(ctx, userID)
}

func (s *Service) Refresh(ctx context.Context, rawRefresh, userAgent string) (access, refresh string, err error) {
	userID, tokenID, err := s.tokens.ParseRefresh(rawRefresh)
	if err != nil {
		return "", "", domain.NewError(domain.ErrUnauthenticated, "Phiên đăng nhập hết hạn")
	}
	stored, err := s.refresh.FindByID(ctx, tokenID)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return "", "", domain.NewError(domain.ErrUnauthenticated, "Phiên đăng nhập hết hạn")
		}
		return "", "", err
	}
	now := s.clock.Now()
	if stored.UserID != userID || stored.RevokedAt != nil || now.After(stored.ExpiresAt) {
		return "", "", domain.NewError(domain.ErrUnauthenticated, "Phiên đăng nhập hết hạn")
	}
	if stored.TokenHash != security.HashToken(rawRefresh) {
		return "", "", domain.NewError(domain.ErrUnauthenticated, "Phiên đăng nhập hết hạn")
	}
	if err := s.refresh.Revoke(ctx, tokenID, now); err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return "", "", domain.NewError(domain.ErrUnauthenticated, "Phiên đăng nhập hết hạn")
		}
		return "", "", err
	}
	return s.issueSession(ctx, userID, userAgent)
}

func (s *Service) RevokeRefresh(ctx context.Context, rawRefresh string) {
	if rawRefresh == "" {
		return
	}
	_, tokenID, err := s.tokens.ParseRefresh(rawRefresh)
	if err != nil {
		return
	}
	_ = s.refresh.Revoke(ctx, tokenID, s.clock.Now())
}

func (s *Service) QRURL(ctx context.Context, user *domain.User) (string, error) {
	if user == nil || user.QRFileID == nil || *user.QRFileID == "" || s.files == nil || s.storage == nil {
		return "", nil
	}
	f, err := s.files.FindByID(ctx, *user.QRFileID)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return "", nil
		}
		return "", err
	}
	return s.storage.PresignGet(ctx, f.ObjectKey, time.Hour)
}

type UpdateProfileInput struct {
	Name                      string
	BankBin                   *string
	AccountNo                 *string
	AccountName               *string
	DebtReminderIntervalHours *int
}

func (s *Service) UpdateProfile(ctx context.Context, userID string, in UpdateProfileInput) (*domain.User, error) {
	user, err := s.users.FindByID(ctx, userID)
	if err != nil {
		return nil, err
	}
	name := strings.TrimSpace(in.Name)
	if n := utf8.RuneCountInString(name); n < 1 || n > 80 {
		return nil, domain.NewError(domain.ErrValidation, "Nhập họ tên (1–80 ký tự)")
	}
	user.Name = name
	user.BankBin = trimPtr(in.BankBin)
	user.AccountNo = trimPtr(in.AccountNo)
	user.AccountName = trimPtr(in.AccountName)
	if in.DebtReminderIntervalHours != nil {
		switch *in.DebtReminderIntervalHours {
		case 0, 24, 72, 168:
			user.DebtReminderIntervalHours = *in.DebtReminderIntervalHours
		default:
			return nil, domain.NewError(domain.ErrValidation, "Chu kỳ nhắc nợ: tắt, mỗi ngày, 3 ngày hoặc 1 tuần")
		}
	}
	user.UpdatedAt = s.clock.Now()
	if err := s.users.Update(ctx, user); err != nil {
		return nil, err
	}
	return user, nil
}

type ChangePasswordInput struct {
	CurrentPassword string
	NewPassword     string
}

func (s *Service) ChangePassword(ctx context.Context, userID string, in ChangePasswordInput) error {
	user, err := s.users.FindByID(ctx, userID)
	if err != nil {
		return err
	}
	if user.PasswordHash == nil || *user.PasswordHash == "" {
		return domain.NewError(domain.ErrInvalidState, "Tài khoản Google chưa có mật khẩu. Đăng ký mật khẩu chưa hỗ trợ.")
	}
	ok, err := security.VerifyPassword(*user.PasswordHash, in.CurrentPassword)
	if err != nil || !ok {
		return domain.NewError(domain.ErrValidation, "Mật khẩu hiện tại không đúng")
	}
	if err := validatePassword(in.NewPassword); err != nil {
		return err
	}
	hash, err := security.HashPassword(in.NewPassword)
	if err != nil {
		return err
	}
	user.PasswordHash = &hash
	user.UpdatedAt = s.clock.Now()
	return s.users.Update(ctx, user)
}

func (s *Service) UploadPersonalQR(ctx context.Context, userID, mimeType, ext string, size int64, body io.Reader) (*domain.User, string, error) {
	if s.storage == nil || s.files == nil {
		return nil, "", domain.NewError(domain.ErrInvalidState, "Lưu trữ chưa cấu hình")
	}
	if size <= 0 || size > 2*1024*1024 {
		return nil, "", domain.NewError(domain.ErrValidation, "Ảnh QR tối đa 2MB")
	}
	switch mimeType {
	case "image/jpeg", "image/png", "image/webp":
	default:
		return nil, "", domain.NewError(domain.ErrValidation, "Chỉ nhận JPEG, PNG hoặc WebP")
	}
	user, err := s.users.FindByID(ctx, userID)
	if err != nil {
		return nil, "", err
	}
	fileID := s.ids.New()
	if ext == "" {
		ext = ".jpg"
	}
	key := path.Join("users", userID, "qr", fileID+ext)
	if err := s.storage.Put(ctx, key, mimeType, body, size); err != nil {
		return nil, "", err
	}
	now := s.clock.Now()
	file := &domain.StorageFile{
		ID:           fileID,
		GroupID:      nil,
		UploadedByID: userID,
		Folder:       domain.StorageFolderQR,
		Category:     domain.StorageCategoryQR,
		ObjectKey:    key,
		MimeType:     mimeType,
		SizeBytes:    int(size),
		CreatedAt:    now,
	}
	if err := s.files.Create(ctx, file); err != nil {
		_ = s.storage.Delete(ctx, key)
		return nil, "", err
	}
	user.QRFileID = &fileID
	user.UpdatedAt = now
	if err := s.users.Update(ctx, user); err != nil {
		return nil, "", err
	}
	url, err := s.storage.PresignGet(ctx, key, time.Hour)
	if err != nil {
		return user, "", nil
	}
	return user, url, nil
}

func trimPtr(v *string) *string {
	if v == nil {
		return nil
	}
	s := strings.TrimSpace(*v)
	if s == "" {
		return nil
	}
	return &s
}

func validatePassword(password string) error {
	if n := utf8.RuneCountInString(password); n < 8 || n > 72 {
		return domain.NewError(domain.ErrValidation, "Mật khẩu 8–72 ký tự")
	}
	return nil
}

func (s *Service) Register(ctx context.Context, in RegisterInput, userAgent string) (*domain.User, string, string, error) {
	norm, err := normalizeRegister(in)
	if err != nil {
		return nil, "", "", err
	}

	if err := s.ensureEmailFree(ctx, norm.Email); err != nil {
		return nil, "", "", err
	}
	if _, err := s.users.FindByUsername(ctx, norm.Username); err == nil {
		return nil, "", "", domain.NewError(domain.ErrConflict, "Tên đăng nhập đã được dùng")
	} else if !errors.Is(err, domain.ErrNotFound) {
		return nil, "", "", err
	}

	hash, err := security.HashPassword(norm.Password)
	if err != nil {
		return nil, "", "", err
	}
	now := s.clock.Now()
	user := &domain.User{
		ID:           s.ids.New(),
		Email:        norm.Email,
		Username:     norm.Username,
		PasswordHash: &hash,
		Name:         norm.Name,
		CreatedAt:    now,
		UpdatedAt:    now,
	}
	if err := s.users.Create(ctx, user); err != nil {
		if errors.Is(err, domain.ErrConflict) {
			return nil, "", "", s.conflictOnCreate(ctx, norm.Email, norm.Username)
		}
		return nil, "", "", err
	}
	access, refresh, err := s.issueSession(ctx, user.ID, userAgent)
	if err != nil {
		return nil, "", "", err
	}
	s.queueEmailVerify(user)
	return user, access, refresh, nil
}

func (s *Service) VerifyEmail(ctx context.Context, rawToken string) error {
	tok, err := s.consumeAuthToken(ctx, domain.AuthTokenEmailVerify, rawToken)
	if err != nil {
		if already, ok := s.emailAlreadyVerified(ctx, rawToken); ok && already {
			return nil
		}
		return err
	}
	user, err := s.users.FindByID(ctx, tok.UserID)
	if err != nil {
		return err
	}
	if user.EmailVerifiedAt != nil {
		return nil
	}
	now := s.clock.Now()
	user.EmailVerifiedAt = &now
	user.UpdatedAt = now
	return s.users.Update(ctx, user)
}

func (s *Service) emailAlreadyVerified(ctx context.Context, rawToken string) (bool, bool) {
	if s.authTokens == nil {
		return false, false
	}
	tok, err := s.authTokens.FindByHash(ctx, domain.AuthTokenEmailVerify, security.HashToken(strings.TrimSpace(rawToken)))
	if err != nil {
		return false, false
	}
	user, err := s.users.FindByID(ctx, tok.UserID)
	if err != nil {
		return false, true
	}
	return user.EmailVerifiedAt != nil, true
}

func (s *Service) ResendVerification(ctx context.Context, userID string) error {
	user, err := s.users.FindByID(ctx, userID)
	if err != nil {
		return err
	}
	if user.EmailVerifiedAt != nil {
		return domain.NewError(domain.ErrInvalidState, "Email đã được xác thực")
	}
	if err := s.sendEmailVerify(ctx, user); err != nil {
		slog.Warn("send email verify failed", "user_id", user.ID, "err", err)
		return domain.NewError(domain.ErrInvalidState, "Không gửi được email. Kiểm tra SMTP (Resend chỉ gửi được tới email đăng ký Resend khi còn dùng onboarding@resend.dev).")
	}
	return nil
}

func (s *Service) RequestPasswordReset(ctx context.Context, email string) error {
	email = strings.ToLower(strings.TrimSpace(email))
	if email == "" {
		return domain.NewError(domain.ErrValidation, "Nhập email")
	}
	if _, err := mail.ParseAddress(email); err != nil {
		return domain.NewError(domain.ErrValidation, "Email không hợp lệ")
	}
	// Always succeed to the client — do not leak whether the account exists.
	user, err := s.users.FindByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return nil
		}
		return err
	}
	if user.PasswordHash == nil || *user.PasswordHash == "" {
		return nil
	}
	raw, err := s.issueAuthToken(ctx, user.ID, domain.AuthTokenPasswordReset, passwordResetTTL)
	if err != nil {
		return err
	}
	link := s.feOrigin + "/reset-password?token=" + url.QueryEscape(raw)
	mail := mailtpl.ResetPassword(user.Name, link)
	if s.mailer == nil {
		slog.Warn("password reset token issued but mailer missing", "user_id", user.ID)
		return nil
	}
	to, subject, html := user.Email, mail.Subject, mail.HTML
	uid := user.ID
	s.sendMailAsync("send password reset failed", uid, func(ctx context.Context) error {
		if err := s.mailer.Send(ctx, to, subject, html); err != nil {
			return fmt.Errorf("to=%s: %w", to, err)
		}
		return nil
	})
	return nil
}

func (s *Service) ResetPassword(ctx context.Context, rawToken, newPassword string) error {
	if err := validatePassword(newPassword); err != nil {
		return err
	}
	tok, err := s.consumeAuthToken(ctx, domain.AuthTokenPasswordReset, rawToken)
	if err != nil {
		return err
	}
	user, err := s.users.FindByID(ctx, tok.UserID)
	if err != nil {
		return err
	}
	hash, err := security.HashPassword(newPassword)
	if err != nil {
		return err
	}
	user.PasswordHash = &hash
	user.UpdatedAt = s.clock.Now()
	return s.users.Update(ctx, user)
}

func (s *Service) queueEmailVerify(user *domain.User) {
	if s.authTokens == nil || s.mailer == nil || user == nil {
		return
	}
	u := *user
	s.sendMailAsync("send email verify failed", u.ID, func(ctx context.Context) error {
		return s.sendEmailVerify(ctx, &u)
	})
}

func (s *Service) sendMailAsync(label, userID string, fn func(context.Context) error) {
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
		defer cancel()
		if err := fn(ctx); err != nil {
			slog.Warn(label, "user_id", userID, "err", err)
		}
	}()
}

func (s *Service) sendEmailVerify(ctx context.Context, user *domain.User) error {
	if s.authTokens == nil || s.mailer == nil {
		return nil
	}
	if user.EmailVerifiedAt != nil {
		return nil
	}
	raw, err := s.issueAuthToken(ctx, user.ID, domain.AuthTokenEmailVerify, emailVerifyTTL)
	if err != nil {
		return err
	}
	link := s.feOrigin + "/verify-email?token=" + url.QueryEscape(raw)
	mail := mailtpl.VerifyEmail(user.Name, link)
	return s.mailer.Send(ctx, user.Email, mail.Subject, mail.HTML)
}

func (s *Service) issueAuthToken(ctx context.Context, userID string, typ domain.AuthTokenType, ttl time.Duration) (string, error) {
	if s.authTokens == nil {
		return "", domain.NewError(domain.ErrInvalidState, "Auth token chưa cấu hình")
	}
	now := s.clock.Now()
	if err := s.authTokens.InvalidateUnused(ctx, userID, typ, now); err != nil {
		return "", err
	}
	raw, err := randomHex(32)
	if err != nil {
		return "", err
	}
	tok := &domain.AuthToken{
		ID:        s.ids.New(),
		UserID:    userID,
		Type:      typ,
		TokenHash: security.HashToken(raw),
		ExpiresAt: now.Add(ttl),
		CreatedAt: now,
	}
	if err := s.authTokens.Create(ctx, tok); err != nil {
		return "", err
	}
	return raw, nil
}

func (s *Service) consumeAuthToken(ctx context.Context, typ domain.AuthTokenType, raw string) (*domain.AuthToken, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil, domain.NewError(domain.ErrValidation, "Thiếu mã xác thực")
	}
	if s.authTokens == nil {
		return nil, domain.NewError(domain.ErrInvalidState, "Auth token chưa cấu hình")
	}
	now := s.clock.Now()
	tok, err := s.authTokens.FindValidByHash(ctx, typ, security.HashToken(raw), now)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return nil, domain.NewError(domain.ErrValidation, "Link hết hạn hoặc không hợp lệ")
		}
		return nil, err
	}
	if err := s.authTokens.MarkUsed(ctx, tok.ID, now); err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return nil, domain.NewError(domain.ErrValidation, "Link hết hạn hoặc không hợp lệ")
		}
		return nil, err
	}
	return tok, nil
}

func (s *Service) Login(ctx context.Context, in LoginInput, userAgent string) (*domain.User, string, string, error) {
	identifier := strings.TrimSpace(in.Identifier)
	password := in.Password
	if identifier == "" || password == "" {
		return nil, "", "", errBadCredentials
	}

	var (
		user *domain.User
		err  error
	)
	if strings.Contains(identifier, "@") {
		user, err = s.users.FindByEmail(ctx, identifier)
	} else {
		user, err = s.users.FindByUsername(ctx, identifier)
	}
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return nil, "", "", errBadCredentials
		}
		return nil, "", "", err
	}
	if user.PasswordHash == nil || *user.PasswordHash == "" {
		return nil, "", "", domain.NewError(domain.ErrUnauthenticated, "Tài khoản này đăng nhập bằng Google")
	}
	ok, err := security.VerifyPassword(*user.PasswordHash, password)
	if err != nil || !ok {
		return nil, "", "", errBadCredentials
	}
	if user.BannedAt != nil {
		return nil, "", "", errAccountLocked
	}
	access, refresh, err := s.issueSession(ctx, user.ID, userAgent)
	if err != nil {
		return nil, "", "", err
	}
	return user, access, refresh, nil
}

func (s *Service) ensureEmailFree(ctx context.Context, email string) error {
	existing, err := s.users.FindByEmail(ctx, email)
	if errors.Is(err, domain.ErrNotFound) {
		return nil
	}
	if err != nil {
		return err
	}
	if existing.GoogleID != nil && existing.PasswordHash == nil {
		return domain.NewError(domain.ErrConflict, "Email đã được dùng. Đăng nhập bằng Google")
	}
	return domain.NewError(domain.ErrConflict, "Email đã được dùng")
}

func (s *Service) conflictOnCreate(ctx context.Context, email, username string) error {
	if err := s.ensureEmailFree(ctx, email); err != nil {
		return err
	}
	if _, err := s.users.FindByUsername(ctx, username); err == nil {
		return domain.NewError(domain.ErrConflict, "Tên đăng nhập đã được dùng")
	} else if !errors.Is(err, domain.ErrNotFound) {
		return err
	}
	return domain.NewError(domain.ErrConflict, "Email hoặc tên đăng nhập đã được dùng")
}

func normalizeRegister(in RegisterInput) (RegisterInput, error) {
	name := strings.TrimSpace(in.Name)
	if n := utf8.RuneCountInString(name); n < 2 || n > 80 {
		return RegisterInput{}, domain.NewError(domain.ErrValidation, "Nhập tên hiển thị")
	}
	email, err := parseEmail(in.Email)
	if err != nil {
		return RegisterInput{}, err
	}
	username := strings.TrimSpace(in.Username)
	if !usernameRe.MatchString(username) {
		return RegisterInput{}, domain.NewError(domain.ErrValidation, "Tên đăng nhập 3–24 ký tự, chỉ chữ, số, dấu chấm hoặc gạch dưới")
	}
	if len(in.Password) < 8 || len(in.Password) > 128 {
		return RegisterInput{}, domain.NewError(domain.ErrValidation, "Mật khẩu tối thiểu 8 ký tự")
	}
	return RegisterInput{
		Name:     name,
		Email:    email,
		Username: username,
		Password: in.Password,
	}, nil
}

func parseEmail(raw string) (string, error) {
	s := strings.TrimSpace(raw)
	if s == "" || strings.ContainsAny(s, "<>") {
		return "", domain.NewError(domain.ErrValidation, "Email không hợp lệ")
	}
	addr, err := mail.ParseAddress(s)
	if err != nil || !strings.EqualFold(addr.Address, s) {
		return "", domain.NewError(domain.ErrValidation, "Email không hợp lệ")
	}
	return strings.ToLower(addr.Address), nil
}

func (s *Service) upsertGoogleUser(ctx context.Context, p *security.GoogleProfile) (*domain.User, error) {
	if existing, err := s.users.FindByGoogleID(ctx, p.Sub); err == nil {
		changed := false
		if p.Name != "" && existing.Name != p.Name {
			existing.Name = p.Name
			changed = true
		}
		if p.Picture != "" {
			pic := p.Picture
			if existing.AvatarURL == nil || *existing.AvatarURL != pic {
				existing.AvatarURL = &pic
				changed = true
			}
		}
		if p.EmailVerified && existing.EmailVerifiedAt == nil {
			now := s.clock.Now()
			existing.EmailVerifiedAt = &now
			changed = true
		}
		if changed {
			if err := s.users.Update(ctx, existing); err != nil {
				return nil, err
			}
		}
		return existing, nil
	} else if !errors.Is(err, domain.ErrNotFound) {
		return nil, err
	}

	if existing, err := s.users.FindByEmail(ctx, p.Email); err == nil {
		if existing.GoogleID != nil && *existing.GoogleID != p.Sub {
			return nil, domain.NewError(domain.ErrConflict, "email_in_use")
		}
		if !p.EmailVerified {
			return nil, domain.NewError(domain.ErrConflict, "email_in_use")
		}
		gid := p.Sub
		existing.GoogleID = &gid
		if p.Name != "" {
			existing.Name = p.Name
		}
		if p.Picture != "" {
			pic := p.Picture
			existing.AvatarURL = &pic
		}
		if existing.EmailVerifiedAt == nil {
			now := s.clock.Now()
			existing.EmailVerifiedAt = &now
		}
		if err := s.users.Update(ctx, existing); err != nil {
			return nil, err
		}
		return existing, nil
	} else if !errors.Is(err, domain.ErrNotFound) {
		return nil, err
	}

	now := s.clock.Now()
	user := &domain.User{
		ID:        s.ids.New(),
		Email:     strings.ToLower(strings.TrimSpace(p.Email)),
		GoogleID:  strPtr(p.Sub),
		Name:      displayName(p.Name, p.Email),
		CreatedAt: now,
		UpdatedAt: now,
	}
	if p.Picture != "" {
		pic := p.Picture
		user.AvatarURL = &pic
	}
	if p.EmailVerified {
		user.EmailVerifiedAt = &now
	}
	username, err := s.uniqueUsername(ctx, p.Email)
	if err != nil {
		return nil, err
	}
	user.Username = username
	if err := s.users.Create(ctx, user); err != nil {
		return nil, err
	}
	return user, nil
}

func (s *Service) uniqueUsername(ctx context.Context, email string) (string, error) {
	base := usernameFromEmail(email)
	candidate := base
	for i := 0; i < 8; i++ {
		_, err := s.users.FindByUsername(ctx, candidate)
		if errors.Is(err, domain.ErrNotFound) {
			return candidate, nil
		}
		if err != nil {
			return "", err
		}
		suffix, err := randomHex(3)
		if err != nil {
			return "", err
		}
		candidate = trimBase(base, 20) + "_" + suffix
	}
	return "", fmt.Errorf("generate unique username")
}

func (s *Service) issueSession(ctx context.Context, userID, userAgent string) (access, refresh string, err error) {
	now := s.clock.Now()
	access, err = s.tokens.SignAccess(userID, now)
	if err != nil {
		return "", "", err
	}
	refreshID := s.ids.New()
	refresh, err = s.tokens.SignRefresh(userID, refreshID, now)
	if err != nil {
		return "", "", err
	}
	var ua *string
	if strings.TrimSpace(userAgent) != "" {
		v := userAgent
		if len(v) > 512 {
			v = v[:512]
		}
		ua = &v
	}
	err = s.refresh.Create(ctx, &domain.RefreshToken{
		ID:        refreshID,
		UserID:    userID,
		TokenHash: security.HashToken(refresh),
		ExpiresAt: now.Add(s.tokens.RefreshTTL),
		UserAgent: ua,
		CreatedAt: now,
	})
	return access, refresh, err
}

func displayName(name, email string) string {
	name = strings.TrimSpace(name)
	if name != "" {
		return name
	}
	local, _, _ := strings.Cut(email, "@")
	if local != "" {
		return local
	}
	return "ChiaLẹ"
}

func usernameFromEmail(email string) string {
	local, _, _ := strings.Cut(strings.ToLower(email), "@")
	var b strings.Builder
	for _, r := range local {
		if unicode.IsLetter(r) || unicode.IsDigit(r) || r == '.' || r == '_' {
			b.WriteRune(r)
		}
	}
	s := strings.Trim(b.String(), "._")
	if len(s) < 3 {
		s = "user" + s
	}
	return trimBase(s, 24)
}

func trimBase(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n]
}

func strPtr(s string) *string { return &s }

func randomHex(n int) (string, error) {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func OAuthErrorQuery(code string) string {
	return "error=" + url.QueryEscape(code)
}
