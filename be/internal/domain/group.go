package domain

import "time"

type MemberRole string

const (
	MemberRoleAdmin  MemberRole = "ADMIN"
	MemberRoleMember MemberRole = "MEMBER"
)

type MemberStatus string

const (
	MemberStatusActive  MemberStatus = "ACTIVE"
	MemberStatusPending MemberStatus = "PENDING"
)

func (s MemberStatus) IsActive() bool {
	return s != MemberStatusPending
}

type Group struct {
	ID               string
	Name             string
	InviteCode       string
	RoundingUnit     int
	OptimizationMode OptimizationMode
	CreatedByID      string
	CreatedAt        time.Time
	UpdatedAt        time.Time
	DeletedAt        *time.Time
}

type GroupListItem struct {
	Group        Group
	MemberCount  int
	SessionCount int
	// NetMinor: pending settlement position for the listing user in this group.
	// >0 cần nhận, <0 cần trả, 0 đã xong (chỉ buổi chưa ARCHIVED).
	NetMinor int64
}

type GroupMember struct {
	ID               string
	GroupID          string
	UserID           string
	Nickname         string
	Role             MemberRole
	Status           MemberStatus
	OverrideBankBin  *string
	OverrideAccNo    *string
	OverrideQRFileID *string
	CreatedAt        time.Time
	DeletedAt        *time.Time
}

func (m GroupMember) IsActive() bool {
	return m.Status.IsActive()
}

// MemberProfile is a group member with optional linked user payment details.
type MemberProfile struct {
	GroupMember
	UserName    *string
	AvatarURL   *string
	BankBin     *string
	AccountNo   *string
	AccountName *string
	QRFileID    *string
	QRObjectKey *string
}
