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

type GroupRepo struct {
	db *DB
}

func NewGroupRepo(db *DB) *GroupRepo {
	return &GroupRepo{db: db}
}

func (r *GroupRepo) Create(ctx context.Context, g *domain.Group) error {
	err := FromContext(ctx, r.db.DB).WithContext(ctx).Create(mapper.GroupToModel(g)).Error
	if IsUniqueViolation(err) {
		return domain.ErrConflict
	}
	return err
}

func (r *GroupRepo) CreateMember(ctx context.Context, m *domain.GroupMember) error {
	err := FromContext(ctx, r.db.DB).WithContext(ctx).Create(mapper.MemberToModel(m)).Error
	if IsUniqueViolation(err) {
		return domain.ErrConflict
	}
	return err
}

func (r *GroupRepo) FindByID(ctx context.Context, id string) (*domain.Group, error) {
	var m model.Group
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Where("id = ? AND deleted_at IS NULL", id).
		First(&m).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return mapper.GroupToDomain(&m), nil
}

func (r *GroupRepo) FindByInviteCode(ctx context.Context, code string) (*domain.Group, error) {
	var m model.Group
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Where("invite_code = ? AND deleted_at IS NULL", code).
		First(&m).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return mapper.GroupToDomain(&m), nil
}

func (r *GroupRepo) SoftDelete(ctx context.Context, id string, freedInviteCode string) error {
	now := time.Now().UTC()
	res := FromContext(ctx, r.db.DB).WithContext(ctx).
		Model(&model.Group{}).
		Where("id = ? AND deleted_at IS NULL", id).
		Updates(map[string]any{
			"deleted_at":  now,
			"updated_at":  now,
			"invite_code": freedInviteCode,
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return domain.ErrNotFound
	}
	return nil
}

func (r *GroupRepo) IsMember(ctx context.Context, groupID, userID string) (bool, error) {
	var n int64
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Model(&model.GroupMember{}).
		Where("group_id = ? AND user_id = ? AND deleted_at IS NULL AND status = ?", groupID, userID, string(domain.MemberStatusActive)).
		Count(&n).Error
	return n > 0, err
}

func (r *GroupRepo) ListForUser(ctx context.Context, userID string) ([]domain.GroupListItem, error) {
	type row struct {
		model.Group
		MemberCount  int64 `gorm:"column:member_count"`
		SessionCount int64 `gorm:"column:session_count"`
		NetMinor     int64 `gorm:"column:net_minor"`
	}
	var rows []row
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Table("groups").
		Select(`groups.*,
			(SELECT count(*) FROM group_members gm WHERE gm.group_id = groups.id AND gm.deleted_at IS NULL AND gm.status = 'ACTIVE') AS member_count,
			(SELECT count(*) FROM sessions s WHERE s.group_id = groups.id AND s.deleted_at IS NULL) AS session_count,
			(SELECT COALESCE(SUM(
				CASE
					WHEN st.to_member_id = m.id THEN st.amount
					WHEN st.from_member_id = m.id THEN -st.amount
					ELSE 0
				END
			), 0)
			FROM settlements st
			JOIN sessions sess ON sess.id = st.session_id
				AND sess.deleted_at IS NULL
				AND sess.status <> 'ARCHIVED'
			WHERE st.status = 'PENDING'
				AND (st.from_member_id = m.id OR st.to_member_id = m.id)
			) AS net_minor`).
		Joins("JOIN group_members m ON m.group_id = groups.id AND m.user_id = ? AND m.deleted_at IS NULL AND m.status = 'ACTIVE'", userID).
		Where("groups.deleted_at IS NULL").
		Order("groups.updated_at DESC").
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]domain.GroupListItem, 0, len(rows))
	for i := range rows {
		g := mapper.GroupToDomain(&rows[i].Group)
		out = append(out, domain.GroupListItem{
			Group:        *g,
			MemberCount:  int(rows[i].MemberCount),
			SessionCount: int(rows[i].SessionCount),
			NetMinor:     rows[i].NetMinor,
		})
	}
	return out, nil
}
