package postgres

import (
	"context"
	"time"

	"smartsplit/internal/domain"
	"smartsplit/internal/repository/postgres/mapper"
	"smartsplit/internal/repository/postgres/model"
)

type MessageRepo struct {
	db *DB
}

func NewMessageRepo(db *DB) *MessageRepo {
	return &MessageRepo{db: db}
}

func (r *MessageRepo) Create(ctx context.Context, msg *domain.GroupMessage) error {
	return FromContext(ctx, r.db.DB).WithContext(ctx).Create(mapper.MessageToModel(msg)).Error
}

func (r *MessageRepo) ListByGroup(ctx context.Context, groupID string, before *time.Time, limit int) ([]domain.GroupMessage, error) {
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	q := FromContext(ctx, r.db.DB).WithContext(ctx).
		Model(&model.GroupMessage{}).
		Where("group_id = ?", groupID)
	if before != nil {
		q = q.Where("created_at < ?", *before)
	}
	var rows []model.GroupMessage
	err := q.Order("created_at DESC").Limit(limit).Find(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]domain.GroupMessage, 0, len(rows))
	for i := range rows {
		out = append(out, *mapper.MessageToDomain(&rows[i]))
	}
	return out, nil
}

func (r *MessageRepo) DeleteOlderThan(ctx context.Context, cutoff time.Time) (int64, error) {
	res := FromContext(ctx, r.db.DB).WithContext(ctx).
		Where("created_at < ?", cutoff).
		Delete(&model.GroupMessage{})
	return res.RowsAffected, res.Error
}
