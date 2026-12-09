package model

import "time"

type Session struct {
	ID               string     `gorm:"type:text;primaryKey"`
	GroupID          string     `gorm:"type:text;not null;index:idx_sessions_group_date"`
	Title            string     `gorm:"type:text;not null"`
	SessionDate      time.Time  `gorm:"type:timestamptz;not null;index:idx_sessions_group_date"`
	Status           string     `gorm:"type:text;not null;default:OPEN;check:status IN ('OPEN','SETTLING','ARCHIVED')"`
	OptimizationMode string     `gorm:"type:text;not null;default:MAX_ONE_PER_PERSON;check:optimization_mode IN ('ONE_HUB','MIN_TX','MAX_ONE_PER_PERSON')"`
	CreatedAt        time.Time  `gorm:"type:timestamptz;not null;default:now()"`
	UpdatedAt        time.Time  `gorm:"type:timestamptz;not null;default:now()"`
	DeletedAt        *time.Time `gorm:"type:timestamptz;index"`

	Group Group `gorm:"foreignKey:GroupID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE"`
}

func (Session) TableName() string { return "sessions" }
