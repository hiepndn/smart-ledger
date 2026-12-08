# SmartSplit — Master Architecture & Implementation Spec (Cursor Blueprint)

> **Trạng thái:** V1 lịch sử. **Nguồn sự thật hiện tại:** [`docs/planV2.md`](./docs/planV2.md).  
> **Ghi đè quan trọng từ V2:** không làm public share `/s/:shareToken` và không copy cả bảng chốt ra ngoài — mọi người phải vào app để xem đối soát; trong app chỉ copy STK/số tiền/nội dung từng lệnh CK + VietQR.

> **Mục tiêu:** Xây dựng web app chia tiền thông minh (Mobile-First, hỗ trợ Desktop & PWA) cho các nhóm bạn chơi thể thao/ăn uống nhiều buổi. Kiến trúc thiết kế để chạy **0đ/tháng** ở giai đoạn đầu (Vercel + Render + Supabase), tối ưu truy cập (Scale & SEO) và **chuyển lên VPS trong < 1 giờ** mà không phải viết lại logic.

## 1. Tech Stack & Nguyên tắc "Chừa đường lui lên VPS"

Để tránh bị khóa chặt (vendor lock-in) vào Supabase hay Render, **tuyệt đối KHÔNG dùng Supabase Auth, Supabase RLS hay Supabase Client SDK để query trực tiếp từ Frontend**. Chỉ dùng Supabase như một máy chủ PostgreSQL và S3 Storage thuần túy.

| Thành phần | Công nghệ đề xuất | Môi trường hiện tại (MVP) | Môi trường VPS tương lai | 
| ----- | ----- | ----- | ----- | 
| **Frontend** | React 19 + TypeScript + Vite + Tailwind CSS + TanStack Query + Zustand | **Vercel** (Free) | Vercel hoặc Nginx/Caddy trên VPS | 
| **Backend** | Node.js + TypeScript + **Fastify** (nhẹ, tốn ít RAM hơn Express/NestJS) + **Prisma ORM** | **Render** (Web Service) | Docker Container trên VPS (Coolify / Docker Compose) | 
| **Auth** | Tự quản lý tại BE: **JWT** (Access + Refresh Token qua HttpOnly Cookie) + **Google OAuth 2.0** (`arctic` hoặc `google-auth-library`) | Chạy trong BE | Giữ nguyên 100% | 
| **Database** | **PostgreSQL** (kết nối qua `DATABASE_URL` chuẩn + Connection Pooler) | **Supabase** (Postgres) | PostgreSQL Container trên VPS (`pg_dump` -> `pg_restore`) | 
| **Storage** | Giao tiếp qua chuẩn **S3 API** (`@aws-sdk/client-s3`) thông qua Interface `IStorageService` | **Supabase Storage** (chế độ S3-compatible) | **Cloudflare R2** hoặc **MinIO** trên VPS (chỉ đổi 4 biến `.env`) | 

## 2. Cấu trúc thư mục (Monorepo chuẩn cho Cursor)

```
smartsplit/
├── apps/
│   ├── web/                    # Frontend (React + Vite + Tailwind + PWA)
│   │   ├── public/             # manifest.json, icons, sw.js
│   │   └── src/
│   │       ├── api/            # Axios/Fetch client + TanStack Query hooks
│   │       ├── components/     # UI dùng chung (BottomSheet, Modal, VietQRCanvas)
│   │       ├── features/       # auth, groups, sessions, expenses, settlements, storage
│   │       ├── pages/          # Landing (SEO), Login, Home, GroupDetail
│   │       └── stores/         # Zustand (auth state, active session)
│   └── api/                    # Backend (Fastify + TypeScript + Prisma)
│       ├── prisma/
│       │   └── schema.prisma
│       ├── src/
│       │   ├── config/         # env validation (zod)
│       │   ├── modules/        # auth, users, groups, sessions, expenses, settlements, storage
│       │   ├── services/
│       │   │   ├── storage/    # IStorageService + S3StorageProvider
│       │   │   └── optimizer/  # Thuật toán tối ưu 3 chế độ
│       │   └── utils/          # jwt, password, vietqr
│       └── Dockerfile          # Sẵn sàng deploy Render & VPS
├── packages/
│   └── shared/                 # TypeScript types & Zod schemas dùng chung FE & BE
├── docker-compose.yml          # Chạy local (Postgres + MinIO) & sẵn sàng cho VPS
└── package.json                # npm/pnpm workspaces

```

## 3. Thiết kế Database (PostgreSQL / Prisma)

> **Quy tắc cứng:** Toàn bộ cột tiền lưu kiểu `BigInt` (đơn vị VNĐ nguyên), tuyệt đối không dùng `Float` để tránh sai số khi chia lẻ.

```
// Tóm tắt các Model cốt lõi trong apps/api/prisma/schema.prisma

model User {
  id            String   @id @default(cuid())
  email         String   @unique
  passwordHash  String?  // Nullable nếu chỉ đăng nhập bằng Google
  googleId      String?  @unique
  name          String
  avatarUrl     String?
  bankBin       String?  // Mã BIN ngân hàng (VietQR)
  accountNo     String?  // Số tài khoản
  accountName   String?  // Tên chủ tài khoản
  qrFileId      String?  // Fallback QR trong Storage
  createdAt     DateTime @default(now())
}

model Group {
  id            String   @id @default(cuid())
  name          String
  inviteCode    String   @unique
  roundingUnit  Int      @default(1000) // Làm tròn 1.000đ
  fundBalance   BigInt   @default(0)    // Quỹ nhóm (tùy chọn)
  createdById   String
  createdAt     DateTime @default(now())
}

model GroupMember {
  id               String  @id @default(cuid())
  groupId          String
  userId           String  // Bắt buộc — chỉ thành viên đã có tài khoản
  nickname         String
  role             String  @default("MEMBER") // ADMIN | MEMBER
  overrideBankBin  String?
  overrideAccNo    String?
  overrideQrFileId String?
}

model Session {
  id               String   @id @default(cuid())
  groupId          String
  title            String   // VD: "Cầu lông 04/12"
  sessionDate      DateTime @default(now())
  status           String   @default("OPEN") // OPEN | SETTLING | ARCHIVED
  optimizationMode String   @default("ONE_HUB") // MIN_TX | ONE_HUB | MAX_ONE_PER_PERSON
  shareToken       String   @unique // Link public xem nhanh gửi Zalo (không cần login)
}

model Expense {
  id             String   @id @default(cuid())
  sessionId      String
  paidByMemberId String
  title          String
  amount         BigInt
  splitType      String   // EQUAL | PERCENT | EXACT | CARRY_OVER
  receiptFileId  String?  // Liên kết tới StorageFile
  createdAt      DateTime @default(now())
}

model ExpenseSplit {
  id         String @id @default(cuid())
  expenseId  String
  memberId   String
  shareValue Float? // Lưu % hoặc giá trị nhập tay để hiển thị lại khi edit
  owedAmount BigInt // Số tiền chốt phải chịu (VNĐ)
}

model Settlement {
  id                  String    @id @default(cuid())
  sessionId           String
  fromMemberId        String
  toMemberId          String
  amount              BigInt
  status              String    @default("PENDING") // PENDING | CONFIRMED | ROLLED_OVER
  proofFileId         String?   // Ảnh bill CK (tùy chọn)
  rolledIntoExpenseId String?   // Chống gộp trùng nợ sang buổi sau
  confirmedAt         DateTime?
}

model StorageFile {
  id           String   @id @default(cuid())
  groupId      String
  sessionId    String?
  uploadedById String
  folder       String   // QR | OTHER
  category     String   // QR | RECEIPT | TRANSFER_PROOF | MISC
  objectKey    String   // Key trên S3/Supabase Storage
  mimeType     String
  sizeBytes    Int
  createdAt    DateTime @default(now())
}

```

## 4. Đặc tả tính năng & Luồng UX (Mobile-First)

### 4.1. Auth & Profile

* Đăng ký/Đăng nhập Email + Mật khẩu và **Đăng nhập bằng Google (OAuth 2.0)**.

* Trang Profile cho phép cài đặt **Thông tin nhận tiền** (ngân hàng + STK hoặc upload ảnh QR). Dùng `jsQR` phía Frontend để thử đọc ảnh QR ngân hàng -> tự bóc `bankBin` + `accountNo` để sinh VietQR động; vẫn lưu ảnh gốc lên Storage làm fallback.

### 4.2. Quản lý Nhóm & Thành viên

* **Home:** Danh sách thẻ nhóm (hiện nhanh số dư cá nhân), 2 nút nổi: `Tạo nhóm` và `Tham gia bằng mã mời`.

* **Thành viên:** Mỗi người trong nhóm phải có tài khoản. Vào nhóm bằng mã mời sau khi đăng nhập (không hỗ trợ thành viên ảo).

* **Điều hướng trong nhóm:** Mobile dùng **Bottom Tab Bar** (`Chia tiền` | `Thảo luận` | `Kho lưu trữ` | `Thông tin nhóm`); Desktop tự chuyển thành **Left Sidebar**.

### 4.3. Màn "Chia tiền thông minh" (Core)

* **Phân tách buổi chơi (`Session`):** Mặc định mở buổi gần nhất. Các buổi cũ nằm trong dropdown lịch sử.

* **Nhập khoản chi (Bottom Sheet):**

  * Nhập số tiền + tên khoản + chọn người ứng trả.

  * Chọn người tham gia chia + nút **`Chọn tất cả` / `Bỏ chọn`**.

  * 3 chế độ chia: `Chia đều` | `Theo %` (validate tổng = 100%) | `Giá cụ thể` (validate tổng = số tiền, có nút *"Chia đều phần dư"*).

  * Đính kèm ảnh hóa đơn (tự lưu vào `Kho lưu trữ > Khác`).

* **Thẻ Tổng quan cá nhân + Nút Info `(i)`:**

  * Hiện 4 chỉ số: `Tiền ứng trước`, `Tiền phải chịu`, `Đã thanh toán/thu`, `Còn lại`.

  * Bấm nút **`(i)`** mở Bottom Sheet giải thích từng dòng: liệt kê từng khoản đã góp phần + công thức chốt `Đã ứng - Phải chịu = Kết quả`.

* **Bảng Kết quả Tối ưu (3 chế độ):**

  1. `ONE_HUB` (Mặc định khi về nhà): Gom về 1 đầu mối (người ứng nhiều nhất).

  2. `MIN_TX`: Ít giao dịch nhất (Greedy matching).

  3. `MAX_ONE_PER_PERSON`: Mỗi người tối đa 1 lệnh CK, 1 người ngồi nhận.

  * Hỗ trợ làm tròn `1.000đ` (đẩy phần dư vào người ứng nhiều nhất) và nút **`Copy tin nhắn chốt tiền gửi Zalo`** kèm `shareToken` link.

* **Bảng Xác nhận CK ("UX chịu lười"):**

  * Bấm vào lệnh hiện ngay **VietQR động** (vẽ trên `<canvas>` kèm số tiền + nội dung) + nút **Lưu ảnh QR** (`navigator.share`) + 3 nút **Copy 1 chạm** (STK, Số tiền, Nội dung).

  * **Chỉ người nhận tiền tick xác nhận 1 chạm** (không bắt buộc 2 chiều).

  * **Xử lý nợ sót buổi cũ:** Chỉ hiện thanh nhắc cho đúng người nhận tiền khi có lệnh chưa tick ở buổi trước -> mở Bottom Sheet cho phép tích chọn **từng lệnh cụ thể** để gộp sang buổi nay (`CARRY_OVER`), các lệnh không chọn tự đánh dấu đã xong.

### 4.4. Kho lưu trữ (`Storage`)

* Chia 2 tab: **`QR chuyển tiền`** (lưới 2 cột theo từng thành viên, tự đồng bộ từ Profile) và **`Khác`** (lọc theo `Hóa đơn` | `Bill CK` | `Tệp tự do`, tự gom nhóm theo từng Buổi chơi).

* **Nén ảnh bắt buộc ở Frontend** trước khi upload (`browser-image-compression`, giới hạn max width `1280px`, WebP, `< 200KB/ảnh`) để tiết kiệm tối đa dung lượng & băng thông Storage.

## 5. Tính toán khả năng chịu tải (Capacity Planning — Gói Free)

| Dịch vụ | Giới hạn gói Free | Nút thắt (Bottleneck) chính | Sức trụ ước tính | 
| ----- | ----- | ----- | ----- | 
| **Vercel (FE)** | 100GB Bandwidth/tháng | Rất dư dả với SPA nhỏ gọn | **50.000+ lượt truy cập/tháng** | 
| **Render (BE)** | 512MB RAM, 0.1 CPU, **Sleep sau 15 phút không có request** (Cold start \~30–50s) | Cold start gây chậm request đầu tiên; RAM giới hạn nếu không tối ưu | **\~20–30 CCU** (người dùng đồng thời); \~1.000–2.000 MAU | 
| **Supabase (DB)** | 500MB Database, **Pause sau 7 ngày không hoạt động** | Dung lượng 500MB chứa được \~500.000 dòng giao dịch | **\~2.000–5.000 người dùng hoạt động/tháng** | 
| **Supabase Storage** | 1GB Storage, **5GB Egress (tải ảnh)/tháng** | **Nút thắt lớn nhất là 5GB Egress** nếu không nén ảnh và không cache | Nếu nén ảnh \~150KB/ảnh -> \~33.000 lượt xem ảnh/tháng | 

**Kết luận & Mốc cần nâng cấp:**

* Gói Free chạy thoải mái cho **10–50 nhóm bạn** (vài trăm người dùng thật).

* **Dấu hiệu cần chuyển sang VPS:** Khi đạt \~300–500 người dùng thường xuyên/ngày, khó chịu vì Render bị Sleep, hoặc băng thông Storage chạm ngưỡng 5GB/tháng.

## 6. Tối ưu truy cập: Scale (Hiệu năng) & SEO (Tăng trưởng)

### 6.1. Tối ưu Scale & Chịu tải (Kỹ thuật)

1. **Chống Sleep cho Render & Supabase (Giai đoạn Free):**

   * Tạo endpoint nhẹ `GET /health` (query `SELECT 1`). Dùng dịch vụ miễn phí (như Cron-job.org / UptimeRobot) ping mỗi 10–14 phút trong khung giờ cao điểm (18h–23h) để giữ server luôn ấm.

2. **Tiết kiệm 80% băng thông Storage (Egress):**

   * Nén ảnh sang **WebP** ở phía trình duyệt trước khi upload.

   * Cấu hình header `Cache-Control: public, max-age=31536000, immutable` cho ảnh hóa đơn/QR (vì ảnh đã up không bao giờ sửa đè) và đặt Cloudflare CDN phía trước khi có tên miền riêng.

3. **Tối ưu truy vấn DB:**

   * Đánh Index bắt buộc cho: `group_members(group_id, user_id)`, `sessions(group_id, session_date)`, `expenses(session_id)`, `settlements(session_id, status)`.

   * Dùng Prisma Connection Pooler (`?pgbouncer=true` trên Supabase) để không bị tràn kết nối khi nhiều người mở link Zalo cùng lúc.

4. **Giảm tải tính toán ở Server:**

   * Sinh ảnh VietQR hoàn toàn ở **Frontend (`<canvas>`)**, server không tốn CPU/RAM để render ảnh.

### 6.2. Tối ưu SEO & Kéo truy cập (Growth)

Vì các trang trong nhóm yêu cầu đăng nhập, cần tách riêng các trang công khai để kéo traffic tự nhiên từ Google và Zalo:

1. **Landing Page công khai (`/`) + Công cụ chia tiền nhanh không cần đăng nhập (`/quick-split`):**

   * Tối ưu thẻ `<title>`, `<meta description>`, OpenGraph (`og:title`, `og:image`) với từ khóa: *"web chia tiền nhóm"*, *"tối ưu chuyển khoản cầu lông"*, *"chia tiền ăn uống tạo VietQR"*.

   * Cho phép người lạ vào dùng thử ngay máy tính chia tiền ở `/quick-split`, bấm "Lưu nhóm & Tạo QR tự động" mới dẫn sang màn Đăng nhập Google.

2. **Tối ưu Link chia sẻ Zalo (`/s/:shareToken`):**

   * Trả về OpenGraph meta động (hoặc dùng Vercel Edge Middleware) để khi dán link vào Zalo, thẻ preview hiện rõ: *"Chốt tiền Cầu lông 04/12 — Bấm xem bảng đối soát & QR"*.

## 7. Lộ trình chuyển lên VPS (Migration Playbook)

Khi lượng người dùng tăng mạnh, chỉ cần thuê 1 VPS (VD: 2 vCPU, 4GB RAM, \~100k–150k/tháng) và làm đúng 4 bước:

1. **Database:** Chạy `pg_dump` từ Supabase -> `pg_restore` vào PostgreSQL container trên VPS -> đổi biến `DATABASE_URL`.

2. **Storage:** Copy toàn bộ bucket từ Supabase Storage sang **Cloudflare R2** (miễn phí 10GB + **0đ phí băng thông Egress**) hoặc MinIO trên VPS -> đổi `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`.

3. **Backend:** Build `apps/api/Dockerfile` trên VPS (qua Docker Compose hoặc Coolify), trỏ domain `api.yourdomain.com` qua Caddy/Nginx (tự động cấp SSL).

4. **Frontend:** Đổi `VITE_API_URL` trên Vercel sang domain API mới (hoặc host luôn FE trên VPS).

## 8. Thứ tự triển khai gợi ý cho Cursor (Milestones)

* **Phase 1 — Foundation:** Khởi tạo Monorepo, Prisma Schema, Docker Compose local, Auth (Email/Pass + Google OAuth 2.0), CRUD Group + Invite Code (chỉ user đã đăng nhập).

* **Phase 2 — Core Engine:** CRUD Session, CRUD Expense (3 chế độ chia), thuật toán tối ưu 3 chế độ (có unit test), bảng tổng quan cá nhân + nút Info `(i)`.

* **Phase 3 — Payment & Storage:** S3 Storage Service (upload nén WebP, 2 thư mục `QR` và `Khác`), VietQR Canvas + `jsQR` auto-parse, xác nhận CK 1 chạm & gộp nợ có chọn lọc.

* **Phase 4 — Polish & Deploy:** Link share Zalo (`/s/:shareToken`), Landing page + `/quick-split` cho SEO, PWA manifest, Deploy lên Supabase + Render + Vercel.