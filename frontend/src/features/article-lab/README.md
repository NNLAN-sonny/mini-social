# Bài viết tự do (thử nghiệm)

Chạy frontend theo hướng dẫn tại `RUN-LOCAL.md` ở gốc repo, đăng nhập bằng tài khoản Admin và chọn **Bài viết tự do · Thử nghiệm** trong điều hướng. Có thể mở trực tiếp `/#/admin/article-lab` khi dùng hash router.

Kịch bản thử:

1. Chọn **Tạo bài thử**, nhập tiêu đề và viết nội dung bất kỳ trong editor Tiptap. Chọn một đoạn chữ, nhấn **S₂** để mở thanh trượt cỡ chữ rồi chọn mức 1–4 (mặc định là 2). Thử màu chữ, in đậm/nghiêng/gạch chân, căn trái/giữa/phải/đều, H1/H2/H3, danh sách, checklist, trích dẫn, khối mã và hoàn tác/làm lại.
2. Ở đầu một dòng trống, gõ **/** để mở menu chèn khối. Gõ tiếp để lọc, dùng **↑/↓** và **Enter** để chọn hoặc **Esc** để đóng. Thử hai mẫu **Mô tả lỗi** và **Phương án xử lý**: mỗi mẫu chèn tiêu đề H1 cùng một dòng trống để viết tiếp.
3. Chụp màn hình, đặt con trỏ trong vùng nội dung và nhấn **Ctrl+V** để chèn ảnh tại vị trí đó. Có thể kéo thả ảnh vào vùng nội dung hoặc chọn nút **Chèn ảnh trong nội dung**. Kéo thả tệp vào khu vực đính kèm hoặc chọn **Chọn tệp** để thêm tệp riêng. Xem trước ảnh, thử tệp vượt giới hạn để kiểm tra thông báo. Sau đó chọn **Lưu bài thử**.
4. Chọn **Xem trước** để đối chiếu cỡ chữ, heading, căn lề và chiều rộng nội dung với vùng soạn thảo; mở/tải tệp rồi quay lại trang soạn để sửa.
5. Tải lại trang, mở bài đã lưu để kiểm tra định dạng chữ, màu, căn lề, nội dung và tệp vẫn còn.
6. Xóa một bài hoặc chọn **Xóa tất cả** và xác nhận để đặt lại dữ liệu thử.

Dữ liệu nằm trong IndexedDB của trình duyệt, được tách theo tài khoản Admin và không gửi tới API bài viết. Ảnh chèn trong nội dung được lưu cùng văn bản; tệp chọn ở khu vực đính kèm nằm trong danh sách riêng. Chế độ này không xuất bản hay đưa bài thử vào tìm kiếm. Giới hạn ảnh trong nội dung: 20 MB mỗi ảnh, định dạng PNG/JPEG/WebP/GIF. Giới hạn đính kèm: 20 tệp, 20 MB mỗi tệp, 100 MB mỗi bài; dung lượng lưu thực tế còn phụ thuộc trình duyệt.
