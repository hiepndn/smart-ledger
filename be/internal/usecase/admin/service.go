package admin

import (
	"context"
	"math"
	"time"

	"smartsplit/internal/domain"
	"smartsplit/internal/repository/postgres"
	"smartsplit/internal/usecase"
)

type Presence interface {
	OnlineCount() int
}

type Store interface {
	CountUsers(ctx context.Context) (int, error)
	CountGroups(ctx context.Context) (int, error)
	DistinctActiveUsers(ctx context.Context, from, to time.Time) (int, error)
	ActiveGroups(ctx context.Context, from, to time.Time) (int, error)
	ExpenseSumAndCount(ctx context.Context, from, to time.Time) (sum int64, count int, err error)
	TrafficByDay(ctx context.Context, from, to time.Time) ([]postgres.TrafficRow, error)
	ListGroups(ctx context.Context, q string, limit int) ([]postgres.AdminGroupRow, error)
	ListUsers(ctx context.Context, q string, limit int) ([]postgres.AdminUserRow, error)
	SetBanned(ctx context.Context, userID string, at *time.Time) error
}

type UserLookup interface {
	FindByID(ctx context.Context, id string) (*domain.User, error)
}

type Overview struct {
	DAU                  int
	DAUDeltaPct          *float64
	Online               int
	ActiveGroups7d       int
	ActiveGroupsDeltaPct *float64
	OptimizedValueToday  int64
	ExpenseCountToday    int
	GroupCount           int
	UserCount            int
	Traffic              []TrafficDay
	Groups               []GroupRow
	Users                []UserRow
}

type TrafficDay struct {
	Date     string
	Label    string
	Visitors int
	Expenses int
}

type GroupRow struct {
	ID          string
	Name        string
	InviteCode  string
	MemberCount int
	Status      string
}

type UserRow struct {
	ID         string
	Name       string
	Email      string
	Username   string
	IsAdmin    bool
	GroupCount int
	Status     string
}

type Service struct {
	store    Store
	users    UserLookup
	presence Presence
	clock    usecase.Clock
}

func NewService(store Store, users UserLookup, presence Presence, clock usecase.Clock) *Service {
	return &Service{store: store, users: users, presence: presence, clock: clock}
}

func vnLoc() *time.Location {
	loc, err := time.LoadLocation("Asia/Ho_Chi_Minh")
	if err != nil {
		return time.FixedZone("ICT", 7*3600)
	}
	return loc
}

func startOfDay(t time.Time, loc *time.Location) time.Time {
	local := t.In(loc)
	return time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, loc)
}

func pctDelta(curr, prev int) *float64 {
	if prev <= 0 {
		if curr <= 0 {
			return nil
		}
		v := 100.0
		return &v
	}
	v := math.Round((float64(curr-prev)/float64(prev))*1000) / 10
	return &v
}

func weekdayLabel(t time.Time) string {
	switch t.Weekday() {
	case time.Monday:
		return "T2"
	case time.Tuesday:
		return "T3"
	case time.Wednesday:
		return "T4"
	case time.Thursday:
		return "T5"
	case time.Friday:
		return "T6"
	case time.Saturday:
		return "T7"
	default:
		return "CN"
	}
}

func (s *Service) Overview(ctx context.Context, q string) (*Overview, error) {
	loc := vnLoc()
	now := s.clock.Now().In(loc)
	today := startOfDay(now, loc)
	tomorrow := today.Add(24 * time.Hour)
	yesterday := today.Add(-24 * time.Hour)
	weekAgo := today.Add(-7 * 24 * time.Hour)
	twoWeeksAgo := today.Add(-14 * 24 * time.Hour)

	dau, err := s.store.DistinctActiveUsers(ctx, today, tomorrow)
	if err != nil {
		return nil, err
	}
	dauPrev, err := s.store.DistinctActiveUsers(ctx, yesterday, today)
	if err != nil {
		return nil, err
	}
	active, err := s.store.ActiveGroups(ctx, weekAgo, tomorrow)
	if err != nil {
		return nil, err
	}
	activePrev, err := s.store.ActiveGroups(ctx, twoWeeksAgo, weekAgo)
	if err != nil {
		return nil, err
	}
	value, expCount, err := s.store.ExpenseSumAndCount(ctx, today, tomorrow)
	if err != nil {
		return nil, err
	}
	groupCount, err := s.store.CountGroups(ctx)
	if err != nil {
		return nil, err
	}
	userCount, err := s.store.CountUsers(ctx)
	if err != nil {
		return nil, err
	}
	trafficRows, err := s.store.TrafficByDay(ctx, weekAgo, tomorrow)
	if err != nil {
		return nil, err
	}
	byDay := map[string]postgres.TrafficRow{}
	for _, row := range trafficRows {
		byDay[row.Day.In(loc).Format("2006-01-02")] = row
	}
	traffic := make([]TrafficDay, 0, 7)
	for i := 6; i >= 0; i-- {
		d := today.Add(-time.Duration(i) * 24 * time.Hour)
		key := d.Format("2006-01-02")
		row := byDay[key]
		traffic = append(traffic, TrafficDay{
			Date:     key,
			Label:    weekdayLabel(d),
			Visitors: row.Visitors,
			Expenses: row.Expenses,
		})
	}
	groups, err := s.ListGroups(ctx, q, 8)
	if err != nil {
		return nil, err
	}
	users, err := s.ListUsers(ctx, q, 8)
	if err != nil {
		return nil, err
	}
	online := 0
	if s.presence != nil {
		online = s.presence.OnlineCount()
	}
	return &Overview{
		DAU:                  dau,
		DAUDeltaPct:          pctDelta(dau, dauPrev),
		Online:               online,
		ActiveGroups7d:       active,
		ActiveGroupsDeltaPct: pctDelta(active, activePrev),
		OptimizedValueToday:  value,
		ExpenseCountToday:    expCount,
		GroupCount:           groupCount,
		UserCount:            userCount,
		Traffic:              traffic,
		Groups:               groups,
		Users:                users,
	}, nil
}

func (s *Service) ListGroups(ctx context.Context, q string, limit int) ([]GroupRow, error) {
	rows, err := s.store.ListGroups(ctx, q, limit)
	if err != nil {
		return nil, err
	}
	out := make([]GroupRow, 0, len(rows))
	for _, row := range rows {
		out = append(out, GroupRow{
			ID:          row.ID,
			Name:        row.Name,
			InviteCode:  row.InviteCode,
			MemberCount: row.MemberCount,
			Status:      row.Status,
		})
	}
	return out, nil
}

func (s *Service) ListUsers(ctx context.Context, q string, limit int) ([]UserRow, error) {
	rows, err := s.store.ListUsers(ctx, q, limit)
	if err != nil {
		return nil, err
	}
	out := make([]UserRow, 0, len(rows))
	for _, row := range rows {
		status := "active"
		if row.BannedAt != nil {
			status = "locked"
		}
		out = append(out, UserRow{
			ID:         row.ID,
			Name:       row.Name,
			Email:      row.Email,
			Username:   row.Username,
			IsAdmin:    row.IsAdmin,
			GroupCount: row.GroupCount,
			Status:     status,
		})
	}
	return out, nil
}

func (s *Service) SetBanned(ctx context.Context, actorID, userID string, banned bool) error {
	if actorID == userID {
		return domain.NewError(domain.ErrForbidden, "Không khóa tài khoản của chính mình")
	}
	user, err := s.users.FindByID(ctx, userID)
	if err != nil {
		return err
	}
	if user.IsAdmin {
		return domain.NewError(domain.ErrForbidden, "Không khóa tài khoản quản trị")
	}
	var at *time.Time
	if banned {
		now := s.clock.Now()
		at = &now
	}
	return s.store.SetBanned(ctx, userID, at)
}
