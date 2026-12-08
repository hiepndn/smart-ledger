package domain

import "time"

type SplitType string

const (
	SplitTypeEqual     SplitType = "EQUAL"
	SplitTypePercent   SplitType = "PERCENT"
	SplitTypeExact     SplitType = "EXACT"
	SplitTypeCarryOver SplitType = "CARRY_OVER"
)

type Expense struct {
	ID             string
	SessionID      string
	PaidByMemberID string
	Title          string
	Amount         Money
	SplitType      SplitType
	ReceiptFileID  *string
	CreatedAt      time.Time
	UpdatedAt      time.Time
	DeletedAt      *time.Time
	Splits         []ExpenseSplit
}

type ExpenseSplit struct {
	ID         string
	ExpenseID  string
	MemberID   string
	ShareValue *BasisPoints // % as basis points, or exact display value metadata
	OwedAmount Money
}
