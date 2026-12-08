package domain

import "time"

type SettlementStatus string

const (
	SettlementStatusPending    SettlementStatus = "PENDING"
	SettlementStatusConfirmed  SettlementStatus = "CONFIRMED"
	SettlementStatusRolledOver SettlementStatus = "ROLLED_OVER"
)

type Settlement struct {
	ID                  string
	SessionID           string
	FromMemberID        string
	ToMemberID          string
	Amount              Money
	Status              SettlementStatus
	ProofFileID         *string
	RolledIntoExpenseID *string
	ConfirmedAt         *time.Time
	CreatedAt           time.Time
	UpdatedAt           time.Time
}
