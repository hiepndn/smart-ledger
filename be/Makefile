APP=smartsplit-api
GO?=go

.PHONY: run test tidy lint migrate migrate-diff migrate-apply migrate-hash migrate-lint migrate-status build

run:
	$(GO) run ./cmd/api

# Alias: apply committed Atlas migrations (no AutoMigrate).
migrate: migrate-apply

test:
	$(GO) test ./...

tidy:
	$(GO) mod tidy

build:
	$(GO) build -o bin/$(APP) ./cmd/api

# Requires Atlas CLI + Docker (dev DB) + atlas-provider-gorm (pulled via go run).
# Usage: make migrate-diff name=add_xxx
migrate-diff:
	@test -n "$(name)" || (echo 'usage: make migrate-diff name=add_xxx' && exit 1)
	atlas migrate diff $(name) --env gorm

migrate-hash:
	atlas migrate hash --dir "file://db/migrations"

# Apply migrations using DATABASE_DIRECT_URL (Session pooler :5432 on IPv4-only).
migrate-apply:
	@set -a; \
	  [ -f .env ] && . ./.env; \
	  [ -f .env.local ] && . ./.env.local; \
	  set +a; \
	  url="$${DATABASE_DIRECT_URL:-$$DATABASE_URL}"; \
	  test -n "$$url" || (echo 'DATABASE_DIRECT_URL or DATABASE_URL required' && exit 1); \
	  atlas migrate apply --env gorm --url "$$url" --allow-dirty

migrate-status:
	@set -a; \
	  [ -f .env ] && . ./.env; \
	  [ -f .env.local ] && . ./.env.local; \
	  set +a; \
	  url="$${DATABASE_DIRECT_URL:-$$DATABASE_URL}"; \
	  atlas migrate status --env gorm --url "$$url" --allow-dirty

migrate-lint:
	atlas migrate lint --env gorm --latest 1
