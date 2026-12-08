# Supabase Storage setup (S3 protocol)

SmartSplit BE dùng S3-compatible API của Supabase. Không dùng Supabase JS SDK / Storage RLS từ FE — upload qua **presigned URL** do BE ký.

## 1. Tạo bucket

1. Supabase Dashboard → **Storage** → **New bucket**
2. Name: `smartsplit` (hoặc đổi `S3_BUCKET` cho khớp)
3. **Private** (không public) — ảnh bill/QR nhạy cảm, FE chỉ xem qua URL đã ký

## 2. Bật S3 + lấy key

1. **Storage → Configuration → S3**
2. Enable S3 protocol
3. Copy **Endpoint** + **Region**
4. **New access key** — đặt tên (label) gợi ý: **`smartsplit-be`**
   - Đây chỉ là tên hiển thị trên dashboard để nhận biết key nào của server
   - Không phải giá trị đưa vào `.env`
5. Copy **Access Key ID** + **Secret Access Key** (secret chỉ hiện 1 lần) → dán vào `S3_ACCESS_KEY` / `S3_SECRET_KEY`

Endpoint đúng dạng:

```text
https://<project-ref>.storage.supabase.co/storage/v1/s3
```

## 3. Điền `be/.env.local`

```env
S3_ENDPOINT=https://xxxx.storage.supabase.co/storage/v1/s3
S3_REGION=ap-southeast-1
S3_BUCKET=smartsplit
S3_ACCESS_KEY=...
S3_SECRET_KEY=...
S3_FORCE_PATH_STYLE=true
```

Restart API: `make run`. Log sẽ có `storage ready`.

## 4. Ghi chú

- S3 access keys **bypass RLS** — chỉ dùng trên server, không đưa xuống FE
- Sau này đổi R2/MinIO: chỉ đổi 4 biến `S3_*` (interface `IStorageService` giữ nguyên)
- Upload API (presign) sẽ gắn vào Phase 3 usecase/storage
