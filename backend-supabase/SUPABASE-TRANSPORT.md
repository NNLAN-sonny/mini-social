# Kết nối Supabase theo nhóm nghiệp vụ

## Trạng thái chuyển đổi — 2026-12-28

Đã thực hiện lần lượt trong workspace:

1. Thêm RPC adapter và kiểm thử khi đường mặc định vẫn là Edge.
2. Bật `rpc-read`, kiểm thử request đọc/phiên trên trình duyệt với fixture và Supabase thật.
3. Bật `rpc` cho các nghiệp vụ đọc/ghi thuần database, kiểm thử SQL phân quyền và luồng xuất bản/lưu trữ thật bằng bài thử riêng.
4. Giữ Edge cho quản trị Auth và file. Giữ gateway cũ để rollback; không xóa endpoint Edge cũ.

Chưa commit, push hoặc deploy các thay đổi này. Chuyển transport không cần migration mới: dùng `public.mini_social_api` đã có và không mở quyền vào bảng riêng. Migration ảnh bìa `20261228000200_list_cover_urls.sql` là thay đổi riêng của đợt hiệu năng trước; vẫn cần áp để danh sách trả `coverUrl`.

## Cấu hình

Frontend đọc `VITE_DATA_TRANSPORT`:

| Giá trị | Đọc | Ghi thuần database | Auth admin/file |
| --- | --- | --- | --- |
| `edge` | Edge | Edge | Edge |
| `rpc-read` | RPC với route trong allowlist | Edge | Edge |
| `rpc` (mặc định frontend) | RPC với route trong allowlist | RPC với route trong allowlist | Edge |

Muốn rollback: đặt `VITE_DATA_TRANSPORT=edge` trong cấu hình local/build, khởi động lại Vite hoặc build/deploy lại. Không sửa `frontend/.env.local` hiện có tự động. Config cấp thấp `createSupabaseTransport` không truyền mode vẫn mặc định Edge để giữ tương thích với caller cũ/tests. Giá trị mode không hợp lệ bị từ chối.

Không tự fallback RPC sang Edge khi lỗi mạng, kể cả với request ghi: server có thể đã commit trước khi mất kết nối. Chỉ retry theo cơ chế hiện tại và giữ cùng idempotency key khi nghiệp vụ yêu cầu.

## Route matrix

| Nhóm | Đường mặc định |
| --- | --- |
| GET `articles`, chi tiết/by-code, `search`, `catalog`, `article-types` | RPC |
| GET `auth/me` | RPC |
| GET danh sách/editor/lịch sử bài quản trị | RPC |
| POST tạo bài, PUT/DELETE nháp; from-current/from-revision/convert | RPC |
| POST publish/archive/pin/unpin | RPC |
| GET/POST/PATCH danh mục và alias | RPC |
| GET tài khoản; PATCH tên; POST enable/disable | RPC |
| POST `auth/logout` | RPC thu hồi phiên ứng dụng, sau đó Supabase Auth logout |
| Đăng nhập/refresh token | Supabase Auth trực tiếp như trước |
| POST tạo tài khoản/reset mật khẩu/đổi mật khẩu | Edge |
| Upload, trạng thái tệp, xóa, content/thumbnail | Edge |
| Route không nằm trong allowlist | Giữ đường Edge; server vẫn quyết định có hỗ trợ và có quyền |

Allowlist trong `src/lib/supabase-transport.ts` là lựa chọn đường gọi, không phải lớp phân quyền. PostgreSQL vẫn kiểm tài khoản/phiên/quyền qua JWT và `mini_social.caller()`. RPC đặc quyền `mini_social_file_action` và `mini_social_auth_commit` vẫn không cấp EXECUTE cho authenticated; chúng chỉ được Edge gọi bằng quyền server. Không đưa service-role key vào browser.

## Hợp đồng adapter

- Frontend giữ API logic `path` + GET/POST/PUT/PATCH/DELETE. Khi đi RPC, HTTP là POST tới `/rest/v1/rpc/mini_social_api` với `p_method`, `p_path`, `p_query`, `p_body`, `p_key`.
- Dùng cùng publishable key, token, bộ refresh đang có; nhiều caller dùng chung refresh. Hủy một caller không hủy refresh của caller khác.
- Chuyển envelope `{status,body}` thành `Response` như API cũ, bao gồm 201, 204 và 410. Giữ version trong body và Idempotency-Key trong `p_key`.
- Chuẩn hóa SQLSTATE nghiệp vụ, HTTP 401/403/429; ẩn lỗi SQL nội bộ và payload upstream không đúng hợp đồng. Giữ Retry-After nếu có.
- RPC timeout mặc định 15 giây; timeout 10 giây của kiểm tra phiên vẫn có hiệu lực. Caller hủy được cả lúc chờ refresh. File qua Edge giữ nguyên multipart và signal do uploader quản lý với chính sách 120 giây.
- `window.vacomPerformance.samples()` có `transport: rpc/edge/local`. `local` là lỗi trả ngay trong browser, ví dụ chưa có token. RPC trực tiếp không gán các số Auth/Edge giả; `totalMs` gồm mạng, nhận/parse/chuyển đổi JSON.
- Sau publish, xóa cache chi tiết công khai và snapshot màn soạn cũ; không refetch lại màn soạn sắp rời đi. Các cache khác được làm mới ở nền. Mở lại editor lấy version mới thay vì dùng snapshot trước publish.

## Kiểm thử

- `npm.cmd --prefix backend-supabase test`: transport cũ/mới, rollback/read rollout, RPC envelope/errors, timeout/cancel, một refresh cho nhiều request, route đặc quyền giữ Edge, multipart và không fallback/retry ghi tự động.
- SQL cục bộ: chạy các legacy API/authoring/file/freeform suites trước migration loại bài, sau đó các suite loại bài, seed, bộ lọc, ảnh bìa và `direct-rpc-access.sql`. Suite direct RPC xác nhận Viewer bị chặn khỏi Admin, account bị khóa và phiên thu hồi/idle/absolute-expired bị từ chối; RPC đặc quyền không được mở cho authenticated.
- Browser `ui-session-check.cjs` và `ui-performance.cjs`: hỗ trợ cả RPC/Edge bằng fixture, không ghi cloud. Kiểm login, TTL/coalescing, 401, offline/cache/retry, timeout, role, logout; kiểm không gọi detail để tìm cover, không dùng bản công khai cũ sau publish, không refetch editor vừa rời.
- Đã đi thử đường đọc thật với mode `rpc-read`: auth/me, danh sách thường/ghim/quản trị đều dùng PostgREST RPC.
- Đã đi thử mode `rpc` trên localhost, dùng tài khoản được phép trong ACCOUNT.md: tạo/lưu/xuất bản bài `#1024`, mở editor và lưu trữ thành công. Request publish khoảng 396 ms, đổi URL khoảng 442 ms trong một lượt. Không dùng số chờ heading ở lượt này để kết luận thời gian render đầy đủ. Bài thử `#1023` từ lượt đầu cũng đã được lưu trữ. Đã logout, không sửa bài có sẵn, không reseed.

Các số latency chỉ là mẫu nhỏ và biến động: khi thử đọc thật có request 341–416 ms, cũng có request khoảng 916–982 ms. Chưa đủ kết luận SLA/p95 hoặc mọi request đều nhanh hơn. Chưa tối ưu SQL caller/khóa phiên, region, preflight hoặc chuyển file sang Storage trực tiếp.
