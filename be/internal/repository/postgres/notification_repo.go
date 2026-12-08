package postgres

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"gorm.io/datatypes"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"smartsplit/internal/domain"
	"smartsplit/internal/repository/postgres/mapper"
	"smartsplit/internal/repository/postgres/model"
)

type NotificationRepo struct {
	db *DB
}

func NewNotificationRepo(db *DB) *NotificationRepo {
	return &NotificationRepo{db: db}
}

func (r *NotificationRepo) Create(ctx context.Context, n *domain.Notification) error {
	raw, err := json.Marshal(n.Payload)
	if err != nil {
		return err
	}
	m := &model.Notification{
		ID:        n.ID,
		UserID:    n.UserID,
		Type:      string(n.Type),
		Payload:   datatypes.JSON(raw),
		ReadAt:    n.ReadAt,
		CreatedAt: n.CreatedAt,
	}
	return FromContext(ctx, r.db.DB).WithContext(ctx).Create(m).Error
}

func mapNotification(m *model.Notification) *domain.Notification {
	var payload map[string]any
	_ = json.Unmarshal(m.Payload, &payload)
	return &domain.Notification{
		ID:        m.ID,
		UserID:    m.UserID,
		Type:      domain.NotificationType(m.Type),
		Payload:   payload,
		ReadAt:    m.ReadAt,
		CreatedAt: m.CreatedAt,
	}
}

func (r *NotificationRepo) FindByID(ctx context.Context, id string) (*domain.Notification, error) {
	var m model.Notification
	err := FromContext(ctx, r.db.DB).WithContext(ctx).Where("id = ?", id).First(&m).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, domain.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return mapNotification(&m), nil
}

func (r *NotificationRepo) ListByUserAfterID(ctx context.Context, userID, afterID string, limit int) ([]domain.Notification, error) {
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	var rows []model.Notification
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Where("user_id = ? AND id > ?", userID, afterID).
		Order("id ASC").
		Limit(limit).
		Find(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]domain.Notification, 0, len(rows))
	for i := range rows {
		out = append(out, *mapNotification(&rows[i]))
	}
	return out, nil
}

func (r *NotificationRepo) ListByUser(ctx context.Context, userID string, limit int) ([]domain.Notification, error) {
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	var rows []model.Notification
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Where("user_id = ?", userID).
		Order("created_at DESC").
		Limit(limit).
		Find(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]domain.Notification, 0, len(rows))
	for i := range rows {
		out = append(out, *mapNotification(&rows[i]))
	}
	return out, nil
}

func (r *NotificationRepo) CountUnread(ctx context.Context, userID string) (int64, error) {
	var n int64
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Model(&model.Notification{}).
		Where("user_id = ? AND read_at IS NULL", userID).
		Count(&n).Error
	return n, err
}

func (r *NotificationRepo) MarkRead(ctx context.Context, userID, id string, at time.Time) error {
	res := FromContext(ctx, r.db.DB).WithContext(ctx).
		Model(&model.Notification{}).
		Where("id = ? AND user_id = ? AND read_at IS NULL", id, userID).
		Update("read_at", at)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		// already read or missing — treat missing as not found
		var exists int64
		_ = FromContext(ctx, r.db.DB).WithContext(ctx).
			Model(&model.Notification{}).
			Where("id = ? AND user_id = ?", id, userID).
			Count(&exists)
		if exists == 0 {
			return domain.ErrNotFound
		}
	}
	return nil
}

func (r *NotificationRepo) MarkAllRead(ctx context.Context, userID string, at time.Time) (int64, error) {
	res := FromContext(ctx, r.db.DB).WithContext(ctx).
		Model(&model.Notification{}).
		Where("user_id = ? AND read_at IS NULL", userID).
		Update("read_at", at)
	return res.RowsAffected, res.Error
}

func mapPush(row model.PushSubscription) domain.PushSubscription {
	return domain.PushSubscription{
		ID:         row.ID,
		UserID:     row.UserID,
		Endpoint:   row.Endpoint,
		P256dh:     row.P256dh,
		Auth:       row.Auth,
		UserAgent:  row.UserAgent,
		CreatedAt:  row.CreatedAt,
		LastUsedAt: row.LastUsedAt,
	}
}

func (r *NotificationRepo) ListAllPush(ctx context.Context) ([]domain.PushSubscription, error) {
	var rows []model.PushSubscription
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Order("created_at ASC").
		Find(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]domain.PushSubscription, 0, len(rows))
	for _, row := range rows {
		out = append(out, mapPush(row))
	}
	return out, nil
}

func (r *NotificationRepo) ListPushByUser(ctx context.Context, userID string) ([]domain.PushSubscription, error) {
	var rows []model.PushSubscription
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Where("user_id = ?", userID).
		Find(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]domain.PushSubscription, 0, len(rows))
	for _, row := range rows {
		out = append(out, mapPush(row))
	}
	return out, nil
}

func (r *NotificationRepo) UpsertPush(ctx context.Context, sub *domain.PushSubscription) error {
	m := &model.PushSubscription{
		ID:         sub.ID,
		UserID:     sub.UserID,
		Endpoint:   sub.Endpoint,
		P256dh:     sub.P256dh,
		Auth:       sub.Auth,
		UserAgent:  sub.UserAgent,
		CreatedAt:  sub.CreatedAt,
		LastUsedAt: sub.LastUsedAt,
	}
	return FromContext(ctx, r.db.DB).WithContext(ctx).
		Clauses(clause.OnConflict{
			Columns: []clause.Column{{Name: "endpoint"}},
			DoUpdates: clause.AssignmentColumns([]string{
				"user_id", "p256dh", "auth", "user_agent", "last_used_at",
			}),
		}).
		Create(m).Error
}

func (r *NotificationRepo) DeletePush(ctx context.Context, id string) error {
	res := FromContext(ctx, r.db.DB).WithContext(ctx).Delete(&model.PushSubscription{}, "id = ?", id)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return domain.ErrNotFound
	}
	return nil
}

func (r *NotificationRepo) DeleteOtherPush(ctx context.Context, userID, keepEndpoint, userAgent string) error {
	q := FromContext(ctx, r.db.DB).WithContext(ctx).
		Where("user_id = ? AND endpoint <> ?", userID, keepEndpoint)
	if userAgent != "" {
		q = q.Where("user_agent = ?", userAgent)
	} else {
		q = q.Where("user_agent IS NULL OR user_agent = ''")
	}
	return q.Delete(&model.PushSubscription{}).Error
}

func (r *NotificationRepo) DeletePushByEndpoint(ctx context.Context, userID, endpoint string) error {
	res := FromContext(ctx, r.db.DB).WithContext(ctx).
		Where("user_id = ? AND endpoint = ?", userID, endpoint).
		Delete(&model.PushSubscription{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return domain.ErrNotFound
	}
	return nil
}

func (r *NotificationRepo) ListPendingDebtsForUser(ctx context.Context, userID string) ([]domain.PendingDebt, error) {
	var rows []domain.PendingDebt
	err := FromContext(ctx, r.db.DB).WithContext(ctx).Raw(`
		SELECT
			fm.user_id AS from_user_id,
			tm.nickname AS to_nickname,
			s.amount AS amount,
			sess.id AS session_id,
			sess.title AS session_title,
			g.id AS group_id,
			g.name AS group_name
		FROM settlements s
		JOIN sessions sess ON sess.id = s.session_id AND sess.deleted_at IS NULL
		JOIN groups g ON g.id = sess.group_id AND g.deleted_at IS NULL
		JOIN group_members fm ON fm.id = s.from_member_id AND fm.deleted_at IS NULL
		JOIN group_members tm ON tm.id = s.to_member_id AND tm.deleted_at IS NULL
		WHERE s.status = 'PENDING' AND fm.user_id = ?
		ORDER BY sess.created_at DESC, s.amount DESC
	`, userID).Scan(&rows).Error
	return rows, err
}

func (r *NotificationRepo) ListUsersDueForDebtReminder(ctx context.Context, now time.Time) ([]domain.User, error) {
	var rows []model.User
	err := FromContext(ctx, r.db.DB).WithContext(ctx).
		Where(`debt_reminder_interval_hours > 0 AND (
			debt_reminder_last_at IS NULL OR
			debt_reminder_last_at + (debt_reminder_interval_hours || ' hours')::interval <= ?
		)`, now).
		Find(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]domain.User, 0, len(rows))
	for i := range rows {
		out = append(out, *mapper.UserToDomain(&rows[i]))
	}
	return out, nil
}

func (r *NotificationRepo) TouchDebtReminder(ctx context.Context, userID string, at time.Time) error {
	return FromContext(ctx, r.db.DB).WithContext(ctx).
		Model(&model.User{}).
		Where("id = ?", userID).
		Update("debt_reminder_last_at", at).Error
}
