# Chạy dự án ở local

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

