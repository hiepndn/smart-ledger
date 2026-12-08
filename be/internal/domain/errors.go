package domain

import "errors"

var (
	ErrNotFound        = errors.New("not found")
	ErrForbidden       = errors.New("forbidden")
	ErrUnauthorized    = errors.New("unauthorized")
	ErrUnauthenticated = errors.New("unauthenticated")
	ErrConflict        = errors.New("conflict")
	ErrValidation      = errors.New("validation")
	ErrInvalidState    = errors.New("invalid state")
	ErrRateLimited     = errors.New("rate limited")
)

type Error struct {
	Code    error
	Message string
}

func (e *Error) Error() string {
	if e.Message != "" {
		return e.Message
	}
	return e.Code.Error()
}

func (e *Error) Unwrap() error {
	return e.Code
}

func (e *Error) MessageOr(fallback error) string {
	if e != nil && e.Message != "" {
		return e.Message
	}
	if fallback != nil {
		return fallback.Error()
	}
	return "error"
}

func NewError(code error, message string) *Error {
	return &Error{Code: code, Message: message}
}
