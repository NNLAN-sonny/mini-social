# Hợp đồng Supabase cho bản dùng thử — cập nhật 19/12/2026

Các route nghiệp vụ frontend trong docs/specs/api-contract.md đã có implementation qua public.mini_social_api và gateway api: tài khoản, danh mục/alias, authoring/publication/history, browse/search/pin và file.

Bổ sung bài viết tự do v2 (migration riêng, chưa deploy cloud): xem [hợp đồng freeform](freeform-articles.md) để tạo/lưu/đọc/xuất bản và phục hồi revision v2.

- Login/refresh trực tiếp Auth REST. Change-password và quản trị credential dùng Edge Function → Auth API; service key không ra browser.
- Create/publish/pin giữ Idempotency-Key. Ghi draft/catalog/account kiểm rowVersion. API trả envelope nội bộ {status,body}, gateway trả HTTP status/body cũ cho frontend.
- Upload là multipart; nội dung/ảnh tải bằng GET kèm bearer. Storage key chỉ ở privileged RPC cấp riêng service_role; response browser không có key.
- Phạm vi demo mới: PDF, DOCX, TXT, JPG/JPEG, PNG, WebP. FILE_VALIDATION_MODE=demo dùng kiểm định dạng, không antivirus; ảnh gốc thay thumbnail. Đây là ngoại lệ spec do người dùng chọn, xem ASSUMPTIONS.md.
- Quyền đọc tệp xét current published refs ở mỗi lần tải; Admin được đọc refs lịch sử. Draft không xuất hiện trong browse/search của Viewer.

Bản cloud chưa áp các migration mới thì các route còn trả migration_pending từ phiên bản cũ. Chỉ xác nhận chạy cloud sau bước triển khai trong README.md.

## Tài liệu nền tảng ban đầu (lịch sử, các mục “chưa port” bên dưới đã được thay bởi phần cập nhật trên)
# API Supabase — phạm vi chuẩn bị

Giữ DTO của frontend hiện tại, tham chiếu `../../docs/specs/api-contract.md` (không sửa nguồn spec). URL đích: `${SUPABASE_URL}/functions/v1/api/<path>`, với `<path>` tương ứng phần sau `/api/v1/` của .NET.

## Đã triển khai trong code, chưa xác minh trên Supabase

| Route | Hành vi |
| --- | --- |
| `GET auth/me` | JWT đã được Auth kiểm tra, liên kết user nghiệp vụ, kiểm trạng thái tài khoản và phiên |
| `POST auth/logout` | Thu hồi phiên ứng dụng, frontend tiếp tục logout Supabase Auth |
| `GET catalog` | Danh mục dùng cho bộ lọc, không đọc bản nháp |
| `GET articles` | Bài đang xuất bản, phân trang, pinnedOnly và bộ lọc metadata |
| `GET articles/:code`, `articles/by-code/:code` | Revision công khai hiện hành hoặc thông tin archive tối thiểu |
| `GET admin/articles` | Chỉ Admin; tìm mã/tiêu đề, trạng thái, ghim/chưa ghim và phân trang |
| `POST admin/articles/:code/pin`, `unpin` | Chỉ Admin; rowVersion, khóa hàng, pin receipt 24 giờ |

Đăng nhập và refresh đi qua Supabase Auth REST; adapter chuyển kết quả login về `{user,mustChangePassword}`. Mọi route khác trả `501 migration_pending`, không chuyển ngầm sang .NET và không báo thành công giả.

## Thay đổi có chủ đích so với .NET

- Xác thực bằng bearer JWT, không cookie nên không tạo CSRF token giả. Không bật credentials CORS. JWT được kiểm qua Auth và RPC kiểm phiên/tài khoản tại mỗi request.
- Token chỉ giữ trong bộ nhớ frontend. Reload phải đăng nhập lại. Đây là phương án tạm được ghi ở `../ASSUMPTIONS.md`, chưa đạt đầy đủ yêu cầu HttpOnly của spec.
- Schema `mini_social` private, bật RLS nhưng không cấp SELECT/UPDATE trực tiếp cho browser. Chỉ RPC `public.mini_social_api` được cấp cho `authenticated`; RPC kiểm quyền theo user, không nhận actor/role từ request.
- Supabase Storage chỉ tạo bucket private. Chưa có quyền upload/download trực tiếp; file cần gateway kiểm revision và scanner. Đọc bài có tệp đính kèm trả `501 attachments_migration_pending` đến khi port xong; không âm thầm bỏ tệp khỏi bài.
- Role/lockout/timeout của Auth mặc định không được xem là tương đương đầy đủ với policy .NET. Không cutover production với phạm vi hiện tại.

## Kiểm tra dự kiến khi có project

Anonymous không đọc dữ liệu; Viewer không gọi được route Admin; tài khoản khóa/phiên thu hồi/đổi mật khẩu bắt buộc không đọc bài; draft/history không rò qua read routes. Kiểm pin conflict, retry cùng key, archived body, phân trang và bộ lọc đối chiếu bộ test `../../backend/tests/`.
