package main

import (
	"fmt"
	"os"
)

// Deprecated: schema changes go through Atlas SQL files.
// Use: make migrate-diff name=... && make migrate-apply
func main() {
	fmt.Fprintln(os.Stderr, "auto-migrate removed — use Atlas:")
	fmt.Fprintln(os.Stderr, "  make migrate-diff name=<change>")
	fmt.Fprintln(os.Stderr, "  make migrate-apply")
	os.Exit(1)
}
