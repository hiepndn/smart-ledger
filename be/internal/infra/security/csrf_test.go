package security

import "testing"

func TestValidCSRF(t *testing.T) {
	if ValidCSRF("", "") || ValidCSRF("a", "") || ValidCSRF("", "a") {
		t.Fatal("empty values must fail")
	}
	if !ValidCSRF("token-1", "token-1") {
		t.Fatal("matching tokens must pass")
	}
	if ValidCSRF("token-1", "token-2") {
		t.Fatal("mismatch must fail")
	}
}

func TestNewCSRFToken(t *testing.T) {
	a, err := NewCSRFToken()
	if err != nil || len(a) != 64 {
		t.Fatalf("token %q err %v", a, err)
	}
	b, err := NewCSRFToken()
	if err != nil || a == b {
		t.Fatal("tokens must be unique")
	}
}
