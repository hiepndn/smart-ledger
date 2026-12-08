package model

import (
	"time"

	"gorm.io/datatypes"
)

type AuditLog struct {
	ID        string         `gorm:"type:text;primaryKey"`
	Entity    string         `gorm:"type:text;not null;index"`
	EntityID  string         `gorm:"type:text;not null;index"`
	ActorID   string         `gorm:"type:text;not null;index"`
	Action    string         `gorm:"type:text;not null;check:action IN ('CREATE','UPDATE','DELETE','REOPEN')"`
	Diff      datatypes.JSON `gorm:"type:jsonb"`
	CreatedAt time.Time      `gorm:"type:timestamptz;not null;default:now();index"`

	Actor User `gorm:"foreignKey:ActorID;constraint:OnUpdate:CASCADE,OnDelete:RESTRICT"`
}

func (AuditLog) TableName() string { return "audit_logs" }
