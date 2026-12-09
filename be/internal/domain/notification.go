package domain

import "time"

type NotificationType string

const (
	NotificationTypeExpenseAdded     NotificationType = "EXPENSE_ADDED"
	NotificationTypeSessionSettling  NotificationType = "SESSION_SETTLING"
	NotificationTypeSettlementPaid   NotificationType = "SETTLEMENT_CONFIRMED"
	NotificationTypeDebtReminder     NotificationType = "DEBT_REMINDER"
	NotificationTypeMemberJoined     NotificationType = "MEMBER_JOINED"
	NotificationTypeGroupInvite      NotificationType = "GROUP_INVITE"
	NotificationTypeMention          NotificationType = "MENTION"
)

type Notification struct {
	ID        string
	UserID    string
	Type      NotificationType
	Payload   map[string]any
	ReadAt    *time.Time
	CreatedAt time.Time
}

type PushSubscription struct {
	ID         string
	UserID     string
	Endpoint   string
	P256dh     string
	Auth       string
	UserAgent  *string
	CreatedAt  time.Time
	LastUsedAt *time.Time
}

// PendingDebt is a PENDING settlement the user still owes.
type PendingDebt struct {
	FromUserID   string
	ToNickname   string
	Amount       int64
	SessionID    string
	SessionTitle string
	GroupID      string
	GroupName    string
}
