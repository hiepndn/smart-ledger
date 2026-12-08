package dto

import (
	"time"

	"smartsplit/internal/domain"
)

type SendMessageRequest struct {
	Body       string   `json:"body"`
	MentionIDs []string `json:"mentionIds"`
}

type GroupMessageResponse struct {
	ID        string    `json:"id"`
	GroupID   string    `json:"groupId"`
	MemberID  string    `json:"memberId"`
	Body      string    `json:"body"`
	Mentions  []string  `json:"mentions"`
	CreatedAt time.Time `json:"createdAt"`
}

type MessageListResponse struct {
	Messages   []GroupMessageResponse `json:"messages"`
	NextCursor *time.Time             `json:"nextCursor"`
}

func GroupMessageFrom(m domain.GroupMessage) GroupMessageResponse {
	mentions := m.Mentions
	if mentions == nil {
		mentions = []string{}
	}
	return GroupMessageResponse{
		ID:        m.ID,
		GroupID:   m.GroupID,
		MemberID:  m.MemberID,
		Body:      m.Body,
		Mentions:  mentions,
		CreatedAt: m.CreatedAt,
	}
}
