package domain

// Money is VND stored as integer dong. Never use float for money.
type Money int64

func (m Money) Int64() int64 { return int64(m) }

// BasisPoints represents a percentage as integer basis points.
// 10000 = 100%, 3333 = 33.33%.
type BasisPoints int32

func (b BasisPoints) Int32() int32 { return int32(b) }
