package controller

import (
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"

	"smartsplit/internal/controller/dto"
	"smartsplit/internal/domain"
	"smartsplit/internal/httpx"
	"smartsplit/internal/middleware"
	"smartsplit/internal/usecase/admin"
)

type AdminController struct {
	svc *admin.Service
}

func NewAdminController(svc *admin.Service) *AdminController {
	return &AdminController{svc: svc}
}

func (c *AdminController) Overview(w http.ResponseWriter, r *http.Request) {
	out, err := c.svc.Overview(r.Context(), r.URL.Query().Get("q"))
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.AdminOverviewFrom(out))
}

func (c *AdminController) Groups(w http.ResponseWriter, r *http.Request) {
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	rows, err := c.svc.ListGroups(r.Context(), r.URL.Query().Get("q"), limit)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.AdminGroupListResponse{
		Groups: dto.AdminGroupsFrom(rows),
		Total:  len(rows),
	})
}

func (c *AdminController) Users(w http.ResponseWriter, r *http.Request) {
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	rows, err := c.svc.ListUsers(r.Context(), r.URL.Query().Get("q"), limit)
	if err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.AdminUserListResponse{
		Users: dto.AdminUsersFrom(rows),
		Total: len(rows),
	})
}

func (c *AdminController) BanUser(w http.ResponseWriter, r *http.Request) {
	c.setBan(w, r, true)
}

func (c *AdminController) UnbanUser(w http.ResponseWriter, r *http.Request) {
	c.setBan(w, r, false)
}

func (c *AdminController) setBan(w http.ResponseWriter, r *http.Request, banned bool) {
	actorID, ok := middleware.UserID(r.Context())
	if !ok {
		httpx.Error(w, domain.ErrUnauthenticated)
		return
	}
	userID := chi.URLParam(r, "userID")
	if err := c.svc.SetBanned(r.Context(), actorID, userID, banned); err != nil {
		httpx.Error(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, dto.MessageResponse{Message: "ok"})
}
