package model

import (
	"time"

	"gorm.io/datatypes"
)

type Notification struct {
	ID        string         `gorm:"type:text;primaryKey"`
	UserID    string         `gorm:"type:text;not null;index:idx_notifications_user_read_created"`
	Type      string         `gorm:"type:text;not null"`
	Payload   datatypes.JSON `gorm:"type:jsonb;not null"`
	ReadAt    *time.Time     `gorm:"type:timestamptz;index:idx_notifications_user_read_created"`
	CreatedAt time.Time      `gorm:"type:timestamptz;not null;default:now();index:idx_notifications_user_read_created"`

	User User `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE"`
}

func (Notification) TableName() string { return "notifications" }

type PushSubscription struct {
	ID         string     `gorm:"type:text;primaryKey"`
	UserID     string     `gorm:"type:text;not null;index"`
	Endpoint   string     `gorm:"type:text;uniqueIndex;not null"`
	P256dh     string     `gorm:"type:text;not null"`
	Auth       string     `gorm:"type:text;not null"`
	UserAgent  *string    `gorm:"type:text"`
	CreatedAt  time.Time  `gorm:"type:timestamptz;not null;default:now()"`
	LastUsedAt *time.Time `gorm:"type:timestamptz"`

	User User `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE"`
}

func (PushSubscription) TableName() string { return "push_subscriptions" }
