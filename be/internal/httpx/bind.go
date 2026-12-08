package httpx

import (
	"encoding/json"
	"net/http"

	"github.com/go-playground/validator/v10"

	"smartsplit/internal/domain"
)

var validate = validator.New()

func DecodeJSON(r *http.Request, dst any) error {
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return domain.NewError(domain.ErrValidation, "invalid json body")
	}
	if err := validate.Struct(dst); err != nil {
		return domain.NewError(domain.ErrValidation, err.Error())
	}
	return nil
}
