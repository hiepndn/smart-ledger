package domain

import "time"

type StorageFolder string

const (
	StorageFolderQR    StorageFolder = "QR"
	StorageFolderOther StorageFolder = "OTHER"
)

type StorageCategory string

const (
	StorageCategoryQR            StorageCategory = "QR"
	StorageCategoryReceipt       StorageCategory = "RECEIPT"
	StorageCategoryTransferProof StorageCategory = "TRANSFER_PROOF"
	StorageCategoryMisc          StorageCategory = "MISC"
)

type StorageFile struct {
	ID           string
	GroupID      *string // nil = personal (e.g. user QR)
	SessionID    *string
	UploadedByID string
	Folder       StorageFolder
	Category     StorageCategory
	ObjectKey    string
	MimeType     string
	SizeBytes    int
	CreatedAt    time.Time
}
