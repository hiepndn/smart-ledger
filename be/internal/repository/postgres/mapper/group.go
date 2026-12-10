package mapper

import (
	"smartsplit/internal/domain"
	"smartsplit/internal/repository/postgres/model"
)

func optimizationModeOrDefault(raw string) domain.OptimizationMode {
	switch domain.OptimizationMode(raw) {
	case domain.OptimizationModeOneHub, domain.OptimizationModeMinTx, domain.OptimizationModeMaxOnePerPerson:
		return domain.OptimizationMode(raw)
	default:
		return domain.OptimizationModeMaxOnePerPerson
	}
}

func GroupToDomain(m *model.Group) *domain.Group {
	if m == nil {
		return nil
	}
	return &domain.Group{
		ID:               m.ID,
		Name:             m.Name,
		InviteCode:       m.InviteCode,
		RoundingUnit:     m.RoundingUnit,
		OptimizationMode: optimizationModeOrDefault(m.OptimizationMode),
		CreatedByID:      m.CreatedByID,
		CreatedAt:        m.CreatedAt,
		UpdatedAt:        m.UpdatedAt,
		DeletedAt:        m.DeletedAt,
	}
}

func GroupToModel(d *domain.Group) *model.Group {
	if d == nil {
		return nil
	}
	return &model.Group{
		ID:               d.ID,
		Name:             d.Name,
		InviteCode:       d.InviteCode,
		RoundingUnit:     d.RoundingUnit,
		OptimizationMode: string(optimizationModeOrDefault(string(d.OptimizationMode))),
		CreatedByID:      d.CreatedByID,
		CreatedAt:        d.CreatedAt,
		UpdatedAt:        d.UpdatedAt,
		DeletedAt:        d.DeletedAt,
	}
}

func MemberToModel(d *domain.GroupMember) *model.GroupMember {
	if d == nil {
		return nil
	}
	return &model.GroupMember{
		ID:               d.ID,
		GroupID:          d.GroupID,
		UserID:           d.UserID,
		Nickname:         d.Nickname,
		Role:             string(d.Role),
		Status:           memberStatusOrActive(d.Status),
		OverrideBankBin:  d.OverrideBankBin,
		OverrideAccNo:    d.OverrideAccNo,
		OverrideQRFileID: d.OverrideQRFileID,
		CreatedAt:        d.CreatedAt,
		DeletedAt:        d.DeletedAt,
	}
}

func MemberToDomain(m *model.GroupMember) *domain.GroupMember {
	if m == nil {
		return nil
	}
	return &domain.GroupMember{
		ID:               m.ID,
		GroupID:          m.GroupID,
		UserID:           m.UserID,
		Nickname:         m.Nickname,
		Role:             domain.MemberRole(m.Role),
		Status:           domain.MemberStatus(memberStatusOrActive(domain.MemberStatus(m.Status))),
		OverrideBankBin:  m.OverrideBankBin,
		OverrideAccNo:    m.OverrideAccNo,
		OverrideQRFileID: m.OverrideQRFileID,
		CreatedAt:        m.CreatedAt,
		DeletedAt:        m.DeletedAt,
	}
}

func memberStatusOrActive(status domain.MemberStatus) string {
	if status == domain.MemberStatusPending {
		return string(domain.MemberStatusPending)
	}
	return string(domain.MemberStatusActive)
}
