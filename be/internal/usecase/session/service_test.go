package session

import (
	"context"
	"testing"

	"smartsplit/internal/domain"
	"smartsplit/internal/infra/security"
	"smartsplit/internal/usecase"
)

type memGroupGuard struct {
	g       *domain.Group
	members []domain.MemberProfile
}

func (m memGroupGuard) FindByID(context.Context, string) (*domain.Group, error) {
	cp := *m.g
	return &cp, nil
}
func (m memGroupGuard) IsMember(context.Context, string, string) (bool, error) { return true, nil }
func (m memGroupGuard) ListMembers(context.Context, string) ([]domain.MemberProfile, error) {
	return m.members, nil
}
func (m memGroupGuard) FindMemberByUser(_ context.Context, _, userID string) (*domain.GroupMember, error) {
	for _, mem := range m.members {
		if mem.UserID == userID {
			cp := mem.GroupMember
			return &cp, nil
		}
	}
	return nil, domain.ErrNotFound
}

type memSessions struct {
	byID map[string]*domain.Session
}

func (m *memSessions) Create(_ context.Context, s *domain.Session) error {
	cp := *s
	m.byID[s.ID] = &cp
	return nil
}
func (m *memSessions) Update(_ context.Context, s *domain.Session) error {
	cp := *s
	m.byID[s.ID] = &cp
	return nil
}
func (m *memSessions) SoftDelete(_ context.Context, id string) error {
	if _, ok := m.byID[id]; !ok {
		return domain.ErrNotFound
	}
	delete(m.byID, id)
	return nil
}
func (m *memSessions) FindByID(_ context.Context, id string) (*domain.Session, error) {
	s, ok := m.byID[id]
	if !ok {
		return nil, domain.ErrNotFound
	}
	cp := *s
	return &cp, nil
}
func (m *memSessions) ListForGroup(_ context.Context, groupID string) ([]domain.SessionListItem, error) {
	var out []domain.SessionListItem
	for _, s := range m.byID {
		if s.GroupID == groupID {
			out = append(out, domain.SessionListItem{Session: *s})
		}
	}
	return out, nil
}

type memExpenses struct {
	bySession map[string][]domain.Expense
}

func (m *memExpenses) CreateWithSplits(_ context.Context, e *domain.Expense) error {
	cp := *e
	m.bySession[e.SessionID] = append(m.bySession[e.SessionID], cp)
	return nil
}
func (m *memExpenses) FindByID(_ context.Context, id string) (*domain.Expense, error) {
	for _, list := range m.bySession {
		for i := range list {
			if list[i].ID == id && list[i].DeletedAt == nil {
				cp := list[i]
				return &cp, nil
			}
		}
	}
	return nil, domain.ErrNotFound
}
func (m *memExpenses) UpdateWithSplits(_ context.Context, e *domain.Expense) error {
	list := m.bySession[e.SessionID]
	for i := range list {
		if list[i].ID == e.ID && list[i].DeletedAt == nil {
			list[i] = *e
			m.bySession[e.SessionID] = list
			return nil
		}
	}
	return domain.ErrNotFound
}
func (m *memExpenses) SoftDelete(_ context.Context, id string) error {
	now := usecase.RealClock{}.Now()
	for sid, list := range m.bySession {
		for i := range list {
			if list[i].ID == id && list[i].DeletedAt == nil {
				list[i].DeletedAt = &now
				m.bySession[sid] = list
				return nil
			}
		}
	}
	return domain.ErrNotFound
}
func (m *memExpenses) ListBySession(_ context.Context, sessionID string) ([]domain.Expense, error) {
	var out []domain.Expense
	for _, e := range m.bySession[sessionID] {
		if e.DeletedAt == nil {
			out = append(out, e)
		}
	}
	return out, nil
}

type memSettlements struct {
	bySession map[string][]domain.Settlement
}

func (m *memSettlements) ListBySession(_ context.Context, sessionID string) ([]domain.Settlement, error) {
	return m.bySession[sessionID], nil
}
func (m *memSettlements) FindByID(_ context.Context, id string) (*domain.Settlement, error) {
	for _, list := range m.bySession {
		for i := range list {
			if list[i].ID == id {
				cp := list[i]
				return &cp, nil
			}
		}
	}
	return nil, domain.ErrNotFound
}
func (m *memSettlements) Create(_ context.Context, s *domain.Settlement) error {
	m.bySession[s.SessionID] = append(m.bySession[s.SessionID], *s)
	return nil
}
func (m *memSettlements) Update(_ context.Context, s *domain.Settlement) error {
	list := m.bySession[s.SessionID]
	for i := range list {
		if list[i].ID == s.ID {
			list[i] = *s
			m.bySession[s.SessionID] = list
			return nil
		}
	}
	return domain.ErrNotFound
}
func (m *memSettlements) DeletePendingBySession(_ context.Context, sessionID string) error {
	var keep []domain.Settlement
	for _, st := range m.bySession[sessionID] {
		if st.Status != domain.SettlementStatusPending {
			keep = append(keep, st)
		}
	}
	m.bySession[sessionID] = keep
	return nil
}
func (m *memSettlements) ListPendingForPayeeOutsideSession(
	_ context.Context,
	_, toMemberID, excludeSessionID string,
) ([]domain.Settlement, error) {
	var out []domain.Settlement
	for sid, list := range m.bySession {
		if sid == excludeSessionID {
			continue
		}
		for _, st := range list {
			if st.ToMemberID == toMemberID && st.Status == domain.SettlementStatusPending {
				out = append(out, st)
			}
		}
	}
	return out, nil
}

type nopTx struct{}

func (nopTx) WithTx(ctx context.Context, fn func(ctx context.Context) error) error {
	return fn(ctx)
}

type memAudit struct {
	logs []domain.AuditLog
}

func (m *memAudit) Write(_ context.Context, log *domain.AuditLog) error {
	cp := *log
	if cp.Diff != nil {
		diff := make(map[string]any, len(cp.Diff))
		for k, v := range cp.Diff {
			diff[k] = v
		}
		cp.Diff = diff
	}
	m.logs = append(m.logs, cp)
	return nil
}

func TestAddExpenseSharesSplit(t *testing.T) {
	uid := "u1"
	members := make([]domain.MemberProfile, 6)
	ids := make([]string, 6)
	for i := 0; i < 6; i++ {
		id := string(rune('a' + i))
		mid := "m" + id
		ids[i] = mid
		uidI := uid
		if i > 0 {
			uidI = "u" + id
		}
		members[i] = domain.MemberProfile{GroupMember: domain.GroupMember{ID: mid, UserID: uidI, Nickname: mid}}
	}
	g := memGroupGuard{
		g:       &domain.Group{ID: "g1", RoundingUnit: 1},
		members: members,
	}
	sessStore := &memSessions{byID: map[string]*domain.Session{
		"s1": {ID: "s1", GroupID: "g1", Title: "Cầu", Status: domain.SessionStatusOpen, OptimizationMode: domain.OptimizationModeOneHub},
	}}
	svc := NewService(
		g,
		sessStore,
		&memExpenses{bySession: map[string][]domain.Expense{}},
		&memSettlements{bySession: map[string][]domain.Settlement{}},
		nopTx{},
		security.ULIDGenerator{},
		usecase.RealClock{},
	)
	shareWeights := map[string]int{}
	for _, id := range ids {
		shareWeights[id] = 1
	}
	shareWeights[ids[5]] = 2
	snap, err := svc.AddExpense(context.Background(), uid, "g1", "s1", AddExpenseInput{
		Title:                "Sân",
		Amount:               350_000,
		PaidByMemberID:       ids[0],
		SplitType:            domain.SplitTypeShares,
		ParticipantMemberIDs: ids,
		Shares:               shareWeights,
	})
	if err != nil {
		t.Fatal(err)
	}
	exp := snap.Expenses[0]
	if exp.SplitType != domain.SplitTypeShares {
		t.Fatalf("splitType %s", exp.SplitType)
	}
	byMember := map[string]domain.ExpenseSplit{}
	for _, sp := range exp.Splits {
		byMember[sp.MemberID] = sp
	}
	if byMember[ids[5]].OwedAmount.Int64() != 100_000 {
		t.Fatalf("double share owed %d", byMember[ids[5]].OwedAmount.Int64())
	}
	if byMember[ids[5]].ShareValue == nil || byMember[ids[5]].ShareValue.Int32() != 2 {
		t.Fatalf("shareValue %+v", byMember[ids[5]].ShareValue)
	}
	for i := 0; i < 5; i++ {
		if byMember[ids[i]].OwedAmount.Int64() != 50_000 {
			t.Fatalf("%s owed %d", ids[i], byMember[ids[i]].OwedAmount.Int64())
		}
	}
}

func TestAddExpenseEqualSplit(t *testing.T) {
	uid := "u1"
	payer := domain.MemberProfile{GroupMember: domain.GroupMember{ID: "m1", UserID: uid, Nickname: "Minh"}}
	other := domain.MemberProfile{GroupMember: domain.GroupMember{ID: "m2", UserID: "u2", Nickname: "Lan"}}
	g := memGroupGuard{
		g:       &domain.Group{ID: "g1", RoundingUnit: 1000},
		members: []domain.MemberProfile{payer, other},
	}
	sessStore := &memSessions{byID: map[string]*domain.Session{
		"s1": {ID: "s1", GroupID: "g1", Title: "Hôm nay", Status: domain.SessionStatusOpen, OptimizationMode: domain.OptimizationModeOneHub},
	}}
	audit := &memAudit{}
	svc := NewService(
		g,
		sessStore,
		&memExpenses{bySession: map[string][]domain.Expense{}},
		&memSettlements{bySession: map[string][]domain.Settlement{}},
		nopTx{},
		security.ULIDGenerator{},
		usecase.RealClock{},
	).WithAuditor(audit)
	snap, err := svc.AddExpense(context.Background(), uid, "g1", "s1", AddExpenseInput{
		Title:                "Lẩu",
		Amount:               600_000,
		PaidByMemberID:       "m1",
		SplitType:            domain.SplitTypeEqual,
		ParticipantMemberIDs: []string{"m1", "m2"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if snap.TotalAmount != 600_000 || snap.ExpenseCount != 1 {
		t.Fatalf("snap %+v", snap)
	}
	if snap.Me == nil || snap.Me.Prepaid != 600_000 || snap.Me.Owed != 300_000 {
		t.Fatalf("me %+v", snap.Me)
	}
	if len(snap.Transfers) != 1 || snap.Transfers[0].Amount != 300_000 {
		t.Fatalf("transfers %+v", snap.Transfers)
	}
	if len(audit.logs) != 1 || audit.logs[0].Action != domain.AuditActionCreate || audit.logs[0].Entity != domain.AuditEntityExpense {
		t.Fatalf("audit %+v", audit.logs)
	}
}

func TestCarryOverCreatesExpenseAndRolls(t *testing.T) {
	uid := "u1"
	payee := domain.MemberProfile{GroupMember: domain.GroupMember{ID: "m1", UserID: uid, Nickname: "Minh"}}
	payer := domain.MemberProfile{GroupMember: domain.GroupMember{ID: "m2", UserID: "u2", Nickname: "Lan"}}
	g := memGroupGuard{
		g:       &domain.Group{ID: "g1", RoundingUnit: 1000},
		members: []domain.MemberProfile{payee, payer},
	}
	sessStore := &memSessions{byID: map[string]*domain.Session{
		"old": {ID: "old", GroupID: "g1", Title: "Tối qua", Status: domain.SessionStatusArchived, OptimizationMode: domain.OptimizationModeOneHub},
		"new": {ID: "new", GroupID: "g1", Title: "Hôm nay", Status: domain.SessionStatusOpen, OptimizationMode: domain.OptimizationModeOneHub},
	}}
	stStore := &memSettlements{bySession: map[string][]domain.Settlement{
		"old": {{
			ID:           "st1",
			SessionID:    "old",
			FromMemberID: "m2",
			ToMemberID:   "m1",
			Amount:       120_000,
			Status:       domain.SettlementStatusPending,
		}},
		"new": {},
	}}
	expStore := &memExpenses{bySession: map[string][]domain.Expense{}}
	audit := &memAudit{}
	svc := NewService(g, sessStore, expStore, stStore, nopTx{}, security.ULIDGenerator{}, usecase.RealClock{}).WithAuditor(audit)

	snap, err := svc.CarryOver(context.Background(), uid, "g1", "new", CarryOverInput{
		SettlementIDs: []string{"st1"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if snap.ExpenseCount != 1 || snap.Expenses[0].SplitType != domain.SplitTypeCarryOver {
		t.Fatalf("expenses %+v", snap.Expenses)
	}
	if snap.Expenses[0].Amount.Int64() != 120_000 {
		t.Fatalf("amount %d", snap.Expenses[0].Amount.Int64())
	}
	old := stStore.bySession["old"]
	if len(old) != 1 || old[0].Status != domain.SettlementStatusRolledOver || old[0].RolledIntoExpenseID == nil {
		t.Fatalf("old settlement %+v", old)
	}
	if len(snap.Transfers) != 1 || snap.Transfers[0].FromMemberID != "m2" || snap.Transfers[0].Amount != 120_000 {
		t.Fatalf("transfers %+v", snap.Transfers)
	}
	if len(audit.logs) < 2 {
		t.Fatalf("audit %+v", audit.logs)
	}
	var sawExpense, sawSession bool
	for _, log := range audit.logs {
		if log.Entity == domain.AuditEntityExpense && log.Action == domain.AuditActionCreate {
			sawExpense = true
		}
		if log.Entity == domain.AuditEntitySession && log.Action == domain.AuditActionUpdate {
			sawSession = true
		}
	}
	if !sawExpense || !sawSession {
		t.Fatalf("carry-over audit %+v", audit.logs)
	}
}

func TestReopenWritesAudit(t *testing.T) {
	uid := "u1"
	payer := domain.MemberProfile{GroupMember: domain.GroupMember{ID: "m1", UserID: uid, Nickname: "Minh"}}
	g := memGroupGuard{
		g:       &domain.Group{ID: "g1", RoundingUnit: 1000},
		members: []domain.MemberProfile{payer},
	}
	sessStore := &memSessions{byID: map[string]*domain.Session{
		"s1": {ID: "s1", GroupID: "g1", Title: "Hôm nay", Status: domain.SessionStatusSettling, OptimizationMode: domain.OptimizationModeOneHub},
	}}
	audit := &memAudit{}
	svc := NewService(
		g,
		sessStore,
		&memExpenses{bySession: map[string][]domain.Expense{}},
		&memSettlements{bySession: map[string][]domain.Settlement{}},
		nopTx{},
		security.ULIDGenerator{},
		usecase.RealClock{},
	).WithAuditor(audit)
	open := domain.SessionStatusOpen
	if _, err := svc.Update(context.Background(), uid, "g1", "s1", UpdateInput{Status: &open}); err != nil {
		t.Fatal(err)
	}
	if len(audit.logs) != 1 || audit.logs[0].Action != domain.AuditActionReopen || audit.logs[0].Entity != domain.AuditEntitySession {
		t.Fatalf("audit %+v", audit.logs)
	}
}
