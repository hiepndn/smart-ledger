package httpx

import (
	"encoding/json"
	"errors"
	"net/http"

	"smartsplit/internal/domain"
)

type ErrorBody struct {
	Error string `json:"error"`
}

func JSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if v == nil {
		return
	}
	_ = json.NewEncoder(w).Encode(v)
}

func Error(w http.ResponseWriter, err error) {
	status := http.StatusInternalServerError
	msg := "internal server error"

	var de *domain.Error
	if errors.As(err, &de) && de.Message != "" {
		msg = de.Message
	}

	switch {
	case errors.Is(err, domain.ErrNotFound):
		status = http.StatusNotFound
		if msg == "internal server error" {
			msg = domain.ErrNotFound.Error()
		}
	case errors.Is(err, domain.ErrForbidden):
		status = http.StatusForbidden
		if msg == "internal server error" {
			msg = domain.ErrForbidden.Error()
		}
	case errors.Is(err, domain.ErrUnauthorized), errors.Is(err, domain.ErrUnauthenticated):
		status = http.StatusUnauthorized
		if msg == "internal server error" {
			msg = domain.ErrUnauthenticated.Error()
		}
	case errors.Is(err, domain.ErrConflict):
		status = http.StatusConflict
		if msg == "internal server error" {
			msg = domain.ErrConflict.Error()
		}
	case errors.Is(err, domain.ErrValidation), errors.Is(err, domain.ErrInvalidState):
		status = http.StatusBadRequest
		if msg == "internal server error" {
			msg = domain.ErrValidation.Error()
		}
	case errors.Is(err, domain.ErrRateLimited):
		status = http.StatusTooManyRequests
		if msg == "internal server error" {
			msg = domain.ErrRateLimited.Error()
		}
	}

	JSON(w, status, ErrorBody{Error: msg})
}
