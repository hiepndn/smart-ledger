package dto

import "smartsplit/internal/domain"

type MemberResponse struct {
	ID          string  `json:"id"`
	UserID      string  `json:"userId"`
	Nickname    string  `json:"nickname"`
	Role        string  `json:"role"`
	Status      string  `json:"status"`
	IsMe        bool    `json:"isMe"`
	BankBin     *string `json:"bankBin"`
	AccountNo   *string `json:"accountNo"`
	AccountName *string `json:"accountName"`
	QRURL       *string `json:"qrUrl"`
}

type MemberListResponse struct {
	Members []MemberResponse `json:"members"`
}

type JoinGroupRequest struct {
	InviteCode string `json:"inviteCode"`
}

type AddMemberRequest struct {
	Username string `json:"username"`
}

type RenameGroupRequest struct {
	Name             string  `json:"name"`
	RoundingUnit     *int    `json:"roundingUnit"`
	OptimizationMode *string `json:"optimizationMode"`
}

func MemberFromProfile(p domain.MemberProfile, actorID string, qrURL string) MemberResponse {
	out := MemberResponse{
		ID:          p.ID,
		UserID:      p.UserID,
		Nickname:    p.Nickname,
		Role:        string(p.Role),
		Status:      string(p.Status),
		IsMe:        p.UserID == actorID,
		BankBin:     p.BankBin,
		AccountNo:   p.AccountNo,
		AccountName: p.AccountName,
	}
	if qrURL != "" {
		out.QRURL = &qrURL
	}
	return out
}
