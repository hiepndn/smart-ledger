package postgres

import (
	"context"
	"strings"
	"time"

	"smartsplit/internal/domain"
)

type AdminRepo struct {
	db *DB
}

func NewAdminRepo(db *DB) *AdminRepo {
	return &AdminRepo{db: db}
}

func (r *AdminRepo) CountUsers(ctx context.Context) (int, error) {
	var n int64
	err := FromContext(ctx, r.db.DB).WithContext(ctx).Table("users").Count(&n).Error
	return int(n), err
}

func (r *AdminRepo) CountGroups(ctx context.Context) (int, error) {
	var n int64
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Table("groups").Where("deleted_at IS NULL").Count(&n).Error
	return int(n), err
}

func (r *AdminRepo) DistinctActiveUsers(ctx context.Context, from, to time.Time) (int, error) {
	var n int
	err := FromContext(ctx, r.db.DB).WithContext(ctx).Raw(`
		SELECT COUNT(DISTINCT uid) FROM (
			SELECT gm.user_id AS uid
			FROM group_messages msg
			JOIN group_members gm ON gm.id = msg.member_id
			WHERE msg.created_at >= ? AND msg.created_at < ? AND gm.user_id <> ''
			UNION
			SELECT m.user_id
			FROM expenses e
			JOIN group_members m ON m.id = e.paid_by_member_id
			WHERE e.deleted_at IS NULL AND e.created_at >= ? AND e.created_at < ? AND m.user_id <> ''
			UNION
			SELECT u.id
			FROM users u
			WHERE u.created_at >= ? AND u.created_at < ?
		) x
	`, from, to, from, to, from, to).Scan(&n).Error
	return n, err
}

func (r *AdminRepo) ActiveGroups(ctx context.Context, from, to time.Time) (int, error) {
	var n int
	err := FromContext(ctx, r.db.DB).WithContext(ctx).Raw(`
		SELECT COUNT(DISTINCT s.group_id)
		FROM sessions s
		JOIN expenses e ON e.session_id = s.id AND e.deleted_at IS NULL
		WHERE s.deleted_at IS NULL
		  AND e.created_at >= ? AND e.created_at < ?
	`, from, to).Scan(&n).Error
	return n, err
}

func (r *AdminRepo) ExpenseSumAndCount(ctx context.Context, from, to time.Time) (sum int64, count int, err error) {
	var row struct {
		Sum   int64
		Count int
	}
	err = FromContext(ctx, r.db.DB).WithContext(ctx).Raw(`
		SELECT COALESCE(SUM(amount), 0) AS sum, COUNT(*) AS count
		FROM expenses
		WHERE deleted_at IS NULL AND created_at >= ? AND created_at < ?
	`, from, to).Scan(&row).Error
	return row.Sum, row.Count, err
}

type TrafficRow struct {
	Day      time.Time
	Visitors int
	Expenses int
}

func (r *AdminRepo) TrafficByDay(ctx context.Context, from, to time.Time) ([]TrafficRow, error) {
	var visitorRows []struct {
		Day time.Time `gorm:"column:day"`
		N   int       `gorm:"column:n"`
	}
	err := FromContext(ctx, r.db.DB).WithContext(ctx).Raw(`
		SELECT day, COUNT(DISTINCT uid) AS n FROM (
			SELECT (msg.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, gm.user_id AS uid
			FROM group_messages msg
			JOIN group_members gm ON gm.id = msg.member_id
			WHERE msg.created_at >= ? AND msg.created_at < ? AND gm.user_id <> ''
			UNION ALL
			SELECT (e.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, m.user_id AS uid
			FROM expenses e
			JOIN group_members m ON m.id = e.paid_by_member_id
			WHERE e.deleted_at IS NULL AND e.created_at >= ? AND e.created_at < ? AND m.user_id <> ''
			UNION ALL
			SELECT (u.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, u.id AS uid
			FROM users u
			WHERE u.created_at >= ? AND u.created_at < ?
		) x
		GROUP BY day
	`, from, to, from, to, from, to).Scan(&visitorRows).Error
	if err != nil {
		return nil, err
	}

	var expenseRows []struct {
		Day time.Time `gorm:"column:day"`
		N   int       `gorm:"column:n"`
	}
	err = FromContext(ctx, r.db.DB).WithContext(ctx).Raw(`
		SELECT (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, COUNT(*) AS n
		FROM expenses
		WHERE deleted_at IS NULL AND created_at >= ? AND created_at < ?
		GROUP BY 1
	`, from, to).Scan(&expenseRows).Error
	if err != nil {
		return nil, err
	}

	byDay := map[string]TrafficRow{}
	for _, row := range visitorRows {
		key := row.Day.Format("2006-01-02")
		item := byDay[key]
		item.Day = row.Day
		item.Visitors = row.N
		byDay[key] = item
	}
	for _, row := range expenseRows {
		key := row.Day.Format("2006-01-02")
		item := byDay[key]
		item.Day = row.Day
		item.Expenses = row.N
		byDay[key] = item
	}
	out := make([]TrafficRow, 0, len(byDay))
	for _, v := range byDay {
		out = append(out, v)
	}
	return out, nil
}

type AdminGroupRow struct {
	ID          string `gorm:"column:id"`
	Name        string `gorm:"column:name"`
	InviteCode  string `gorm:"column:invite_code"`
	MemberCount int    `gorm:"column:member_count"`
	Status      string `gorm:"column:status"`
}

func (r *AdminRepo) ListGroups(ctx context.Context, q string, limit int) ([]AdminGroupRow, error) {
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	q = strings.TrimSpace(q)
	args := []any{}
	where := `g.deleted_at IS NULL`
	if q != "" {
		where += ` AND (g.name ILIKE ? OR g.invite_code ILIKE ?)`
		like := "%" + q + "%"
		args = append(args, like, like)
	}
	args = append(args, limit)
	var rows []AdminGroupRow
	err := FromContext(ctx, r.db.DB).WithContext(ctx).Raw(`
		SELECT
			g.id,
			g.name,
			g.invite_code,
			(
				SELECT COUNT(*) FROM group_members gm
				WHERE gm.group_id = g.id AND gm.deleted_at IS NULL
			) AS member_count,
			CASE WHEN EXISTS (
				SELECT 1 FROM sessions s
				JOIN expenses e ON e.session_id = s.id AND e.deleted_at IS NULL
				WHERE s.group_id = g.id AND s.deleted_at IS NULL
				  AND e.created_at >= NOW() - INTERVAL '14 days'
			) THEN 'active' ELSE 'warning' END AS status
		FROM groups g
		WHERE `+where+`
		ORDER BY g.created_at DESC
		LIMIT ?
	`, args...).Scan(&rows).Error
	return rows, err
}

type AdminUserRow struct {
	ID         string     `gorm:"column:id"`
	Name       string     `gorm:"column:name"`
	Email      string     `gorm:"column:email"`
	Username   string     `gorm:"column:username"`
	IsAdmin    bool       `gorm:"column:is_admin"`
	BannedAt   *time.Time `gorm:"column:banned_at"`
	GroupCount int        `gorm:"column:group_count"`
}

func (r *AdminRepo) ListUsers(ctx context.Context, q string, limit int) ([]AdminUserRow, error) {
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	q = strings.TrimSpace(q)
	args := []any{}
	where := `TRUE`
	if q != "" {
		where = `(u.name ILIKE ? OR u.email ILIKE ? OR u.username ILIKE ?)`
		like := "%" + q + "%"
		args = append(args, like, like, like)
	}
	args = append(args, limit)
	var rows []AdminUserRow
	err := FromContext(ctx, r.db.DB).WithContext(ctx).Raw(`
		SELECT
			u.id,
			u.name,
			u.email,
			u.username,
			u.is_admin,
			u.banned_at,
			(
				SELECT COUNT(*) FROM group_members gm
				WHERE gm.user_id = u.id AND gm.deleted_at IS NULL
			) AS group_count
		FROM users u
		WHERE `+where+`
		ORDER BY u.created_at DESC
		LIMIT ?
	`, args...).Scan(&rows).Error
	return rows, err
}

func (r *AdminRepo) SetBanned(ctx context.Context, userID string, at *time.Time) error {
	res := FromContext(ctx, r.db.DB).WithContext(ctx).
		Table("users").
		Where("id = ?", userID).
		Update("banned_at", at)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return domain.ErrNotFound
	}
	return nil
}
