# Ticket #12 · Ghim bài trong mục Sự cố

Branch `agent`. Phạm vi local theo [ticket #12](https://github.com/NNLAN-sonny/mini-social/issues/12), [spec 007](../docs/specs/007-incident-notices.md) và [API contract](../docs/specs/api-contract.md).

## Thay đổi

- Admin ghim hoặc bỏ ghim qua hai endpoint POST có kiểm CSRF và articleVersion. Giao dịch khóa bài trước khi kiểm version. Ghim lặp giữ timestamp và version. Pin dùng chung cơ chế lưu kết quả 24 giờ với publish để retry cùng khóa và payload trả lại kết quả đã commit.
- Danh sách quản trị trả pinnedAt và articleVersion, hỗ trợ lọc pinnedOnly. Hai màn hình quản trị dùng chung nút ghim/bỏ ghim. Màn hình quản lý sự cố ở chế độ backend chỉ liệt kê bài đã xuất bản.
- Trang chủ lấy ba bài ghim mới nhất bằng truy vấn riêng. Liên kết **Xem tất cả** nằm trong mục **Bài ghim**, mở danh sách phân trang ở /incidents. Cả hai dùng thẻ của revision công khai và cùng thứ tự pinnedAt giảm dần, mã bài giảm dần.
- Dùng cột pinned_at và bảng operation_receipts hiện có. Logic archive đã xóa ghim trong giao dịch; publish bản sửa đã giữ ghim.

## Kiểm thử

Dùng PostgreSQL 18, seed và kho blob tạm riêng, API Development, Vite proxy và hai phiên Chrome headless cho Admin và Viewer.

| Kiểm tra | Kết quả |
| --- | --- |
| article-pins.mjs | Pass. Seed năm bài trả hai trang 3 + 2. Kiểm quyền Viewer, trạng thái draft/archived, hai Admin ghi đồng thời, version cũ, replay, bỏ ghim lặp, ghim lại, sửa nháp, publish, archive, phục hồi và tra bài theo mã. |
| pin-browser.cjs | Pass. Mục Bài ghim có đúng ba liên kết bài theo thứ tự API. Bấm Xem tất cả mở /incidents, xem đủ năm bài và mở được chi tiết. Cả hai trang quản trị hiển thị nút Bỏ ghim. |
| Thao tác Chrome trên bài 123 | Admin bỏ ghim ở /admin/notices, Viewer thấy bài rời danh sách. Admin ghim lại ở /admin/articles, Viewer thấy bài đứng đầu trong ba bài trang chủ rồi mở chi tiết qua Xem tất cả. |
| Hồi quy API | article-publication, article-drafts, catalog, attachments, admin-users và auth-flow đều pass. |
| Hồi quy Chrome | attachment-browser pass luồng upload, retry, lưu lại hai vùng và Viewer tải tệp. |
| Build | Backend Release thành công với 0 lỗi và 0 cảnh báo. TypeScript và Vite build thành công; Vite vẫn báo bundle JS chính trên 500 kB. |

Trước khi triển khai, test đọc seed đã pass, còn POST pin bài nháp trả 404. Sau triển khai, endpoint trả đúng 422. Không còn lỗi mở trong các luồng local đã kiểm.
