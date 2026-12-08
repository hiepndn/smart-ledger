package dto

import (
	"time"

	"smartsplit/internal/domain"
	usecasestorage "smartsplit/internal/usecase/storage"
)

type StorageFileResponse struct {
	ID           string  `json:"id"`
	GroupID      string  `json:"groupId"`
	SessionID    *string `json:"sessionId"`
	UploadedByID string  `json:"uploadedById"`
	Folder       string  `json:"folder"`
	Category     string  `json:"category"`
	MimeType     string  `json:"mimeType"`
	SizeBytes    int     `json:"sizeBytes"`
	URL          *string `json:"url"`
	CreatedAt    string  `json:"createdAt"`
}

type StorageFileListResponse struct {
	Files []StorageFileResponse `json:"files"`
}

func StorageFileFromView(v usecasestorage.FileView) StorageFileResponse {
	f := v.File
	out := StorageFileResponse{
		ID:           f.ID,
		UploadedByID: f.UploadedByID,
		Folder:       string(f.Folder),
		Category:     string(f.Category),
		MimeType:     f.MimeType,
		SizeBytes:    f.SizeBytes,
		SessionID:    f.SessionID,
		CreatedAt:    f.CreatedAt.UTC().Format(time.RFC3339),
	}
	if f.GroupID != nil {
		out.GroupID = *f.GroupID
	}
	if v.URL != "" {
		url := v.URL
		out.URL = &url
	}
	return out
}

func StorageFilesFromViews(views []usecasestorage.FileView) StorageFileListResponse {
	out := make([]StorageFileResponse, 0, len(views))
	for _, v := range views {
		out = append(out, StorageFileFromView(v))
	}
	return StorageFileListResponse{Files: out}
}

func ParseStorageCategory(raw string) (domain.StorageCategory, bool) {
	switch domain.StorageCategory(raw) {
	case domain.StorageCategoryReceipt, domain.StorageCategoryTransferProof, domain.StorageCategoryMisc:
		return domain.StorageCategory(raw), true
	default:
		return "", false
	}
}
