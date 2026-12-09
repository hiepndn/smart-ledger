# SmartSplit

Web chia tiền nhóm (web-first, progressive PWA). Backend Go + Frontend React/Vite.

```
Local now                         Later / cloud
---------                         -------------
fe  → Vite :5173                  fe  → Vercel
be  → Go   :8080                  be  → Render
db  → Docker Postgres (optional)  db  → Supabase Postgres
storage → Supabase Storage (S3)   same (hoặc R2 sau này)
```

Chi tiết: [docs/planV2.md](./docs/planV2.md). Storage setup: [docs/supabase-storage.md](./docs/supabase-storage.md).

## Env files — local vs cloud

| | Local | Cloud |
|---|--------|--------|
| File | **`.env.local`** (gitignored) | Dashboard env vars |
| Tạo | `cp .env.example .env.local` | Vercel / Render settings |

## Structure

```
be/                 Go API
fe/                 React + Vite
docker-compose.yml  Postgres local (optional)
docs/               Hướng dẫn Supabase Storage, …
render.yaml         Deploy BE → Render
fe/vercel.json      SPA + proxy → Render
```

## Local

```bash
# 1) Postgres local (bỏ qua nếu dùng Supabase DB)
docker compose up -d

# 2) Backend — điền S3_* từ Supabase Storage (xem docs/supabase-storage.md)
cd be
cp .env.example .env.local
# edit .env.local: S3_ENDPOINT, S3_ACCESS_KEY, S3_SECRET_KEY, S3_BUCKET
# Có make:        make migrate && make run
# Không có make:  go run ./cmd/migrate && go run ./cmd/api

# 3) Frontend
cd fe
cp .env.example .env.local
pnpm install
pnpm dev
```

Khi storage cấu hình đúng, log API có dòng `storage ready`.

## Deploy sau này

1. **Supabase** — Postgres + Storage (đã dùng từ local)
2. **Render** — `be/`, set cùng `DATABASE_URL` + `S3_*`
3. **Vercel** — `fe/`, sửa `vercel.json` URL Render, `VITE_API_URL=` rỗng

## Scripts

| Việc | Có `make` | Chỉ Go |
|------|-----------|--------|
| Postgres local | `docker compose up -d` | giống |
| Migrate | `cd be && make migrate` | `cd be && go run ./cmd/migrate` |
| API | `cd be && make run` | `cd be && go run ./cmd/api` |
| Web | `cd fe && pnpm dev` | giống |
