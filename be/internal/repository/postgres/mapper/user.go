package mapper

import (
	"smartsplit/internal/domain"
	"smartsplit/internal/repository/postgres/model"
)

func UserToDomain(m *model.User) *domain.User {
	if m == nil {
		return nil
	}
	return &domain.User{
		ID:                        m.ID,
		Email:                     m.Email,
		Username:                  m.Username,
		PasswordHash:              m.PasswordHash,
		GoogleID:                  m.GoogleID,
		Name:                      m.Name,
		AvatarURL:                 m.AvatarURL,
		BankBin:                   m.BankBin,
		AccountNo:                 m.AccountNo,
		AccountName:               m.AccountName,
		QRFileID:                  m.QRFileID,
		EmailVerifiedAt:           m.EmailVerifiedAt,
		DebtReminderIntervalHours: m.DebtReminderIntervalHours,
		DebtReminderLastAt:        m.DebtReminderLastAt,
		IsAdmin:                   m.IsAdmin,
		BannedAt:                  m.BannedAt,
		CreatedAt:                 m.CreatedAt,
		UpdatedAt:                 m.UpdatedAt,
	}
}

func UserToModel(d *domain.User) *model.User {
	if d == nil {
		return nil
	}
	return &model.User{
		ID:                        d.ID,
		Email:                     d.Email,
		Username:                  d.Username,
		PasswordHash:              d.PasswordHash,
		GoogleID:                  d.GoogleID,
		Name:                      d.Name,
		AvatarURL:                 d.AvatarURL,
		BankBin:                   d.BankBin,
		AccountNo:                 d.AccountNo,
		AccountName:               d.AccountName,
		QRFileID:                  d.QRFileID,
		EmailVerifiedAt:           d.EmailVerifiedAt,
		DebtReminderIntervalHours: d.DebtReminderIntervalHours,
		DebtReminderLastAt:        d.DebtReminderLastAt,
		IsAdmin:                   d.IsAdmin,
		BannedAt:                  d.BannedAt,
		CreatedAt:                 d.CreatedAt,
		UpdatedAt:                 d.UpdatedAt,
	}
}
