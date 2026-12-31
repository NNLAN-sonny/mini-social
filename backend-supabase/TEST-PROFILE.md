# Nghiệm thu Profile bản đầu — #34–#42

Branch duy nhất: `feature/profile-v1`, tạo từ `origin/main`. Thứ tự triển khai: #34 → #35 → #36 → #37 → #38 → #39 → #40 → #41 → #42, thỏa các phụ thuộc được ghi trong issue. Các issue chưa được đóng trên GitHub; kết quả dưới đây xác nhận mã nguồn và kiểm thử cục bộ.

## Phạm vi đã kiểm tra

| Issue | Phần triển khai | Bằng chứng kiểm thử |
|---|---|---|
| #34 | Menu tài khoản, lối tắt theo vai trò, đổi mật khẩu/đăng xuất | Chromium: Enter, Esc, trả focus, bấm ngoài, Viewer/Admin, ẩn khi bắt đổi mật khẩu |
| #35 | GET/PATCH `me/profile` theo phiên, chỉ sửa tên, kiểm phiên bản | SQL: tên 1/100/101 ký tự, Unicode/emoji/khoảng trắng, whitelist trường, xung đột, khóa tài khoản/phiên; kiểm RPC/gateway |
| #36 | Hồ sơ, email/vai trò chỉ đọc, đồng bộ tên và cảnh báo sửa dở | Chromium + SQL thật: hai tab, hai lựa chọn so sánh, lỗi tải, lỗi trước/sau khi ghi thành công, retry không ghi lặp, khóa nút khi gửi |
| #37 | `questions?scope=mine` | SQL/Chromium: hai tài khoản trùng tên, 25 câu của A và 3 câu của B, lọc trước tổng/phân trang, scope lạ bị chặn |
| #38 | Tab Tất cả/Câu hỏi của tôi, bộ lọc URL, trạng thái trống/lỗi | Chromium: 20 câu/trang, từ khóa + trạng thái, đổi dạng hiển thị, trang cuối, lùi trang hợp lệ, xóa bộ lọc giữ mine |
| #39 | Câu hỏi → nhiều bài phản hồi → câu hỏi → danh sách | Chromium: giữ phạm vi, bộ lọc, trang/vị trí; tạo mới bỏ điều kiện che câu; hủy giữ URL; bài thu hồi và làm mới trạng thái. SQL cũ/mới kiểm nháp, nhiều liên kết và gỡ liên kết cuối |
| #40 | `admin/articles?scope=mine` theo người tạo ban đầu | SQL: hơn 12 bài, phối hợp bộ lọc, scope không hợp lệ, Viewer gọi API bị chặn, Admin khác chỉnh bài không đổi người tạo |
| #41 | Tab Do tôi tạo; hành động theo nháp/công khai/lưu trữ; xác nhận ghim | Chromium: lưới/bảng, lịch sử/editor/quay lại, bản công khai riêng với nháp, bài lưu trữ không có nháp, một nút Tạo bài, hủy/xung đột/ghim/bỏ ghim và cập nhật bộ lọc |
| #42 | Hồi quy và nghiệm thu | Các bộ kiểm tra dưới đây; không có lỗi JavaScript trong E2E; đã xem ảnh 1280/1440 px |

## Kết quả

- TypeScript và Vite build đạt. Vite còn cảnh báo bundle JavaScript lớn hơn 500 kB như bản trước; không có lỗi build.
- Backend: **53/53** kiểm thử đạt, gồm 8 kiểm thử mới cho hợp đồng Profile/scopes qua `rpc`, `rpc-read`, `edge` và mã lỗi gateway.
- Frontend: **26/26** kiểm thử logic hiện có đạt.
- `scripts/test-local-sql.ps1`: toàn bộ migration, kiểm tra schema và các suite API cũ/mới đạt; bổ sung `supabase/tests/profile.sql` vào harness.
- `tests/profile-local.cjs`: **16 nhóm E2E đạt**, chạy Chromium với UI và code transport/gateway thật, yêu cầu RPC được bridge tới **PostgreSQL 18 cục bộ**. Auth/HTTP Supabase dùng fixture; không truy cập cloud thật. Kết quả JSON và ảnh tại [evidence/profile-v1](../evidence/profile-v1/).
- `tests/profile-regression.cjs`: fixture Hỏi đáp hiện có đạt (tệp, upload ảnh, retry, bộ lọc, phân trang, chi tiết); fixture xác thực đạt 9 nhóm: dùng lại xác minh đăng nhập/URL/focus, kiểm bắt buộc, gom yêu cầu, offline/cache/retry, timeout/retry, đổi quyền/bắt đổi mật khẩu, phản hồi muộn sau logout, 401 và reload.
- `git diff --check` đạt trước khi commit.

Hai lỗi được phát hiện khi chạy trình duyệt và đã sửa: menu thao tác bài còn mở sau khi đổi bộ lọc/xung đột ghim, và nút Tạo câu hỏi bị lặp ở danh sách trống. Trang đọc bài được xác minh lại khi mở lại để xử lý bài phản hồi vừa bị thu hồi.

## Chạy lại

Không cần thêm thư viện cho ứng dụng. Harness trình duyệt sử dụng Playwright/Chromium có sẵn trong môi trường kiểm thử; nếu không nằm trên đường dẫn Node, đặt `NODE_PATH` tới thư viện đã cài và `CHROMIUM_PATH` tới Chromium có sẵn.

```powershell
npm.cmd --prefix backend-supabase test
node --experimental-strip-types --test (rg --files frontend/src -g '*.test.mjs')
npm.cmd --prefix frontend run build
& backend-supabase/scripts/test-local-sql.ps1
```

Harness SQL tạo và in tên một database mới `mini_social_check_<32 ký tự hex>` trên PostgreSQL local port 55439. Dùng đúng database mới đó cho E2E; harness E2E reset fixture trong database kiểm thử, không dùng lại database có dữ liệu cần giữ.

```powershell
$env:VITE_SUPABASE_URL='https://profile-test.supabase.co'
$env:VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_fixture'
$env:VITE_DATA_TRANSPORT='rpc'
$env:VITE_BASE_PATH='/'
npm.cmd --prefix frontend run build -- --outDir ../.worktrees/profile-test/site
$env:PROFILE_TEST_DB='<tên database mới do harness SQL tạo>'
node --experimental-strip-types backend-supabase/tests/profile-local.cjs
```

Static server E2E tự mở và đóng tại `127.0.0.1:5192`. File `.env.local` và Vite hiện có ở 5173 không bị sửa hoặc khởi động lại.

Để chạy hồi quy UI trên Vite ở 5173, đặt `TEST_UI=http://localhost:5173` và `TEST_SUPABASE_URL` bằng URL project được cấu hình trong Vite, rồi chạy `node --experimental-strip-types backend-supabase/tests/profile-regression.cjs`. Tất cả yêu cầu Supabase bị chặn/trả fixture; không đăng nhập hoặc ghi cloud. Chạy bằng browser context riêng.

## Triển khai

Đợt này chưa áp migration lên Supabase thật, chưa deploy Edge Function hoặc GitHub Pages. Hợp đồng và thứ tự migration ở [contracts/profile.md](contracts/profile.md). Đã lưu riêng tư (#43/#44) không thuộc bản đầu và chưa hiển thị trong menu.


## Cập nhật giao diện dùng component chung

- Hồ sơ và Hỏi đáp dùng cùng `ListPage`, tiêu đề và lề với các trang quản lý; hồ sơ không còn khung 760 px riêng.
- Menu tài khoản dùng lại `CardActions`, `Button`, `Badge`; thông tin tài khoản dùng `AccountIdentity` chung với trang Quản lý tài khoản.
- Phạm vi Tất cả/Của tôi được gom vào `ScopeTabs`, giữ điều kiện URL và phân trang như trước. Hỏi đáp đặt Tạo câu hỏi ở hàng tiêu đề và kiểu hiển thị cạnh bộ lọc.
- Các primitive `Card`, `FormField`, `FormMessage`, `ModalActions` đóng gói mẫu panel/field/actions hiện có và dùng design token; đã bỏ `profile.css`.
- Nút hành động bài viết dùng `Button asChild`; nhãn Chỉnh sửa ở dạng lưới không còn bị ép vào nút 40 px dành cho biểu tượng.
- Build, 53 kiểm thử backend, 26 kiểm thử frontend và SQL hồi quy đạt. Chromium: 16 nhóm, 92 yêu cầu RPC tới PostgreSQL cục bộ, 0 lỗi JavaScript. Đã xem ảnh hồ sơ/menu/Hỏi đáp/quản lý bài tại 1280/1440 px. Hồi quy Hỏi đáp và 9 nhóm xác thực tiếp tục được kiểm tra bằng fixture riêng.

Đợt chỉnh giao diện không phát sinh migration hay thay đổi Edge Function.
