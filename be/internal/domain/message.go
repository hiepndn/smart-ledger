package domain

import "time"

type GroupMessage struct {
	ID        string
	GroupID   string
	MemberID  string
	Body      string
	Mentions  []string
	CreatedAt time.Time
}
