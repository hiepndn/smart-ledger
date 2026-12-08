# Tab Thảo luận + @tag nhắc chưa CK

Thêm tab "Thảo luận" trong nhóm, nhắn text đơn giản (kiểu "đã CK nhé") và @tag thành viên để nhắc chưa chuyển khoản. Realtime qua SSE, thông báo qua web push chỉ cho người được tag.

## Todos

- [ ] **members:** Bắt buộc `GroupMember.UserID` NOT NULL (bỏ thành viên ảo), sửa FK, `extra.sql`, mapper, domain, blueprint
- [ ] **model:** Model `GroupMessage` (có `mentions`), migration Atlas
- [ ] **usecase:** Domain, ports, repo và usecase message (Send, List cursor, validate mentions)
- [ ] **notify:** Tạo `Notification` loại `MENTION` và web push cho người được tag
- [ ] **realtime:** Mở rộng SSE hub `PublishToUsers`, endpoint `/api/v1/events`, nối vào `main.go` và router
- [ ] **routes:** Controller và route GET/POST messages, rate limit, job dọn tin cũ
- [ ] **fe:** Feature discussion, tab Thảo luận, ô nhập có @mention picker, highlight tag

## Phạm vi (đã chốt)

- Một tab mới "Thảo luận" trong màn nhóm, nhắn text ngắn.
- @tag thành viên để nhắc. Người được tag nhận thông báo, người không được tag thì không bị làm phiền.
- Không làm: ảnh, reply, reaction, sửa/xoá, đã xem.

## Hiện trạng

- BE là Go (chi + GORM + Atlas). Router `be/internal/router/router.go` mới có `/groups`.
- `be/internal/infra/sse/hub.go` có SSE hub theo `userID` nhưng chưa nối vào router. `notification.Service` đang rỗng. Model `Notification`, `PushSubscription` đã có.
- FE `fe/src/features/` hầu hết là khung rỗng, chưa có màn chi tiết nhóm, nên tab Thảo luận cần đi cùng điều hướng nhóm (`AppShellLayout.tsx`).

## Quyết định: bỏ "thành viên ảo", phải có tài khoản mới vào nhóm

- Hiện `GroupMember.UserID` là `*string` (nullable) trong `model/group.go`, và `domain/group.go` cũng dùng `*string`, vì blueprint cho phép thành viên ảo.
- Cần đổi thành `string NOT NULL`, bỏ `ON DELETE SET NULL` ở FK `User` (chuyển sang `CASCADE` hoặc `RESTRICT`), và đổi partial unique `(group_id, user_id)` trong `be/db/schema/extra.sql` thành unique thường. Sửa mapper và domain tương ứng.
- Migration cần xoá hoặc xử lý các dòng `user_id IS NULL` đang có (đang ở giai đoạn dev nên dự kiến xoá được).
- Vào nhóm chỉ qua mã mời sau khi đăng nhập. Người chưa có tài khoản phải đăng ký trước.
- Cập nhật `smartsplit_master_blueprint.md` mục 4.2 để bỏ phần Shadow Members, tránh lệch tài liệu.
- Hệ quả tích cực cho chat: bỏ mọi xử lý ngoại lệ cho thành viên không có tài khoản.

## Backend

0. **Chuẩn bị:** thực hiện thay đổi `UserID` bắt buộc ở trên (migration riêng, làm trước migration của tin nhắn).
1. **Model:** `GroupMessage` gồm `id`, `group_id`, `member_id` (người gửi), `body` (tối đa 1000 ký tự), `mentions` (mảng `member_id`, kiểu `text[]` hoặc `jsonb`), `created_at`. Index `(group_id, created_at DESC)`. Đăng ký vào `model.All()`, sinh migration Atlas.
2. **Usecase `message`:** `Send(groupID, userID, body, mentionIDs)` và `List(groupID, cursor, limit)`.
   - Kiểm tra người gửi đã đăng nhập và là thành viên của nhóm.
   - Kiểm tra mọi `mentionIDs` thuộc cùng nhóm, loại trùng.
   - Dùng danh sách `mentions` gửi lên làm nguồn chính, không parse lại `@tên` từ text ở server, để tránh lệch khi trùng nickname.
3. **Thông báo @tag:** với mỗi member được tag:
   - Lưu `Notification` loại `MENTION` (link về tab Thảo luận của nhóm).
   - Nếu user đang online (`Hub.HasConnection`) thì đẩy qua SSE, nếu offline thì gửi web push qua `infra/push/webpush.go`.
   - Vì ai cũng có tài khoản, mọi @tag đều gửi được thông báo.
4. **Realtime:** thêm `Hub.PublishToUsers`, fan-out `message.created` cho các thành viên đang mở app. Thêm `GET /api/v1/events` (SSE, dùng cookie auth hiện có). Hub in-memory, chỉ chạy 1 instance.
5. **Route:** `GET/POST /api/v1/groups/{groupID}/messages`, rate limit đơn giản (khoảng 20 tin mỗi phút mỗi user).
6. **Dọn dữ liệu:** job trong `internal/jobs` xoá tin cũ hơn N ngày (đề xuất 90) để không đầy DB Supabase 500MB.

## Frontend

- `fe/src/features/discussion/`: `api` (infinite query), `hooks/useGroupEvents` (EventSource cập nhật cache), `components/DiscussionPanel`, `MessageBubble`, `MentionInput`.
- **MentionInput:** gõ `@` mở danh sách thành viên nhóm (lọc theo nickname), chọn xong chèn chip `@Nickname` và giữ `member_id` trong state để gửi lên cùng `body`.
- **Quyền truy cập:** toàn bộ endpoint thảo luận và `/api/v1/events` nằm sau middleware `Auth` hiện có. Chưa đăng nhập thì chỉ thấy landing page, tab Thảo luận không tồn tại với khách.
- **MessageBubble:** tag của chính mình được highlight, để người dùng thấy ngay mình bị nhắc.
- Tab "Thảo luận" ở bottom tab bar (mobile) và sidebar (desktop), có chấm báo khi có tin mới hoặc bị tag.
- Tin gửi hiện ngay (optimistic), tự cuộn xuống cuối.

## Có thể thêm sau (cần tính năng chia tiền xong)

- Nút nhanh "Nhắc người chưa CK": lấy danh sách người có `Settlement` trạng thái `PENDING` của buổi hiện tại, tự điền sẵn các @tag. Việc này phụ thuộc module settlement chưa được làm, nên để sau bản đầu.

## Lưu ý

- SSE giữ kết nối mở nên Render free sẽ không sleep, nhưng tốn RAM (512MB), cần theo dõi.
- Khi scale nhiều instance thì đổi hub sang Postgres LISTEN/NOTIFY hoặc Redis.

```mermaid
flowchart LR
  Client -->|"POST messages + mentions"| API
  API --> DB[(Postgres)]
  API --> Notif[Notification MENTION]
  Notif -->|"online"| SSE[SSE Hub]
  Notif -->|"offline"| Push[Web Push]
  API -->|"message.created"| SSE
```
