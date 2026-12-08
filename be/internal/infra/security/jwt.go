package security

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

const (
	AccessCookie  = "access_token"
	RefreshCookie = "refresh_token"
)

type Tokens struct {
	AccessSecret  []byte
	RefreshSecret []byte
	AccessTTL     time.Duration
	RefreshTTL    time.Duration
}

type Claims struct {
	Typ string `json:"typ"`
	jwt.RegisteredClaims
}

func (t Tokens) SignAccess(userID string, now time.Time) (string, error) {
	return t.sign(t.AccessSecret, userID, "access", now, t.AccessTTL)
}

func (t Tokens) SignRefresh(userID, tokenID string, now time.Time) (string, error) {
	claims := Claims{
		Typ: "refresh",
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID,
			ID:        tokenID,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(t.RefreshTTL)),
		},
	}
	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return tok.SignedString(t.RefreshSecret)
}

func (t Tokens) sign(secret []byte, userID, typ string, now time.Time, ttl time.Duration) (string, error) {
	claims := Claims{
		Typ: typ,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(ttl)),
		},
	}
	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return tok.SignedString(secret)
}

func (t Tokens) ParseAccess(raw string) (userID string, err error) {
	claims, err := t.parseClaims(raw, t.AccessSecret, "access")
	if err != nil {
		return "", err
	}
	return claims.Subject, nil
}

func (t Tokens) ParseRefresh(raw string) (userID, tokenID string, err error) {
	claims, err := t.parseClaims(raw, t.RefreshSecret, "refresh")
	if err != nil {
		return "", "", err
	}
	if claims.ID == "" {
		return "", "", errors.New("invalid token")
	}
	return claims.Subject, claims.ID, nil
}

func (t Tokens) parseClaims(raw string, secret []byte, wantTyp string) (*Claims, error) {
	parsed, err := jwt.ParseWithClaims(raw, &Claims{}, func(token *jwt.Token) (any, error) {
		if token.Method != jwt.SigningMethodHS256 {
			return nil, fmt.Errorf("unexpected signing method")
		}
		return secret, nil
	})
	if err != nil || !parsed.Valid {
		return nil, errors.New("invalid token")
	}
	claims, ok := parsed.Claims.(*Claims)
	if !ok || claims.Typ != wantTyp || claims.Subject == "" {
		return nil, errors.New("invalid token")
	}
	return claims, nil
}

func (t Tokens) UserIDFromRequest(r *http.Request) (string, error) {
	// Prefer Authorization: JS-held tokens survive iOS PWA process kills; cookies often do not.
	var candidates []string
	if h := r.Header.Get("Authorization"); strings.HasPrefix(h, "Bearer ") {
		candidates = append(candidates, strings.TrimPrefix(h, "Bearer "))
	}
	if c, err := r.Cookie(AccessCookie); err == nil && c.Value != "" {
		candidates = append(candidates, c.Value)
	}
	// EventSource cannot set headers — allow query token on the SSE route only.
	if r.Method == http.MethodGet && strings.HasSuffix(r.URL.Path, "/events") {
		if q := strings.TrimSpace(r.URL.Query().Get("access_token")); q != "" {
			candidates = append(candidates, q)
		}
	}
	var lastErr error
	for _, raw := range candidates {
		if raw == "" {
			continue
		}
		uid, err := t.ParseAccess(raw)
		if err == nil {
			return uid, nil
		}
		lastErr = err
	}
	if lastErr != nil {
		return "", lastErr
	}
	return "", errors.New("missing access token")
}

func HashToken(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}
