package controller

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"smartsplit/internal/controller/dto"
	"smartsplit/internal/domain"
	"smartsplit/internal/httpx"
	"smartsplit/internal/middleware"
	"smartsplit/internal/usecase/session"
)

type SessionController struct {
	svc *session.Service
}

func NewSessionController(svc *session.Service) *SessionController {
	return &SessionController{svc: svc}
}

func (c *SessionController) List(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	items, err := c.svc.List(r.Context(), actorID, chi.URLParam(r, "groupID"))
	if err != nil {
		httpx.Error(w, err)
		return
	}
	out := make([]dto.SessionSummaryResponse, 0, len(items))
	for _, item := range items {
		out = append(out, dto.SessionSummaryFromItem(item))
	}
	httpx.JSON(w, http.StatusOK, dto.SessionListResponse{Sessions: out})
}

func (c *SessionController) Create(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	var req dto.CreateSessionRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	sess, err := c.svc.Create(r.Context(), actorID, chi.URLParam(r, "groupID"), session.CreateInput{Title: req.Title})
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, dto.SessionSummaryResponse{
		ID:          sess.ID,
		GroupID:     sess.GroupID,
		Title:       sess.Title,
		SessionDate: sess.SessionDate,
		Status:      string(sess.Status),
	})
}

func (c *SessionController) Get(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	snap, err := c.svc.Get(r.Context(), actorID, chi.URLParam(r, "groupID"), chi.URLParam(r, "sessionID"))
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.SnapshotFrom(snap))
}

func (c *SessionController) Update(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	var req dto.UpdateSessionRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	in := session.UpdateInput{Title: req.Title}
	if req.Status != nil {
		st := domain.SessionStatus(*req.Status)
		in.Status = &st
	}
	if req.OptimizationMode != nil {
		mode := domain.OptimizationMode(*req.OptimizationMode)
		in.OptimizationMode = &mode
	}
	snap, err := c.svc.Update(
		r.Context(),
		actorID,
		chi.URLParam(r, "groupID"),
		chi.URLParam(r, "sessionID"),
		in,
	)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.SnapshotFrom(snap))
}

func (c *SessionController) Delete(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	err := c.svc.Delete(
		r.Context(),
		actorID,
		chi.URLParam(r, "groupID"),
		chi.URLParam(r, "sessionID"),
	)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func expenseInputFromReq(req dto.CreateExpenseRequest) session.AddExpenseInput {
	return session.AddExpenseInput{
		Title:                req.Title,
		Amount:               req.Amount,
		PaidByMemberID:       req.PaidByMemberID,
		SplitType:            domain.SplitType(req.SplitType),
		ParticipantMemberIDs: req.ParticipantMemberIDs,
		Percents:             req.Percents,
		ExactAmounts:         req.ExactAmounts,
		Shares:               req.Shares,
		ReceiptFileID:        req.ReceiptFileID,
	}
}

func (c *SessionController) AddExpense(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	var req dto.CreateExpenseRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	snap, err := c.svc.AddExpense(
		r.Context(),
		actorID,
		chi.URLParam(r, "groupID"),
		chi.URLParam(r, "sessionID"),
		expenseInputFromReq(req),
	)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, dto.SnapshotFrom(snap))
}

func (c *SessionController) UpdateExpense(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	var req dto.CreateExpenseRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	snap, err := c.svc.UpdateExpense(
		r.Context(),
		actorID,
		chi.URLParam(r, "groupID"),
		chi.URLParam(r, "sessionID"),
		chi.URLParam(r, "expenseID"),
		expenseInputFromReq(req),
	)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.SnapshotFrom(snap))
}

func (c *SessionController) DeleteExpense(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	snap, err := c.svc.DeleteExpense(
		r.Context(),
		actorID,
		chi.URLParam(r, "groupID"),
		chi.URLParam(r, "sessionID"),
		chi.URLParam(r, "expenseID"),
	)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.SnapshotFrom(snap))
}

func (c *SessionController) Confirm(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	var req dto.ConfirmSettlementRequest
	if r.ContentLength != 0 {
		if err := httpx.DecodeJSON(r, &req); err != nil {
			httpx.Error(w, err)
			return
		}
	}
	snap, err := c.svc.Confirm(
		r.Context(),
		actorID,
		chi.URLParam(r, "groupID"),
		chi.URLParam(r, "sessionID"),
		chi.URLParam(r, "settlementID"),
		session.ConfirmInput{ProofFileID: req.ProofFileID},
	)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.SnapshotFrom(snap))
}

func (c *SessionController) AttachProof(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	var req dto.AttachProofRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	snap, err := c.svc.AttachProof(
		r.Context(),
		actorID,
		chi.URLParam(r, "groupID"),
		chi.URLParam(r, "sessionID"),
		chi.URLParam(r, "settlementID"),
		req.ProofFileID,
	)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.SnapshotFrom(snap))
}

func (c *SessionController) ListCarryOver(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	items, err := c.svc.ListCarryOverCandidates(
		r.Context(),
		actorID,
		chi.URLParam(r, "groupID"),
		chi.URLParam(r, "sessionID"),
	)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	out := make([]dto.CarryOverCandidateResponse, 0, len(items))
	for _, cnd := range items {
		out = append(out, dto.CarryOverCandidateResponse{
			ID:           cnd.Settlement.ID,
			SessionID:    cnd.SessionID,
			SessionTitle: cnd.SessionTitle,
			FromMemberID: cnd.Settlement.FromMemberID,
			ToMemberID:   cnd.Settlement.ToMemberID,
			Amount:       cnd.Settlement.Amount.Int64(),
		})
	}
	httpx.JSON(w, http.StatusOK, dto.CarryOverCandidatesResponse{Candidates: out})
}

func (c *SessionController) CarryOver(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	var req dto.CarryOverRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	snap, err := c.svc.CarryOver(
		r.Context(),
		actorID,
		chi.URLParam(r, "groupID"),
		chi.URLParam(r, "sessionID"),
		session.CarryOverInput{SettlementIDs: req.SettlementIDs},
	)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.SnapshotFrom(snap))
}
