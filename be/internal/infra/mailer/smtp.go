package mailer

import (
	"context"
	"crypto/tls"
	"encoding/base64"
	"fmt"
	"net"
	"net/mail"
	"net/smtp"
	"strings"
	"time"
)

// SMTP sends transactional HTML mail over SMTP (STARTTLS when available).
type SMTP struct {
	Host     string
	Port     int
	Username string
	Password string
	From     string
	// TLSMode: "" / "starttls" (default), "tls" (implicit SMTPS), "none"
	TLSMode string
}

func (s SMTP) enabled() bool {
	return strings.TrimSpace(s.Host) != "" && strings.TrimSpace(s.From) != "" && s.Port > 0
}

func (s SMTP) Send(ctx context.Context, to, subject, htmlBody string) error {
	if !s.enabled() {
		return fmt.Errorf("mailer: smtp not configured")
	}
	to = strings.TrimSpace(to)
	if to == "" {
		return fmt.Errorf("mailer: empty recipient")
	}

	addr := fmt.Sprintf("%s:%d", s.Host, s.Port)
	msg := buildMIME(s.From, to, subject, htmlBody)

	deadline := time.Now().Add(20 * time.Second)
	if dl, ok := ctx.Deadline(); ok && dl.Before(deadline) {
		deadline = dl
	}

	switch strings.ToLower(strings.TrimSpace(s.TLSMode)) {
	case "tls", "ssl":
		return s.sendImplicitTLS(ctx, addr, to, msg, deadline)
	case "none", "plain":
		return s.sendPlain(ctx, addr, to, msg, deadline)
	default:
		return s.sendStartTLS(ctx, addr, to, msg, deadline)
	}
}

func encodeFrom(from string) string {
	from = strings.TrimSpace(from)
	addr, err := mail.ParseAddress(from)
	if err != nil || addr.Name == "" {
		return from
	}
	return fmt.Sprintf("%s <%s>", encodeSubject(addr.Name), addr.Address)
}

func buildMIME(from, to, subject, htmlBody string) []byte {
	var b strings.Builder
	b.WriteString("From: " + encodeFrom(from) + "\r\n")
	b.WriteString("To: " + to + "\r\n")
	b.WriteString("Subject: " + encodeSubject(subject) + "\r\n")
	b.WriteString("MIME-Version: 1.0\r\n")
	b.WriteString("Content-Type: text/html; charset=UTF-8\r\n")
	b.WriteString("Content-Transfer-Encoding: 8bit\r\n")
	b.WriteString("\r\n")
	b.WriteString(htmlBody)
	if !strings.HasSuffix(htmlBody, "\n") {
		b.WriteString("\r\n")
	}
	return []byte(b.String())
}

func encodeSubject(s string) string {
	// Keep ASCII subjects plain; wrap non-ASCII in RFC 2047.
	for i := 0; i < len(s); i++ {
		if s[i] >= 0x80 {
			return "=?UTF-8?B?" + base64.StdEncoding.EncodeToString([]byte(s)) + "?="
		}
	}
	return s
}

func (s SMTP) auth() smtp.Auth {
	if s.Username == "" {
		return nil
	}
	return smtp.PlainAuth("", s.Username, s.Password, s.Host)
}

func (s SMTP) sendStartTLS(ctx context.Context, addr, to string, msg []byte, deadline time.Time) error {
	d := net.Dialer{Timeout: 8 * time.Second}
	conn, err := d.DialContext(ctx, "tcp", addr)
	if err != nil {
		return fmt.Errorf("mailer: dial: %w", err)
	}
	defer conn.Close()
	_ = conn.SetDeadline(deadline)

	client, err := smtp.NewClient(conn, s.Host)
	if err != nil {
		return fmt.Errorf("mailer: smtp client: %w", err)
	}
	defer func() { _ = client.Close() }()

	if ok, _ := client.Extension("STARTTLS"); ok {
		cfg := &tls.Config{ServerName: s.Host, MinVersion: tls.VersionTLS12}
		if err := client.StartTLS(cfg); err != nil {
			return fmt.Errorf("mailer: starttls: %w", err)
		}
	}
	return s.finish(client, to, msg)
}

func (s SMTP) sendImplicitTLS(ctx context.Context, addr, to string, msg []byte, deadline time.Time) error {
	d := tls.Dialer{
		NetDialer: &net.Dialer{Timeout: 8 * time.Second},
		Config:    &tls.Config{ServerName: s.Host, MinVersion: tls.VersionTLS12},
	}
	conn, err := d.DialContext(ctx, "tcp", addr)
	if err != nil {
		return fmt.Errorf("mailer: tls dial: %w", err)
	}
	defer conn.Close()
	_ = conn.SetDeadline(deadline)

	client, err := smtp.NewClient(conn, s.Host)
	if err != nil {
		return fmt.Errorf("mailer: smtp client: %w", err)
	}
	defer func() { _ = client.Close() }()
	return s.finish(client, to, msg)
}

func (s SMTP) sendPlain(ctx context.Context, addr, to string, msg []byte, deadline time.Time) error {
	d := net.Dialer{Timeout: 8 * time.Second}
	conn, err := d.DialContext(ctx, "tcp", addr)
	if err != nil {
		return fmt.Errorf("mailer: dial: %w", err)
	}
	defer conn.Close()
	_ = conn.SetDeadline(deadline)

	client, err := smtp.NewClient(conn, s.Host)
	if err != nil {
		return fmt.Errorf("mailer: smtp client: %w", err)
	}
	defer func() { _ = client.Close() }()
	return s.finish(client, to, msg)
}

func envelopeAddr(from string) string {
	from = strings.TrimSpace(from)
	if addr, err := mail.ParseAddress(from); err == nil {
		return addr.Address
	}
	if i := strings.LastIndex(from, "<"); i >= 0 {
		if j := strings.Index(from[i:], ">"); j > 1 {
			return strings.TrimSpace(from[i+1 : i+j])
		}
	}
	return from
}

func (s SMTP) finish(client *smtp.Client, to string, msg []byte) error {
	if a := s.auth(); a != nil {
		if ok, _ := client.Extension("AUTH"); ok {
			if err := client.Auth(a); err != nil {
				return fmt.Errorf("mailer: auth: %w", err)
			}
		}
	}
	if err := client.Mail(envelopeAddr(s.From)); err != nil {
		return fmt.Errorf("mailer: MAIL FROM: %w", err)
	}
	if err := client.Rcpt(to); err != nil {
		return fmt.Errorf("mailer: RCPT TO: %w", err)
	}
	w, err := client.Data()
	if err != nil {
		return fmt.Errorf("mailer: DATA: %w", err)
	}
	if _, err := w.Write(msg); err != nil {
		_ = w.Close()
		return fmt.Errorf("mailer: write: %w", err)
	}
	if err := w.Close(); err != nil {
		return fmt.Errorf("mailer: close data: %w", err)
	}
	return client.Quit()
}
