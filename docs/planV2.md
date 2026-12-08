# SmartSplit Blueprint V2 — Plan

Nâng cấp từ `smartsplit_master_blueprint.md` (V1): thêm hệ thống thông báo Web Push cho PWA, sửa các lỗ hổng về dữ liệu tiền, phân quyền, bảo mật, SEO và PWA.

**Quyết định mới (ghi đè V1):** **không làm** trang public `/s/:shareToken` và **không** copy cả bảng chốt (ai→ai) ra ngoài app. Mục tiêu: mọi người **phải vào app** mới xem đối soát. Trong app vẫn có copy 1 chạm STK / số tiền / nội dung + VietQR khi đang chuyển khoản. Nhắc trên Zalo chỉ kiểu “vào ChiaLẹ / dùng mã mời”, không thay màn chốt tiền.

## 1. Thay đổi lớn

### 1.1 Thông báo và Realtime (mục mới)

- Quyết định: **Web Push (VAPID)** cho thông báo ra điện thoại. Không dùng WebSocket.
- **SSE dùng cho thông báo trong app** (toast, badge chuông, cập nhật UI realtime) khi user đang mở web. Web Push lo phần khi app đóng hoặc nền.
- Một sự kiện đi qua một pipeline duy nhất: ghi `Notification` vào DB, rồi đẩy qua SSE nếu user đang online, và đẩy Web Push nếu user không có kết nối SSE (hoặc tab không visible). Tránh bắn trùng cả hai kênh.
- Endpoint: `GET /events` (Fastify, `text/event-stream`), xác thực bằng cookie HttpOnly. Dùng `EventSource`, tự reconnect, hỗ trợ `Last-Event-ID` để bù sự kiện bị lỡ từ bảng `Notification`.
- Gửi heartbeat (comment `:ping`) mỗi ~25s để proxy không cắt kết nối.
- Quản lý kết nối bằng `Map<userId, Set<Reply>>` trong bộ nhớ. Chạy 1 instance thì đủ. Khi scale nhiều instance trên VPS, thêm Redis pub/sub hoặc Postgres `LISTEN/NOTIFY`.
- Lưu ý Render free: kết nối SSE mở giữ server không sleep nhưng tốn RAM (512MB), nên giới hạn số kết nối đồng thời mỗi user (1–2 tab) và đóng kết nối khi tab ẩn lâu.
- Nếu SSE không khả dụng, FE fallback sang TanStack Query `refetchOnWindowFocus` và `refetchInterval`.
- BE dùng thư viện `web-push`.
- Model mới:
  - `PushSubscription(id, userId, endpoint unique, p256dh, auth, userAgent, createdAt, lastUsedAt)`
  - `Notification(id, userId, type, payload Json, readAt, createdAt)` làm inbox trong app, dùng khi user tắt push.
- API: `GET /events` (SSE), `POST /push/subscribe`, `DELETE /push/subscribe`, `GET /notifications`, `POST /notifications/:id/read`.
- Sự kiện bắn push:
  - Được thêm vào khoản chi hoặc buổi mới.
  - Buổi chuyển sang SETTLING và có lệnh chuyển khoản.
  - Người nhận xác nhận đã nhận tiền.
  - Nhắc nợ sót buổi cũ.
- Khi endpoint trả 404 hoặc 410: xóa subscription.
- iOS: chỉ chạy từ 16.4 trở lên và sau khi Add to Home Screen. Cần màn hướng dẫn cài PWA, và xin quyền sau một thao tác của user.
- Nhắc nợ định kỳ: cron ngoài (GitHub Actions hoặc cron-job.org) gọi endpoint có secret, vì Render free sleep nên cron nội bộ không chạy.

### 1.2 PWA chi tiết

- **Nguyên tắc: web-first, PWA là lớp nâng cấp (progressive enhancement).** Không làm app native. Toàn bộ tính năng phải chạy tốt trên trình duyệt thường, PWA chỉ thêm khả năng cài lên màn hình chính, cache offline và push.
- Web Push hoạt động trên trình duyệt thường ở Android và desktop, không cần cài PWA. Chỉ **iOS** bắt buộc phải Add to Home Screen mới nhận push, nên phần hướng dẫn cài chỉ hiện cho iOS.
- Nếu trình duyệt không hỗ trợ push hoặc user từ chối quyền, app vẫn dùng bình thường nhờ inbox trong app.
- Có thể bắt đầu bằng web thuần ở Phase 1–3, rồi thêm manifest, service worker và push ở Phase 4 mà không phải sửa code nghiệp vụ.
- Dùng `vite-plugin-pwa` (Workbox) với strategy `injectManifest` để có custom push handler trong service worker.
- Chiến lược cache: cache-first cho asset, network-first cho API, cache app shell.
- Update prompt khi có bản mới.
- Skeleton UI để che cold start của Render.
- PWA và Web Push là một milestone riêng ở Phase 4.

## 2. Sửa Database

- Đổi `ExpenseSplit.shareValue Float` thành `Int` basis point (3333 = 33.33%) hoặc `Decimal`, để đúng quy tắc không dùng Float.
- Đổi các trường String (`status`, `splitType`, `role`, `optimizationMode`, `category`) thành Prisma `enum`.
- Thêm `@@unique([groupId, userId])` cho `GroupMember`, và index cho `inviteCode`.
- **Không** thêm `shareToken` / trang public xem chốt tiền. Đã gỡ `Session.ShareToken` khỏi domain/model + migration `drop_session_share_token`.
- Soft delete (`deletedAt`) cho `Expense`, `GroupMember`, `Session`.
- Thêm `AuditLog(entity, entityId, actorId, action, diff, createdAt)` cho thay đổi liên quan tới tiền.
- Định nghĩa `onDelete` cho từng quan hệ.
- Thêm `directUrl` trong Prisma datasource cho migration qua Supabase pooler.

## 3. Nghiệp vụ và quy tắc

- Làm tròn bằng **largest remainder method** để tổng khớp tuyệt đối, kèm unit test các ca chia lẻ.
- Ma trận phân quyền ADMIN và MEMBER: ai thêm, sửa, xóa expense, ai chốt buổi, ai đổi optimization mode.
- Khóa sửa expense khi session ở `SETTLING` hoặc `ARCHIVED`, trừ khi ADMIN "mở lại" và có ghi audit.
- **Chốt tiền chỉ trong app:** không share link, không nút “copy cả bảng ai→ai gửi Zalo”. Xem bảng đối soát / tick CK / VietQR → mở app (login + member). Trong sheet từng lệnh CK: giữ copy STK / số tiền / nội dung (và QR) để thao tác ngân hàng. Zalo tối đa là nhắc vào app hoặc gửi mã mời nhóm.

## 3b. Auth: Google + Email/Mật khẩu

Giữ cả hai cách đăng nhập như V1, và làm rõ các điểm sau:

- **Google OAuth 2.0** dùng Authorization Code flow với PKCE và `state`, thư viện `arctic`. BE tự đổi code lấy token, không dùng Google SDK ở FE. Chỉ lấy scope `openid email profile`.
- **Liên kết tài khoản:** nếu email Google trùng email đã đăng ký bằng mật khẩu, chỉ tự liên kết khi `email_verified = true`. Khi đó gán `googleId` vào user hiện có, không tạo user mới.
- **Email + mật khẩu:** hash bằng `argon2`. Cần xác thực email (link xác nhận) trước khi liên kết với Google, để tránh chiếm tài khoản. Có rate limit cho login và đăng ký.
- **Quên mật khẩu:** gửi email reset (Resend hoặc Brevo, gói free). User chỉ đăng nhập bằng Google có thể đặt mật khẩu sau trong Profile.
- **Phiên:** Access token ngắn hạn và Refresh token xoay vòng qua cookie HttpOnly. Lưu hash refresh token trong bảng `RefreshToken(userId, tokenHash, expiresAt, revokedAt, userAgent)` để thu hồi từng thiết bị.
- **Redirect URI:** khai báo cả `localhost` và domain production trong Google Cloud Console. Đồng bộ với quyết định dùng chung domain gốc cho FE và API.
- **Shadow member:** sau khi đăng nhập bằng mã mời, user bấm "Nhận hồ sơ" để gán `userId` vào `GroupMember` ảo. Luồng này phải chạy được cho cả hai cách đăng nhập.
- Giữ bước đăng nhập Google từ `/quick-split` ("Lưu nhóm & Tạo QR tự động") và chuyển dữ liệu nháp vào tài khoản sau khi đăng nhập.
- Schema: `User.passwordHash` và `User.googleId` đều nullable, ít nhất một trong hai phải có. Thêm `emailVerifiedAt`.

## 4. Bảo mật và hạ tầng

- Auth cookie: dùng cùng domain gốc (`app.x.com` và `api.x.com`) hoặc proxy `/api` qua Vercel rewrite, để tránh lỗi cookie cross-site trên Safari/iOS. Thêm `SameSite` và CSRF protection.
- Storage: ảnh bill CK và QR là dữ liệu nhạy cảm, nên dùng presigned URL hoặc proxy ảnh qua BE. Chỉ cache `immutable` với URL đã ký, thời hạn hợp lý.
- Ghi chú các con số capacity là ước tính, cần đo thực tế.
- Keep-alive: không chỉ 18h–23h, mở rộng khung giờ hoặc dùng UptimeRobot 24/7 mỗi 14 phút.

## 5. SEO (không public share settlement)

- **Bỏ** OG động / Edge HTML cho `/s/:shareToken` — không còn trang này.
- Landing và `/quick-split`: prerender tĩnh (ví dụ `vite-ssg`) nếu cần SEO kéo traffic; SPA thuần vẫn ổn cho MVP.
- Capacity: bỏ share link → giảm rủi ro Storage egress từ xem ảnh hàng loạt qua link Zalo. Bottleneck free sớm hơn vẫn là Render sleep; ảnh trong-app chỉ tải khi user bấm xem.

## 6. Milestones V2

- **Phase 1 Foundation:** monorepo, schema (đã sửa), auth (Google OAuth + Email/Mật khẩu, liên kết tài khoản, refresh token) cùng domain, group, shadow member, CI cơ bản.
- **Phase 2 Core Engine:** session, expense, optimizer, unit test làm tròn, phân quyền, audit.
- **Phase 3 Payment và Storage:** S3 presigned, VietQR canvas, jsQR, xác nhận chuyển khoản, nợ sót.
- **Phase 4a In-app Notifications:** bảng `Notification`, inbox, SSE `/events`, toast và badge chuông (chạy được trên web thuần, trước PWA).
- **Phase 4b PWA và Web Push:** vite-plugin-pwa, Web Push, màn hướng dẫn cài iOS, cron nhắc nợ, logic chọn kênh SSE hay Push.
- **Phase 5 Polish và Deploy:** polish UX chốt trong app (copy từng lệnh CK, không copy cả bảng), landing/`quick-split` (prerender tùy chọn), deploy Supabase, Render và Vercel. **Không** ship public share token / copy bảng chốt ra ngoài.

## 7. Mục bổ sung

- Chiến lược testing (unit cho optimizer, integration cho API) và CI (lint, test, build).
- Cập nhật cấu trúc thư mục: thêm `modules/notifications`, `services/push`, `services/sse` (connection hub), `apps/web/src/sw.ts`.

## 8. Kiến trúc Backend Go (Clean Architecture)

BE chuyển từ Fastify + Prisma sang **Go**. Mục này thay thế mọi chỗ nhắc Fastify, Prisma, Zod trong V1.

### 8.1 Stack đề xuất (có thể đổi)

- **Router:** `chi` (nhẹ, chuẩn `net/http`, dễ middleware). Thay thế được bằng Gin hoặc Echo.
- **DB:** **GORM** (driver `pgx`) làm ORM, struct model là nguồn sự thật cho schema. **Atlas** (`atlas-provider-gorm`) đọc các struct và tự sinh file migration SQL vào `db/migrations`. Query phức tạp hoặc nặng (tổng hợp số dư, báo cáo) dùng `db.Raw` hoặc SQL thuần.
- **Quy tắc migration:** dev có thể dùng AutoMigrate trên DB local cho nhanh, nhưng **staging và production chỉ chạy file migration do Atlas sinh** (`atlas migrate apply`). Không bật AutoMigrate ở production. Mọi file migration được review và commit.
- **Validate:** `go-playground/validator`. **Config:** `caarlos0/env`. **Log:** `slog`.
- **Auth:** `golang.org/x/oauth2` (Google, PKCE), `golang-jwt/jwt`, `x/crypto/argon2`.
- **Push:** `SherClockHolmes/webpush-go`. **Storage:** `aws-sdk-go-v2/s3`.
- **Test:** `testing` + `testify`, `testcontainers-go` cho Postgres, mock bằng `mockery` hoặc tự viết fake.
- Tiền dùng `int64` (VNĐ nguyên). Phần trăm dùng basis point `int32`.

### 8.2 Quy tắc phụ thuộc

```mermaid
flowchart LR
    Router --> Controller
    Controller --> Usecase
    Usecase --> RepoInterface["Repository (interface)"]
    Usecase --> Domain
    RepoImpl["Repository (Postgres impl)"] -.implements.-> RepoInterface
    RepoImpl --> Domain
```

- Phụ thuộc chỉ đi vào trong: `router -> controller -> usecase -> domain`. Repository là **interface đặt ở tầng usecase (hoặc domain)**, bản cài đặt Postgres nằm ngoài.
- Domain không import gì từ tầng khác. Usecase không biết HTTP hay SQL. Controller không chứa nghiệp vụ.

### 8.3 Cấu trúc thư mục

```
apps/api/
├── cmd/
│   ├── api/main.go              # Entry: load config, wire DI, start server
│   └── migrate/main.go          # Chạy migration
├── internal/
│   ├── config/                  # Env + validate
│   ├── domain/                  # Entity, value object, lỗi domain, KHÔNG phụ thuộc ngoài
│   │   ├── user.go  group.go  member.go  session.go
│   │   ├── expense.go  settlement.go  notification.go
│   │   ├── money.go             # Kiểu Money, helper làm tròn
│   │   └── errors.go            # ErrNotFound, ErrForbidden, ErrConflict...
│   ├── optimizer/               # Thuật toán 3 chế độ + largest remainder (hàm thuần, test nặng)
│   ├── usecase/                 # Nghiệp vụ, mỗi module một package
│   │   ├── auth/  group/  session/  expense/  settlement/
│   │   ├── storage/  notification/  user/
│   │   └── ports.go             # Interface: Repo, Tx, Storage, Mailer, Pusher, EventBus, Clock
│   ├── repository/
│   │   └── postgres/            # Cài đặt Repo + TxManager bằng GORM
│   │       ├── model/           # GORM model (struct có tag), nguồn cho Atlas sinh migration
│   │       │   ├── user.go  group.go  group_member.go  session.go
│   │       │   ├── expense.go  expense_split.go  settlement.go
│   │       │   ├── storage_file.go  notification.go  push_subscription.go
│   │       │   └── refresh_token.go  audit_log.go
│   │       ├── mapper/          # model <-> domain entity
│   │       ├── db.go            # Mở kết nối, pool, tx từ context
│   │       └── user_repo.go  group_repo.go  expense_repo.go ...
│   ├── controller/              # HTTP handler: parse request, gọi usecase, map response
│   │   ├── auth_controller.go  group_controller.go  ...
│   │   └── dto/                 # Request/Response struct, tách khỏi domain
│   ├── router/                  # Đăng ký route, group, gắn middleware
│   │   └── router.go
│   ├── middleware/              # auth, requestid, recover, cors, ratelimit, csrf, logging
│   ├── infra/                   # Bản cài đặt dịch vụ ngoài
│   │   ├── storage/             # S3 provider (IStorageService)
│   │   ├── mailer/              # Resend/Brevo
│   │   ├── push/                # webpush-go
│   │   ├── sse/                 # Hub kết nối SSE
│   │   └── security/            # jwt, argon2, google oauth
│   ├── jobs/                    # Endpoint cron có secret: nhắc nợ, dọn subscription chết
│   └── httpx/                   # Helper: respond JSON, map lỗi domain -> HTTP status, bind + validate
├── db/migrations/               # File *.sql do Atlas sinh + atlas.sum
├── atlas.hcl                    # Cấu hình Atlas: external_schema dùng atlas-provider-gorm, dev DB
├── Dockerfile
└── Makefile                     # run, test, migrate-diff, migrate-apply, lint
```

### 8.4 Luồng một request (ví dụ tạo khoản chi)

1. `router` khớp `POST /groups/{gid}/sessions/{sid}/expenses`, chạy middleware (requestid, recover, auth, ratelimit).
2. `controller.ExpenseController.Create` bind và validate `dto.CreateExpenseReq`, lấy `userID` từ context, gọi `usecase`.
3. `usecase/expense.Create` kiểm tra quyền (thành viên, session OPEN), gọi `optimizer` hoặc split engine để tính `owedAmount`, mở transaction qua `TxManager`, gọi `ExpenseRepo` và `AuditRepo`, rồi phát sự kiện `NotificationService`.
4. `repository/postgres` dùng GORM model, mapper đổi sang entity domain.
5. `controller` map kết quả sang DTO, `httpx` map lỗi domain sang status HTTP.

### 8.5 Những lớp bạn chưa nhắc nhưng nên có

- **Domain/Entity:** nơi giữ model và quy tắc, để usecase và repo không dùng chung struct DB.
- **DTO:** tách request và response khỏi entity, tránh lộ trường nhạy cảm.
- **Middleware:** auth (JWT cookie), CSRF, rate limit, CORS, recover, request id, logging.
- **TxManager (Unit of Work):** `WithTx(ctx, func(ctx) error)` để một usecase ghi nhiều repo trong một transaction (expense + split + audit + notification).
- **Mapping lỗi:** domain error đi lên và `httpx` đổi sang mã HTTP. Controller không tự quyết status.
- **Config và DI:** `main.go` khởi tạo và nối dependency thủ công (constructor injection). Không cần framework DI.
- **Ports ngoài DB:** Storage, Mailer, Pusher, EventBus, Clock (dễ test, dễ đổi Supabase sang R2/MinIO).
- **Optimizer và split engine:** package hàm thuần, không phụ thuộc DB, test table-driven.
- **Event/Notification pipeline:** usecase gọi interface `Notifier`. Bản cài đặt ghi DB rồi chọn SSE hay Push.
- **Jobs:** endpoint cron có secret cho nhắc nợ và dọn dữ liệu, vì Render free sleep.
- **Migration:** Atlas sinh file từ GORM model. Lệnh trong `Makefile`: `make migrate-diff name=...`, `make migrate-apply`, `make migrate-lint`. CI chạy `atlas migrate lint` để chặn thay đổi nguy hiểm.
- **Authorization:** hàm kiểm tra quyền (`CanEditExpense`, `CanSettle`) đặt trong usecase hoặc domain policy, dùng chung theo ma trận phân quyền.
- **Healthcheck, graceful shutdown, observability:** `/health`, bắt SIGTERM, đóng hub SSE gọn, log có cấu trúc.
- **Test:** unit cho usecase (mock repo), integration cho repo (testcontainers), e2e cho vài luồng chính.

### 8.6 Cập nhật các mục trước do đổi sang Go

- Schema không còn Prisma: định nghĩa bằng **GORM model** (`internal/repository/postgres/model`), Atlas sinh migration. Các quy tắc ở mục 2 giữ nguyên và áp vào model như sau:
  - Tiền: `int64` (cột `bigint`). Phần trăm: `int32` basis point.
  - Enum: kiểu Go `string` có tag `check` hoặc `type:...` (CHECK constraint) để Atlas sinh ra.
  - Unique và index: tag `uniqueIndex`, `index`, composite như `uniqueIndex:idx_group_user`.
  - Soft delete: `gorm.DeletedAt`.
  - ID: `string` (cuid/ulid sinh ở Go qua hook `BeforeCreate`).
  - Quan hệ và `onDelete`: khai báo bằng `constraint:OnDelete:CASCADE` hoặc `SET NULL`.
- **Model và domain tách riêng:** model GORM chỉ dùng trong tầng repository, `mapper` đổi qua lại với entity domain. Cách này giữ usecase không phụ thuộc GORM, đổi ORM sau này không ảnh hưởng nghiệp vụ. Nếu muốn làm nhanh hơn ở giai đoạn đầu, có thể cho entity đơn giản dùng chung struct, nhưng phải tách khi nghiệp vụ phức tạp (expense, settlement).
- Thư viện: `web-push` -> `webpush-go`, `arctic` -> `x/oauth2`, `zod` -> `validator`.
- **`packages/shared` (Zod) bỏ**, vì Go không import được TypeScript. Giai đoạn đầu FE tự viết type trong `features/*/model`. Khi API ổn định, thêm file `openapi.yaml` (spec-first, `oapi-codegen` cho Go, `openapi-typescript` cho FE) để hai bên tự khớp type. Zod vẫn dùng riêng ở FE cho form.
- Ưu điểm cho Render free: binary Go nhỏ, RAM thấp (vài chục MB), cold start nhanh, chịu nhiều kết nối SSE hơn Node.
- Dockerfile dùng multi-stage, image `distroless` hoặc `alpine`.

## 9. Kiến trúc Frontend theo Feature

### 9.1 Nguyên tắc

- Mỗi feature là một thư mục tự chứa: `api`, `components`, `hooks`, `pages`, `types`. Feature không import trực tiếp nội bộ của feature khác, chỉ qua `index.ts` công khai.
- Tầng dùng chung `shared/` không import từ `features/`.
- Phụ thuộc: `app -> pages -> features -> shared`.
- State server dùng TanStack Query, state client (auth, session đang chọn, UI) dùng Zustand.

### 9.2 Cấu trúc thư mục

```
apps/web/src/
├── app/
│   ├── main.tsx  App.tsx
│   ├── router.tsx               # React Router, lazy route, guard
│   ├── providers.tsx            # QueryClient, Auth, Toast, Theme
│   └── layouts/                 # AuthLayout, MobileTabLayout, DesktopSidebarLayout
├── pages/                       # Ghép feature thành màn hình, không chứa nghiệp vụ
│   ├── landing/  quick-split/  login/  home/
│   ├── group-detail/  profile/  notifications/  not-found/
├── features/
│   ├── auth/            # login, register, google button, useMe, guard, refresh
│   ├── profile/         # thông tin nhận tiền, jsQR parse
│   ├── groups/          # list, create, join bằng mã, info nhóm, invite
│   ├── members/         # thành viên, shadow member, claim profile
│   ├── sessions/        # list, chọn buổi, tạo buổi, lịch sử
│   ├── expenses/        # bottom sheet nhập khoản, 3 chế độ chia, validate
│   ├── balance/         # thẻ tổng quan cá nhân + sheet (i)
│   ├── settlements/     # kết quả tối ưu, VietQR, xác nhận, nợ sót; copy STK/số tiền/nội dung từng lệnh (không copy cả bảng / không link public)
│   ├── storage/         # tab QR, tab Khác, upload, nén ảnh (lazy-load, không auto full-res)
│   ├── notifications/   # chuông, inbox, toast, SSE client, push subscribe
│   ├── quick-split/     # máy tính chia tiền không đăng nhập, lưu nháp
│   └── pwa/             # install prompt, hướng dẫn iOS, update prompt
│   # Mỗi feature:
│   #   api/ (client + query hooks)  components/  hooks/  model/ (zod, types, store)  index.ts
├── shared/
│   ├── api/             # http client (fetch, refresh token, map lỗi), query keys, generated OpenAPI types
│   ├── ui/              # Button, Input, BottomSheet, Modal, Tabs, Toast, Skeleton, EmptyState
│   ├── lib/             # money format, date, clipboard, share, image compress, vietqr, qr-canvas
│   ├── hooks/           # useMediaQuery, useDebounce, useOnlineStatus
│   ├── stores/          # Zustand dùng chung (ui, session)
│   ├── config/          # env, constants, routes
│   └── types/
├── sw.ts                # Service worker: precache, push handler
└── styles/
```

### 9.3 Lớp bạn có thể đang thiếu ở FE

- **HTTP client trung tâm:** tự refresh token khi 401, xếp hàng request, map lỗi về một dạng chuẩn.
- **Route guard và layout:** public, auth-only, và layout chuyển Bottom Tab (mobile) sang Sidebar (desktop).
- **Error boundary và Suspense:** cho từng route, kèm skeleton để che cold start.
- **Query key factory** và quy tắc invalidate cho từng feature, đặc biệt khi SSE báo có thay đổi.
- **SSE client:** hook `useEventStream` cập nhật cache TanStack Query và hiện toast, đóng khi tab ẩn lâu.
- **Money util:** format VNĐ, parse input, làm tròn. Không dùng `number` thập phân tùy tiện.
- **Form:** `react-hook-form` + `zod`.
- **Offline và PWA:** trạng thái mạng, hàng đợi nháp ở `quick-split`.
- **Phân quyền UI:** hook `usePermission(groupId)` ẩn/hiện nút theo vai trò, backend vẫn là nguồn quyết định.
- **i18n** (nếu có kế hoạch, mặc định tiếng Việt), **a11y**, **test** (Vitest + Testing Library, Playwright cho luồng chính).
- **Quy tắc import** bằng ESLint (`eslint-plugin-boundaries`) để giữ ranh giới feature.

## Todos

- [ ] Dọn số dòng lẫn trong V1 và tạo bản blueprint V2 đầy đủ
- [ ] Viết mục Notifications (Web Push, SSE tùy chọn) và PWA chi tiết
- [ ] Cập nhật schema: enum, basis point, unique, soft delete, AuditLog, PushSubscription, Notification
- [ ] Thêm ma trận phân quyền, quy tắc làm tròn, khóa sửa
- [x] Bỏ public share link (`/s/:shareToken`): bảng chốt chỉ xem trong app
- [x] Bỏ “copy cả bảng chốt buổi gửi Zalo”; chỉ giữ copy từng lệnh CK trong app
- [x] Gỡ `Session.ShareToken` khỏi domain/model/migration + xóa route/page FE skeleton `share`
- [ ] Cập nhật bảo mật cookie, presigned storage, prerender SEO (landing/quick-split; không OG settlement)
- [ ] Viết lại milestones, testing, CI và cấu trúc thư mục
- [ ] Chốt stack Go (chi, GORM, Atlas) và cập nhật các mục nhắc Fastify/Prisma/Zod
- [ ] Viết toàn bộ GORM model (User, Group, GroupMember, Session, Expense, ExpenseSplit, Settlement, StorageFile, Notification, PushSubscription, RefreshToken, AuditLog)
- [ ] Cấu hình Atlas (atlas.hcl, atlas-provider-gorm), sinh migration đầu tiên và Makefile
- [x] Dựng skeleton BE Go: domain, usecase, repository, controller, router, middleware, infra (`be/`)
- [x] Dựng skeleton FE theo feature (`fe/src/{app,pages,features,shared}`) — ESLint boundaries để sau
- [ ] (Sau khi API ổn định) Thêm openapi.yaml để sinh type FE thay cho packages/shared (Zod)
