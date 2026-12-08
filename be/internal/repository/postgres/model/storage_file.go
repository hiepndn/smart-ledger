package model

import "time"

type StorageFile struct {
	ID           string     `gorm:"type:text;primaryKey"`
	GroupID      *string    `gorm:"type:text;index"` // nil = personal upload
	SessionID    *string    `gorm:"type:text;index"`
	UploadedByID string     `gorm:"type:text;not null;index"`
	Folder       string     `gorm:"type:text;not null;check:folder IN ('QR','OTHER')"`
	Category     string     `gorm:"type:text;not null;check:category IN ('QR','RECEIPT','TRANSFER_PROOF','MISC')"`
	ObjectKey    string     `gorm:"type:text;not null;uniqueIndex"`
	MimeType     string     `gorm:"type:text;not null"`
	SizeBytes    int        `gorm:"type:integer;not null;check:size_bytes > 0"`
	CreatedAt    time.Time  `gorm:"type:timestamptz;not null;default:now()"`

	Group      *Group   `gorm:"foreignKey:GroupID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE"`
	Session    *Session `gorm:"foreignKey:SessionID;constraint:OnUpdate:CASCADE,OnDelete:SET NULL"`
	UploadedBy User     `gorm:"foreignKey:UploadedByID;constraint:OnUpdate:CASCADE,OnDelete:RESTRICT"`
}

func (StorageFile) TableName() string { return "storage_files" }
