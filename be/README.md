# SmartSplit API (Go)

## Local env

```bash
cp .env.example .env.local
# Điền DATABASE_* + S3_* từ Supabase
make migrate-apply   # lần đầu / sau khi có file migration mới
make run
```

Load: `.env` → `.env.local` (wins) → process env.

Runtime dùng Transaction pooler (`:6543`). GORM bật simple protocol — không prepared statement cache (tránh `SQLSTATE 42P05` với PgBouncer).

## Migrations (Atlas only)

Không dùng AutoMigrate. Đổi schema:

1. Sửa GORM model trong `internal/repository/postgres/model/` (và `db/schema/extra.sql` nếu cần index/FK đặc biệt).
2. `make migrate-diff name=add_xxx` — cần **Docker** + Atlas CLI (`brew install ariga/tap/atlas`).
3. Review SQL trong `db/migrations/`, commit.
4. `make migrate-apply` — dùng `DATABASE_DIRECT_URL`.
   - Máy IPv4-only: đặt Session pooler (`…pooler.supabase.com:5432`), không dùng `db.*.supabase.co` nếu DNS fail.
   - Lần đầu trên DB đã từng AutoMigrate: reset schema `public` rồi apply (dữ liệu trống thì an toàn).

## Google login (local)

1. Tạo OAuth client **Web application** trên Google Cloud Console.
2. JS origin: `http://localhost:5173`
3. Redirect URI: `http://localhost:5173/auth/google/callback`
4. Điền `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` vào `.env.local`.
5. Giữ `GOOGLE_REDIRECT_URL=http://localhost:5173/auth/google/callback` (Vite proxy `/auth`).
6. Restart `make run`, bấm **Tiếp tục với Google** trên `/login`.

## Storage

Supabase S3 protocol. Client: `internal/infra/storage`. Khi `S3_*` đủ, log `storage ready`.

## Cron

Một lần gọi, việc nhẹ: xóa refresh token hết hạn và token email/đặt lại mật khẩu đã dùng hoặc hết hạn. Tối đa 200 dòng mỗi bảng. Không gửi thông báo, không dò push.

```bash
curl -X POST "$API/internal/cron/sweep" -H "X-Cron-Secret: $CRON_SECRET"
```

Gọi từ cron ngoài (cron-job.org, GitHub Actions) khoảng 1 lần/ngày. Render free ngủ nên không đặt scheduler trong process.

## Deploy → Render

Xem [`../render.yaml`](../render.yaml) — nhớ set `S3_*` trên dashboard. Chạy migrate trước khi deploy (CI hoặc máy local với `DATABASE_DIRECT_URL` production).
