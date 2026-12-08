package storage

import (
	"context"
	"io"
	"path"
	"strings"
	"time"

	"smartsplit/internal/domain"
	"smartsplit/internal/usecase"
)

const maxUploadBytes = 2 * 1024 * 1024

type GroupGuard interface {
	IsMember(ctx context.Context, groupID, userID string) (bool, error)
	FindMemberByUser(ctx context.Context, groupID, userID string) (*domain.GroupMember, error)
}

type FileStore interface {
	Create(ctx context.Context, f *domain.StorageFile) error
	FindByID(ctx context.Context, id string) (*domain.StorageFile, error)
	ListByGroup(
		ctx context.Context,
		groupID string,
		folder *domain.StorageFolder,
		category *domain.StorageCategory,
		sessionID *string,
	) ([]domain.StorageFile, error)
	Delete(ctx context.Context, id string) error
}

type SessionLookup interface {
	FindByID(ctx context.Context, id string) (*domain.Session, error)
}

type ListFilter struct {
	Folder    *domain.StorageFolder
	Category  *domain.StorageCategory
	SessionID *string
}

type FileView struct {
	File domain.StorageFile
	URL  string
}

type Service struct {
	groups   GroupGuard
	files    FileStore
	sessions SessionLookup
	object   usecase.Storage
	ids      usecase.IDGenerator
	clock    usecase.Clock
}

func NewService(
	groups GroupGuard,
	files FileStore,
	sessions SessionLookup,
	object usecase.Storage,
	ids usecase.IDGenerator,
	clock usecase.Clock,
) *Service {
	return &Service{
		groups:   groups,
		files:    files,
		sessions: sessions,
		object:   object,
		ids:      ids,
		clock:    clock,
	}
}

func (s *Service) requireMember(ctx context.Context, actorID, groupID string) error {
	ok, err := s.groups.IsMember(ctx, groupID, actorID)
	if err != nil {
		return err
	}
	if !ok {
		return domain.ErrNotFound
	}
	return nil
}

func (s *Service) List(ctx context.Context, actorID, groupID string, filter ListFilter) ([]FileView, error) {
	if err := s.requireMember(ctx, actorID, groupID); err != nil {
		return nil, err
	}
	if filter.Folder == nil {
		other := domain.StorageFolderOther
		filter.Folder = &other
	}
	rows, err := s.files.ListByGroup(ctx, groupID, filter.Folder, filter.Category, filter.SessionID)
	if err != nil {
		return nil, err
	}
	out := make([]FileView, 0, len(rows))
	for _, f := range rows {
		url := ""
		if s.object != nil {
			if u, err := s.object.PresignGet(ctx, f.ObjectKey, time.Hour); err == nil {
				url = u
			}
		}
		out = append(out, FileView{File: f, URL: url})
	}
	return out, nil
}

type UploadInput struct {
	Category  domain.StorageCategory
	SessionID *string
	MimeType  string
	Ext       string
	Size      int64
	Body      io.Reader
}

func (s *Service) Upload(ctx context.Context, actorID, groupID string, in UploadInput) (*FileView, error) {
	if s.object == nil {
		return nil, domain.NewError(domain.ErrInvalidState, "Lưu trữ chưa cấu hình")
	}
	if err := s.requireMember(ctx, actorID, groupID); err != nil {
		return nil, err
	}
	cat, err := normalizeOtherCategory(in.Category)
	if err != nil {
		return nil, err
	}
	if in.Size <= 0 || in.Size > maxUploadBytes {
		return nil, domain.NewError(domain.ErrValidation, "Ảnh tối đa 2MB")
	}
	mime := strings.ToLower(strings.TrimSpace(in.MimeType))
	switch mime {
	case "image/jpeg", "image/png", "image/webp":
	default:
		return nil, domain.NewError(domain.ErrValidation, "Chỉ nhận JPEG, PNG hoặc WebP")
	}

	var sessionID *string
	if in.SessionID != nil {
		sid := strings.TrimSpace(*in.SessionID)
		if sid != "" {
			if s.sessions == nil {
				return nil, domain.NewError(domain.ErrInvalidState, "Session lookup chưa cấu hình")
			}
			sess, err := s.sessions.FindByID(ctx, sid)
			if err != nil {
				return nil, err
			}
			if sess.GroupID != groupID {
				return nil, domain.NewError(domain.ErrValidation, "Buổi không thuộc nhóm này")
			}
			sessionID = &sid
		}
	}

	fileID := s.ids.New()
	ext := in.Ext
	if ext == "" {
		ext = extFromMIME(mime)
	}
	folderSeg := strings.ToLower(string(cat))
	key := path.Join("groups", groupID, "other", folderSeg, fileID+ext)
	if err := s.object.Put(ctx, key, mime, in.Body, in.Size); err != nil {
		return nil, err
	}

	now := s.clock.Now()
	gid := groupID
	file := &domain.StorageFile{
		ID:           fileID,
		GroupID:      &gid,
		SessionID:    sessionID,
		UploadedByID: actorID,
		Folder:       domain.StorageFolderOther,
		Category:     cat,
		ObjectKey:    key,
		MimeType:     mime,
		SizeBytes:    int(in.Size),
		CreatedAt:    now,
	}
	if err := s.files.Create(ctx, file); err != nil {
		_ = s.object.Delete(ctx, key)
		return nil, err
	}
	url, _ := s.object.PresignGet(ctx, key, time.Hour)
	return &FileView{File: *file, URL: url}, nil
}

func (s *Service) Delete(ctx context.Context, actorID, groupID, fileID string) error {
	if err := s.requireMember(ctx, actorID, groupID); err != nil {
		return err
	}
	file, err := s.files.FindByID(ctx, fileID)
	if err != nil {
		return err
	}
	if file.GroupID == nil || *file.GroupID != groupID {
		return domain.ErrNotFound
	}
	me, err := s.groups.FindMemberByUser(ctx, groupID, actorID)
	if err != nil {
		return err
	}
	if file.UploadedByID != actorID && me.Role != domain.MemberRoleAdmin {
		return domain.NewError(domain.ErrForbidden, "Chỉ người tải lên hoặc admin mới xóa được")
	}
	if err := s.files.Delete(ctx, fileID); err != nil {
		return err
	}
	if s.object != nil && file.ObjectKey != "" {
		_ = s.object.Delete(ctx, file.ObjectKey)
	}
	return nil
}

func normalizeOtherCategory(cat domain.StorageCategory) (domain.StorageCategory, error) {
	switch cat {
	case domain.StorageCategoryReceipt, domain.StorageCategoryTransferProof, domain.StorageCategoryMisc:
		return cat, nil
	case "":
		return domain.StorageCategoryMisc, nil
	default:
		return "", domain.NewError(domain.ErrValidation, "Loại tệp không hợp lệ")
	}
}

func extFromMIME(mime string) string {
	switch mime {
	case "image/png":
		return ".png"
	case "image/webp":
		return ".webp"
	default:
		return ".jpg"
	}
}
