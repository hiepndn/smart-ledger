package push

import "testing"

func TestVAPIDSubscriber(t *testing.T) {
	tests := map[string]string{
		"":                              defaultVAPIDSubject,
		"mailto:admin@smartsplit.local": defaultVAPIDSubject,
		"admin@localhost":               defaultVAPIDSubject,
		"mailto:alerts@example.com":     "alerts@example.com",
		"alerts@example.com":            "alerts@example.com",
		"https://chiale.vercel.app":     "https://chiale.vercel.app",
	}
	for input, want := range tests {
		if got := vapidSubscriber(input); got != want {
			t.Errorf("vapidSubscriber(%q) = %q, want %q", input, got, want)
		}
	}
}
