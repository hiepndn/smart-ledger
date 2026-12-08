package domain

import "time"

type SessionStatus string

const (
	SessionStatusOpen     SessionStatus = "OPEN"
	SessionStatusSettling SessionStatus = "SETTLING"
	SessionStatusArchived SessionStatus = "ARCHIVED"
)

type OptimizationMode string

const (
	OptimizationModeOneHub          OptimizationMode = "ONE_HUB"
	OptimizationModeMinTx           OptimizationMode = "MIN_TX"
	OptimizationModeMaxOnePerPerson OptimizationMode = "MAX_ONE_PER_PERSON"
)

type Session struct {
	ID               string
	GroupID          string
	Title            string
	SessionDate      time.Time
	Status           SessionStatus
	OptimizationMode OptimizationMode
	CreatedAt        time.Time
	UpdatedAt        time.Time
	DeletedAt        *time.Time
}

type SessionListItem struct {
	Session
	ExpenseCount int
	TotalAmount  int64
	PreviewTitle string
}
