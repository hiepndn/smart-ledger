package postgres

import (
	"context"
	"errors"

	"gorm.io/gorm"

	"smartsplit/internal/domain"
	"smartsplit/internal/repository/postgres/mapper"
	"smartsplit/internal/repository/postgres/model"
)

type UserRepo struct {
	db *DB
}

func NewUserRepo(db *DB) *UserRepo {
	return &UserRepo{db: db}
}

func (r *UserRepo) FindByID(ctx context.Context, id string) (*domain.User, error) {
	var m model.User
	err := FromContext(ctx, r.db.DB).WithContext(ctx).First(&m, "id = ?", id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return mapper.UserToDomain(&m), nil
}

func (r *UserRepo) FindByEmail(ctx context.Context, email string) (*domain.User, error) {
	return r.first(ctx, "lower(email) = lower(?)", email)
}

func (r *UserRepo) FindByGoogleID(ctx context.Context, googleID string) (*domain.User, error) {
	return r.first(ctx, "google_id = ?", googleID)
}

func (r *UserRepo) FindByUsername(ctx context.Context, username string) (*domain.User, error) {
	return r.first(ctx, "lower(username) = lower(?)", username)
}

func (r *UserRepo) Create(ctx context.Context, user *domain.User) error {
	m := mapper.UserToModel(user)
	err := FromContext(ctx, r.db.DB).WithContext(ctx).Create(m).Error
	if IsUniqueViolation(err) {
		return domain.ErrConflict
	}
	return err
}

func (r *UserRepo) Update(ctx context.Context, user *domain.User) error {
	m := mapper.UserToModel(user)
	err := FromContext(ctx, r.db.DB).WithContext(ctx).Save(m).Error
	if IsUniqueViolation(err) {
		return domain.ErrConflict
	}
	return err
}

func (r *UserRepo) first(ctx context.Context, query string, args ...any) (*domain.User, error) {
	var m model.User
	err := FromContext(ctx, r.db.DB).WithContext(ctx).Where(query, args...).First(&m).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return mapper.UserToDomain(&m), nil
}
