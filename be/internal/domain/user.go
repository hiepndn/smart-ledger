package domain

import "time"

type User struct {
	ID                        string
	Email                     string
	Username                  string
	PasswordHash              *string
	GoogleID                  *string
	Name                      string
	AvatarURL                 *string
	BankBin                   *string
	AccountNo                 *string
	AccountName               *string
	QRFileID                  *string
	EmailVerifiedAt           *time.Time
	DebtReminderIntervalHours int // 0=off, 24/72/168
	DebtReminderLastAt        *time.Time
	IsAdmin                   bool
	BannedAt                  *time.Time
	CreatedAt                 time.Time
	UpdatedAt                 time.Time
}
