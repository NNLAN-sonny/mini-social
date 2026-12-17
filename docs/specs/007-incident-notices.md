# 007 — Mục Sự cố: bài viết được ghim

D-08 đã chốt. Mục Sự cố là danh sách bài đã xuất bản được Admin ghim. Trạng thái ghim thuộc Article, dùng chung giữa các phiên bản của bài.

## Quy tắc

- NOTICE-R01: Articles.PinnedAt nullable, lưu thời điểm UTC do server cấp. Null là chưa ghim.
- NOTICE-R02: Chỉ Admin được ghim bài đang published hoặc bỏ ghim. Viewer đọc qua API bài viết.
- NOTICE-R03: Ghim bài chưa ghim đặt PinnedAt ở thời điểm hiện tại. Ghim bài đã ghim giữ nguyên thời điểm và thứ tự.
- NOTICE-R04: Bỏ ghim đặt PinnedAt=null. Bài vẫn đọc và tìm được; bỏ ghim lặp vẫn giữ null. Ghim lại sau đó dùng thời điểm mới.
- NOTICE-R05: Chỉ cập nhật phiên bản hàng khi trạng thái thay đổi. Với yêu cầu ghi dùng version cũ, trả 409 để UI tải lại; replay cùng khóa pin theo hợp đồng idempotency.
- NOTICE-R06: Trang chủ lấy tối đa 3 bài; /incidents phân trang toàn bộ. Sắp PinnedAt giảm dần, rồi ArticleCode giảm dần.
- NOTICE-R07: Tiêu đề, mô tả, người xuất bản lấy từ revision công khai hiện hành. Lưu nháp không làm thay đổi thẻ ghim.
- NOTICE-R08: Lưu trữ bài và xóa PinnedAt trong một giao dịch. Phục hồi rồi xuất bản lại giữ trạng thái chưa ghim.
- NOTICE-R09: Xuất bản bản sửa của bài đang ghim cập nhật nội dung thẻ, giữ thời điểm ghim. Ghim không đổi điểm search.
- NOTICE-R10: Sau khi ghi thành công, lần đọc kế tiếp thấy trạng thái mới. Trang quản trị dùng hai hành động Ghim và Bỏ ghim.
- NOTICE-R11: Không lưu lần phát sinh sự cố, lịch sử xử lý hay tiêu đề/tóm tắt riêng.

## Nghiệm thu

1. NOTICE-AC01: Admin ghim bài published; Viewer thấy thẻ và mở đúng mã bài.
2. NOTICE-AC02: Bỏ ghim rồi tải lại; bài rời mục Sự cố, vẫn đọc và tra cứu được.
3. NOTICE-AC03: Ghim lại sau khi bỏ ghim; cùng mã bài, PinnedAt mới.
4. NOTICE-AC04: Hai Admin ghim cùng lúc hoặc retry; một thời điểm ghim, một thẻ. Version cũ xử lý theo NOTICE-R05.
5. NOTICE-AC05: Archive bài đang ghim rồi xuất bản lại; bài chỉ xuất hiện trong mục Sự cố sau khi Admin chủ động ghim.
6. NOTICE-AC06: Sửa nháp không đổi nội dung thẻ. Publish cập nhật thẻ theo revision mới, giữ thứ tự ghim.
7. NOTICE-AC07: Viewer gọi pin/unpin nhận 403. Admin ghim draft/archived nhận 422.
8. NOTICE-AC08: Có năm bài ghim thì trang chủ hiện ba bài mới ghim nhất; danh sách đầy đủ cho mở cả năm.
