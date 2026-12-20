# Kết quả kiểm tra — 19/12/2026

| Kiểm tra | Kết quả | Bằng chứng và giới hạn |
| --- | --- | --- |
| npm.cmd --prefix backend-supabase test | 28/28 đạt | Gateway, adapter, Auth admin và file; fetch giả, không chứng minh cloud |
| npm.cmd --prefix frontend run build | Đạt | TypeScript và Vite; còn cảnh báo bundle lớn |
| TypeScript strict core.ts và module phụ | Đạt | Web APIs/DOM types; chưa chạy Deno runtime cloud |
| scripts/test-local-sql.ps1 | Đạt | Áp cả 6 migrations vào database mới; 3 SQL suites rollback fixture |
| tests/api.sql | Đạt | Pin/browse, version/idempotency, Viewer không quản trị, phiên revoke |
| tests/migration-flows.sql | Đạt | Catalog, create/save/publish/replay/stale, tìm exact/fuzzy/alias, history/archive, user list, Admin cuối |
| tests/file-access.sql | Đạt | Chỉ server gọi privileged RPC; file private, gắn/publish, quyền Viewer trước/sau archive, Admin history, cấp profile/đổi cờ mật khẩu |
| tests/browser-flow.cjs qua Playwright | Đạt | UI thật: login/create/save/upload TXT và PNG/publish/xem ảnh/download. Supabase bị chặn và trả fixture; không ghi cloud |
| Quan sát bố cục 1440px | Đã xem | Trang bài có TXT và ảnh fixture; screenshot trong .playwright-mcp |
| Auth admin, Storage, migrations trên Supabase thật | Chưa chạy | Người dùng đã đăng nhập bản trước; chưa deploy các thay đổi mới |

PostgreSQL kiểm thử riêng ở loopback port 55439, phiên bản 18.3; project config dùng 17. Fixture platform mô tả tối thiểu auth.users/auth.sessions/auth.uid và storage.buckets, không thay thế GoTrue/Storage thật. Không dùng hash/session .NET hay dữ liệu người dùng làm fixture.

Lệnh kiểm SQL tạo database mới theo GUID; không xóa hoặc chạm database/project hiện có. Không chạy local-platform.sql trên Supabase cloud.