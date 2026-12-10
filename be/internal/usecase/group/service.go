package group

import (
	"context"
	"crypto/rand"
	"errors"
	"strings"
	"unicode/utf8"

	"smartsplit/internal/domain"
	"smartsplit/internal/usecase"
)

var allowedRounding = map[int]struct{}{
	1: {}, 100: {}, 500: {}, 1000: {}, 5000: {},
}

// Alphabet 32 ký tự (bỏ I/O/0/1). 12 ký tự → 32^12 ≈ 1.15e18 (~60 bit).
// Join vẫn nhận mã cũ 8 ký tự (8–16) để nhóm đã tạo trước đó còn vào được.
const inviteAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
const inviteCodeLen = 12

type UserLookup interface {
	FindByID(ctx context.Context, id string) (*domain.User, error)
	FindByUsername(ctx context.Context, username string) (*domain.User, error)
}

type GroupStore interface {
	Create(ctx context.Context, g *domain.Group) error
	CreateMember(ctx context.Context, m *domain.GroupMember) error
	FindByID(ctx context.Context, id string) (*domain.Group, error)
	FindByInviteCode(ctx context.Context, code string) (*domain.Group, error)
	IsMember(ctx context.Context, groupID, userID string) (bool, error)
	ListForUser(ctx context.Context, userID string) ([]domain.GroupListItem, error)
	ListMembers(ctx context.Context, groupID string) ([]domain.MemberProfile, error)
	FindMemberByUser(ctx context.Context, groupID, userID string) (*domain.GroupMember, error)
	FindMemberByID(ctx context.Context, id string) (*domain.GroupMember, error)
	SoftDeleteMember(ctx context.Context, id string) error
	SoftDelete(ctx context.Context, id string, freedInviteCode string) error
	UpdateGroup(ctx context.Context, g *domain.Group) error
	CountAdmins(ctx context.Context, groupID string) (int, error)
	UpdateMemberStatus(ctx context.Context, id string, status domain.MemberStatus) error
}

type ModeSyncer interface {
	SyncGroupOptimizationMode(ctx context.Context, actorID, groupID string, mode domain.OptimizationMode) error
}

type Service struct {
	groups   GroupStore
	users    UserLookup
	notify   usecase.Notifier
	tx       usecase.TxManager
	ids      usecase.IDGenerator
	clock    usecase.Clock
	modeSync ModeSyncer
}

func (s *Service) WithModeSync(syncer ModeSyncer) *Service {
	s.modeSync = syncer
	return s
}

func NewService(
	groups GroupStore,
	users UserLookup,
	notify usecase.Notifier,
	tx usecase.TxManager,
	ids usecase.IDGenerator,
	clock usecase.Clock,
) *Service {
	return &Service{groups: groups, users: users, notify: notify, tx: tx, ids: ids, clock: clock}
}

type CreateInput struct {
	Name         string
	RoundingUnit int
}

func (s *Service) Create(ctx context.Context, actorID string, in CreateInput) (*domain.Group, error) {
	name := strings.TrimSpace(in.Name)
	if n := utf8.RuneCountInString(name); n < 2 || n > 80 {
		return nil, domain.NewError(domain.ErrValidation, "Nhập tên nhóm (2–80 ký tự)")
	}
	rounding := in.RoundingUnit
	if rounding == 0 {
		rounding = 1 // mặc định: không làm tròn phần chia
	}
	if _, ok := allowedRounding[rounding]; !ok {
		return nil, domain.NewError(domain.ErrValidation, "Đơn vị làm tròn không hợp lệ")
	}
	user, err := s.users.FindByID(ctx, actorID)
	if err != nil {
		return nil, err
	}

	var created *domain.Group
	err = s.tx.WithTx(ctx, func(ctx context.Context) error {
		now := s.clock.Now()
		g := &domain.Group{
			ID:               s.ids.New(),
			Name:             name,
			RoundingUnit:     rounding,
			OptimizationMode: domain.OptimizationModeMaxOnePerPerson,
			CreatedByID:      actorID,
			CreatedAt:        now,
			UpdatedAt:        now,
		}
		var last error
		for i := 0; i < 8; i++ {
			code, genErr := randomInviteCode()
			if genErr != nil {
				return genErr
			}
			g.InviteCode = code
			last = s.groups.Create(ctx, g)
			if last == nil {
				break
			}
			if !errors.Is(last, domain.ErrConflict) {
				return last
			}
		}
		if last != nil {
			return domain.NewError(domain.ErrConflict, "Không tạo được mã mời, thử lại")
		}
		nick := strings.TrimSpace(user.Name)
		if nick == "" {
			nick = user.Username
		}
		if err := s.groups.CreateMember(ctx, &domain.GroupMember{
			ID:        s.ids.New(),
			GroupID:   g.ID,
			UserID:    actorID,
			Nickname:  nick,
			Role:      domain.MemberRoleAdmin,
			Status:    domain.MemberStatusActive,
			CreatedAt: now,
		}); err != nil {
			return err
		}
		created = g
		return nil
	})
	if err != nil {
		return nil, err
	}
	return created, nil
}

func (s *Service) ListMine(ctx context.Context, actorID string) ([]domain.GroupListItem, error) {
	return s.groups.ListForUser(ctx, actorID)
}

func (s *Service) Get(ctx context.Context, actorID, groupID string) (*domain.GroupListItem, error) {
	g, err := s.groups.FindByID(ctx, groupID)
	if err != nil {
		return nil, err
	}
	ok, err := s.groups.IsMember(ctx, groupID, actorID)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, domain.ErrNotFound
	}
	rows, err := s.groups.ListForUser(ctx, actorID)
	if err != nil {
		return nil, err
	}
	for _, row := range rows {
		if row.Group.ID == g.ID {
			item := row
			return &item, nil
		}
	}
	return &domain.GroupListItem{Group: *g, MemberCount: 1, SessionCount: 0}, nil
}

func (s *Service) requireMember(ctx context.Context, actorID, groupID string) (*domain.Group, error) {
	g, err := s.groups.FindByID(ctx, groupID)
	if err != nil {
		return nil, err
	}
	ok, err := s.groups.IsMember(ctx, groupID, actorID)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, domain.ErrNotFound
	}
	return g, nil
}

func (s *Service) ListMembers(ctx context.Context, actorID, groupID string) ([]domain.MemberProfile, error) {
	if _, err := s.requireMember(ctx, actorID, groupID); err != nil {
		return nil, err
	}
	return s.groups.ListMembers(ctx, groupID)
}

type AddByUsernameInput struct {
	Username string
}

func (s *Service) AddByUsername(ctx context.Context, actorID, groupID string, in AddByUsernameInput) (*domain.GroupMember, error) {
	g, err := s.requireMember(ctx, actorID, groupID)
	if err != nil {
		return nil, err
	}
	username := strings.TrimSpace(in.Username)
	username = strings.TrimPrefix(username, "@")
	if username == "" {
		return nil, domain.NewError(domain.ErrValidation, "Nhập tên đăng nhập")
	}
	user, err := s.users.FindByUsername(ctx, username)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return nil, domain.NewError(domain.ErrNotFound, "Không tìm thấy tài khoản này")
		}
		return nil, err
	}
	if user.ID == actorID {
		return nil, domain.NewError(domain.ErrValidation, "Bạn đã ở trong nhóm")
	}
	if existing, err := s.groups.FindMemberByUser(ctx, groupID, user.ID); err == nil {
		if existing.IsActive() {
			return nil, domain.NewError(domain.ErrConflict, "Thành viên này đã trong nhóm")
		}
		return nil, domain.NewError(domain.ErrConflict, "Đã gửi lời mời, đang chờ xác nhận")
	} else if !errors.Is(err, domain.ErrNotFound) {
		return nil, err
	}
	nick := strings.TrimSpace(user.Name)
	if nick == "" {
		nick = user.Username
	}
	now := s.clock.Now()
	m := &domain.GroupMember{
		ID:        s.ids.New(),
		GroupID:   groupID,
		UserID:    user.ID,
		Nickname:  nick,
		Role:      domain.MemberRoleMember,
		Status:    domain.MemberStatusPending,
		CreatedAt: now,
	}
	if err := s.groups.CreateMember(ctx, m); err != nil {
		if errors.Is(err, domain.ErrConflict) {
			return nil, domain.NewError(domain.ErrConflict, "Thành viên này đã trong nhóm")
		}
		return nil, err
	}
	inviterName := "Một thành viên"
	if actor, err := s.users.FindByID(ctx, actorID); err == nil {
		if n := strings.TrimSpace(actor.Name); n != "" {
			inviterName = n
		} else if actor.Username != "" {
			inviterName = actor.Username
		}
	}
	if s.notify != nil {
		_ = s.notify.Notify(ctx, user.ID, string(domain.NotificationTypeGroupInvite), map[string]any{
			"title":     "Bạn được mời vào nhóm " + g.Name,
			"body":      inviterName + " đã mời bạn",
			"groupName": g.Name,
			"groupId":   groupID,
			"invitedBy": inviterName,
		})
	}
	return m, nil
}

type JoinInput struct {
	InviteCode string
}

func (s *Service) Join(ctx context.Context, actorID string, in JoinInput) (*domain.Group, error) {
	code := normalizeInviteCode(in.InviteCode)
	if code == "" {
		return nil, domain.NewError(domain.ErrValidation, "Nhập mã mời nhóm")
	}
	if n := len(code); n < 8 || n > 16 {
		return nil, domain.NewError(domain.ErrValidation, "Mã mời không hợp lệ (12 ký tự)")
	}
	g, err := s.groups.FindByInviteCode(ctx, code)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return nil, domain.NewError(domain.ErrNotFound, "Không tìm thấy nhóm với mã này")
		}
		return nil, err
	}
	if existing, err := s.groups.FindMemberByUser(ctx, g.ID, actorID); err == nil {
		if existing.IsActive() {
			return g, nil
		}
		if err := s.groups.UpdateMemberStatus(ctx, existing.ID, domain.MemberStatusActive); err != nil {
			return nil, err
		}
		return g, nil
	} else if !errors.Is(err, domain.ErrNotFound) {
		return nil, err
	}
	user, err := s.users.FindByID(ctx, actorID)
	if err != nil {
		return nil, err
	}
	nick := strings.TrimSpace(user.Name)
	if nick == "" {
		nick = user.Username
	}
	now := s.clock.Now()
	if err := s.groups.CreateMember(ctx, &domain.GroupMember{
		ID:        s.ids.New(),
		GroupID:   g.ID,
		UserID:    actorID,
		Nickname:  nick,
		Role:      domain.MemberRoleMember,
		Status:    domain.MemberStatusActive,
		CreatedAt: now,
	}); err != nil {
		if errors.Is(err, domain.ErrConflict) {
			return g, nil
		}
		return nil, err
	}
	return g, nil
}

func (s *Service) AcceptInvite(ctx context.Context, actorID, groupID string) (*domain.Group, error) {
	g, err := s.groups.FindByID(ctx, groupID)
	if err != nil {
		return nil, err
	}
	me, err := s.groups.FindMemberByUser(ctx, groupID, actorID)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return nil, domain.NewError(domain.ErrNotFound, "Không có lời mời vào nhóm này")
		}
		return nil, err
	}
	if me.IsActive() {
		return g, nil
	}
	if err := s.groups.UpdateMemberStatus(ctx, me.ID, domain.MemberStatusActive); err != nil {
		return nil, err
	}
	return g, nil
}

func (s *Service) DeclineInvite(ctx context.Context, actorID, groupID string) error {
	me, err := s.groups.FindMemberByUser(ctx, groupID, actorID)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return domain.NewError(domain.ErrNotFound, "Không có lời mời vào nhóm này")
		}
		return err
	}
	if me.IsActive() {
		return domain.NewError(domain.ErrInvalidState, "Bạn đã ở trong nhóm")
	}
	return s.groups.SoftDeleteMember(ctx, me.ID)
}

type RenameInput struct {
	Name             string
	RoundingUnit     *int
	OptimizationMode *domain.OptimizationMode
}

func (s *Service) Rename(ctx context.Context, actorID, groupID string, in RenameInput) (*domain.Group, error) {
	g, err := s.requireMember(ctx, actorID, groupID)
	if err != nil {
		return nil, err
	}
	me, err := s.groups.FindMemberByUser(ctx, groupID, actorID)
	if err != nil {
		return nil, err
	}
	if me.Role != domain.MemberRoleAdmin {
		return nil, domain.NewError(domain.ErrForbidden, "Chỉ trưởng nhóm được sửa thông tin nhóm")
	}

	changed := false
	if name := strings.TrimSpace(in.Name); name != "" {
		if n := utf8.RuneCountInString(name); n < 2 || n > 80 {
			return nil, domain.NewError(domain.ErrValidation, "Nhập tên nhóm (2–80 ký tự)")
		}
		if g.Name != name {
			g.Name = name
			changed = true
		}
	}
	if in.RoundingUnit != nil {
		unit := *in.RoundingUnit
		if _, ok := allowedRounding[unit]; !ok {
			return nil, domain.NewError(domain.ErrValidation, "Đơn vị làm tròn không hợp lệ")
		}
		if g.RoundingUnit != unit {
			g.RoundingUnit = unit
			changed = true
		}
	}
	modeChanged := false
	if in.OptimizationMode != nil {
		mode := *in.OptimizationMode
		switch mode {
		case domain.OptimizationModeOneHub, domain.OptimizationModeMinTx, domain.OptimizationModeMaxOnePerPerson:
		default:
			return nil, domain.NewError(domain.ErrValidation, "Chế độ tối ưu không hợp lệ")
		}
		if g.OptimizationMode != mode {
			g.OptimizationMode = mode
			changed = true
			modeChanged = true
		}
	}
	if !changed {
		// Require at least one field when caller intended an update with empty/invalid payload.
		if strings.TrimSpace(in.Name) == "" && in.RoundingUnit == nil && in.OptimizationMode == nil {
			return nil, domain.NewError(domain.ErrValidation, "Không có thay đổi")
		}
		return g, nil
	}
	g.UpdatedAt = s.clock.Now()
	if err := s.groups.UpdateGroup(ctx, g); err != nil {
		return nil, err
	}
	if modeChanged && s.modeSync != nil {
		if err := s.modeSync.SyncGroupOptimizationMode(ctx, actorID, groupID, g.OptimizationMode); err != nil {
			return nil, err
		}
	}
	return g, nil
}

func (s *Service) Leave(ctx context.Context, actorID, groupID string) error {
	if _, err := s.requireMember(ctx, actorID, groupID); err != nil {
		return err
	}
	me, err := s.groups.FindMemberByUser(ctx, groupID, actorID)
	if err != nil {
		return err
	}
	if me.Role == domain.MemberRoleAdmin {
		n, err := s.groups.CountAdmins(ctx, groupID)
		if err != nil {
			return err
		}
		if n <= 1 {
			return domain.NewError(domain.ErrInvalidState, "Chuyển quyền trưởng nhóm trước khi rời")
		}
	}
	return s.groups.SoftDeleteMember(ctx, me.ID)
}

func (s *Service) RemoveMember(ctx context.Context, actorID, groupID, memberID string) error {
	if _, err := s.requireMember(ctx, actorID, groupID); err != nil {
		return err
	}
	actor, err := s.groups.FindMemberByUser(ctx, groupID, actorID)
	if err != nil {
		return err
	}
	if actor.Role != domain.MemberRoleAdmin {
		return domain.NewError(domain.ErrForbidden, "Chỉ trưởng nhóm được xoá thành viên")
	}
	target, err := s.groups.FindMemberByID(ctx, memberID)
	if err != nil {
		return err
	}
	if target.GroupID != groupID {
		return domain.ErrNotFound
	}
	if target.UserID == actorID {
		return domain.NewError(domain.ErrInvalidState, "Dùng Rời nhóm để tự thoát")
	}
	if target.Role == domain.MemberRoleAdmin {
		n, err := s.groups.CountAdmins(ctx, groupID)
		if err != nil {
			return err
		}
		if n <= 1 {
			return domain.NewError(domain.ErrInvalidState, "Không thể xoá trưởng nhóm cuối cùng")
		}
	}
	return s.groups.SoftDeleteMember(ctx, target.ID)
}

func (s *Service) Delete(ctx context.Context, actorID, groupID string) error {
	if _, err := s.requireMember(ctx, actorID, groupID); err != nil {
		return err
	}
	me, err := s.groups.FindMemberByUser(ctx, groupID, actorID)
	if err != nil {
		return err
	}
	if me.Role != domain.MemberRoleAdmin {
		return domain.NewError(domain.ErrForbidden, "Chỉ trưởng nhóm được xoá nhóm")
	}
	// Đổi invite_code để mã cũ không còn join được; giữ unique index.
	freed := "DEL-" + groupID
	if len(freed) > 64 {
		freed = freed[:64]
	}
	return s.groups.SoftDelete(ctx, groupID, freed)
}

func normalizeInviteCode(raw string) string {
	s := strings.ToUpper(strings.TrimSpace(raw))
	s = strings.ReplaceAll(s, " ", "")
	return s
}

func randomInviteCode() (string, error) {
	b := make([]byte, inviteCodeLen)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	out := make([]byte, inviteCodeLen)
	for i, v := range b {
		out[i] = inviteAlphabet[int(v)%len(inviteAlphabet)]
	}
	return string(out), nil
}
