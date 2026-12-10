package session

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"unicode/utf8"

	"smartsplit/internal/domain"
	"smartsplit/internal/optimizer"
	"smartsplit/internal/usecase"
)

type GroupGuard interface {
	FindByID(ctx context.Context, id string) (*domain.Group, error)
	IsMember(ctx context.Context, groupID, userID string) (bool, error)
	ListMembers(ctx context.Context, groupID string) ([]domain.MemberProfile, error)
	FindMemberByUser(ctx context.Context, groupID, userID string) (*domain.GroupMember, error)
}

type SessionStore interface {
	Create(ctx context.Context, s *domain.Session) error
	Update(ctx context.Context, s *domain.Session) error
	SoftDelete(ctx context.Context, id string) error
	FindByID(ctx context.Context, id string) (*domain.Session, error)
	ListForGroup(ctx context.Context, groupID string) ([]domain.SessionListItem, error)
}

type ExpenseStore interface {
	CreateWithSplits(ctx context.Context, e *domain.Expense) error
	FindByID(ctx context.Context, id string) (*domain.Expense, error)
	UpdateWithSplits(ctx context.Context, e *domain.Expense) error
	SoftDelete(ctx context.Context, id string) error
	ListBySession(ctx context.Context, sessionID string) ([]domain.Expense, error)
}

type SettlementStore interface {
	ListBySession(ctx context.Context, sessionID string) ([]domain.Settlement, error)
	FindByID(ctx context.Context, id string) (*domain.Settlement, error)
	Create(ctx context.Context, s *domain.Settlement) error
	Update(ctx context.Context, s *domain.Settlement) error
	DeletePendingBySession(ctx context.Context, sessionID string) error
	ListPendingForPayeeOutsideSession(
		ctx context.Context,
		groupID, toMemberID, excludeSessionID string,
	) ([]domain.Settlement, error)
}

type FileLookup interface {
	FindByID(ctx context.Context, id string) (*domain.StorageFile, error)
}

type Service struct {
	groups      GroupGuard
	sessions    SessionStore
	expenses    ExpenseStore
	settlements SettlementStore
	files       FileLookup
	notify      usecase.Notifier
	audit       usecase.Auditor
	tx          usecase.TxManager
	ids         usecase.IDGenerator
	clock       usecase.Clock
}

func NewService(
	groups GroupGuard,
	sessions SessionStore,
	expenses ExpenseStore,
	settlements SettlementStore,
	tx usecase.TxManager,
	ids usecase.IDGenerator,
	clock usecase.Clock,
) *Service {
	return &Service{
		groups:      groups,
		sessions:    sessions,
		expenses:    expenses,
		settlements: settlements,
		tx:          tx,
		ids:         ids,
		clock:       clock,
	}
}

func (s *Service) WithNotifier(n usecase.Notifier) *Service {
	s.notify = n
	return s
}

func (s *Service) WithFiles(files FileLookup) *Service {
	s.files = files
	return s
}

func (s *Service) WithAuditor(a usecase.Auditor) *Service {
	s.audit = a
	return s
}

func (s *Service) writeAudit(ctx context.Context, actorID, entity, entityID string, action domain.AuditAction, diff map[string]any) error {
	if s.audit == nil {
		return nil
	}
	if diff == nil {
		diff = map[string]any{}
	}
	return s.audit.Write(ctx, &domain.AuditLog{
		ID:        s.ids.New(),
		Entity:    entity,
		EntityID:  entityID,
		ActorID:   actorID,
		Action:    action,
		Diff:      diff,
		CreatedAt: s.clock.Now(),
	})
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

func (s *Service) List(ctx context.Context, actorID, groupID string) ([]domain.SessionListItem, error) {
	if _, err := s.requireMember(ctx, actorID, groupID); err != nil {
		return nil, err
	}
	return s.sessions.ListForGroup(ctx, groupID)
}

type CreateInput struct {
	Title string
}

func (s *Service) Create(ctx context.Context, actorID, groupID string, in CreateInput) (*domain.Session, error) {
	g, err := s.requireMember(ctx, actorID, groupID)
	if err != nil {
		return nil, err
	}
	title := strings.TrimSpace(in.Title)
	if title == "" {
		title = "Hôm nay"
	}
	if n := utf8.RuneCountInString(title); n > 80 {
		return nil, domain.NewError(domain.ErrValidation, "Tên buổi chơi tối đa 80 ký tự")
	}
	mode := g.OptimizationMode
	switch mode {
	case domain.OptimizationModeOneHub, domain.OptimizationModeMinTx, domain.OptimizationModeMaxOnePerPerson:
	default:
		mode = domain.OptimizationModeMaxOnePerPerson
	}
	now := s.clock.Now()
	sess := &domain.Session{
		ID:               s.ids.New(),
		GroupID:          groupID,
		Title:            title,
		SessionDate:      now,
		Status:           domain.SessionStatusOpen,
		OptimizationMode: mode,
		CreatedAt:        now,
		UpdatedAt:        now,
	}
	if err := s.sessions.Create(ctx, sess); err != nil {
		return nil, err
	}
	return sess, nil
}

type MySummary struct {
	MemberID string
	Owed     int64
	Prepaid  int64
	Paid     int64
	Net      int64
	Lines    []MyLine
}

type MyLine struct {
	ExpenseID string
	Title     string
	Owed      int64
}

type Snapshot struct {
	Session      domain.Session
	ExpenseCount int
	TotalAmount  int64
	Expenses     []domain.Expense
	Transfers    []domain.Settlement
	Confirmed    int
	Me           *MySummary
}

func (s *Service) Get(ctx context.Context, actorID, groupID, sessionID string) (*Snapshot, error) {
	if _, err := s.requireMember(ctx, actorID, groupID); err != nil {
		return nil, err
	}
	sess, err := s.sessions.FindByID(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	if sess.GroupID != groupID {
		return nil, domain.ErrNotFound
	}
	return s.buildSnapshot(ctx, actorID, groupID, sess)
}

type AddExpenseInput struct {
	Title                string
	Amount               int64
	PaidByMemberID       string
	SplitType            domain.SplitType
	ParticipantMemberIDs []string
	Percents             map[string]int
	ExactAmounts         map[string]int64
	Shares               map[string]int
	ReceiptFileID        *string
}

func (s *Service) validateExpenseInput(ctx context.Context, groupID string, in AddExpenseInput) (title string, splitType domain.SplitType, shares map[string]domain.Money, err error) {
	title = strings.TrimSpace(in.Title)
	if n := utf8.RuneCountInString(title); n < 1 || n > 80 {
		return "", "", nil, domain.NewError(domain.ErrValidation, "Nhập tên khoản (1–80 ký tự)")
	}
	if in.Amount <= 0 {
		return "", "", nil, domain.NewError(domain.ErrValidation, "Số tiền phải lớn hơn 0")
	}
	if len(in.ParticipantMemberIDs) == 0 {
		return "", "", nil, domain.NewError(domain.ErrValidation, "Chọn ít nhất một người chia")
	}
	members, err := s.groups.ListMembers(ctx, groupID)
	if err != nil {
		return "", "", nil, err
	}
	inGroup := map[string]struct{}{}
	for _, m := range members {
		if !m.IsActive() {
			continue
		}
		inGroup[m.ID] = struct{}{}
	}
	if _, ok := inGroup[in.PaidByMemberID]; !ok {
		return "", "", nil, domain.NewError(domain.ErrValidation, "Người ứng trước không thuộc nhóm")
	}
	for _, id := range in.ParticipantMemberIDs {
		if _, ok := inGroup[id]; !ok {
			return "", "", nil, domain.NewError(domain.ErrValidation, "Người tham gia không thuộc nhóm")
		}
	}
	splitType = in.SplitType
	if splitType == "" {
		splitType = domain.SplitTypeEqual
	}
	if splitType == domain.SplitTypeCarryOver {
		return "", "", nil, domain.NewError(domain.ErrValidation, "Không tạo khoản CARRY_OVER thủ công — dùng gộp nợ sót")
	}
	shares, err = computeShares(in.Amount, splitType, in.ParticipantMemberIDs, in.Percents, in.ExactAmounts, in.Shares)
	if err != nil {
		return "", "", nil, err
	}
	return title, splitType, shares, nil
}

func (s *Service) resolveReceiptFile(ctx context.Context, groupID string, fileID *string) (*string, error) {
	if fileID == nil || strings.TrimSpace(*fileID) == "" {
		return nil, nil
	}
	id := strings.TrimSpace(*fileID)
	if s.files == nil {
		return nil, domain.NewError(domain.ErrValidation, "Chưa cấu hình kho ảnh")
	}
	f, err := s.files.FindByID(ctx, id)
	if err != nil {
		return nil, domain.NewError(domain.ErrValidation, "Ảnh hóa đơn không tồn tại")
	}
	if f.GroupID == nil || *f.GroupID != groupID {
		return nil, domain.NewError(domain.ErrValidation, "Ảnh hóa đơn không thuộc nhóm này")
	}
	if f.Category != domain.StorageCategoryReceipt && f.Category != domain.StorageCategoryMisc {
		return nil, domain.NewError(domain.ErrValidation, "File phải là hóa đơn")
	}
	return &id, nil
}

func (s *Service) resolveProofFile(ctx context.Context, groupID string, fileID *string) (*string, error) {
	if fileID == nil || strings.TrimSpace(*fileID) == "" {
		return nil, nil
	}
	id := strings.TrimSpace(*fileID)
	if s.files == nil {
		return nil, domain.NewError(domain.ErrValidation, "Chưa cấu hình kho ảnh")
	}
	f, err := s.files.FindByID(ctx, id)
	if err != nil {
		return nil, domain.NewError(domain.ErrValidation, "Ảnh bill CK không tồn tại")
	}
	if f.GroupID == nil || *f.GroupID != groupID {
		return nil, domain.NewError(domain.ErrValidation, "Ảnh bill CK không thuộc nhóm này")
	}
	if f.Category != domain.StorageCategoryTransferProof && f.Category != domain.StorageCategoryMisc {
		return nil, domain.NewError(domain.ErrValidation, "File phải là bill chuyển khoản")
	}
	return &id, nil
}

func buildSplits(expenseID string, splitType domain.SplitType, participantIDs []string, percents map[string]int, shareWeights map[string]int, shares map[string]domain.Money, newID func() string) []domain.ExpenseSplit {
	out := make([]domain.ExpenseSplit, 0, len(participantIDs))
	for _, id := range participantIDs {
		var sv *domain.BasisPoints
		switch splitType {
		case domain.SplitTypePercent:
			if p, ok := percents[id]; ok {
				v := domain.BasisPoints(p * 100)
				sv = &v
			}
		case domain.SplitTypeShares:
			if w, ok := shareWeights[id]; ok {
				v := domain.BasisPoints(w)
				sv = &v
			}
		}
		out = append(out, domain.ExpenseSplit{
			ID:         newID(),
			ExpenseID:  expenseID,
			MemberID:   id,
			ShareValue: sv,
			OwedAmount: shares[id],
		})
	}
	return out
}

func expenseMutationBlocked(status domain.SessionStatus) error {
	switch status {
	case domain.SessionStatusSettling:
		return domain.NewError(domain.ErrInvalidState, "Buổi đang chốt, không thêm/sửa/xoá khoản")
	case domain.SessionStatusArchived:
		return domain.NewError(domain.ErrInvalidState, "Buổi đã lưu trữ, không thêm/sửa/xoá khoản")
	default:
		return nil
	}
}

func (s *Service) AddExpense(ctx context.Context, actorID, groupID, sessionID string, in AddExpenseInput) (*Snapshot, error) {
	g, sess, err := s.loadSession(ctx, actorID, groupID, sessionID)
	if err != nil {
		return nil, err
	}
	if err := expenseMutationBlocked(sess.Status); err != nil {
		return nil, err
	}
	title, splitType, shares, err := s.validateExpenseInput(ctx, groupID, in)
	if err != nil {
		return nil, err
	}
	receiptID, err := s.resolveReceiptFile(ctx, groupID, in.ReceiptFileID)
	if err != nil {
		return nil, err
	}
	optimizer.ApplyFloorRounding(shares, g.RoundingUnit, in.PaidByMemberID)

	now := s.clock.Now()
	expID := s.ids.New()
	exp := &domain.Expense{
		ID:             expID,
		SessionID:      sessionID,
		PaidByMemberID: in.PaidByMemberID,
		Title:          title,
		Amount:         domain.Money(in.Amount),
		SplitType:      splitType,
		ReceiptFileID:  receiptID,
		CreatedAt:      now,
		UpdatedAt:      now,
		Splits:         buildSplits(expID, splitType, in.ParticipantMemberIDs, in.Percents, in.Shares, shares, s.ids.New),
	}

	err = s.tx.WithTx(ctx, func(ctx context.Context) error {
		if err := s.expenses.CreateWithSplits(ctx, exp); err != nil {
			return err
		}
		if err := s.writeAudit(ctx, actorID, domain.AuditEntityExpense, exp.ID, domain.AuditActionCreate, map[string]any{
			"title":          title,
			"amount":         in.Amount,
			"splitType":      string(splitType),
			"sessionId":      sessionID,
			"paidByMemberId": in.PaidByMemberID,
		}); err != nil {
			return err
		}
		return s.recalcSettlements(ctx, sess, g.RoundingUnit)
	})
	if err != nil {
		return nil, err
	}
	s.notifyGroupExcept(ctx, actorID, groupID, string(domain.NotificationTypeExpenseAdded), map[string]any{
		"title":     "Khoản chi mới",
		"body":      fmt.Sprintf("%s · %s", sess.Title, title),
		"groupId":   groupID,
		"sessionId": sessionID,
		"expenseId": expID,
		"link":      "/groups/" + groupID,
	})
	return s.buildSnapshot(ctx, actorID, groupID, sess)
}

func (s *Service) UpdateExpense(ctx context.Context, actorID, groupID, sessionID, expenseID string, in AddExpenseInput) (*Snapshot, error) {
	g, sess, err := s.loadSession(ctx, actorID, groupID, sessionID)
	if err != nil {
		return nil, err
	}
	if err := expenseMutationBlocked(sess.Status); err != nil {
		return nil, err
	}
	exp, err := s.expenses.FindByID(ctx, expenseID)
	if err != nil {
		return nil, err
	}
	if exp.SessionID != sessionID {
		return nil, domain.ErrNotFound
	}
	if exp.SplitType == domain.SplitTypeCarryOver {
		return nil, domain.NewError(domain.ErrInvalidState, "Khoản gộp nợ sót không sửa được")
	}
	title, splitType, shares, err := s.validateExpenseInput(ctx, groupID, in)
	if err != nil {
		return nil, err
	}
	receiptID, err := s.resolveReceiptFile(ctx, groupID, in.ReceiptFileID)
	if err != nil {
		return nil, err
	}
	optimizer.ApplyFloorRounding(shares, g.RoundingUnit, in.PaidByMemberID)

	before := map[string]any{
		"title":          exp.Title,
		"amount":         exp.Amount.Int64(),
		"splitType":      string(exp.SplitType),
		"paidByMemberId": exp.PaidByMemberID,
	}

	now := s.clock.Now()
	exp.PaidByMemberID = in.PaidByMemberID
	exp.Title = title
	exp.Amount = domain.Money(in.Amount)
	exp.SplitType = splitType
	exp.ReceiptFileID = receiptID
	exp.UpdatedAt = now
	exp.Splits = buildSplits(exp.ID, splitType, in.ParticipantMemberIDs, in.Percents, in.Shares, shares, s.ids.New)

	err = s.tx.WithTx(ctx, func(ctx context.Context) error {
		if err := s.expenses.UpdateWithSplits(ctx, exp); err != nil {
			return err
		}
		if err := s.writeAudit(ctx, actorID, domain.AuditEntityExpense, exp.ID, domain.AuditActionUpdate, map[string]any{
			"before": before,
			"after": map[string]any{
				"title":          exp.Title,
				"amount":         exp.Amount.Int64(),
				"splitType":      string(exp.SplitType),
				"paidByMemberId": exp.PaidByMemberID,
			},
		}); err != nil {
			return err
		}
		return s.recalcSettlements(ctx, sess, g.RoundingUnit)
	})
	if err != nil {
		return nil, err
	}
	return s.buildSnapshot(ctx, actorID, groupID, sess)
}

func (s *Service) DeleteExpense(ctx context.Context, actorID, groupID, sessionID, expenseID string) (*Snapshot, error) {
	g, sess, err := s.loadSession(ctx, actorID, groupID, sessionID)
	if err != nil {
		return nil, err
	}
	if err := expenseMutationBlocked(sess.Status); err != nil {
		return nil, err
	}
	exp, err := s.expenses.FindByID(ctx, expenseID)
	if err != nil {
		return nil, err
	}
	if exp.SessionID != sessionID {
		return nil, domain.ErrNotFound
	}
	if exp.SplitType == domain.SplitTypeCarryOver {
		return nil, domain.NewError(domain.ErrInvalidState, "Khoản gộp nợ sót không xoá được")
	}
	err = s.tx.WithTx(ctx, func(ctx context.Context) error {
		if err := s.expenses.SoftDelete(ctx, expenseID); err != nil {
			return err
		}
		if err := s.writeAudit(ctx, actorID, domain.AuditEntityExpense, expenseID, domain.AuditActionDelete, map[string]any{
			"title":     exp.Title,
			"amount":    exp.Amount.Int64(),
			"sessionId": sessionID,
		}); err != nil {
			return err
		}
		return s.recalcSettlements(ctx, sess, g.RoundingUnit)
	})
	if err != nil {
		return nil, err
	}
	return s.buildSnapshot(ctx, actorID, groupID, sess)
}

type UpdateInput struct {
	Title            *string
	Status           *domain.SessionStatus
	OptimizationMode *domain.OptimizationMode
}

func (s *Service) loadSession(ctx context.Context, actorID, groupID, sessionID string) (*domain.Group, *domain.Session, error) {
	g, err := s.requireMember(ctx, actorID, groupID)
	if err != nil {
		return nil, nil, err
	}
	sess, err := s.sessions.FindByID(ctx, sessionID)
	if err != nil {
		return nil, nil, err
	}
	if sess.GroupID != groupID {
		return nil, nil, domain.ErrNotFound
	}
	return g, sess, nil
}

func (s *Service) Update(ctx context.Context, actorID, groupID, sessionID string, in UpdateInput) (*Snapshot, error) {
	if in.Title == nil && in.Status == nil && in.OptimizationMode == nil {
		return nil, domain.NewError(domain.ErrValidation, "Không có thay đổi")
	}
	g, sess, err := s.loadSession(ctx, actorID, groupID, sessionID)
	if err != nil {
		return nil, err
	}

	fromTitle := sess.Title
	fromStatus := sess.Status
	fromMode := sess.OptimizationMode

	changed := false
	modeChanged := false
	becameSettling := false

	if in.Title != nil {
		title := strings.TrimSpace(*in.Title)
		if title == "" {
			return nil, domain.NewError(domain.ErrValidation, "Tên buổi không được trống")
		}
		if n := utf8.RuneCountInString(title); n > 80 {
			return nil, domain.NewError(domain.ErrValidation, "Tên buổi chơi tối đa 80 ký tự")
		}
		if sess.Title != title {
			sess.Title = title
			changed = true
		}
	}

	if in.Status != nil {
		status := *in.Status
		switch status {
		case domain.SessionStatusOpen, domain.SessionStatusSettling, domain.SessionStatusArchived:
		default:
			return nil, domain.NewError(domain.ErrValidation, "Trạng thái buổi không hợp lệ")
		}
		if sess.Status != status {
			if status == domain.SessionStatusSettling && sess.Status != domain.SessionStatusSettling {
				becameSettling = true
			}
			sess.Status = status
			changed = true
		}
	}

	if in.OptimizationMode != nil {
		actor, err := s.groups.FindMemberByUser(ctx, groupID, actorID)
		if err != nil {
			return nil, err
		}
		if actor.Role != domain.MemberRoleAdmin {
			return nil, domain.NewError(domain.ErrForbidden, "Chỉ trưởng nhóm được đổi chế độ tối ưu")
		}
		mode := *in.OptimizationMode
		switch mode {
		case domain.OptimizationModeOneHub, domain.OptimizationModeMinTx, domain.OptimizationModeMaxOnePerPerson:
		default:
			return nil, domain.NewError(domain.ErrValidation, "Chế độ tối ưu không hợp lệ")
		}
		if sess.Status == domain.SessionStatusArchived {
			return nil, domain.NewError(domain.ErrInvalidState, "Buổi đã lưu trữ, không đổi chế độ")
		}
		if sess.OptimizationMode != mode {
			sess.OptimizationMode = mode
			changed = true
			modeChanged = true
		}
	}

	if !changed {
		return s.buildSnapshot(ctx, actorID, groupID, sess)
	}

	sess.UpdatedAt = s.clock.Now()
	action := domain.AuditActionUpdate
	if fromStatus != sess.Status && sess.Status == domain.SessionStatusOpen &&
		(fromStatus == domain.SessionStatusSettling || fromStatus == domain.SessionStatusArchived) {
		action = domain.AuditActionReopen
	}
	diff := map[string]any{}
	if fromTitle != sess.Title {
		diff["title"] = map[string]any{"from": fromTitle, "to": sess.Title}
	}
	if fromStatus != sess.Status {
		diff["status"] = map[string]any{"from": string(fromStatus), "to": string(sess.Status)}
	}
	if fromMode != sess.OptimizationMode {
		diff["optimizationMode"] = map[string]any{"from": string(fromMode), "to": string(sess.OptimizationMode)}
	}

	err = s.tx.WithTx(ctx, func(ctx context.Context) error {
		if err := s.sessions.Update(ctx, sess); err != nil {
			return err
		}
		if modeChanged {
			if err := s.recalcSettlements(ctx, sess, g.RoundingUnit); err != nil {
				return err
			}
		}
		return s.writeAudit(ctx, actorID, domain.AuditEntitySession, sess.ID, action, diff)
	})
	if err != nil {
		return nil, err
	}
	if becameSettling {
		s.notifyGroupExcept(ctx, actorID, groupID, string(domain.NotificationTypeSessionSettling), map[string]any{
			"title":     "Buổi đang chốt tiền",
			"body":      sess.Title,
			"groupId":   groupID,
			"sessionId": sessionID,
			"link":      "/groups/" + groupID,
		})
	}
	return s.buildSnapshot(ctx, actorID, groupID, sess)
}

func (s *Service) SetMode(ctx context.Context, actorID, groupID, sessionID string, mode domain.OptimizationMode) (*Snapshot, error) {
	return s.Update(ctx, actorID, groupID, sessionID, UpdateInput{OptimizationMode: &mode})
}

// SyncGroupOptimizationMode updates every non-archived session in the group
// to the newly chosen group optimization mode and recalculates pending transfers.
func (s *Service) SyncGroupOptimizationMode(ctx context.Context, actorID, groupID string, mode domain.OptimizationMode) error {
	items, err := s.sessions.ListForGroup(ctx, groupID)
	if err != nil {
		return err
	}
	for _, item := range items {
		if item.Session.Status == domain.SessionStatusArchived || item.Session.OptimizationMode == mode {
			continue
		}
		if _, err := s.Update(ctx, actorID, groupID, item.Session.ID, UpdateInput{OptimizationMode: &mode}); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) Delete(ctx context.Context, actorID, groupID, sessionID string) error {
	_, sess, err := s.loadSession(ctx, actorID, groupID, sessionID)
	if err != nil {
		return err
	}
	return s.tx.WithTx(ctx, func(ctx context.Context) error {
		if err := s.sessions.SoftDelete(ctx, sess.ID); err != nil {
			return err
		}
		return s.writeAudit(ctx, actorID, domain.AuditEntitySession, sess.ID, domain.AuditActionDelete, map[string]any{
			"title":   sess.Title,
			"status":  string(sess.Status),
			"groupId": groupID,
		})
	})
}

type ConfirmInput struct {
	ProofFileID *string
}

func (s *Service) Confirm(ctx context.Context, actorID, groupID, sessionID, settlementID string, in ConfirmInput) (*Snapshot, error) {
	if _, err := s.requireMember(ctx, actorID, groupID); err != nil {
		return nil, err
	}
	sess, err := s.sessions.FindByID(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	if sess.GroupID != groupID {
		return nil, domain.ErrNotFound
	}
	st, err := s.settlements.FindByID(ctx, settlementID)
	if err != nil {
		return nil, err
	}
	if st.SessionID != sessionID {
		return nil, domain.ErrNotFound
	}
	if st.Status != domain.SettlementStatusPending {
		return nil, domain.NewError(domain.ErrInvalidState, "Lệnh này đã xử lý")
	}
	me, err := s.groups.FindMemberByUser(ctx, groupID, actorID)
	if err != nil {
		return nil, err
	}
	if me.ID != st.ToMemberID {
		return nil, domain.NewError(domain.ErrForbidden, "Chỉ người nhận được xác nhận đã chuyển")
	}
	proofID, err := s.resolveProofFile(ctx, groupID, in.ProofFileID)
	if err != nil {
		return nil, err
	}
	now := s.clock.Now()
	st.Status = domain.SettlementStatusConfirmed
	st.ConfirmedAt = &now
	st.UpdatedAt = now
	if proofID != nil {
		st.ProofFileID = proofID
	}
	err = s.tx.WithTx(ctx, func(ctx context.Context) error {
		if err := s.settlements.Update(ctx, st); err != nil {
			return err
		}
		return s.writeAudit(ctx, actorID, domain.AuditEntitySettlement, st.ID, domain.AuditActionUpdate, map[string]any{
			"status":       string(domain.SettlementStatusConfirmed),
			"amount":       st.Amount.Int64(),
			"fromMemberId": st.FromMemberID,
			"toMemberId":   st.ToMemberID,
			"sessionId":    sessionID,
		})
	})
	if err != nil {
		return nil, err
	}
	s.notifyMemberUser(ctx, groupID, st.FromMemberID, string(domain.NotificationTypeSettlementPaid), map[string]any{
		"title":        "Đã xác nhận chuyển khoản",
		"body":         fmt.Sprintf("%s · %dđ", sess.Title, st.Amount.Int64()),
		"groupId":      groupID,
		"sessionId":    sessionID,
		"settlementId": settlementID,
		"link":         "/groups/" + groupID,
	})
	return s.buildSnapshot(ctx, actorID, groupID, sess)
}

func (s *Service) AttachProof(ctx context.Context, actorID, groupID, sessionID, settlementID string, proofFileID string) (*Snapshot, error) {
	if _, err := s.requireMember(ctx, actorID, groupID); err != nil {
		return nil, err
	}
	sess, err := s.sessions.FindByID(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	if sess.GroupID != groupID {
		return nil, domain.ErrNotFound
	}
	st, err := s.settlements.FindByID(ctx, settlementID)
	if err != nil {
		return nil, err
	}
	if st.SessionID != sessionID {
		return nil, domain.ErrNotFound
	}
	if st.Status == domain.SettlementStatusRolledOver {
		return nil, domain.NewError(domain.ErrInvalidState, "Lệnh đã gộp sang buổi khác")
	}
	me, err := s.groups.FindMemberByUser(ctx, groupID, actorID)
	if err != nil {
		return nil, err
	}
	if me.ID != st.FromMemberID && me.ID != st.ToMemberID {
		return nil, domain.NewError(domain.ErrForbidden, "Chỉ người gửi hoặc nhận mới gắn bill CK")
	}
	proofID, err := s.resolveProofFile(ctx, groupID, &proofFileID)
	if err != nil {
		return nil, err
	}
	if proofID == nil {
		return nil, domain.NewError(domain.ErrValidation, "Thiếu ảnh bill CK")
	}
	st.ProofFileID = proofID
	st.UpdatedAt = s.clock.Now()
	err = s.tx.WithTx(ctx, func(ctx context.Context) error {
		if err := s.settlements.Update(ctx, st); err != nil {
			return err
		}
		return s.writeAudit(ctx, actorID, domain.AuditEntitySettlement, st.ID, domain.AuditActionUpdate, map[string]any{
			"proofFileId": *proofID,
			"sessionId":   sessionID,
		})
	})
	if err != nil {
		return nil, err
	}
	return s.buildSnapshot(ctx, actorID, groupID, sess)
}

type CarryOverCandidate struct {
	Settlement   domain.Settlement
	SessionID    string
	SessionTitle string
}

func (s *Service) ListCarryOverCandidates(ctx context.Context, actorID, groupID, sessionID string) ([]CarryOverCandidate, error) {
	_, sess, err := s.loadSession(ctx, actorID, groupID, sessionID)
	if err != nil {
		return nil, err
	}
	me, err := s.groups.FindMemberByUser(ctx, groupID, actorID)
	if err != nil {
		return nil, err
	}
	pending, err := s.settlements.ListPendingForPayeeOutsideSession(ctx, groupID, me.ID, sess.ID)
	if err != nil {
		return nil, err
	}
	out := make([]CarryOverCandidate, 0, len(pending))
	for _, st := range pending {
		src, err := s.sessions.FindByID(ctx, st.SessionID)
		title := "Buổi trước"
		if err == nil {
			title = src.Title
		}
		out = append(out, CarryOverCandidate{
			Settlement:   st,
			SessionID:    st.SessionID,
			SessionTitle: title,
		})
	}
	return out, nil
}

type CarryOverInput struct {
	SettlementIDs []string // selected → roll into this session; others for this payee → confirm as done
}

func (s *Service) CarryOver(ctx context.Context, actorID, groupID, sessionID string, in CarryOverInput) (*Snapshot, error) {
	g, sess, err := s.loadSession(ctx, actorID, groupID, sessionID)
	if err != nil {
		return nil, err
	}
	if sess.Status != domain.SessionStatusOpen {
		return nil, domain.NewError(domain.ErrInvalidState, "Chỉ gộp nợ vào buổi đang mở")
	}
	me, err := s.groups.FindMemberByUser(ctx, groupID, actorID)
	if err != nil {
		return nil, err
	}
	candidates, err := s.settlements.ListPendingForPayeeOutsideSession(ctx, groupID, me.ID, sess.ID)
	if err != nil {
		return nil, err
	}
	byID := make(map[string]domain.Settlement, len(candidates))
	for _, st := range candidates {
		byID[st.ID] = st
	}
	selected := make(map[string]struct{}, len(in.SettlementIDs))
	for _, id := range in.SettlementIDs {
		id = strings.TrimSpace(id)
		if id == "" {
			continue
		}
		if _, ok := byID[id]; !ok {
			return nil, domain.NewError(domain.ErrValidation, "Lệnh gộp không hợp lệ hoặc không thuộc bạn")
		}
		selected[id] = struct{}{}
	}

	members, err := s.groups.ListMembers(ctx, groupID)
	if err != nil {
		return nil, err
	}
	nick := map[string]string{}
	for _, m := range members {
		nick[m.ID] = m.Nickname
	}

	err = s.tx.WithTx(ctx, func(ctx context.Context) error {
		now := s.clock.Now()
		rolled := make([]string, 0)
		cleared := make([]string, 0)
		for _, st := range candidates {
			fresh, err := s.settlements.FindByID(ctx, st.ID)
			if err != nil {
				return err
			}
			if fresh.Status != domain.SettlementStatusPending {
				continue
			}
			if _, roll := selected[st.ID]; roll {
				srcTitle := "Buổi trước"
				if src, err := s.sessions.FindByID(ctx, st.SessionID); err == nil {
					srcTitle = src.Title
				}
				fromName := nick[st.FromMemberID]
				if fromName == "" {
					fromName = "ai đó"
				}
				expID := s.ids.New()
				amount := st.Amount
				exp := &domain.Expense{
					ID:             expID,
					SessionID:      sess.ID,
					PaidByMemberID: st.ToMemberID,
					Title:          fmt.Sprintf("Nợ sót · %s (%s)", srcTitle, fromName),
					Amount:         amount,
					SplitType:      domain.SplitTypeCarryOver,
					CreatedAt:      now,
					UpdatedAt:      now,
					Splits: []domain.ExpenseSplit{{
						ID:         s.ids.New(),
						ExpenseID:  expID,
						MemberID:   st.FromMemberID,
						OwedAmount: amount,
					}},
				}
				if err := s.expenses.CreateWithSplits(ctx, exp); err != nil {
					return err
				}
				if err := s.writeAudit(ctx, actorID, domain.AuditEntityExpense, expID, domain.AuditActionCreate, map[string]any{
					"title":              exp.Title,
					"amount":             amount.Int64(),
					"splitType":          string(domain.SplitTypeCarryOver),
					"sessionId":          sess.ID,
					"sourceSettlementId": st.ID,
				}); err != nil {
					return err
				}
				fresh.Status = domain.SettlementStatusRolledOver
				fresh.RolledIntoExpenseID = &expID
				fresh.UpdatedAt = now
				if err := s.settlements.Update(ctx, fresh); err != nil {
					return err
				}
				rolled = append(rolled, st.ID)
				continue
			}
			// Unselected → mark done outside app
			fresh.Status = domain.SettlementStatusConfirmed
			fresh.ConfirmedAt = &now
			fresh.UpdatedAt = now
			if err := s.settlements.Update(ctx, fresh); err != nil {
				return err
			}
			cleared = append(cleared, st.ID)
		}
		if err := s.writeAudit(ctx, actorID, domain.AuditEntitySession, sess.ID, domain.AuditActionUpdate, map[string]any{
			"carryOver": true,
			"rolled":    rolled,
			"cleared":   cleared,
		}); err != nil {
			return err
		}
		return s.recalcSettlements(ctx, sess, g.RoundingUnit)
	})
	if err != nil {
		return nil, err
	}
	return s.buildSnapshot(ctx, actorID, groupID, sess)
}

func (s *Service) notifyGroupExcept(ctx context.Context, actorID, groupID, notifType string, payload map[string]any) {
	if s.notify == nil {
		return
	}
	members, err := s.groups.ListMembers(ctx, groupID)
	if err != nil {
		slog.Warn("notify list members failed", "group_id", groupID, "err", err)
		return
	}
	for _, m := range members {
		if m.UserID == "" || m.UserID == actorID {
			continue
		}
		if err := s.notify.Notify(ctx, m.UserID, notifType, payload); err != nil {
			slog.Warn("notify failed", "user_id", m.UserID, "type", notifType, "err", err)
		}
	}
}

func (s *Service) notifyMemberUser(ctx context.Context, groupID, memberID, notifType string, payload map[string]any) {
	if s.notify == nil {
		return
	}
	members, err := s.groups.ListMembers(ctx, groupID)
	if err != nil {
		slog.Warn("notify list members failed", "group_id", groupID, "err", err)
		return
	}
	for _, m := range members {
		if m.ID != memberID || m.UserID == "" {
			continue
		}
		if err := s.notify.Notify(ctx, m.UserID, notifType, payload); err != nil {
			slog.Warn("notify failed", "user_id", m.UserID, "type", notifType, "err", err)
		}
		return
	}
}

func (s *Service) buildSnapshot(ctx context.Context, actorID, groupID string, sess *domain.Session) (*Snapshot, error) {
	expenses, err := s.expenses.ListBySession(ctx, sess.ID)
	if err != nil {
		return nil, err
	}
	transfers, err := s.settlements.ListBySession(ctx, sess.ID)
	if err != nil {
		return nil, err
	}
	var total int64
	for _, e := range expenses {
		total += e.Amount.Int64()
	}
	confirmed := 0
	for _, t := range transfers {
		if t.Status == domain.SettlementStatusConfirmed {
			confirmed++
		}
	}
	snap := &Snapshot{
		Session:      *sess,
		ExpenseCount: len(expenses),
		TotalAmount:  total,
		Expenses:     expenses,
		Transfers:    transfers,
		Confirmed:    confirmed,
	}
	me, err := s.groups.FindMemberByUser(ctx, groupID, actorID)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return snap, nil
		}
		return nil, err
	}
	my := &MySummary{MemberID: me.ID}
	for _, e := range expenses {
		if e.PaidByMemberID == me.ID {
			my.Prepaid += e.Amount.Int64()
		}
		for _, sp := range e.Splits {
			if sp.MemberID == me.ID {
				my.Owed += sp.OwedAmount.Int64()
				my.Lines = append(my.Lines, MyLine{
					ExpenseID: e.ID,
					Title:     e.Title,
					Owed:      sp.OwedAmount.Int64(),
				})
			}
		}
	}
	for _, t := range transfers {
		if t.FromMemberID == me.ID && t.Status == domain.SettlementStatusConfirmed {
			my.Paid += t.Amount.Int64()
		}
	}
	my.Net = my.Prepaid - my.Owed
	snap.Me = my
	return snap, nil
}

func (s *Service) recalcSettlements(ctx context.Context, sess *domain.Session, roundingUnit int) error {
	expenses, err := s.expenses.ListBySession(ctx, sess.ID)
	if err != nil {
		return err
	}
	existing, err := s.settlements.ListBySession(ctx, sess.ID)
	if err != nil {
		return err
	}
	nets := map[string]int64{}
	for _, e := range expenses {
		nets[e.PaidByMemberID] += e.Amount.Int64()
		for _, sp := range e.Splits {
			nets[sp.MemberID] -= sp.OwedAmount.Int64()
		}
	}
	for _, st := range existing {
		switch st.Status {
		case domain.SettlementStatusConfirmed, domain.SettlementStatusRolledOver:
			// Already settled (paid or moved to another session) — keep nets consistent.
			nets[st.FromMemberID] += st.Amount.Int64()
			nets[st.ToMemberID] -= st.Amount.Int64()
		}
	}
	if err := s.settlements.DeletePendingBySession(ctx, sess.ID); err != nil {
		return err
	}
	var balances []optimizer.Balance
	for id, amt := range nets {
		if amt == 0 {
			continue
		}
		balances = append(balances, optimizer.Balance{MemberID: id, Amount: domain.Money(amt)})
	}
	transfers, err := optimizer.Optimize(balances, sess.OptimizationMode, roundingUnit)
	if err != nil {
		return err
	}
	now := s.clock.Now()
	for _, t := range transfers {
		if t.Amount <= 0 {
			continue
		}
		if err := s.settlements.Create(ctx, &domain.Settlement{
			ID:           s.ids.New(),
			SessionID:    sess.ID,
			FromMemberID: t.FromMemberID,
			ToMemberID:   t.ToMemberID,
			Amount:       t.Amount,
			Status:       domain.SettlementStatusPending,
			CreatedAt:    now,
			UpdatedAt:    now,
		}); err != nil {
			return err
		}
	}
	return nil
}

func computeShares(
	amount int64,
	splitType domain.SplitType,
	ids []string,
	percents map[string]int,
	exact map[string]int64,
	shareWeights map[string]int,
) (map[string]domain.Money, error) {
	switch splitType {
	case domain.SplitTypeEqual, "":
		return optimizer.SplitEqual(domain.Money(amount), ids), nil
	case domain.SplitTypePercent:
		sum := 0
		for _, id := range ids {
			p := percents[id]
			if p < 0 {
				return nil, domain.NewError(domain.ErrValidation, "Phần trăm không hợp lệ")
			}
			sum += p
		}
		if sum != 100 {
			return nil, domain.NewError(domain.ErrValidation, "Tổng phần trăm phải bằng 100%")
		}
		out := make(map[string]domain.Money, len(ids))
		var allocated int64
		for i, id := range ids {
			if i == len(ids)-1 {
				out[id] = domain.Money(amount - allocated)
				break
			}
			share := amount * int64(percents[id]) / 100
			out[id] = domain.Money(share)
			allocated += share
		}
		return out, nil
	case domain.SplitTypeExact:
		var sum int64
		out := make(map[string]domain.Money, len(ids))
		for _, id := range ids {
			v := exact[id]
			if v < 0 {
				return nil, domain.NewError(domain.ErrValidation, "Số tiền chia không hợp lệ")
			}
			out[id] = domain.Money(v)
			sum += v
		}
		if sum != amount {
			return nil, domain.NewError(domain.ErrValidation, "Tổng giá cụ thể phải bằng số tiền khoản chia")
		}
		return out, nil
	case domain.SplitTypeShares:
		weights := make(map[string]int, len(ids))
		var total int
		for _, id := range ids {
			w := shareWeights[id]
			if w < 1 {
				return nil, domain.NewError(domain.ErrValidation, "Mỗi người phải có ít nhất 1 suất")
			}
			weights[id] = w
			total += w
		}
		if total < 1 {
			return nil, domain.NewError(domain.ErrValidation, "Tổng suất phải lớn hơn 0")
		}
		return optimizer.SplitByWeights(domain.Money(amount), ids, weights), nil
	default:
		return nil, domain.NewError(domain.ErrValidation, "Cách chia không hợp lệ")
	}
}
