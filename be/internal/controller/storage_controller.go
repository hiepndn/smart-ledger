package controller

import (
	"bytes"
	"io"
	"net/http"
	"path"
	"strings"

	"github.com/go-chi/chi/v5"

	"smartsplit/internal/controller/dto"
	"smartsplit/internal/domain"
	"smartsplit/internal/httpx"
	"smartsplit/internal/middleware"
	usecasestorage "smartsplit/internal/usecase/storage"
)

type StorageController struct {
	svc *usecasestorage.Service
}

func NewStorageController(svc *usecasestorage.Service) *StorageController {
	return &StorageController{svc: svc}
}

func (c *StorageController) List(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	groupID := chi.URLParam(r, "groupID")
	filter := usecasestorage.ListFilter{}
	if raw := strings.TrimSpace(r.URL.Query().Get("category")); raw != "" {
		cat, ok := dto.ParseStorageCategory(raw)
		if !ok {
			httpx.Error(w, domain.NewError(domain.ErrValidation, "Loại tệp không hợp lệ"))
			return
		}
		filter.Category = &cat
	}
	if sid := strings.TrimSpace(r.URL.Query().Get("sessionId")); sid != "" {
		filter.SessionID = &sid
	}
	views, err := c.svc.List(r.Context(), actorID, groupID, filter)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.StorageFilesFromViews(views))
}

func (c *StorageController) Upload(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	groupID := chi.URLParam(r, "groupID")
	if err := r.ParseMultipartForm(maxQRUploadBytes + 64*1024); err != nil {
		httpx.Error(w, domain.NewError(domain.ErrValidation, "Không đọc được file tải lên"))
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		httpx.Error(w, domain.NewError(domain.ErrValidation, "Chọn ảnh để tải lên"))
		return
	}
	defer file.Close()

	mime := header.Header.Get("Content-Type")
	if mime == "" || mime == "application/octet-stream" {
		mime = sniffImageMIME(header.Filename)
	}
	ext := strings.ToLower(path.Ext(header.Filename))
	switch ext {
	case ".jpg", ".jpeg", ".png", ".webp":
	default:
		ext = extFromMIME(mime)
	}

	categoryRaw := strings.TrimSpace(r.FormValue("category"))
	cat, ok := dto.ParseStorageCategory(categoryRaw)
	if !ok {
		if categoryRaw == "" {
			cat = domain.StorageCategoryMisc
		} else {
			httpx.Error(w, domain.NewError(domain.ErrValidation, "Loại tệp không hợp lệ"))
			return
		}
	}

	var sessionID *string
	if sid := strings.TrimSpace(r.FormValue("sessionId")); sid != "" {
		sessionID = &sid
	}

	limited := io.LimitReader(file, maxQRUploadBytes+1)
	data, err := io.ReadAll(limited)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	if int64(len(data)) > maxQRUploadBytes {
		httpx.Error(w, domain.NewError(domain.ErrValidation, "Ảnh tối đa 2MB"))
		return
	}

	view, err := c.svc.Upload(r.Context(), actorID, groupID, usecasestorage.UploadInput{
		Category:  cat,
		SessionID: sessionID,
		MimeType:  mime,
		Ext:       ext,
		Size:      int64(len(data)),
		Body:      bytes.NewReader(data),
	})
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, dto.StorageFileFromView(*view))
}

func (c *StorageController) Delete(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	groupID := chi.URLParam(r, "groupID")
	fileID := chi.URLParam(r, "fileID")
	if err := c.svc.Delete(r.Context(), actorID, groupID, fileID); err != nil {
		httpx.Error(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
