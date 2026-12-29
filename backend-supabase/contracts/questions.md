# Hỏi đáp nội bộ (#20)

Các đường dẫn dưới đây là p_path của RPC mini_social_api, với phiên authenticated.
Kết quả RPC gồm status và body. Các thao tác tệp đi qua Edge Function api bằng bearer token.

| Phương thức | Đường dẫn | Dữ liệu |
| --- | --- | --- |
| GET | questions | keyword, status (all, answered, unanswered), page từ 1, pageSize 1–100, mặc định 20 |
| POST | questions | requestId UUID, title 1–300 ký tự, contentDoc RichDocument có chữ, attachmentIds UUID[] theo thứ tự |
| GET | questions/{code} | Thẻ và contentDoc, attachments, articles |
| GET | questions/{code}/articles | items gồm code, title, url của các bài issue đang xuất bản |
| GET | articles/{code}/questions | items gồm các thẻ câu hỏi của bài issue đang xuất bản |
| GET | admin/articles/{code}/questions | Admin nhận items và version của tập liên kết |
| PUT | admin/articles/{code}/questions | Admin gửi version và questionIds UUID[] thay thế toàn bộ tập liên kết |

Danh sách trả items, total, page, pageSize. Thẻ gồm id, code, title, summary,
authorDisplayName, createdAt, attachmentCount, tag và status. Dùng code trên URL, id khi liên kết.
Tìm theo cụm con hoặc tất cả từ trong tiêu đề và nội dung, bỏ dấu tiếng Việt.
Đổi dữ liệu sau lỗi gửi cần requestId mới. Gửi lại cùng dữ liệu và requestId trả cùng câu hỏi (201).
Cùng khóa nhưng khác dữ liệu trả 409 request_conflict.

## Tệp

- POST questions/uploads với multipart field file. GET questions/uploads/{id} để đọc trạng thái.
- Dùng id của tệp ready trong attachmentIds, kể cả ảnh labImage hoặc thẻ labFile trong contentDoc.
- Tối đa 20 tệp, 20 MiB mỗi tệp và 100 MiB mỗi câu. Dùng cơ chế kiểm tra tệp hiện có.
- Khi bỏ tệp trước lúc đăng, gọi DELETE questions/uploads/{id} kèm JSON rowVersion.
  Tệp chưa gắn chỉ chủ sở hữu đọc và xóa được. Chưa có tác vụ tự dọn tệp nếu đóng trình duyệt.
- Đọc files/{id}/content qua gateway riêng tư. Khi đã đăng, mọi nhân viên có phiên hợp lệ được đọc.
  Không dùng URL Storage công khai.

## Liên kết

Lưu nháp có loại issue trước khi liên kết lần đầu. Nếu đã có phiên bản xuất bản,
loại của phiên bản đó quyết định quyền thêm liên kết. Bỏ hết liên kết trước khi đổi loại bài.
PUT với questionIds rỗng bỏ toàn bộ. Gửi lại cùng tập ID thành công kể cả khi version cũ.
Nếu tập khác và version cũ, nhận 409 concurrency_conflict, tải lại trước khi lưu.
Thay đổi liên kết không sửa phiên bản nội dung. Lưu trữ bài giữ liên kết nhưng ẩn phản hồi.
Hủy nháp chưa từng xuất bản sẽ xóa liên kết.

## Kiểm tra

Chạy npm.cmd test và ./scripts/test-local-sql.ps1 trong backend-supabase với PostgreSQL
cục bộ cổng 55439. Áp dụng migration trước khi cập nhật Edge Function api trên môi trường thử nghiệm.
