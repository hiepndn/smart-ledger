package postgres

import (
	"context"
	"errors"

	"gorm.io/gorm"

	"smartsplit/internal/domain"
	"smartsplit/internal/repository/postgres/mapper"
	"smartsplit/internal/repository/postgres/model"
)

type StorageFileRepo struct {
	db *DB
}

func NewStorageFileRepo(db *DB) *StorageFileRepo {
	return &StorageFileRepo{db: db}
}

func (r *StorageFileRepo) Create(ctx context.Context, f *domain.StorageFile) error {
	return FromContext(ctx, r.db.DB).WithContext(ctx).Create(mapper.StorageFileToModel(f)).Error
}

func (r *StorageFileRepo) FindByID(ctx context.Context, id string) (*domain.StorageFile, error) {
	var m model.StorageFile
	err := FromContext(ctx, r.db.DB).WithContext(ctx).Where("id = ?", id).First(&m).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return mapper.StorageFileToDomain(&m), nil
}

func (r *StorageFileRepo) ListByGroup(
	ctx context.Context,
	groupID string,
	folder *domain.StorageFolder,
	category *domain.StorageCategory,
	sessionID *string,
) ([]domain.StorageFile, error) {
	q := FromContext(ctx, r.db.DB).WithContext(ctx).
		Model(&model.StorageFile{}).
		Where("group_id = ?", groupID)
	if folder != nil {
		q = q.Where("folder = ?", string(*folder))
	}
	if category != nil {
		q = q.Where("category = ?", string(*category))
	}
	if sessionID != nil {
		q = q.Where("session_id = ?", *sessionID)
	}
	var rows []model.StorageFile
	if err := q.Order("created_at DESC").Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.StorageFile, 0, len(rows))
	for i := range rows {
		out = append(out, *mapper.StorageFileToDomain(&rows[i]))
	}
	return out, nil
}

func (r *StorageFileRepo) Delete(ctx context.Context, id string) error {
	res := FromContext(ctx, r.db.DB).WithContext(ctx).
		Where("id = ?", id).
		Delete(&model.StorageFile{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return domain.ErrNotFound
	}
	return nil
}
