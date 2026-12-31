# Bằng chứng Profile bản đầu

Chromium kiểm tra frontend trên branch `feature/profile-v1`, RPC/gateway của ứng dụng và PostgreSQL 18 cục bộ. Auth và các HTTP endpoint Supabase được chặn bằng fixture; không ghi cloud.

- [Kết quả E2E](results.json): 15 nhóm đạt, 92 yêu cầu RPC thật qua bridge PostgreSQL, không có lỗi JavaScript.
- [Hồ sơ 1440 px](profile-1440.png).
- [Hồ sơ tên dài 1280 px](profile-1280-long-name.png).
- [Quản lý bài 1440 px](admin-1440.png).
- [Quản lý bài 1280 px](admin-1280.png).

Đã xem trực tiếp ảnh hồ sơ và quản lý bài ở 1280/1440 px; không tràn ngang. Báo cáo, hợp đồng và cách chạy lại: [TEST-PROFILE.md](../../backend-supabase/TEST-PROFILE.md).
