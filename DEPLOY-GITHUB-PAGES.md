# GitHub Pages + Supabase

Workflow `.github/workflows/pages.yml` kiểm tra PR vào `main`, chạy test Supabase transport/gateway và build frontend. Push vào `main` sẽ deploy `frontend/dist` lên Pages. `workflow_dispatch` cũng chỉ deploy khi chọn `main`.

## Thiết lập GitHub một lần

1. Repository `NNLAN-sonny/mini-social` → Settings → Pages → Source: **GitHub Actions**.
2. Settings → Secrets and variables → Actions → **Variables**: tạo hai repository variables:
   - `VITE_SUPABASE_URL`: `https://ywzpqkofcznicwgnvjuv.supabase.co` (xác nhận đúng project).
   - `VITE_SUPABASE_PUBLISHABLE_KEY`: publishable key `sb_publishable_...` của cùng project.
3. Bộ thay đổi triển khai gồm frontend, backend-supabase, workflow và việc loại bỏ backend .NET cũ đã được review bằng diff, build với base `/mini-social/` và chạy 28 test. File `.env.local` được Git bỏ qua; chỉ các file cấu hình mẫu được commit. Khi cập nhật tiếp, review và chạy lại các kiểm tra trước khi đưa vào `main`.
4. Xem Actions → Frontend CI and GitHub Pages. URL dự kiến: `https://nnlan-sonny.github.io/mini-social/`.

Hai biến trên được nhúng công khai trong bundle. Không điền service-role key, secret key, mật khẩu database hoặc access token vào biến `VITE_*`. Workflow không đọc `.env.local` trên máy bạn. Fork PR có thể thiếu repository variables và sẽ dừng tại bước kiểm tra cấu hình.

Base path tự lấy tên repository; hash routing cho phép reload đường dẫn như `/mini-social/#/login`. Nếu dùng custom domain hoặc repo `<owner>.github.io`, sửa `VITE_BASE_PATH` trong workflow thành `/` trước khi deploy.

## Chuẩn bị Supabase

GitHub Pages chỉ host frontend. Function `api`, Auth, database và Storage chạy trên Supabase. Workflow này không tự áp migration hay deploy Function.

1. Theo `backend-supabase/README.md`, xác nhận project, kiểm tra migration bằng dry-run rồi áp các migration còn thiếu.
2. Trong secrets của Edge Function, đặt `APP_PUBLISHABLE_KEY` trùng publishable key frontend; thêm `https://nnlan-sonny.github.io` vào `ALLOWED_ORIGINS` (phân cách bằng dấu phẩy, giữ origin local nếu cần). Origin không có `/mini-social/` và không có dấu `/` cuối.
3. Thiết lập `FILE_VALIDATION_MODE` theo hướng dẫn hiện có, deploy Function `api` từ `backend-supabase/`. Giữ cấu hình xác thực trong `supabase/config.toml`.
4. Nếu dùng redirect từ Supabase Auth, cấu hình Site URL/Redirect URLs trên Dashboard theo URL Pages; `config.toml` hiện mô tả local và không tự cập nhật Auth cloud.

## Kiểm tra sau deploy

1. Mở URL Pages: logo và asset phải tải từ `/mini-social/`.
2. Đăng nhập bằng tài khoản Auth đã provision profile. Network phải gọi `/auth/v1/` và `/functions/v1/api/` trên đúng Supabase project, không gọi `/api` trên Pages.
3. Đi thử tìm kiếm → đọc bài → tải tệp; với Admin, thử lưu nháp và xuất bản bằng dữ liệu demo được phép.
4. Reload một route có hash: trang vẫn mở, đăng nhập lại vì session chỉ lưu trong bộ nhớ.
5. Nếu CORS lỗi, kiểm tra `ALLOWED_ORIGINS`; nếu 401/403, kiểm tra tài khoản/profile và cấu hình Function theo README backend.

Chỉ build/test local chưa chứng minh Function cloud hoạt động. Cần hoàn thành các bước kiểm tra trên sau khi GitHub và Supabase đã cấu hình.

Tham chiếu: [Vite GitHub Pages](https://vite.dev/guide/static-deploy.html#github-pages), [Supabase deploy Functions](https://supabase.com/docs/guides/functions/deploy).
