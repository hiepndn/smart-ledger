package mapper

import (
	"smartsplit/internal/domain"
	"smartsplit/internal/repository/postgres/model"
)

func StorageFileToModel(d *domain.StorageFile) *model.StorageFile {
	if d == nil {
		return nil
	}
	return &model.StorageFile{
		ID:           d.ID,
		GroupID:      d.GroupID,
		SessionID:    d.SessionID,
		UploadedByID: d.UploadedByID,
		Folder:       string(d.Folder),
		Category:     string(d.Category),
		ObjectKey:    d.ObjectKey,
		MimeType:     d.MimeType,
		SizeBytes:    d.SizeBytes,
		CreatedAt:    d.CreatedAt,
	}
}

func StorageFileToDomain(m *model.StorageFile) *domain.StorageFile {
	if m == nil {
		return nil
	}
	return &domain.StorageFile{
		ID:           m.ID,
		GroupID:      m.GroupID,
		SessionID:    m.SessionID,
		UploadedByID: m.UploadedByID,
		Folder:       domain.StorageFolder(m.Folder),
		Category:     domain.StorageCategory(m.Category),
		ObjectKey:    m.ObjectKey,
		MimeType:     m.MimeType,
		SizeBytes:    m.SizeBytes,
		CreatedAt:    m.CreatedAt,
	}
}
