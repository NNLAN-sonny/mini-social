# Báo cáo kiểm tra issue #9

[Issue #9](https://github.com/NNLAN-sonny/mini-social/issues/9) gắn luồng xuất bản, đọc bài, lịch sử, phục hồi và lưu trữ với PostgreSQL. Commit triển khai và ảnh bằng chứng là `ca178ee`. Commit bộ kiểm thử ban đầu là `832d234`.

## Kết quả đã xác minh

| Nội dung | Kết quả |
|---|---|
| Người xuất bản | Ba Admin khác nhau tạo, sửa và xuất bản. Danh sách, trang đọc và lịch sử ghi người thực hiện xuất bản. |
| Xuất bản và retry | Cùng `Idempotency-Key` trả kết quả ban đầu. Hai yêu cầu đồng thời chỉ tạo một phiên bản, yêu cầu còn lại nhận `409`. |
| Quyền đọc | Viewer thấy bản công khai hiện hành khi có nháp mới, nhận `404` với bài chưa từng xuất bản và `403` khi gọi lịch sử quản trị. |
| Lịch sử | Chrome tải lại liên kết phiên bản 1 sau khi có phiên bản 2 và vẫn mở đúng bản. |
| Phục hồi và lưu trữ | Phục hồi tạo nháp cùng mã. Lưu trữ trả `410` cho link cũ và hiện liên kết bài thay thế. |

Backend và frontend build thành công. Kiểm thử API chạy trên PostgreSQL thật. Kiểm thử giao diện chạy trên Chrome. Tài khoản và bài dùng một lần đã được dọn sau kiểm thử, nên mã bài trong ảnh chỉ dùng để đối chiếu bằng chứng. Kiểm thử này dùng bài chữ. Luồng tệp thuộc [issue #11](https://github.com/NNLAN-sonny/mini-social/issues/11).

## Kiểm tra lại ngày mai

1. Chạy backend và frontend theo [README backend](../backend/README.md). Vào cổng Vite ở chế độ **Giao diện** và đăng nhập bằng Admin đã đổi mật khẩu ban đầu.
2. Mở **Quản trị → Tạo bài**. Nhập tiêu đề, mô tả lỗi và phương án xử lý cho một bài thử. Lưu nháp, xem trước, chọn xác nhận đã kiểm tra nội dung rồi bấm **Xuất bản**. Ghi lại mã bài và kiểm tra tên người xuất bản trên trang đọc.
3. Mở bài trong **Quản trị**, tạo bản nháp sửa tiêu đề, lưu rồi xuất bản lần nữa. Mở **Lịch sử phiên bản → Phiên bản 1** và tải lại trang. Kiểm tra tiêu đề cũ vẫn hiện.
4. Chọn **Phục hồi thành nháp** và xác nhận. Kiểm tra nháp giữ nguyên mã bài và mang nội dung bản 1. Mở trang đọc ở tab khác để xác nhận bản 2 vẫn công khai.
5. Lưu trữ bài thử với mã thay thế `123` nếu bài đó đang công khai. Mở lại liên kết bài vừa lưu trữ và kiểm tra trang ngừng áp dụng có liên kết thay thế.

## Ảnh bằng chứng

- [Trang đọc sau khi xuất bản](issue-9-published.png)
- [Phiên bản 1 sau khi tải lại](issue-9-history.png)
- [Bài đã lưu trữ và liên kết thay thế](issue-9-archived.png)

[Bộ test tích hợp](../backend/tests/article-publication.mjs)
