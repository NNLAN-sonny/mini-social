# Ticket #11 · Tệp đính kèm riêng tư trên local

Branch `agent`. Đối chiếu [ticket #11](https://github.com/NNLAN-sonny/mini-social/issues/11), [spec 004](../docs/specs/004-attachments.md), API contract và mô hình revision refs.

## Cách xử lý

Hai vùng soạn thảo gửi multipart có CSRF, hiển thị tiến độ, poll theo ID và cho thử lại khi upload lỗi. Backend trả 202 sau khi ghi đủ blob vào kho ngoài webroot. Worker Development kiểm tra nội dung, tạo thumbnail cho ảnh và cập nhật trạng thái. Draft chỉ lưu ref Ready thuộc đúng bài. Save và publish kiểm quota theo ID khác nhau. Cleanup khóa bản ghi, kiểm lại ref rồi đánh dấu deleting trước khi xóa blob. API content và thumbnail kiểm phiên, vai trò và revision mỗi lần đọc.

## Kết quả kiểm tra

| Kiểm tra thực chạy | Kết quả |
| --- | --- |
| Build backend .NET 10 Debug và Release | Thành công, 0 lỗi và 0 cảnh báo. |
| Build frontend TypeScript và Vite | Thành công. Vite cảnh báo bundle chính vượt 500 kB. |
| `attachments.mjs` trên PostgreSQL 18 và storage tạm riêng | Pass. Kiểm đúng/vượt 20 MiB, 20 tệp và 100 MiB. Một tệp ở hai section tính một lần. Ref sai bài nhận 409. |
| Worker và cleanup với fault injection | Pass. Tạm dừng scanner giữ tệp pending, save bị từ chối. Publish từ chối ref chưa Ready. Scanner lỗi qua giới hạn retry chuyển failed. Upload lại thành công. Dọn tệp staged già hơn 24 giờ và kiểm kết quả save tranh chấp. Admin vẫn đọc được tệp lịch sử. |
| Ảnh, tải và quyền đọc | Pass. Sai nội dung PNG bị rejected. Ảnh thật trả đúng byte. Thumbnail riêng tư đọc được sau publish. URL cũ của tệp bị bỏ khỏi revision trả 404 cho Viewer. Đăng xuất rồi tải lại nhận 401. |
| `attachment-browser.cjs` trên Chrome headless | Pass. Admin gặp lỗi mạng ở lần upload đầu, bấm thử lại, thêm tệp ở hai section, lưu và reload. Xuất bản qua API, đăng nhập Viewer rồi tải qua liên kết hiển thị trên trang bài. Nội dung tải khớp. |
| Hồi quy `article-drafts`, `article-publication`, `catalog`, `admin-users`, `auth-flow` | Cả năm script pass với seed cô lập. |
| Khôi phục | Restore PostgreSQL vào DB riêng, sao chép kho blob sang thư mục riêng. SHA-256 của 89 tệp Ready khớp. Trên API dùng bản restore, Viewer tải được tệp seed hiện hành, bị từ chối với tệp lịch sử, Admin tải được tệp lịch sử. |

Trong lượt tích hợp đầu, API status trả 503 do tên cột row_version không rõ thuộc bảng nào. Đã chỉ rõ bảng và chạy lại bộ test. Test lỗi mạng dùng Chrome ngắt request. Chưa mô phỏng ổ đĩa vật lý đầy. Worker dùng kiểm tra định dạng và mô phỏng lỗi scanner cho local. Scanner chống mã độc và storage production thuộc giai đoạn sau.
