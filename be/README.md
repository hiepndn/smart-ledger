# SmartSplit API (Go)

## Local env

```bash
cp .env.example .env.local
# Điền DATABASE_* + S3_* từ Supabase
```

**Có `make` + Atlas CLI** (Linux/macOS thường có):

```bash
make migrate-apply
make run
```

**Không có `make`** (Windows / chỉ Go):

```bash
go run ./cmd/migrate
go run ./cmd/api
```

Load: `.env` → `.env.local` (wins) → process env.

Runtime dùng Transaction pooler (`:6543`). GORM bật simple protocol — không prepared statement cache (tránh `SQLSTATE 42P05` với PgBouncer).

## Migrations

Không dùng AutoMigrate. Đổi schema:

1. Sửa GORM model trong `internal/repository/postgres/model/` (và `db/schema/extra.sql` nếu cần index/FK đặc biệt).
2. Sinh file migration (cần **Docker** + Atlas CLI): `make migrate-diff name=add_xxx`
3. Review SQL trong `db/migrations/`, commit.
4. Apply lên DB (`DATABASE_DIRECT_URL` ưu tiên hơn `DATABASE_URL`):
   - Có make/Atlas: `make migrate-apply`
   - Chỉ Go: `go run ./cmd/migrate`
   - Máy IPv4-only: đặt Session pooler (`…pooler.supabase.com:5432`), không dùng `db.*.supabase.co` nếu DNS fail.
   - Lần đầu trên DB đã từng AutoMigrate: reset schema `public` rồi apply (dữ liệu trống thì an toàn).

**Production:** build/deploy binary API chưa chạy migrate giúp bạn. Trước (hoặc cùng) lúc deploy code mới, apply migration lên DB production bằng một trong hai lệnh trên (trỏ `DATABASE_DIRECT_URL` production).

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
