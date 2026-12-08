package model

import "time"

type AuthToken struct {
	ID        string     `gorm:"type:text;primaryKey"`
	UserID    string     `gorm:"type:text;not null;index"`
	Type      string     `gorm:"type:text;not null;check:type IN ('EMAIL_VERIFY','PASSWORD_RESET')"`
	TokenHash string     `gorm:"type:text;uniqueIndex;not null"`
	ExpiresAt time.Time  `gorm:"type:timestamptz;not null;index"`
	UsedAt    *time.Time `gorm:"type:timestamptz"`
	CreatedAt time.Time  `gorm:"type:timestamptz;not null;default:now()"`

	User User `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE"`
}

func (AuthToken) TableName() string { return "auth_tokens" }
