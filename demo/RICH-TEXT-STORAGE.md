# Lưu trữ định dạng bài viết

## Liên hệ đặc tả

- [003 — Soạn, xuất bản và quản lý bài](../docs/specs/003-article-authoring.md) quy định hai vùng nội dung, định dạng cho phép và vòng đời bản nháp, phiên bản. Xem ART-R02–R06, R09, R12–R13 và ART-AC02, AC03, AC05, AC09.
- [004 — Hình ảnh và tệp đính kèm](../docs/specs/004-attachments.md) quy định tham chiếu tệp theo phiên bản và quyền đọc. Xem FILE-R05–R08, R11–R12.
- D-05 còn cần quyết định cho sản phẩm thật. Tiptap được chọn cho bản mẫu theo phản hồi đã duyệt.

## Bản mẫu

Hai vùng Mô tả lỗi và Phương án xử lý lưu JSON Tiptap cùng `richTextVersion: 1`. Văn bản thuần được trích từ JSON để tra cứu và kiểm tra nội dung. Bài cũ được chuyển từ văn bản và danh sách sang JSON khi mở soạn. Bản nháp, bản xuất bản và lịch sử giữ nội dung riêng trong bộ nhớ của tab. Ảnh và tệp tiếp tục nằm ở danh sách đính kèm của từng phần.

## Khi xây dựng hệ thống thật

- Lưu JSON và phiên bản cấu trúc cho từng vùng trong bản nháp và mỗi bản xuất bản bất biến. Lưu văn bản thuần cho chỉ mục tìm kiếm. Có thể tạo HTML hiển thị từ JSON đã kiểm tra.
- Máy chủ kiểm tra cấu trúc, định dạng và liên kết theo danh sách cho phép. Chặn mã thực thi, thuộc tính sự kiện và ảnh ngoài tự nhúng. Kiểm tra dung lượng UTF-8 và nội dung hiển thị sau làm sạch theo ART-R02.
- Lưu tệp riêng bằng mã tham chiếu, giữ tệp còn được phiên bản cũ sử dụng. Kiểm tra quyền đọc theo phiên bản hiện hành và đối chiếu tham chiếu theo FILE-R11.
- Xuất bản trong giao dịch, kiểm tra phiên bản bản nháp để phát hiện xung đột. Khi thay đổi cấu trúc JSON, có kế hoạch chuyển đổi và đọc được phiên bản cũ.
- Bản mẫu chưa có máy chủ, kho tệp hay bộ làm sạch phía máy chủ. Dữ liệu trong tab mất khi tải lại trang.
