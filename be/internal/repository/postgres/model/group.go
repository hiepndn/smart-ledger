package model

import "time"

type Group struct {
	ID               string     `gorm:"type:text;primaryKey"`
	Name             string     `gorm:"type:text;not null"`
	InviteCode       string     `gorm:"type:text;uniqueIndex;not null"`
	RoundingUnit     int        `gorm:"type:integer;not null;default:1;check:rounding_unit > 0"`
	OptimizationMode string     `gorm:"type:text;not null;default:MAX_ONE_PER_PERSON;check:optimization_mode IN ('ONE_HUB','MIN_TX','MAX_ONE_PER_PERSON')"`
	CreatedByID      string     `gorm:"type:text;not null;index"`
	CreatedAt        time.Time  `gorm:"type:timestamptz;not null;default:now()"`
	UpdatedAt        time.Time  `gorm:"type:timestamptz;not null;default:now()"`
	DeletedAt        *time.Time `gorm:"type:timestamptz;index"`

	CreatedBy User          `gorm:"foreignKey:CreatedByID;constraint:OnUpdate:CASCADE,OnDelete:RESTRICT"`
	Members   []GroupMember `gorm:"foreignKey:GroupID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE"`
}

func (Group) TableName() string { return "groups" }

type GroupMember struct {
	ID               string     `gorm:"type:text;primaryKey"`
	GroupID          string     `gorm:"type:text;not null;index"`
	UserID           string     `gorm:"type:text;not null;index"` // unique (group_id,user_id) where active in extra.sql
	Nickname         string     `gorm:"type:text;not null"`
	Role             string     `gorm:"type:text;not null;default:MEMBER;check:role IN ('ADMIN','MEMBER')"`
	Status           string     `gorm:"type:text;not null;default:ACTIVE;check:status IN ('ACTIVE','PENDING')"`
	OverrideBankBin  *string    `gorm:"type:text"`
	OverrideAccNo    *string    `gorm:"type:text"`
	OverrideQRFileID *string    `gorm:"type:text"` // FK in extra.sql
	CreatedAt        time.Time  `gorm:"type:timestamptz;not null;default:now()"`
	DeletedAt        *time.Time `gorm:"type:timestamptz;index"`

	Group Group `gorm:"foreignKey:GroupID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE"`
	User  User  `gorm:"foreignKey:UserID;constraint:OnUpdate:CASCADE,OnDelete:RESTRICT"`
}

func (GroupMember) TableName() string { return "group_members" }
