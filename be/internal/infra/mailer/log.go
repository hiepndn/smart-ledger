package mailer

import (
	"context"
	"log/slog"
)

// Log writes transactional mail to the application logger (dev / no SMTP).
type Log struct {
	Logger *slog.Logger
}

func (l Log) Send(ctx context.Context, to, subject, htmlBody string) error {
	_ = ctx
	logger := l.Logger
	if logger == nil {
		logger = slog.Default()
	}
	logger.Info("mailer", "to", to, "subject", subject, "body", htmlBody)
	return nil
}
