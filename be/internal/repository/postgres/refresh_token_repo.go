package postgres

import (
	"context"
	"errors"
	"time"

	"gorm.io/gorm"

	"smartsplit/internal/domain"
	"smartsplit/internal/repository/postgres/model"
)

type RefreshTokenRepo struct {
	db *DB
}

func NewRefreshTokenRepo(db *DB) *RefreshTokenRepo {
	return &RefreshTokenRepo{db: db}
}

func (r *RefreshTokenRepo) Create(ctx context.Context, tok *domain.RefreshToken) error {
	m := &model.RefreshToken{
		ID:        tok.ID,
		UserID:    tok.UserID,
		TokenHash: tok.TokenHash,
		ExpiresAt: tok.ExpiresAt,
		RevokedAt: tok.RevokedAt,
		UserAgent: tok.UserAgent,
		CreatedAt: tok.CreatedAt,
	}
	return FromContext(ctx, r.db.DB).WithContext(ctx).Create(m).Error
}

func (r *RefreshTokenRepo) FindByID(ctx context.Context, id string) (*domain.RefreshToken, error) {
	var m model.RefreshToken
	err := FromContext(ctx, r.db.DB).WithContext(ctx).Where("id = ?", id).First(&m).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return mapRefreshToken(&m), nil
}

func (r *RefreshTokenRepo) Revoke(ctx context.Context, id string, at time.Time) error {
	res := FromContext(ctx, r.db.DB).WithContext(ctx).
		Model(&model.RefreshToken{}).
		Where("id = ? AND revoked_at IS NULL", id).
		Update("revoked_at", at)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return domain.ErrNotFound
	}
	return nil
}

func mapRefreshToken(m *model.RefreshToken) *domain.RefreshToken {
	return &domain.RefreshToken{
		ID:        m.ID,
		UserID:    m.UserID,
		TokenHash: m.TokenHash,
		ExpiresAt: m.ExpiresAt,
		RevokedAt: m.RevokedAt,
		UserAgent: m.UserAgent,
		CreatedAt: m.CreatedAt,
	}
}
