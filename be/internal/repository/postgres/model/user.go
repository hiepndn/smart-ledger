package model

import "time"

type User struct {
	ID                        string     `gorm:"type:text;primaryKey"`
	Email                     string     `gorm:"type:text;not null"` // unique via lower(email) in extra.sql
	Username                  string     `gorm:"type:text;not null"` // unique via lower(username) in extra.sql
	PasswordHash              *string    `gorm:"type:text;check:chk_users_auth,password_hash IS NOT NULL OR google_id IS NOT NULL"`
	GoogleID                  *string    `gorm:"type:text;uniqueIndex"`
	Name                      string     `gorm:"type:text;not null"`
	AvatarURL                 *string    `gorm:"type:text"`
	BankBin                   *string    `gorm:"type:text"`
	AccountNo                 *string    `gorm:"type:text"`
	AccountName               *string    `gorm:"type:text"`
	QRFileID                  *string    `gorm:"type:text"` // FK added in db/schema/extra.sql (circular with storage_files)
	EmailVerifiedAt           *time.Time `gorm:"type:timestamptz"`
	DebtReminderIntervalHours int        `gorm:"type:integer;not null;default:0"`
	DebtReminderLastAt        *time.Time `gorm:"type:timestamptz"`
	IsAdmin                   bool       `gorm:"type:boolean;not null;default:false;index"`
	BannedAt                  *time.Time `gorm:"type:timestamptz"`
	CreatedAt                 time.Time  `gorm:"type:timestamptz;not null;default:now()"`
	UpdatedAt                 time.Time  `gorm:"type:timestamptz;not null;default:now()"`
}

func (User) TableName() string { return "users" }
