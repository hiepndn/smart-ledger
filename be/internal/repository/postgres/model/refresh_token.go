package model

import "time"

type RefreshToken struct {
	ID        string     `gorm:"type:text;primaryKey"`
	UserID    string     `gorm:"type:text;not null;index"`
	TokenHash string     `gorm:"type:text;uniqueIndex;not null"`
	ExpiresAt time.Time  `gorm:"type:timestamptz;not null;index"`
	RevokedAt *time.Time `gorm:"type:timestamptz"`
	UserAgent *string    `gorm:"type:text"`
	CreatedAt time.Time  `gorm:"type:timestamptz;not null;default:now()"`

	User User `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE"`
}

func (RefreshToken) TableName() string { return "refresh_tokens" }
