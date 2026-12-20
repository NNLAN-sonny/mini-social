# Chạy dự án ở local

## Địa chỉ local đã kiểm tra

Mở **http://localhost:5173/**. Frontend cố định cổng 5173 với `strictPort`; nếu cổng bận, xử lý tiến trình đang dùng thay vì tự chuyển sang cổng khác.

Ngày 20/12/2026, kiểm tra OPTIONS thật tới gateway xác nhận origin `http://localhost:5173` trả 204 và được trình duyệt đọc; `http://127.0.0.1:5177` trả 403 không có CORS allow-origin. Đây là kiểm tra kết nối, chưa xác minh đăng nhập bằng tài khoản thật. Các URL 5177 trong fixture UX dùng phản hồi mô phỏng, không dùng để thử đăng nhập cloud trừ khi cấu hình origin đã được cập nhật riêng.

## Supabase (mặc định)

Frontend mặc định gọi Supabase; không cần chạy .NET hoặc PostgreSQL local cho các API đã chuyển.
Sao chép `frontend/.env.example` thành `frontend/.env.local` nếu chưa có (không ghi đè file đã có key).
Điền `VITE_SUPABASE_PUBLISHABLE_KEY`.
Sau khi sửa cấu hình, khởi động lại Vite:

```powershell
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run dev
```

Dùng email/mật khẩu Supabase Auth đã được liên kết profile. Không dùng tài khoản seed .NET.
Các luồng dùng thử đã có code Supabase; cần áp bốn migration mới và deploy function theo `backend-supabase/README.md`.
Frontend không tự chuyển qua .NET. Đăng nhập lại sau khi reload vì token chỉ giữ trong bộ nhớ.
