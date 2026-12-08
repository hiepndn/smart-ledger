package dto

import "smartsplit/internal/domain"

type RegisterRequest struct {
	Name     string `json:"name"`
	Email    string `json:"email"`
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginRequest struct {
	Identifier string `json:"identifier"`
	Password   string `json:"password"`
}

type UpdateProfileRequest struct {
	Name                      string  `json:"name"`
	BankBin                   *string `json:"bankBin"`
	AccountNo                 *string `json:"accountNo"`
	AccountName               *string `json:"accountName"`
	DebtReminderIntervalHours *int    `json:"debtReminderIntervalHours"`
}

type ChangePasswordRequest struct {
	CurrentPassword string `json:"currentPassword"`
	NewPassword     string `json:"newPassword"`
}

type ForgotPasswordRequest struct {
	Email string `json:"email"`
}

type ResetPasswordRequest struct {
	Token    string `json:"token"`
	Password string `json:"password"`
}

type VerifyEmailRequest struct {
	Token string `json:"token"`
}

type RefreshRequest struct {
	RefreshToken string `json:"refreshToken"`
}

type RefreshResponse struct {
	Message      string `json:"message"`
	AccessToken  string `json:"accessToken,omitempty"`
	RefreshToken string `json:"refreshToken,omitempty"`
}

type MeResponse struct {
	ID                        string  `json:"id"`
	Email                     string  `json:"email"`
	Username                  string  `json:"username"`
	Name                      string  `json:"name"`
	AvatarURL                 *string `json:"avatarUrl"`
	BankBin                   *string `json:"bankBin"`
	AccountNo                 *string `json:"accountNo"`
	AccountName               *string `json:"accountName"`
	HasPassword               bool    `json:"hasPassword"`
	EmailVerified             bool    `json:"emailVerified"`
	DebtReminderIntervalHours int     `json:"debtReminderIntervalHours"`
	QRURL                     *string `json:"qrUrl"`
	IsAdmin                   bool    `json:"isAdmin"`
	// Returned on login/register so the PWA can persist across iOS process kills
	// (HttpOnly cookies are often dropped when the Home Screen app is swiped away).
	AccessToken  string `json:"accessToken,omitempty"`
	RefreshToken string `json:"refreshToken,omitempty"`
}

func MeFromUser(user *domain.User, qrURL string) MeResponse {
	out := MeResponse{
		ID:                        user.ID,
		Email:                     user.Email,
		Username:                  user.Username,
		Name:                      user.Name,
		AvatarURL:                 user.AvatarURL,
		BankBin:                   user.BankBin,
		AccountNo:                 user.AccountNo,
		AccountName:               user.AccountName,
		HasPassword:               user.PasswordHash != nil && *user.PasswordHash != "",
		EmailVerified:             user.EmailVerifiedAt != nil,
		DebtReminderIntervalHours: user.DebtReminderIntervalHours,
		IsAdmin:                   user.IsAdmin,
	}
	if qrURL != "" {
		out.QRURL = &qrURL
	}
	return out
}
