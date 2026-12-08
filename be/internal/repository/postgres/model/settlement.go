package model

import "time"

type Settlement struct {
	ID                  string     `gorm:"type:text;primaryKey"`
	SessionID           string     `gorm:"type:text;not null;index:idx_settlements_session_status"`
	FromMemberID        string     `gorm:"type:text;not null;index;check:chk_settlements_from_to,from_member_id <> to_member_id"`
	ToMemberID          string     `gorm:"type:text;not null;index:idx_settlements_to_status"`
	Amount              int64      `gorm:"type:bigint;not null;check:amount > 0"`
	Status              string     `gorm:"type:text;not null;default:PENDING;index:idx_settlements_session_status;index:idx_settlements_to_status;check:status IN ('PENDING','CONFIRMED','ROLLED_OVER')"`
	ProofFileID         *string    `gorm:"type:text"`
	RolledIntoExpenseID *string    `gorm:"type:text"`
	ConfirmedAt         *time.Time `gorm:"type:timestamptz"`
	CreatedAt           time.Time  `gorm:"type:timestamptz;not null;default:now()"`
	UpdatedAt           time.Time  `gorm:"type:timestamptz;not null;default:now()"`

	Session           Session      `gorm:"foreignKey:SessionID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE"`
	FromMember        GroupMember  `gorm:"foreignKey:FromMemberID;constraint:OnUpdate:CASCADE,OnDelete:RESTRICT"`
	ToMember          GroupMember  `gorm:"foreignKey:ToMemberID;constraint:OnUpdate:CASCADE,OnDelete:RESTRICT"`
	ProofFile         *StorageFile `gorm:"foreignKey:ProofFileID;constraint:OnUpdate:CASCADE,OnDelete:SET NULL"`
	RolledIntoExpense *Expense     `gorm:"foreignKey:RolledIntoExpenseID;constraint:OnUpdate:CASCADE,OnDelete:RESTRICT"`
}

func (Settlement) TableName() string { return "settlements" }
