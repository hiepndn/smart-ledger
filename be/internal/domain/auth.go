package domain

import "time"

type RefreshToken struct {
	ID        string
	UserID    string
	TokenHash string
	ExpiresAt time.Time
	RevokedAt *time.Time
	UserAgent *string
	CreatedAt time.Time
}

type AuthTokenType string

const (
	AuthTokenEmailVerify   AuthTokenType = "EMAIL_VERIFY"
	AuthTokenPasswordReset AuthTokenType = "PASSWORD_RESET"
)

type AuthToken struct {
	ID        string
	UserID    string
	Type      AuthTokenType
	TokenHash string
	ExpiresAt time.Time
	UsedAt    *time.Time
	CreatedAt time.Time
}

type AuditAction string

const (
	AuditActionCreate AuditAction = "CREATE"
	AuditActionUpdate AuditAction = "UPDATE"
	AuditActionDelete AuditAction = "DELETE"
	AuditActionReopen AuditAction = "REOPEN"
)

const (
	AuditEntityExpense    = "Expense"
	AuditEntitySession    = "Session"
	AuditEntitySettlement = "Settlement"
)

type AuditLog struct {
	ID        string
	Entity    string
	EntityID  string
	ActorID   string
	Action    AuditAction
	Diff      map[string]any
	CreatedAt time.Time
}
