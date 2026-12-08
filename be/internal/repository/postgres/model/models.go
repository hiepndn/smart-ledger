package model

// All returns every GORM model used by Atlas to generate migrations.
func All() []any {
	return []any{
		&User{},
		&Group{},
		&GroupMember{},
		&GroupMessage{},
		&Session{},
		&Expense{},
		&ExpenseSplit{},
		&Settlement{},
		&StorageFile{},
		&Notification{},
		&PushSubscription{},
		&RefreshToken{},
		&AuthToken{},
		&AuditLog{},
	}
}
