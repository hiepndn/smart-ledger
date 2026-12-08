package mapper

import (
	"smartsplit/internal/domain"
	"smartsplit/internal/repository/postgres/model"
)

func SessionToDomain(m *model.Session) *domain.Session {
	if m == nil {
		return nil
	}
	return &domain.Session{
		ID:               m.ID,
		GroupID:          m.GroupID,
		Title:            m.Title,
		SessionDate:      m.SessionDate,
		Status:           domain.SessionStatus(m.Status),
		OptimizationMode: domain.OptimizationMode(m.OptimizationMode),
		CreatedAt:        m.CreatedAt,
		UpdatedAt:        m.UpdatedAt,
		DeletedAt:        m.DeletedAt,
	}
}

func SessionToModel(d *domain.Session) *model.Session {
	if d == nil {
		return nil
	}
	return &model.Session{
		ID:               d.ID,
		GroupID:          d.GroupID,
		Title:            d.Title,
		SessionDate:      d.SessionDate,
		Status:           string(d.Status),
		OptimizationMode: string(d.OptimizationMode),
		CreatedAt:        d.CreatedAt,
		UpdatedAt:        d.UpdatedAt,
		DeletedAt:        d.DeletedAt,
	}
}

func ExpenseToDomain(m *model.Expense) *domain.Expense {
	if m == nil {
		return nil
	}
	e := &domain.Expense{
		ID:             m.ID,
		SessionID:      m.SessionID,
		PaidByMemberID: m.PaidByMemberID,
		Title:          m.Title,
		Amount:         domain.Money(m.Amount),
		SplitType:      domain.SplitType(m.SplitType),
		ReceiptFileID:  m.ReceiptFileID,
		CreatedAt:      m.CreatedAt,
		UpdatedAt:      m.UpdatedAt,
		DeletedAt:      m.DeletedAt,
	}
	if len(m.Splits) > 0 {
		e.Splits = make([]domain.ExpenseSplit, 0, len(m.Splits))
		for i := range m.Splits {
			e.Splits = append(e.Splits, *ExpenseSplitToDomain(&m.Splits[i]))
		}
	}
	return e
}

func ExpenseToModel(d *domain.Expense) *model.Expense {
	if d == nil {
		return nil
	}
	return &model.Expense{
		ID:             d.ID,
		SessionID:      d.SessionID,
		PaidByMemberID: d.PaidByMemberID,
		Title:          d.Title,
		Amount:         d.Amount.Int64(),
		SplitType:      string(d.SplitType),
		ReceiptFileID:  d.ReceiptFileID,
		CreatedAt:      d.CreatedAt,
		UpdatedAt:      d.UpdatedAt,
		DeletedAt:      d.DeletedAt,
	}
}

func ExpenseSplitToDomain(m *model.ExpenseSplit) *domain.ExpenseSplit {
	if m == nil {
		return nil
	}
	var share *domain.BasisPoints
	if m.ShareValue != nil {
		v := domain.BasisPoints(*m.ShareValue)
		share = &v
	}
	return &domain.ExpenseSplit{
		ID:         m.ID,
		ExpenseID:  m.ExpenseID,
		MemberID:   m.MemberID,
		ShareValue: share,
		OwedAmount: domain.Money(m.OwedAmount),
	}
}

func ExpenseSplitToModel(d *domain.ExpenseSplit) *model.ExpenseSplit {
	if d == nil {
		return nil
	}
	var share *int32
	if d.ShareValue != nil {
		v := d.ShareValue.Int32()
		share = &v
	}
	return &model.ExpenseSplit{
		ID:         d.ID,
		ExpenseID:  d.ExpenseID,
		MemberID:   d.MemberID,
		ShareValue: share,
		OwedAmount: d.OwedAmount.Int64(),
	}
}

func SettlementToDomain(m *model.Settlement) *domain.Settlement {
	if m == nil {
		return nil
	}
	return &domain.Settlement{
		ID:                  m.ID,
		SessionID:           m.SessionID,
		FromMemberID:        m.FromMemberID,
		ToMemberID:          m.ToMemberID,
		Amount:              domain.Money(m.Amount),
		Status:              domain.SettlementStatus(m.Status),
		ProofFileID:         m.ProofFileID,
		RolledIntoExpenseID: m.RolledIntoExpenseID,
		ConfirmedAt:         m.ConfirmedAt,
		CreatedAt:           m.CreatedAt,
		UpdatedAt:           m.UpdatedAt,
	}
}

func SettlementToModel(d *domain.Settlement) *model.Settlement {
	if d == nil {
		return nil
	}
	return &model.Settlement{
		ID:                  d.ID,
		SessionID:           d.SessionID,
		FromMemberID:        d.FromMemberID,
		ToMemberID:          d.ToMemberID,
		Amount:              d.Amount.Int64(),
		Status:              string(d.Status),
		ProofFileID:         d.ProofFileID,
		RolledIntoExpenseID: d.RolledIntoExpenseID,
		ConfirmedAt:         d.ConfirmedAt,
		CreatedAt:           d.CreatedAt,
		UpdatedAt:           d.UpdatedAt,
	}
}
