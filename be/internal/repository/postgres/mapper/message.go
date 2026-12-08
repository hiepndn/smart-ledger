package mapper

import (
	"encoding/json"

	"smartsplit/internal/domain"
	"smartsplit/internal/repository/postgres/model"

	"gorm.io/datatypes"
)

func MessageToModel(d *domain.GroupMessage) *model.GroupMessage {
	if d == nil {
		return nil
	}
	mentions := d.Mentions
	if mentions == nil {
		mentions = []string{}
	}
	raw, _ := json.Marshal(mentions)
	return &model.GroupMessage{
		ID:        d.ID,
		GroupID:   d.GroupID,
		MemberID:  d.MemberID,
		Body:      d.Body,
		Mentions:  datatypes.JSON(raw),
		CreatedAt: d.CreatedAt,
	}
}

func MessageToDomain(m *model.GroupMessage) *domain.GroupMessage {
	if m == nil {
		return nil
	}
	var mentions []string
	if len(m.Mentions) > 0 {
		_ = json.Unmarshal(m.Mentions, &mentions)
	}
	if mentions == nil {
		mentions = []string{}
	}
	return &domain.GroupMessage{
		ID:        m.ID,
		GroupID:   m.GroupID,
		MemberID:  m.MemberID,
		Body:      m.Body,
		Mentions:  mentions,
		CreatedAt: m.CreatedAt,
	}
}
