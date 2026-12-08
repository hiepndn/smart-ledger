package postgres

import (
	"context"
	"encoding/json"

	"gorm.io/datatypes"

	"smartsplit/internal/domain"
	"smartsplit/internal/repository/postgres/model"
)

type AuditRepo struct {
	db *DB
}

func NewAuditRepo(db *DB) *AuditRepo {
	return &AuditRepo{db: db}
}

func (r *AuditRepo) Write(ctx context.Context, log *domain.AuditLog) error {
	raw, err := json.Marshal(log.Diff)
	if err != nil {
		return err
	}
	if len(raw) == 0 || string(raw) == "null" {
		raw = []byte("{}")
	}
	m := &model.AuditLog{
		ID:        log.ID,
		Entity:    log.Entity,
		EntityID:  log.EntityID,
		ActorID:   log.ActorID,
		Action:    string(log.Action),
		Diff:      datatypes.JSON(raw),
		CreatedAt: log.CreatedAt,
	}
	return FromContext(ctx, r.db.DB).WithContext(ctx).Create(m).Error
}
