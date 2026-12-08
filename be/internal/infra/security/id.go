package security

import (
	"crypto/rand"
	"time"

	"github.com/oklog/ulid/v2"
)

// ULIDGenerator creates lexicographically sortable IDs (good for Last-Event-ID / cursors).
type ULIDGenerator struct{}

func (ULIDGenerator) New() string {
	return ulid.MustNew(ulid.Timestamp(time.Now().UTC()), rand.Reader).String()
}

// UUIDGenerator kept as alias for older wiring; prefer ULIDGenerator.
type UUIDGenerator = ULIDGenerator
