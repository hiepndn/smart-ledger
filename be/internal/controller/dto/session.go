package dto

import (
	"time"

	"smartsplit/internal/domain"
	"smartsplit/internal/usecase/session"
)

type CreateSessionRequest struct {
	Title string `json:"title"`
}

type UpdateSessionRequest struct {
	Title            *string `json:"title"`
	Status           *string `json:"status"`
	OptimizationMode *string `json:"optimizationMode"`
}

type SessionSummaryResponse struct {
	ID           string    `json:"id"`
	GroupID      string    `json:"groupId"`
	Title        string    `json:"title"`
	SessionDate  time.Time `json:"sessionDate"`
	Status       string    `json:"status"`
	ExpenseCount int       `json:"expenseCount"`
	TotalAmount  int64     `json:"totalAmount"`
	PreviewTitle string    `json:"previewTitle"`
}

type SessionListResponse struct {
	Sessions []SessionSummaryResponse `json:"sessions"`
}

type ExpenseSplitResponse struct {
	MemberID   string `json:"memberId"`
	OwedAmount int64  `json:"owedAmount"`
	ShareValue *int32 `json:"shareValue"`
}

type ExpenseResponse struct {
	ID             string                 `json:"id"`
	Title          string                 `json:"title"`
	Amount         int64                  `json:"amount"`
	PaidByMemberID string                 `json:"paidByMemberId"`
	SplitType      string                 `json:"splitType"`
	ReceiptFileID  *string                `json:"receiptFileId"`
	CreatedAt      time.Time              `json:"createdAt"`
	Splits         []ExpenseSplitResponse `json:"splits"`
}

type TransferResponse struct {
	ID           string  `json:"id"`
	FromMemberID string  `json:"fromMemberId"`
	ToMemberID   string  `json:"toMemberId"`
	Amount       int64   `json:"amount"`
	Status       string  `json:"status"`
	ProofFileID  *string `json:"proofFileId"`
}

type CarryOverCandidateResponse struct {
	ID             string `json:"id"`
	SessionID      string `json:"sessionId"`
	SessionTitle   string `json:"sessionTitle"`
	FromMemberID   string `json:"fromMemberId"`
	ToMemberID     string `json:"toMemberId"`
	Amount         int64  `json:"amount"`
}

type CarryOverCandidatesResponse struct {
	Candidates []CarryOverCandidateResponse `json:"candidates"`
}

type CarryOverRequest struct {
	SettlementIDs []string `json:"settlementIds"`
}

type ConfirmSettlementRequest struct {
	ProofFileID *string `json:"proofFileId"`
}

type AttachProofRequest struct {
	ProofFileID string `json:"proofFileId"`
}

type MyLineResponse struct {
	ExpenseID string `json:"expenseId"`
	Title     string `json:"title"`
	Owed      int64  `json:"owed"`
}

type MySummaryResponse struct {
	MemberID string           `json:"memberId"`
	Owed     int64            `json:"owed"`
	Prepaid  int64            `json:"prepaid"`
	Paid     int64            `json:"paid"`
	Net      int64            `json:"net"`
	Lines    []MyLineResponse `json:"lines"`
}

type SessionSnapshotResponse struct {
	ID               string             `json:"id"`
	GroupID          string             `json:"groupId"`
	Title            string             `json:"title"`
	SessionDate      time.Time          `json:"sessionDate"`
	Status           string             `json:"status"`
	OptimizationMode string             `json:"optimizationMode"`
	ExpenseCount     int                `json:"expenseCount"`
	TotalAmount      int64              `json:"totalAmount"`
	Expenses         []ExpenseResponse  `json:"expenses"`
	Transfers        []TransferResponse `json:"transfers"`
	Confirmed        int                `json:"confirmedCount"`
	Me               *MySummaryResponse `json:"me"`
}

type CreateExpenseRequest struct {
	Title                string           `json:"title"`
	Amount               int64            `json:"amount"`
	PaidByMemberID       string           `json:"paidByMemberId"`
	SplitType            string           `json:"splitType"`
	ParticipantMemberIDs []string         `json:"participantMemberIds"`
	Percents             map[string]int   `json:"percents"`
	ExactAmounts         map[string]int64 `json:"exactAmounts"`
	Shares               map[string]int   `json:"shares"`
	ReceiptFileID        *string          `json:"receiptFileId"`
}

func SessionSummaryFromItem(item domain.SessionListItem) SessionSummaryResponse {
	return SessionSummaryResponse{
		ID:           item.ID,
		GroupID:      item.GroupID,
		Title:        item.Title,
		SessionDate:  item.SessionDate,
		Status:       string(item.Status),
		ExpenseCount: item.ExpenseCount,
		TotalAmount:  item.TotalAmount,
		PreviewTitle: item.PreviewTitle,
	}
}

func SnapshotFrom(s *session.Snapshot) SessionSnapshotResponse {
	expenses := make([]ExpenseResponse, 0, len(s.Expenses))
	for _, e := range s.Expenses {
		splits := make([]ExpenseSplitResponse, 0, len(e.Splits))
		for _, sp := range e.Splits {
			var sv *int32
			if sp.ShareValue != nil {
				v := sp.ShareValue.Int32()
				sv = &v
			}
			splits = append(splits, ExpenseSplitResponse{
				MemberID:   sp.MemberID,
				OwedAmount: sp.OwedAmount.Int64(),
				ShareValue: sv,
			})
		}
		expenses = append(expenses, ExpenseResponse{
			ID:             e.ID,
			Title:          e.Title,
			Amount:         e.Amount.Int64(),
			PaidByMemberID: e.PaidByMemberID,
			SplitType:      string(e.SplitType),
			ReceiptFileID:  e.ReceiptFileID,
			CreatedAt:      e.CreatedAt,
			Splits:         splits,
		})
	}
	transfers := make([]TransferResponse, 0, len(s.Transfers))
	for _, t := range s.Transfers {
		transfers = append(transfers, TransferResponse{
			ID:           t.ID,
			FromMemberID: t.FromMemberID,
			ToMemberID:   t.ToMemberID,
			Amount:       t.Amount.Int64(),
			Status:       string(t.Status),
			ProofFileID:  t.ProofFileID,
		})
	}
	out := SessionSnapshotResponse{
		ID:               s.Session.ID,
		GroupID:          s.Session.GroupID,
		Title:            s.Session.Title,
		SessionDate:      s.Session.SessionDate,
		Status:           string(s.Session.Status),
		OptimizationMode: string(s.Session.OptimizationMode),
		ExpenseCount:     s.ExpenseCount,
		TotalAmount:      s.TotalAmount,
		Expenses:         expenses,
		Transfers:        transfers,
		Confirmed:        s.Confirmed,
	}
	if s.Me != nil {
		lines := make([]MyLineResponse, 0, len(s.Me.Lines))
		for _, ln := range s.Me.Lines {
			lines = append(lines, MyLineResponse{
				ExpenseID: ln.ExpenseID,
				Title:     ln.Title,
				Owed:      ln.Owed,
			})
		}
		out.Me = &MySummaryResponse{
			MemberID: s.Me.MemberID,
			Owed:     s.Me.Owed,
			Prepaid:  s.Me.Prepaid,
			Paid:     s.Me.Paid,
			Net:      s.Me.Net,
			Lines:    lines,
		}
	}
	return out
}
