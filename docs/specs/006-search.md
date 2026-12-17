# 006 — Tra cứu bài viết trong MVP

**Đã chốt.** Tra mã bài, từ khóa tiếng Việt, fuzzy nhẹ và bộ lọc trên phiên bản công khai. Dùng dữ liệu seed khi phát triển. Chỉ đánh giá embedding chạy local sau khi có bài và câu hỏi thật.

## Hành vi

- SEARCH-R01: GET /api/v1/search yêu cầu đăng nhập. Trim q, tối đa 300 ký tự. Cho phép bỏ q khi có ít nhất một bộ lọc; nếu cả hai trống trả 422.
- SEARCH-R02: #123 tra đúng mã dương trong miền int. Bỏ qua bộ lọc cho thẻ tra mã, vẫn kiểm quyền/archived theo CODE. Số thuần vừa tra mã vừa tìm như từ khóa. Mã lỗi như E101 chỉ khớp chính xác, giữ dấu phân cách.
- SEARCH-R03: Một ô tìm trong tiêu đề, mô tả lỗi và phương án xử lý. Tìm trên plain text của revision hiện hành. Chuẩn hóa Unicode, chữ hoa/thường, dấu tiếng Việt, đ/d và khoảng trắng cho cả query lẫn nội dung.
- SEARCH-R04: Ưu tiên khớp chính xác trước gần đúng; trong cùng mức khớp ưu tiên tiêu đề, mô tả rồi phương án. Dùng alias một bước đúng phạm vi sản phẩm và cách diễn đạt đã nhập theo META. Giữ hạng ổn định bằng PublishedAt rồi ArticleCode giảm dần khi bằng điểm.
- SEARCH-R05: Fuzzy chỉ cho token chữ thông thường. Điểm bắt đầu để thử với seed: token ít nhất 4 ký tự, sai tối đa một lần thêm, xóa hoặc thay ký tự. Mã bài, mã lỗi và số luôn đi đường exact.
- SEARCH-R06: Kết hợp các bộ lọc theo AND: sản phẩm, phân hệ, nhãn, người xuất bản và khoảng ngày xuất bản. Người/ngày lấy từ revision công khai, không lấy từ nháp. includeUnclassified cho phép thêm bài chưa có sản phẩm vào bộ lọc sản phẩm; vẫn áp dụng các điều kiện còn lại. Module phải thuộc sản phẩm nếu gửi cả hai.
- SEARCH-R07: Khi chỉ lọc, xếp PublishedAt rồi ArticleCode giảm dần. Phân trang theo contract; ở mỗi request chỉ trả bài đang published với đúng PublishedRevisionId. Ghim không làm tăng hạng. Snippet là text của bản hiện hành.
- SEARCH-R08: Không có kết quả trả 200 và danh sách rỗng; phụ thuộc DB lỗi trả 503. Giữ giới hạn tần suất và phản hồi 429 theo contract.

## Nghiệm thu local với seed

1. SEARCH-AC01: #123 bỏ qua bộ lọc nội dung; 123 còn có kết quả keyword. #abc báo lỗi; bài chưa từng đăng không lộ qua mã.
2. SEARCH-AC02: “luu don” khớp “Lưu đơn”. Tạo ba bài chỉ khớp ở từng trường để kiểm thứ tự tiêu đề → mô tả → phương án.
3. SEARCH-AC03: “thann toán” có thể khớp “thanh toán”; E101 không bị đổi thành E110. Khớp đúng đứng trước fuzzy.
4. SEARCH-AC04: Lọc sản phẩm + phân hệ + tag, kiểm bài thiếu phân loại. Alias theo sản phẩm không mở rộng sang sản phẩm khác.
5. SEARCH-AC05: A tạo, B sửa, C xuất bản. Lọc C và ngày xuất bản trả đúng bài; chỉ sửa nháp không đổi kết quả. Kiểm hai biên ngày theo múi giờ Việt Nam.
6. SEARCH-AC06: Sau publish, query mới thấy revision mới; sau archive không còn thấy thẻ/snippet. Kiểm trang kế, chỉ lọc, q rỗng không filter, không kết quả, lỗi DB.
