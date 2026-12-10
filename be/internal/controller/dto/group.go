package dto

import "smartsplit/internal/domain"

type CreateGroupRequest struct {
	Name         string `json:"name"`
	RoundingUnit int    `json:"roundingUnit"`
}

type GroupResponse struct {
	ID               string `json:"id"`
	Name             string `json:"name"`
	InviteCode       string `json:"inviteCode"`
	RoundingUnit     int    `json:"roundingUnit"`
	OptimizationMode string `json:"optimizationMode"`
	MemberCount      int    `json:"memberCount"`
	SessionCount     int    `json:"sessionCount"`
	NetMinor         int64  `json:"netMinor"`
}

type GroupListResponse struct {
	Groups []GroupResponse `json:"groups"`
}

func GroupFromListItem(item domain.GroupListItem) GroupResponse {
	mode := item.Group.OptimizationMode
	if mode == "" {
		mode = domain.OptimizationModeMaxOnePerPerson
	}
	return GroupResponse{
		ID:               item.Group.ID,
		Name:             item.Group.Name,
		InviteCode:       item.Group.InviteCode,
		RoundingUnit:     item.Group.RoundingUnit,
		OptimizationMode: string(mode),
		MemberCount:      item.MemberCount,
		SessionCount:     item.SessionCount,
		NetMinor:         item.NetMinor,
	}
}
