package dto

import "smartsplit/internal/usecase/admin"

type AdminOverviewResponse struct {
	DAU                  int               `json:"dau"`
	DAUDeltaPct          *float64          `json:"dauDeltaPct"`
	Online               int               `json:"online"`
	ActiveGroups7d       int               `json:"activeGroups7d"`
	ActiveGroupsDeltaPct *float64          `json:"activeGroupsDeltaPct"`
	OptimizedValueToday  int64             `json:"optimizedValueToday"`
	ExpenseCountToday    int               `json:"expenseCountToday"`
	GroupCount           int               `json:"groupCount"`
	UserCount            int               `json:"userCount"`
	Traffic              []AdminTrafficDay `json:"traffic"`
	Groups               []AdminGroupRow   `json:"groups"`
	Users                []AdminUserRow    `json:"users"`
}

type AdminTrafficDay struct {
	Date     string `json:"date"`
	Label    string `json:"label"`
	Visitors int    `json:"visitors"`
	Expenses int    `json:"expenses"`
}

type AdminGroupRow struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	InviteCode  string `json:"inviteCode"`
	MemberCount int    `json:"memberCount"`
	Status      string `json:"status"`
}

type AdminUserRow struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Email      string `json:"email"`
	Username   string `json:"username"`
	IsAdmin    bool   `json:"isAdmin"`
	GroupCount int    `json:"groupCount"`
	Status     string `json:"status"`
}

type AdminGroupListResponse struct {
	Groups []AdminGroupRow `json:"groups"`
	Total  int             `json:"total"`
}

type AdminUserListResponse struct {
	Users []AdminUserRow `json:"users"`
	Total int            `json:"total"`
}

func AdminOverviewFrom(o *admin.Overview) AdminOverviewResponse {
	traffic := make([]AdminTrafficDay, 0, len(o.Traffic))
	for _, d := range o.Traffic {
		traffic = append(traffic, AdminTrafficDay{
			Date: d.Date, Label: d.Label, Visitors: d.Visitors, Expenses: d.Expenses,
		})
	}
	return AdminOverviewResponse{
		DAU:                  o.DAU,
		DAUDeltaPct:          o.DAUDeltaPct,
		Online:               o.Online,
		ActiveGroups7d:       o.ActiveGroups7d,
		ActiveGroupsDeltaPct: o.ActiveGroupsDeltaPct,
		OptimizedValueToday:  o.OptimizedValueToday,
		ExpenseCountToday:    o.ExpenseCountToday,
		GroupCount:           o.GroupCount,
		UserCount:            o.UserCount,
		Traffic:              traffic,
		Groups:               AdminGroupsFrom(o.Groups),
		Users:                AdminUsersFrom(o.Users),
	}
}

func AdminGroupsFrom(rows []admin.GroupRow) []AdminGroupRow {
	out := make([]AdminGroupRow, 0, len(rows))
	for _, row := range rows {
		out = append(out, AdminGroupRow{
			ID: row.ID, Name: row.Name, InviteCode: row.InviteCode,
			MemberCount: row.MemberCount, Status: row.Status,
		})
	}
	return out
}

func AdminUsersFrom(rows []admin.UserRow) []AdminUserRow {
	out := make([]AdminUserRow, 0, len(rows))
	for _, row := range rows {
		out = append(out, AdminUserRow{
			ID: row.ID, Name: row.Name, Email: row.Email, Username: row.Username,
			IsAdmin: row.IsAdmin, GroupCount: row.GroupCount, Status: row.Status,
		})
	}
	return out
}
