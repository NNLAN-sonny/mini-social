# Rà soát giao diện trước buổi demo

Kiểm tra bản d28b295 tại localhost:5173, ngày 16/12/2026. Ưu tiên duyệt **01** vì lỗi xuất hiện với tiêu đề hợp lệ và đẩy nội dung ra ngoài màn hình. Mục **02** liên quan đến mất dữ liệu đang nhập.

## Phạm vi và bằng chứng

Đối chiếu [AGENTS.md](../AGENTS.md), [kế hoạch demo](PLAN.md) và đặc tả [truy cập](../docs/specs/002-identity-access.md), [soạn bài](../docs/specs/003-article-authoring.md), [đọc bài](../docs/specs/005-reader-experience.md), [tra cứu](../docs/specs/006-search.md), [danh mục](../docs/specs/008-metadata.md).

Playwright đã mở 19 đường dẫn trong chế độ Giao diện ở 1440 × 900 và 1280 × 900 cho từng tài khoản, tổng cộng 76 lượt. Với dữ liệu ban đầu, chiều rộng tài liệu nằm trong viewport ở cả 76 lượt. Đã xem ảnh tổng quan các màn hình chính của Quản trị viên ở hai kích thước và ảnh chi tiết bài 123. Computer Use quan sát cửa sổ đăng nhập trên desktop, một phần bị khung trò chuyện che. Các phép đo dưới đây lấy từ cửa sổ Playwright riêng.

| Đường dẫn đã mở | Kết quả |
|---|---|
| /, /search?q=E101, /articles/123, /incidents | Cả hai vai trò mở được cẩm nang, kết quả, bài và sự cố. |
| /demo, /frontend | Cả hai thấy thẻ Cẩm nang và liên kết quay về trong chế độ Giao diện. |
| /admin, /admin/articles, /admin/articles/new, /admin/articles/123 | Quản trị viên thấy danh sách hoặc màn soạn. Người xem thấy thông báo thiếu quyền. |
| /admin/articles/123/history, /admin/articles/123/history/1 | Quản trị viên mở danh sách và nội dung phiên bản. Người xem bị chặn. |
| /admin/notices, /admin/viewers, /admin/catalog | Quản trị viên mở được cả ba trang. Người xem bị chặn. |
| /admin/inconnu, /inconnu | Trang lạ báo không tìm thấy. Người xem bị chặn ở nhánh quản trị. |
| /login, /change-password | Hai tài khoản đã đăng nhập được chuyển về cẩm nang. Đã mở riêng form đăng nhập và cấp một tài khoản tạm để kiểm tra màn đổi mật khẩu lần đầu. |

Ảnh bài 123 dùng cho báo cáo có tiêu đề, thông tin xác minh, sự cố đang diễn ra và ảnh minh họa đúng tỷ lệ. [1440 px](../evidence/bai-123-1440.png) · [1280 px](../evidence/bai-123-1280.png)

## Phát hiện cần duyệt

| Mã | Mức độ | Các bước tái hiện | Vấn đề | Đề xuất |
|---|---|---|---|---|
| 01 | nghiêm trọng | 1. Vào Quản trị → Tạo bài ở 1280 px. 2. Nhập tiêu đề gồm 200 chữ A liền nhau. 3. Bấm Xem trước. | Tiêu đề đúng giới hạn 200 ký tự nhưng trang rộng 5.382 px. Người duyệt phải cuộn ngang. | Cho tiêu đề dài ngắt ở bất kỳ ký tự nào khi cần. Ràng buộc chiều rộng phần tử con trong lưới. Kiểm lại ở xem trước, bài xuất bản và lịch sử. |
| 02 | nên sửa | 1. Mở Danh mục → Thêm sản phẩm. 2. Nhập tên. 3. Nhấn Esc rồi mở lại. | Hộp thoại đóng ngay, ô tên trống khi mở lại. Trong khi đó màn soạn bài có lựa chọn giữ phần chưa lưu. | Khi tên đã thay đổi, cho chọn **Tiếp tục nhập** hoặc **Bỏ thay đổi** trước khi đóng. |
| 03 | nên sửa | 1. Mở Quản trị → Tạo bài. 2. Lưu nháp. 3. Đọc hướng dẫn cạnh vùng đính kèm. | “Lưu nháp để nhận mã và mở đính kèm” khó hiểu ở lần thêm ảnh đầu tiên. | “Lưu nháp lần đầu để nhận mã bài và mở đính kèm.” → “Lưu bản nháp để nhận mã bài và thêm ảnh hoặc tệp.” Hiện hướng dẫn trước lần lưu đầu. |
| 04 | nên sửa | 1. Bật Demo. 2. Chọn kịch bản lỗi tìm kiếm. 3. Tra một triệu chứng. | “Mã tra soát” khó hiểu với người dùng phổ thông. Có nút thử lại nhưng câu thông báo chưa chỉ rõ bước tiếp theo. | “Dịch vụ tra cứu đang gián đoạn. Mã tra soát DEMO-503.” → “Tra cứu đang tạm gián đoạn. Hãy thử lại. Nếu lỗi tiếp diễn, gửi mã DEMO-503 cho kỹ thuật.” |
| 05 | nên sửa | 1. Mở Danh mục. 2. Chọn Cách gọi khác → Thêm cách gọi khác. | “Ánh xạ một chiều” là thuật ngữ kỹ thuật trên biểu mẫu nghiệp vụ. | “Ánh xạ một chiều” → “Khi người dùng tìm cụm từ này”. Giữ hai cụm từ và mũi tên để thể hiện chiều tìm kiếm. |
| 06 | tùy chọn | 1. Mở Quản trị. 2. Xem các hành động cạnh bài 123. | Nút “Lịch sử” là danh từ, chưa nói rõ thao tác. | “Lịch sử” → “Xem lịch sử”. Đồng bộ với liên kết trong màn soạn bài. |
| 07 | tùy chọn | 1. Mở bài 123 bằng Người xem. 2. Đọc dòng dưới tiêu đề. | “Xác minh 15/12/2026” dễ đọc thành một thao tác, trong khi đây là trạng thái của bài. | “Xác minh 15/12/2026 · Nguyễn Minh Anh” → “Nguyễn Minh Anh đã xác minh ngày 15/12/2026”. |

## Bố cục, màu và phản hồi sau thao tác

- Màn bài viết có một cột đọc rõ ràng. Logo VACOM đỏ giữ nguyên trên đầu trang trắng. Xanh được dùng cho liên kết, hành động chính và mục chọn theo quyết định trong PLAN.
- Tỷ lệ tính từ các token CSS cho chữ chính trên trắng là **17,85:1**, chữ phụ trên trắng **4,76:1**, chữ phụ trên nền trang **4,55:1**, trắng trên xanh chính **5,17:1**, chữ cảnh báo trên nền vàng **6,59:1**. Cả năm cặp đạt ngưỡng 4,5:1. Bảng màu chính dùng biến CSS. Các giá trị RGB trực tiếp còn gặp ở bóng và lớp phủ dialog.
- Demo tìm kiếm đã hiện khung chờ, lỗi và nút Thử lại. Kịch bản cẩm nang trống hiện “Chưa có bài hướng dẫn”. Danh mục báo “Đã lưu danh mục.” trong trang sau khi lưu. Đặt lại dữ liệu mở dialog có Hủy và Đặt lại. Khi rời bài đang soạn, cả “Ở lại” và “Rời trang” đều thao tác được.
- Tên người xem 100 ký tự liền nhau vẫn giữ chiều rộng trang 1280 px. Trong xem trước, ảnh mẫu 840 × 360 hiển thị 569 × 244. Ảnh dọc 180 × 900 giữ tỷ lệ và kéo dài trang.
- Giới hạn kiểm tra bằng mắt: ảnh tổng quan không đủ để kết luận mọi nhãn nhỏ và trạng thái hover, focus, disabled. Chưa xác nhận trực quan menu chọn do hệ điều hành vẽ, mọi thông báo tạm thời, độ nhảy bố cục trong toàn bộ khoảng tải, hay ảnh ngang 900 × 180 sau đính kèm. Không dùng các trường hợp này để kết luận đạt.

## Thuật ngữ thống nhất

| Dùng trên giao diện | Ý nghĩa hoặc cách dùng |
|---|---|
| Quản trị viên / Người xem | Tên hai vai trò. |
| Cẩm nang xử lý sự cố | Tên trang tra cứu. |
| Bản nháp / Lưu nháp | Đối tượng / thao tác lưu. |
| Xuất bản / Xem lịch sử | Hành động trên bài. |
| Lưu trữ / Khôi phục thành nháp | Ngừng áp dụng bài / tạo nháp từ phiên bản đã chọn. |
| Ảnh hoặc tệp | Nội dung đính kèm trong mỗi phần. |
| Cách gọi khác | Cụm từ người dùng thường nhập khi tra cứu. |
| Email / Demo | Thuật ngữ giữ nguyên theo yêu cầu. |
