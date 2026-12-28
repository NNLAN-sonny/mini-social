# Backend Supabase cho bản dùng thử

Frontend → Supabase Auth + Edge Function `api` → PostgreSQL và Storage private.

## Phần đã chuyển trong code

- Đăng nhập, refresh, đăng xuất; đổi mật khẩu và đăng nhập lại bằng phiên mới.
- Quản lý tài khoản: danh sách, tạo, sửa tên, khóa/mở khóa, reset mật khẩu tạm 24 giờ, bảo vệ Admin cuối cùng.
- Danh mục sản phẩm/phân hệ/nhãn và alias: xem, tạo, cập nhật, vô hiệu hóa, kiểm phiên bản.
- Tạo/lưu/hủy nháp, tạo nháp từ bản hiện hành hoặc lịch sử; xuất bản, lưu trữ, phục hồi và lịch sử bất biến.
- Ghim/bỏ ghim; browse và đọc bản công khai hiện hành.
- Tìm tiếng Việt không dấu, token exact, fuzzy một ký tự, alias một bước, bộ lọc và cursor ngắn hạn.
- Upload PDF, DOCX, TXT, JPG/JPEG, PNG, WebP; tối đa 20 MiB/tệp. Xem ảnh và tải tệp qua gateway dùng bearer token, không URL công khai.

Bản dùng thử dùng `FILE_VALIDATION_MODE=demo`: kiểm định dạng/kích thước, không có antivirus. Giao diện không hiện cảnh báo antivirus theo yêu cầu người dùng. Chọn `quarantine` nếu muốn giữ tệp pending. Không tạo thumbnail riêng; UI đọc ảnh gốc. Không thêm thư viện.

## Cập nhật project cloud đã liên kết

Ngày 26/12/2026 đã đồng bộ đủ 14 migration đến `20261225000600` trên project `ywzpqkofcznicwgnvjuv`, PostgreSQL 17.12. Dry-run cuối không còn migration chờ. Chi tiết xử lý history index đã tồn tại và kiểm tra schema nằm ở `TEST-RESULTS.md`. Chưa kiểm luồng bài tự do bằng UI/cloud trong đợt này.

Không chạy lại baseline bằng cách dán SQL. Bốn migration mới bắt đầu bằng `20261219`; migration cũ giữ nguyên.

Tại `backend-supabase/`:

```cmd
npx supabase db push --remote --dry-run
npx supabase db push --remote
npx supabase secrets set --env-file .env.functions
npx supabase functions deploy api
```

Kiểm đúng project `ywzpqkofcznicwgnvjuv` trước khi xác nhận. Dry-run không thay dữ liệu; `db push` mới thay schema. Không chạy các file `supabase/tests/` lên database thật. Đã kiểm migration trên PostgreSQL 18 cục bộ với fixture Auth/Storage, chưa xác minh trên cloud PostgreSQL 17 của project.

`.env.functions` cần:

```dotenv
APP_PUBLISHABLE_KEY=sb_publishable_...
ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,https://your-account.github.io
FILE_VALIDATION_MODE=demo
```

Giữ origin chính xác, không có path repo. Edge runtime cung cấp `SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY`. Key quản trị chỉ được đọc trong Edge Function để quản lý Auth/Storage; tuyệt đối không đặt vào frontend. Nếu runtime không có key quản trị, API trả `auth_admin_not_configured`/`storage_admin_not_configured`, không giả thành công.

## Frontend

Giữ file `frontend/.env.local` hiện có; không ghi đè key. Các biến cần:

```dotenv
VITE_SUPABASE_URL=https://ywzpqkofcznicwgnvjuv.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
VITE_BASE_PATH=/
VITE_ROUTER_MODE=hash
```

```cmd
npm.cmd --prefix frontend run dev
```

Chạy lệnh frontend từ gốc repo. GitHub Pages tại `/mini-social/` dùng `VITE_BASE_PATH=/mini-social/` khi build; deploy `frontend/dist`. Token chỉ trong bộ nhớ nên reload cần đăng nhập lại.

## Seed dữ liệu mẫu bằng SQL Editor

Dán toàn bộ [scripts/seed-demo.sql](scripts/seed-demo.sql) vào Supabase SQL Editor với role `postgres`. Script tự dùng Admin hợp lệ có sẵn làm người tạo/xuất bản, không cần nhập email. Script yêu cầu đủ 6 migrations; thêm 12 bài cùng danh mục/alias, có bài ghim, lịch sử, nháp và lưu trữ. Chạy lại giữ nguyên bài đã có. Không tạo tài khoản/mật khẩu hoặc metadata file không có blob.

Hướng dẫn, dữ liệu và kịch bản kiểm tra: [scripts/SEED-DEMO.md](scripts/SEED-DEMO.md).

## Kịch bản thử từng bước

1. Đăng nhập Admin đã provision; tạo sản phẩm, phân hệ, nhãn và alias.
2. Tạo bài; nhập tiêu đề và chữ trong cả hai phần; lưu nháp để có mã.
3. Thêm TXT/PDF/DOCX hoặc ảnh; tệp hiện trong đúng phần; mở ảnh hoặc tải tệp khi còn là Admin.
4. Lưu nháp, xem trước, xác nhận kiểm tra nội dung, xuất bản.
5. Tìm bằng mã, tiếng Việt không dấu hoặc bộ lọc. Mở bài, xem ảnh và tải tệp.
6. Sửa nháp: bản đang công khai không thay đổi; kiểm lịch sử sau lần xuất bản thứ hai.
7. Lưu trữ: Viewer không đọc body hay tải tệp chỉ thuộc bài đã lưu trữ. Admin vẫn đọc được lịch sử.
8. Tạo Viewer, ghi lại mật khẩu tạm một lần. Đăng nhập Viewer và đổi mật khẩu; không truy cập được quản trị.
9. Admin khóa Viewer hoặc reset mật khẩu: phiên cũ phải bị từ chối; không thể khóa Admin hoạt động cuối.

## Kiểm tra

```cmd
npm.cmd --prefix backend-supabase test
npm.cmd --prefix frontend run build
```

SQL kiểm tra riêng: `scripts/test-local-sql.ps1` tạo database mới trên PostgreSQL cục bộ đã chạy tại port 55439; không dùng project cloud. Harness chạy migration, fixture kiểm trước/sau schema freeform và sáu suite API rollback: API cũ, authoring, tệp, freeform, lazy draft, tìm kiếm/quyền/xung đột. Browser smoke `tests/browser-flow.cjs` nhận Playwright page; chỉ chặn và giả lập response Supabase, không ghi cloud. Chi tiết tại `TEST-RESULTS.md`.

## Giới hạn còn lại

Chưa deploy bản này hoặc kiểm thử Auth admin/Storage thật trên cloud. Chưa chuyển dữ liệu .NET, hash hoặc session cũ. Không có antivirus/worker thumbnail/cleanup tự động; file xóa gặp lỗi Storage có thể cần xử lý lại phía quản trị. Policy lockout do Supabase Auth quản lý, chưa tương đương đầy đủ bộ đếm lỗi đăng nhập .NET. Đây là bản dùng thử, chưa phải chuyển đổi production đã nghiệm thu. Auth và database không cùng giao dịch: tạo user có bù trừ xóa khi provision lỗi; reset/đổi mật khẩu lỗi đồng bộ cần kiểm tra và reset lại chủ động, không tự retry credential.
