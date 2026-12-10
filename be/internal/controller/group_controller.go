package controller

import (
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"

	"smartsplit/internal/controller/dto"
	"smartsplit/internal/domain"
	"smartsplit/internal/httpx"
	"smartsplit/internal/middleware"
	"smartsplit/internal/usecase"
	"smartsplit/internal/usecase/group"
)

type GroupController struct {
	svc     *group.Service
	storage usecase.Storage
}

func NewGroupController(svc *group.Service, storage usecase.Storage) *GroupController {
	return &GroupController{svc: svc, storage: storage}
}

func (c *GroupController) Create(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	var req dto.CreateGroupRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	created, err := c.svc.Create(r.Context(), actorID, group.CreateInput{
		Name:         req.Name,
		RoundingUnit: req.RoundingUnit,
	})
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, dto.GroupResponse{
		ID:               created.ID,
		Name:             created.Name,
		InviteCode:       created.InviteCode,
		RoundingUnit:     created.RoundingUnit,
		OptimizationMode: string(created.OptimizationMode),
		MemberCount:      1,
		SessionCount:     0,
	})
}

func (c *GroupController) List(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	items, err := c.svc.ListMine(r.Context(), actorID)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	out := make([]dto.GroupResponse, 0, len(items))
	for _, item := range items {
		out = append(out, dto.GroupFromListItem(item))
	}
	httpx.JSON(w, http.StatusOK, dto.GroupListResponse{Groups: out})
}

func (c *GroupController) Get(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	item, err := c.svc.Get(r.Context(), actorID, chi.URLParam(r, "groupID"))
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.GroupFromListItem(*item))
}

func (c *GroupController) Rename(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	var req dto.RenameGroupRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	in := group.RenameInput{
		Name:         req.Name,
		RoundingUnit: req.RoundingUnit,
	}
	if req.OptimizationMode != nil {
		mode := domain.OptimizationMode(*req.OptimizationMode)
		in.OptimizationMode = &mode
	}
	g, err := c.svc.Rename(r.Context(), actorID, chi.URLParam(r, "groupID"), in)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.GroupResponse{
		ID:               g.ID,
		Name:             g.Name,
		InviteCode:       g.InviteCode,
		RoundingUnit:     g.RoundingUnit,
		OptimizationMode: string(g.OptimizationMode),
	})
}

func (c *GroupController) ListMembers(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	members, err := c.svc.ListMembers(r.Context(), actorID, chi.URLParam(r, "groupID"))
	if err != nil {
		httpx.Error(w, err)
		return
	}
	out := make([]dto.MemberResponse, 0, len(members))
	for _, m := range members {
		qrURL := ""
		if c.storage != nil && m.QRObjectKey != nil && *m.QRObjectKey != "" {
			if u, err := c.storage.PresignGet(r.Context(), *m.QRObjectKey, time.Hour); err == nil {
				qrURL = u
			}
		}
		out = append(out, dto.MemberFromProfile(m, actorID, qrURL))
	}
	httpx.JSON(w, http.StatusOK, dto.MemberListResponse{Members: out})
}

func (c *GroupController) AddMember(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	var req dto.AddMemberRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	m, err := c.svc.AddByUsername(r.Context(), actorID, chi.URLParam(r, "groupID"), group.AddByUsernameInput{
		Username: req.Username,
	})
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, dto.MemberResponse{
		ID:       m.ID,
		UserID:   m.UserID,
		Nickname: m.Nickname,
		Role:     string(m.Role),
		Status:   string(m.Status),
		IsMe:     false,
	})
}

func (c *GroupController) AcceptInvite(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	g, err := c.svc.AcceptInvite(r.Context(), actorID, chi.URLParam(r, "groupID"))
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.GroupResponse{
		ID:               g.ID,
		Name:             g.Name,
		InviteCode:       g.InviteCode,
		RoundingUnit:     g.RoundingUnit,
		OptimizationMode: string(g.OptimizationMode),
	})
}

func (c *GroupController) DeclineInvite(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	if err := c.svc.DeclineInvite(r.Context(), actorID, chi.URLParam(r, "groupID")); err != nil {
		httpx.Error(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (c *GroupController) Join(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	var req dto.JoinGroupRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.Error(w, err)
		return
	}
	g, err := c.svc.Join(r.Context(), actorID, group.JoinInput{InviteCode: req.InviteCode})
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.GroupResponse{
		ID:               g.ID,
		Name:             g.Name,
		InviteCode:       g.InviteCode,
		RoundingUnit:     g.RoundingUnit,
		OptimizationMode: string(g.OptimizationMode),
	})
}

func (c *GroupController) Leave(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	if err := c.svc.Leave(r.Context(), actorID, chi.URLParam(r, "groupID")); err != nil {
		httpx.Error(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (c *GroupController) RemoveMember(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	if err := c.svc.RemoveMember(r.Context(), actorID, chi.URLParam(r, "groupID"), chi.URLParam(r, "memberID")); err != nil {
		httpx.Error(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (c *GroupController) Delete(w http.ResponseWriter, r *http.Request) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	if err := c.svc.Delete(r.Context(), actorID, chi.URLParam(r, "groupID")); err != nil {
		httpx.Error(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
