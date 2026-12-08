package model

import (
	"time"

	"gorm.io/datatypes"
)

type GroupMessage struct {
	ID        string         `gorm:"type:text;primaryKey"`
	GroupID   string         `gorm:"type:text;not null;index:idx_group_messages_group_created,priority:1"`
	MemberID  string         `gorm:"type:text;not null;index"`
	Body      string         `gorm:"type:text;not null"`
	Mentions  datatypes.JSON `gorm:"type:jsonb;not null"`
	CreatedAt time.Time      `gorm:"type:timestamptz;not null;default:now();index:idx_group_messages_group_created,priority:2,sort:desc"`

	Group  Group       `gorm:"foreignKey:GroupID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE"`
	Member GroupMember `gorm:"foreignKey:MemberID;constraint:OnUpdate:CASCADE,OnDelete:RESTRICT"`
}

func (GroupMessage) TableName() string { return "group_messages" }
