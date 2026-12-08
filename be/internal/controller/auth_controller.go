package controller

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"path"
	"strings"
	"time"

	"smartsplit/internal/controller/dto"
	"smartsplit/internal/domain"
	"smartsplit/internal/httpx"
	"smartsplit/internal/infra/security"
	"smartsplit/internal/middleware"
	"smartsplit/internal/usecase/auth"
)

const (
	oauthStateCookie    = "oauth_state"
	oauthVerifierCookie = "oauth_verifier"
	oauthCookieTTL      = 10 * time.Minute
	maxQRUploadBytes    = 2 * 1024 * 1024
)

type AuthController struct {
	svc     *auth.Service
	cookies security.CookieSettings
	access  time.Duration
	refresh time.Duration
}

func NewAuthController(svc *auth.Service, cookies security.CookieSettings, accessTTL, refreshTTL time.Duration) *AuthController {
	return &AuthController{svc: svc, cookies: cookies, access: accessTTL, refresh: refreshTTL}
}

func (c *AuthController) meDTO(r *http.Request, user *domain.User) dto.MeResponse {
	qrURL, _ := c.svc.QRURL(r.Context(), user)
	return dto.MeFromUser(user, qrURL)
}

func (c *AuthController) Me(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	user, err := c.svc.Me(r.Context(), userID)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, c.meDTO(r, user))
}

func (c *AuthController) UpdateProfile(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	var req dto.UpdateProfileRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	user, err := c.svc.UpdateProfile(r.Context(), userID, auth.UpdateProfileInput{
		Name:                      req.Name,
		BankBin:                   req.BankBin,
		AccountNo:                 req.AccountNo,
		AccountName:               req.AccountName,
		DebtReminderIntervalHours: req.DebtReminderIntervalHours,
	})
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, c.meDTO(r, user))
}

func (c *AuthController) ChangePassword(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	var req dto.ChangePasswordRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	if err := c.svc.ChangePassword(r.Context(), userID, auth.ChangePasswordInput{
		CurrentPassword: req.CurrentPassword,
		NewPassword:     req.NewPassword,
	}); err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.MessageResponse{Message: "Đã đổi mật khẩu"})
}

func (c *AuthController) ForgotPassword(w http.ResponseWriter, r *http.Request) {
	var req dto.ForgotPasswordRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	if err := c.svc.RequestPasswordReset(r.Context(), req.Email); err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.MessageResponse{
		Message: "Nếu email tồn tại, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu.",
	})
}

func (c *AuthController) ResetPassword(w http.ResponseWriter, r *http.Request) {
	var req dto.ResetPasswordRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	if err := c.svc.ResetPassword(r.Context(), req.Token, req.Password); err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.MessageResponse{Message: "Đã đặt lại mật khẩu. Đăng nhập với mật khẩu mới."})
}

func (c *AuthController) VerifyEmail(w http.ResponseWriter, r *http.Request) {
	var req dto.VerifyEmailRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	if err := c.svc.VerifyEmail(r.Context(), req.Token); err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.MessageResponse{Message: "Email đã được xác thực."})
}

func (c *AuthController) ResendVerification(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	if err := c.svc.ResendVerification(r.Context(), userID); err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.MessageResponse{Message: "Đã gửi lại email xác thực."})
}

func (c *AuthController) UploadQR(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	if err := r.ParseMultipartForm(maxQRUploadBytes + 64*1024); err != nil {
		httpx.Error(w, domain.NewError(domain.ErrValidation, "Không đọc được file tải lên"))
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		httpx.Error(w, domain.NewError(domain.ErrValidation, "Chọn ảnh QR để tải lên"))
		return
	}
	defer file.Close()

	mime := header.Header.Get("Content-Type")
	if mime == "" || mime == "application/octet-stream" {
		mime = sniffImageMIME(header.Filename)
	}
	ext := strings.ToLower(path.Ext(header.Filename))
	switch ext {
	case ".jpg", ".jpeg", ".png", ".webp":
	default:
		ext = extFromMIME(mime)
	}
	limited := io.LimitReader(file, maxQRUploadBytes+1)
	data, err := io.ReadAll(limited)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	if int64(len(data)) > maxQRUploadBytes {
		httpx.Error(w, domain.NewError(domain.ErrValidation, "Ảnh QR tối đa 2MB"))
		return
	}
	user, _, err := c.svc.UploadPersonalQR(r.Context(), userID, mime, ext, int64(len(data)), bytes.NewReader(data))
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, c.meDTO(r, user))
}

func sniffImageMIME(filename string) string {
	switch strings.ToLower(path.Ext(filename)) {
	case ".png":
		return "image/png"
	case ".webp":
		return "image/webp"
	default:
		return "image/jpeg"
	}
}

func extFromMIME(mime string) string {
	switch mime {
	case "image/png":
		return ".png"
	case "image/webp":
		return ".webp"
	default:
		return ".jpg"
	}
}

func (c *AuthController) Register(w http.ResponseWriter, r *http.Request) {
	var req dto.RegisterRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	user, access, refresh, err := c.svc.Register(r.Context(), auth.RegisterInput{
		Name:     req.Name,
		Email:    req.Email,
		Username: req.Username,
		Password: req.Password,
	}, r.UserAgent())
	if err != nil {
		httpx.Error(w, err)
		return
	}
	c.setSession(w, access, refresh)
	me := c.meDTO(r, user)
	me.AccessToken = access
	me.RefreshToken = refresh
	httpx.JSON(w, http.StatusCreated, me)
}

func (c *AuthController) Login(w http.ResponseWriter, r *http.Request) {
	var req dto.LoginRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	user, access, refresh, err := c.svc.Login(r.Context(), auth.LoginInput{
		Identifier: req.Identifier,
		Password:   req.Password,
	}, r.UserAgent())
	if err != nil {
		httpx.Error(w, err)
		return
	}
	c.setSession(w, access, refresh)
	me := c.meDTO(r, user)
	me.AccessToken = access
	me.RefreshToken = refresh
	httpx.JSON(w, http.StatusOK, me)
}

func (c *AuthController) readRefreshToken(r *http.Request) string {
	if cookie, err := r.Cookie(security.RefreshCookie); err == nil && cookie.Value != "" {
		return cookie.Value
	}
	var req dto.RefreshRequest
	body, err := io.ReadAll(io.LimitReader(r.Body, 8<<10))
	if err != nil || len(bytes.TrimSpace(body)) == 0 {
		return ""
	}
	if json.Unmarshal(body, &req) != nil {
		return ""
	}
	return strings.TrimSpace(req.RefreshToken)
}

func (c *AuthController) Refresh(w http.ResponseWriter, r *http.Request) {
	raw := c.readRefreshToken(r)
	if raw == "" {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	access, refresh, err := c.svc.Refresh(r.Context(), raw, r.UserAgent())
	if err != nil {
		// Only drop access. Clearing refresh here races with a concurrent successful
		// refresh (PWA cold start) and can wipe the newly issued refresh cookie.
		c.cookies.Clear(w, security.AccessCookie, "/")
		httpx.Error(w, err)
		return
	}
	c.setSession(w, access, refresh)
	httpx.JSON(w, http.StatusOK, dto.RefreshResponse{
		Message:      "ok",
		AccessToken:  access,
		RefreshToken: refresh,
	})
}

func (c *AuthController) Logout(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie(security.RefreshCookie); err == nil {
		c.svc.RevokeRefresh(r.Context(), cookie.Value)
	}
	var req dto.RefreshRequest
	if body, err := io.ReadAll(io.LimitReader(r.Body, 8<<10)); err == nil && len(bytes.TrimSpace(body)) > 0 {
		if json.Unmarshal(body, &req) == nil && req.RefreshToken != "" {
			c.svc.RevokeRefresh(r.Context(), req.RefreshToken)
		}
	}
	c.cookies.Clear(w, security.AccessCookie, "/")
	c.cookies.Clear(w, security.RefreshCookie, "/")
	c.cookies.ClearReadable(w, security.CSRFCookie, "/")
	httpx.JSON(w, http.StatusOK, dto.MessageResponse{Message: "ok"})
}

func (c *AuthController) GoogleStart(w http.ResponseWriter, r *http.Request) {
	if !c.svc.GoogleEnabled() {
		http.Redirect(w, r, c.svc.LoginRedirect(auth.OAuthErrorQuery("google_not_configured")), http.StatusFound)
		return
	}
	authURL, state, verifier, err := c.svc.BeginGoogle()
	if err != nil {
		http.Redirect(w, r, c.svc.LoginRedirect(auth.OAuthErrorQuery("google_failed")), http.StatusFound)
		return
	}
	c.cookies.Set(w, oauthStateCookie, state, oauthCookieTTL, "/auth")
	c.cookies.Set(w, oauthVerifierCookie, verifier, oauthCookieTTL, "/auth")
	http.Redirect(w, r, authURL, http.StatusFound)
}

func (c *AuthController) GoogleCallback(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	if q.Get("error") != "" {
		c.clearOAuthCookies(w)
		http.Redirect(w, r, c.svc.LoginRedirect(auth.OAuthErrorQuery("google_denied")), http.StatusFound)
		return
	}

	stateCookie, err := r.Cookie(oauthStateCookie)
	verifierCookie, verr := r.Cookie(oauthVerifierCookie)
	if err != nil || verr != nil || stateCookie.Value == "" || stateCookie.Value != q.Get("state") {
		c.clearOAuthCookies(w)
		http.Redirect(w, r, c.svc.LoginRedirect(auth.OAuthErrorQuery("google_invalid_state")), http.StatusFound)
		return
	}

	_, access, refresh, err := c.svc.CompleteGoogle(r.Context(), q.Get("code"), verifierCookie.Value, r.UserAgent())
	c.clearOAuthCookies(w)
	if err != nil {
		http.Redirect(w, r, c.svc.LoginRedirect(auth.OAuthErrorQuery(oauthFailCode(err))), http.StatusFound)
		return
	}

	c.setSession(w, access, refresh)
	http.Redirect(w, r, c.svc.HomeRedirect(), http.StatusFound)
}

func (c *AuthController) setSession(w http.ResponseWriter, access, refresh string) {
	c.cookies.Set(w, security.AccessCookie, access, c.access, "/")
	c.cookies.Set(w, security.RefreshCookie, refresh, c.refresh, "/")
	if token, err := security.NewCSRFToken(); err == nil {
		c.cookies.SetReadable(w, security.CSRFCookie, token, c.refresh, "/")
	}
}

func (c *AuthController) clearOAuthCookies(w http.ResponseWriter) {
	c.cookies.Clear(w, oauthStateCookie, "/auth")
	c.cookies.Clear(w, oauthVerifierCookie, "/auth")
}

func oauthFailCode(err error) string {
	var de *domain.Error
	if errors.As(err, &de) && de.Message == "email_in_use" {
		return "email_in_use"
	}
	return "google_failed"
}
