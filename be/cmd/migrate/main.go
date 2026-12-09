package main

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"smartsplit/internal/config"
)

// Atlas revision type for a normal migration file.
const revisionTypeMigration int64 = 2

// Applies SQL files in db/migrations without Atlas CLI / make.
// Version key matches Atlas: timestamp prefix only (e.g. 20261209143000).
func main() {
	cfg, err := config.Load()
	if err != nil {
		fatal("load config: %v", err)
	}
	dsn := strings.TrimSpace(cfg.DatabaseDirectURL)
	if dsn == "" {
		dsn = strings.TrimSpace(cfg.DatabaseURL)
	}
	if dsn == "" {
		fatal("set DATABASE_DIRECT_URL or DATABASE_URL in .env.local")
	}

	dir := "db/migrations"
	if v := os.Getenv("MIGRATIONS_DIR"); v != "" {
		dir = v
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		fatal("read %s: %v", dir, err)
	}
	var files []string
	for _, e := range entries {
		name := e.Name()
		if e.IsDir() || !strings.HasSuffix(name, ".sql") {
			continue
		}
		files = append(files, name)
	}
	sort.Strings(files)
	if len(files) == 0 {
		fatal("no .sql migrations in %s", dir)
	}

	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		fatal("connect: %v", err)
	}
	defer pool.Close()

	if err := ensureRevisionsTable(ctx, pool); err != nil {
		fatal("ensure revisions table: %v", err)
	}

	applied := map[string]struct{}{}
	rows, err := pool.Query(ctx, `SELECT version FROM atlas_schema_revisions`)
	if err != nil {
		fatal("list revisions: %v", err)
	}
	for rows.Next() {
		var v string
		if err := rows.Scan(&v); err != nil {
			rows.Close()
			fatal("scan revision: %v", err)
		}
		applied[v] = struct{}{}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		fatal("revisions: %v", err)
	}

	var appliedN, baselineN int
	for _, name := range files {
		version, desc := parseMigrationName(name)
		if _, ok := applied[version]; ok {
			fmt.Printf("skip     %s\n", name)
			continue
		}
		body, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil {
			fatal("read %s: %v", name, err)
		}
		sql := strings.TrimSpace(string(body))
		if sql == "" {
			fmt.Printf("skip     %s (empty)\n", name)
			continue
		}

		start := time.Now()
		tx, err := pool.Begin(ctx)
		if err != nil {
			fatal("begin %s: %v", name, err)
		}
		_, execErr := tx.Exec(ctx, sql)
		if execErr != nil {
			_ = tx.Rollback(ctx)
			if isAlreadyApplied(execErr) {
				if err := record(ctx, pool, version, desc, 0); err != nil {
					fatal("baseline %s: %v", name, err)
				}
				fmt.Printf("baseline %s (already on db)\n", name)
				baselineN++
				applied[version] = struct{}{}
				continue
			}
			fatal("apply %s: %v", name, execErr)
		}
		elapsed := time.Since(start).Nanoseconds()
		if err := recordTx(ctx, tx, version, desc, elapsed); err != nil {
			_ = tx.Rollback(ctx)
			fatal("record %s: %v", name, err)
		}
		if err := tx.Commit(ctx); err != nil {
			fatal("commit %s: %v", name, err)
		}
		fmt.Printf("apply    %s\n", name)
		appliedN++
		applied[version] = struct{}{}
	}

	fmt.Printf("migrations: applied=%d baselined=%d\n", appliedN, baselineN)
}

func parseMigrationName(name string) (version, desc string) {
	base := strings.TrimSuffix(name, ".sql")
	if i := strings.IndexByte(base, '_'); i >= 0 {
		return base[:i], base[i+1:]
	}
	return base, base
}

func ensureRevisionsTable(ctx context.Context, pool *pgxpool.Pool) error {
	_, err := pool.Exec(ctx, `
CREATE TABLE IF NOT EXISTS atlas_schema_revisions (
  version            character varying NOT NULL PRIMARY KEY,
  description        character varying NOT NULL DEFAULT '',
  type               bigint NOT NULL DEFAULT 2,
  applied            bigint NOT NULL DEFAULT 0,
  total              bigint NOT NULL DEFAULT 0,
  executed_at        timestamptz NOT NULL DEFAULT now(),
  execution_time     bigint NOT NULL DEFAULT 0,
  error              text,
  error_stmt         text,
  hash               character varying NOT NULL DEFAULT '',
  partial_hashes     jsonb,
  operator_version   character varying NOT NULL DEFAULT 'go-migrate'
)`)
	return err
}

type execer interface {
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
}

func record(ctx context.Context, pool *pgxpool.Pool, version, desc string, elapsed int64) error {
	return recordTx(ctx, pool, version, desc, elapsed)
}

func recordTx(ctx context.Context, db execer, version, desc string, elapsed int64) error {
	_, err := db.Exec(ctx, `
INSERT INTO atlas_schema_revisions (
  version, description, type, applied, total, executed_at, execution_time, hash, operator_version
) VALUES ($1, $2, $3, 1, 1, now(), $4, '', 'go-migrate')
ON CONFLICT (version) DO NOTHING
`, version, desc, revisionTypeMigration, elapsed)
	return err
}

func isAlreadyApplied(err error) bool {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) {
		return false
	}
	switch pgErr.Code {
	case "42P07", "42710", "42701", "23505":
		return true
	}
	return strings.Contains(strings.ToLower(pgErr.Message), "already exists")
}

func fatal(format string, args ...any) {
	fmt.Fprintf(os.Stderr, format+"\n", args...)
	os.Exit(1)
}
