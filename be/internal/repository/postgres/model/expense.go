package model

import "time"

type Expense struct {
	ID             string     `gorm:"type:text;primaryKey"`
	SessionID      string     `gorm:"type:text;not null;index"`
	PaidByMemberID string     `gorm:"type:text;not null;index"`
	Title          string     `gorm:"type:text;not null"`
	Amount         int64      `gorm:"type:bigint;not null;check:amount > 0"`
	SplitType      string     `gorm:"type:text;not null;check:split_type IN ('EQUAL','PERCENT','EXACT','SHARES','CARRY_OVER')"`
	ReceiptFileID  *string    `gorm:"type:text"`
	CreatedAt      time.Time  `gorm:"type:timestamptz;not null;default:now()"`
	UpdatedAt      time.Time  `gorm:"type:timestamptz;not null;default:now()"`
	DeletedAt      *time.Time `gorm:"type:timestamptz;index"`

	Session        Session      `gorm:"foreignKey:SessionID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE"`
	PaidByMember   GroupMember  `gorm:"foreignKey:PaidByMemberID;constraint:OnUpdate:CASCADE,OnDelete:RESTRICT"`
	ReceiptFile    *StorageFile `gorm:"foreignKey:ReceiptFileID;constraint:OnUpdate:CASCADE,OnDelete:SET NULL"`
	Splits         []ExpenseSplit `gorm:"foreignKey:ExpenseID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE"`
}

func (Expense) TableName() string { return "expenses" }

type ExpenseSplit struct {
	ID         string `gorm:"type:text;primaryKey"`
	ExpenseID  string `gorm:"type:text;not null;uniqueIndex:idx_expense_splits_expense_member;index"`
	MemberID   string `gorm:"type:text;not null;uniqueIndex:idx_expense_splits_expense_member;index"`
	ShareValue *int32 `gorm:"type:int"` // basis points or exact metadata
	OwedAmount int64  `gorm:"type:bigint;not null;check:owed_amount >= 0"`

	Expense Expense     `gorm:"foreignKey:ExpenseID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE"`
	Member  GroupMember `gorm:"foreignKey:MemberID;constraint:OnUpdate:CASCADE,OnDelete:RESTRICT"`
}

func (ExpenseSplit) TableName() string { return "expense_splits" }
