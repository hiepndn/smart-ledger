package jobs

import (
	"context"
	"time"
)

type messageDeleter interface {
	DeleteOlderThan(ctx context.Context, cutoff time.Time) (int64, error)
}

type MessageCleanupAdapter struct {
	Repo messageDeleter
}

func (a MessageCleanupAdapter) DeleteOlderThan(cutoff time.Time) (int64, error) {
	return a.Repo.DeleteOlderThan(context.Background(), cutoff)
}
