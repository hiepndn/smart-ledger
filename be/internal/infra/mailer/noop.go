package mailer

import "context"

type Noop struct{}

func (Noop) Send(ctx context.Context, to, subject, htmlBody string) error {
	_ = ctx
	_ = to
	_ = subject
	_ = htmlBody
	return nil
}
