package postgres

import (
	"context"
	"errors"
	"time"

	"gorm.io/gorm"

	"smartsplit/internal/domain"
	"smartsplit/internal/repository/postgres/mapper"
	"smartsplit/internal/repository/postgres/model"
)

type SessionRepo struct {
	db *DB
}

func NewSessionRepo(db *DB) *SessionRepo {
	return &SessionRepo{db: db}
}

func (r *SessionRepo) Create(ctx context.Context, s *domain.Session) error {
	err := FromContext(ctx, r.db.DB).WithContext(ctx).Create(mapper.SessionToModel(s)).Error
	if IsUniqueViolation(err) {
		return domain.ErrConflict
	}
	return err
}

func (r *SessionRepo) Update(ctx context.Context, s *domain.Session) error {
	return FromContext(ctx, r.db.DB).WithContext(ctx).Save(mapper.SessionToModel(s)).Error
}

func (r *SessionRepo) SoftDelete(ctx context.Context, id string) error {
	now := time.Now().UTC()
	res := FromContext(ctx, r.db.DB).WithContext(ctx).
		Model(&model.Session{}).
		Where("id = ? AND deleted_at IS NULL", id).
		Update("deleted_at", now)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return domain.ErrNotFound
	}
	return nil
}

func (r *SessionRepo) FindByID(ctx context.Context, id string) (*domain.Session, error) {
	var m model.Session
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Where("id = ? AND deleted_at IS NULL", id).
		First(&m).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return mapper.SessionToDomain(&m), nil
}

func (r *SessionRepo) ListForGroup(ctx context.Context, groupID string) ([]domain.SessionListItem, error) {
	type row struct {
		model.Session
		ExpenseCount int64  `gorm:"column:expense_count"`
		TotalAmount  int64  `gorm:"column:total_amount"`
		PreviewTitle string `gorm:"column:preview_title"`
	}
	var rows []row
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Table("sessions").
		Select(`sessions.*,
			(SELECT count(*) FROM expenses e WHERE e.session_id = sessions.id AND e.deleted_at IS NULL) AS expense_count,
			(SELECT coalesce(sum(e.amount),0) FROM expenses e WHERE e.session_id = sessions.id AND e.deleted_at IS NULL) AS total_amount,
			(SELECT e.title FROM expenses e WHERE e.session_id = sessions.id AND e.deleted_at IS NULL ORDER BY e.created_at ASC LIMIT 1) AS preview_title`).
		Where("sessions.group_id = ? AND sessions.deleted_at IS NULL", groupID).
		Order("sessions.session_date DESC, sessions.created_at DESC").
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]domain.SessionListItem, 0, len(rows))
	for i := range rows {
		out = append(out, domain.SessionListItem{
			Session:      *mapper.SessionToDomain(&rows[i].Session),
			ExpenseCount: int(rows[i].ExpenseCount),
			TotalAmount:  rows[i].TotalAmount,
			PreviewTitle: rows[i].PreviewTitle,
		})
	}
	return out, nil
}

type ExpenseRepo struct {
	db *DB
}

func NewExpenseRepo(db *DB) *ExpenseRepo {
	return &ExpenseRepo{db: db}
}

func (r *ExpenseRepo) CreateWithSplits(ctx context.Context, e *domain.Expense) error {
	m := mapper.ExpenseToModel(e)
	if err := FromContext(ctx, r.db.DB).WithContext(ctx).Create(m).Error; err != nil {
		return err
	}
	if len(e.Splits) == 0 {
		return nil
	}
	rows := make([]model.ExpenseSplit, 0, len(e.Splits))
	for i := range e.Splits {
		rows = append(rows, *mapper.ExpenseSplitToModel(&e.Splits[i]))
	}
	return FromContext(ctx, r.db.DB).WithContext(ctx).Create(&rows).Error
}

func (r *ExpenseRepo) FindByID(ctx context.Context, id string) (*domain.Expense, error) {
	var m model.Expense
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Where("id = ? AND deleted_at IS NULL", id).
		Preload("Splits").
		First(&m).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return mapper.ExpenseToDomain(&m), nil
}

func (r *ExpenseRepo) UpdateWithSplits(ctx context.Context, e *domain.Expense) error {
	db := FromContext(ctx, r.db.DB).WithContext(ctx)
	if err := db.Model(&model.Expense{}).
		Where("id = ? AND deleted_at IS NULL", e.ID).
		Updates(map[string]any{
			"paid_by_member_id": e.PaidByMemberID,
			"title":             e.Title,
			"amount":            e.Amount.Int64(),
			"split_type":        string(e.SplitType),
			"updated_at":        e.UpdatedAt,
		}).Error; err != nil {
		return err
	}
	if err := db.Where("expense_id = ?", e.ID).Delete(&model.ExpenseSplit{}).Error; err != nil {
		return err
	}
	if len(e.Splits) == 0 {
		return nil
	}
	rows := make([]model.ExpenseSplit, 0, len(e.Splits))
	for i := range e.Splits {
		rows = append(rows, *mapper.ExpenseSplitToModel(&e.Splits[i]))
	}
	return db.Create(&rows).Error
}

func (r *ExpenseRepo) SoftDelete(ctx context.Context, id string) error {
	now := time.Now().UTC()
	res := FromContext(ctx, r.db.DB).WithContext(ctx).
		Model(&model.Expense{}).
		Where("id = ? AND deleted_at IS NULL", id).
		Updates(map[string]any{
			"deleted_at": now,
			"updated_at": now,
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return domain.ErrNotFound
	}
	return nil
}

func (r *ExpenseRepo) ListBySession(ctx context.Context, sessionID string) ([]domain.Expense, error) {
	var rows []model.Expense
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Where("session_id = ? AND deleted_at IS NULL", sessionID).
		Preload("Splits").
		Order("created_at ASC").
		Find(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]domain.Expense, 0, len(rows))
	for i := range rows {
		out = append(out, *mapper.ExpenseToDomain(&rows[i]))
	}
	return out, nil
}

type SettlementRepo struct {
	db *DB
}

func NewSettlementRepo(db *DB) *SettlementRepo {
	return &SettlementRepo{db: db}
}

func (r *SettlementRepo) ListBySession(ctx context.Context, sessionID string) ([]domain.Settlement, error) {
	var rows []model.Settlement
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Where("session_id = ?", sessionID).
		Order("created_at ASC").
		Find(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]domain.Settlement, 0, len(rows))
	for i := range rows {
		out = append(out, *mapper.SettlementToDomain(&rows[i]))
	}
	return out, nil
}

func (r *SettlementRepo) FindByID(ctx context.Context, id string) (*domain.Settlement, error) {
	var m model.Settlement
	err := FromContext(ctx, r.db.DB).WithContext(ctx).Where("id = ?", id).First(&m).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return mapper.SettlementToDomain(&m), nil
}

func (r *SettlementRepo) Create(ctx context.Context, s *domain.Settlement) error {
	return FromContext(ctx, r.db.DB).WithContext(ctx).Create(mapper.SettlementToModel(s)).Error
}

func (r *SettlementRepo) Update(ctx context.Context, s *domain.Settlement) error {
	return FromContext(ctx, r.db.DB).WithContext(ctx).Save(mapper.SettlementToModel(s)).Error
}

func (r *SettlementRepo) DeletePendingBySession(ctx context.Context, sessionID string) error {
	return FromContext(ctx, r.db.DB).WithContext(ctx).
		Where("session_id = ? AND status = ?", sessionID, string(domain.SettlementStatusPending)).
		Delete(&model.Settlement{}).Error
}

// ListPendingForPayeeOutsideSession returns PENDING settlements owed to toMemberID
// in other sessions of the same group (for carry-over).
func (r *SettlementRepo) ListPendingForPayeeOutsideSession(
	ctx context.Context,
	groupID, toMemberID, excludeSessionID string,
) ([]domain.Settlement, error) {
	var rows []model.Settlement
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Table("settlements").
		Joins("JOIN sessions ON sessions.id = settlements.session_id AND sessions.deleted_at IS NULL").
		Where("sessions.group_id = ?", groupID).
		Where("settlements.to_member_id = ?", toMemberID).
		Where("settlements.status = ?", string(domain.SettlementStatusPending)).
		Where("settlements.session_id <> ?", excludeSessionID).
		Order("settlements.created_at ASC").
		Find(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]domain.Settlement, 0, len(rows))
	for i := range rows {
		out = append(out, *mapper.SettlementToDomain(&rows[i]))
	}
	return out, nil
}

func firstNonNil(a, b *string) *string {
	if a != nil && *a != "" {
		return a
	}
	return b
}

func (r *GroupRepo) ListMembers(ctx context.Context, groupID string) ([]domain.MemberProfile, error) {
	type row struct {
		model.GroupMember
		UserName      *string `gorm:"column:user_name"`
		AvatarURL     *string `gorm:"column:avatar_url"`
		BankBin       *string `gorm:"column:bank_bin"`
		AccountNo     *string `gorm:"column:account_no"`
		AccountName   *string `gorm:"column:account_name"`
		UserQRFileID  *string `gorm:"column:user_qr_file_id"`
		UserQRKey     *string `gorm:"column:user_qr_key"`
		OverrideQRKey *string `gorm:"column:override_qr_key"`
	}
	var rows []row
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Table("group_members").
		Select(`group_members.*,
			users.name AS user_name,
			users.avatar_url,
			users.bank_bin,
			users.account_no,
			users.account_name,
			users.qr_file_id AS user_qr_file_id,
			user_qr.object_key AS user_qr_key,
			override_qr.object_key AS override_qr_key`).
		Joins("INNER JOIN users ON users.id = group_members.user_id").
		Joins("LEFT JOIN storage_files user_qr ON user_qr.id = users.qr_file_id").
		Joins("LEFT JOIN storage_files override_qr ON override_qr.id = group_members.override_qr_file_id").
		Where("group_members.group_id = ? AND group_members.deleted_at IS NULL", groupID).
		Order("group_members.created_at ASC").
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]domain.MemberProfile, 0, len(rows))
	for i := range rows {
		mem := mapper.MemberToDomain(&rows[i].GroupMember)
		qrFileID := firstNonNil(mem.OverrideQRFileID, rows[i].UserQRFileID)
		qrKey := firstNonNil(rows[i].OverrideQRKey, rows[i].UserQRKey)
		out = append(out, domain.MemberProfile{
			GroupMember: *mem,
			UserName:    rows[i].UserName,
			AvatarURL:   rows[i].AvatarURL,
			BankBin:     firstNonNil(mem.OverrideBankBin, rows[i].BankBin),
			AccountNo:   firstNonNil(mem.OverrideAccNo, rows[i].AccountNo),
			AccountName: rows[i].AccountName,
			QRFileID:    qrFileID,
			QRObjectKey: qrKey,
		})
	}
	return out, nil
}

func (r *GroupRepo) FindMemberByID(ctx context.Context, id string) (*domain.GroupMember, error) {
	var m model.GroupMember
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Where("id = ? AND deleted_at IS NULL", id).
		First(&m).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return mapper.MemberToDomain(&m), nil
}

func (r *GroupRepo) FindMemberByUser(ctx context.Context, groupID, userID string) (*domain.GroupMember, error) {
	var m model.GroupMember
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Where("group_id = ? AND user_id = ? AND deleted_at IS NULL", groupID, userID).
		First(&m).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return mapper.MemberToDomain(&m), nil
}

func (r *GroupRepo) SoftDeleteMember(ctx context.Context, id string) error {
	now := time.Now().UTC()
	res := FromContext(ctx, r.db.DB).WithContext(ctx).
		Model(&model.GroupMember{}).
		Where("id = ? AND deleted_at IS NULL", id).
		Update("deleted_at", now)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return domain.ErrNotFound
	}
	return nil
}

func (r *GroupRepo) UpdateGroup(ctx context.Context, g *domain.Group) error {
	return FromContext(ctx, r.db.DB).WithContext(ctx).Save(mapper.GroupToModel(g)).Error
}

func (r *GroupRepo) UpdateMemberStatus(ctx context.Context, id string, status domain.MemberStatus) error {
	res := FromContext(ctx, r.db.DB).WithContext(ctx).
		Model(&model.GroupMember{}).
		Where("id = ? AND deleted_at IS NULL", id).
		Update("status", string(status))
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return domain.ErrNotFound
	}
	return nil
}

func (r *GroupRepo) CountAdmins(ctx context.Context, groupID string) (int, error) {
	var n int64
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Model(&model.GroupMember{}).
		Where("group_id = ? AND role = ? AND deleted_at IS NULL AND status = ?", groupID, string(domain.MemberRoleAdmin), string(domain.MemberStatusActive)).
		Count(&n).Error
	return int(n), err
}
