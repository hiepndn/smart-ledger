package postgres

import (
	"context"
	"errors"
	"time"

	"gorm.io/gorm"

	"smartsplit/internal/domain"
	"smartsplit/internal/repository/postgres/model"
)

type AuthTokenRepo struct {
	db *DB
}

func NewAuthTokenRepo(db *DB) *AuthTokenRepo {
	return &AuthTokenRepo{db: db}
}

func (r *AuthTokenRepo) Create(ctx context.Context, tok *domain.AuthToken) error {
	m := &model.AuthToken{
		ID:        tok.ID,
		UserID:    tok.UserID,
		Type:      string(tok.Type),
		TokenHash: tok.TokenHash,
		ExpiresAt: tok.ExpiresAt,
		UsedAt:    tok.UsedAt,
		CreatedAt: tok.CreatedAt,
	}
	return FromContext(ctx, r.db.DB).WithContext(ctx).Create(m).Error
}

func (r *AuthTokenRepo) FindByHash(ctx context.Context, typ domain.AuthTokenType, hash string) (*domain.AuthToken, error) {
	var m model.AuthToken
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Where("token_hash = ? AND type = ?", hash, string(typ)).
		First(&m).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return mapAuthToken(&m), nil
}

func (r *AuthTokenRepo) FindValidByHash(ctx context.Context, typ domain.AuthTokenType, hash string, now time.Time) (*domain.AuthToken, error) {
	var m model.AuthToken
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Where("token_hash = ? AND type = ? AND used_at IS NULL AND expires_at > ?", hash, string(typ), now).
		First(&m).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return mapAuthToken(&m), nil
}

func (r *AuthTokenRepo) MarkUsed(ctx context.Context, id string, at time.Time) error {
	res := FromContext(ctx, r.db.DB).WithContext(ctx).
		Model(&model.AuthToken{}).
		Where("id = ? AND used_at IS NULL", id).
		Update("used_at", at)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return domain.ErrNotFound
	}
	return nil
}

func (r *AuthTokenRepo) InvalidateUnused(ctx context.Context, userID string, typ domain.AuthTokenType, at time.Time) error {
	return FromContext(ctx, r.db.DB).WithContext(ctx).
		Model(&model.AuthToken{}).
		Where("user_id = ? AND type = ? AND used_at IS NULL", userID, string(typ)).
		Update("used_at", at).Error
}

func mapAuthToken(m *model.AuthToken) *domain.AuthToken {
	return &domain.AuthToken{
		ID:        m.ID,
		UserID:    m.UserID,
		Type:      domain.AuthTokenType(m.Type),
		TokenHash: m.TokenHash,
		ExpiresAt: m.ExpiresAt,
		UsedAt:    m.UsedAt,
		CreatedAt: m.CreatedAt,
	}
}
