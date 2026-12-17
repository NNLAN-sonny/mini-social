# 005 — Trải nghiệm người đọc

CONFIRMED: Viewer xem toàn bộ bài public, thấy bài ghim khi mở website, tra keyword/mã. ASSUMPTION: bố cục, phân trang, thiết bị D-17. Phụ thuộc AUTH, CODE, SEARCH, NOTICE, FILE.

## Màn hình

| Route dự kiến | Nội dung | Quyền |
| --- | --- | --- |
| /login | Đăng nhập | Anonymous |
| /change-password | Đổi mật khẩu, gồm lần đầu | User/session hạn chế |
| / | Sự cố đang diễn ra, ô tra cứu, bài cập nhật gần đây | User đầy đủ |
| /search?q=... | Kết quả, bộ lọc tùy chọn, trạng thái suy giảm | User đầy đủ |
| /articles/:code | Mã bài, tiêu đề, mô tả lỗi, phương án xử lý, tệp | User đầy đủ |
| /admin/... | Quản trị tài khoản/bài/notice/metadata | Admin |

Route tương đối theo base path triển khai D-20; không có nội dung bài nội bộ pre-render vào shell công khai.

## Quy tắc

- READ-R01: Trang chủ đặt khu sự cố đang ghim trước danh sách gần đây; ô tìm kiếm vẫn dễ thấy. Không có ghim thì ẩn khu sự cố, không hiển thị banner rỗng lớn. Không biến số lượt xem thành danh sách “lỗi hay gặp” nếu chưa có số liệu.
- READ-R02: Bài gần đây là revision public có PublishedAt gần nhất, tie-break ArticleCode giảm dần; save draft không đẩy bài lên. Page=1, pageSize=20, tối đa 50. Sort ổn định trong cùng snapshot response; không hứa snapshot paging khi bài thay đổi giữa hai request.
- READ-R03: Thẻ bài và chi tiết hiển thị người xuất bản và thời điểm của phiên bản công khai hiện hành. Chi tiết hiển thị rõ mã bài, tiêu đề, metadata đã biết, VerifiedAt, hai phần nội dung và file. Nội dung mô tả/phương án không bị gộp. Metadata thiếu ghi “Chưa xác định” khi cần, không tuyên bố tương thích mọi phiên bản.
- READ-R04: Nút sao chép mã và liên kết; clipboard lỗi hiển thị text để sao chép tay. URL dùng mã ổn định, không phụ thuộc title slug.
- READ-R05: Article archived từng public chỉ trả trạng thái ngừng áp dụng và link bài thay thế nếu bài thay thế vẫn public. Draft/chưa từng public hoặc không tồn tại cùng 404. Không redirect tự động sang bài gần giống hoặc thay thế.
- READ-R06: Lấy trạng thái published/current revision trên server cho mỗi lần đọc; cache client không được khiến bài bị archive vẫn hiện sau khi request mới trả trạng thái. Xóa cache cá nhân khi logout; không service-worker/offline cache trong MVP. Không thể xóa nội dung đã đọc/chụp màn hình trước đó.
- READ-R07: Search dùng submit rõ ràng bằng Enter/nút, không bắt mỗi ký tự gọi semantic. Hủy/loại response của truy vấn cũ nếu về muộn; giữ query khi điều hướng lại. Bộ lọc nhìn thấy rõ, có xóa bộ lọc.
- READ-R08: Không kết quả hiển thị gợi ý thêm sản phẩm/thao tác, thử mã lỗi hoặc cách diễn đạt; không có nút gửi yêu cầu trong MVP và không tự bịa câu trả lời. Lỗi API 500/503 không được trình bày thành “không có bài”.
- READ-R09: Loading không nhấp nháy kết quả cũ như kết quả mới; retry chỉ thao tác đọc. 401 dẫn login, 403 giải thích thiếu quyền, 404/410 theo quy tắc trên. Mọi lỗi có traceId để hỗ trợ, không stack trace.
- READ-R10: Responsive từ 360px, bảng/ảnh có giới hạn tràn ngang; đọc và tìm bằng bàn phím, focus rõ, label cho input/nút, status sự cố có chữ không chỉ màu. Đánh giá theo trình duyệt D-17; chưa cam kết chứng nhận accessibility cụ thể.
- READ-R11: Gợi ý đầu mỗi hướng dẫn: đối chiếu mô tả và điều kiện áp dụng trước khi làm. Không ép Viewer đánh dấu đã đọc/đã giải quyết; tính năng phản hồi OUT OF SCOPE.
- READ-R12: Nếu đang xem bài có thông báo active/pinned, hiển thị liên kết trạng thái ngắn ở đầu bài. Thông báo không thay thế hay sửa nội dung bài công khai.

## Nghiệm thu

| ID | Tình huống | Kỳ vọng |
| --- | --- | --- |
| READ-AC01 | Viewer mở trang chủ có notice | Thấy sự cố và tìm kiếm ngay, mở đúng bài |
| READ-AC02 | Không có bài/không có ghim | Empty state phù hợp, không lỗi hoặc nội dung giả |
| READ-AC03 | Mở /articles/123 trực tiếp rồi refresh | Route hoạt động sau đăng nhập, không 404 từ static host |
| READ-AC04 | Trang article có hai phần dài, ảnh và tệp trên màn 360px | Đọc được, heading phân biệt, file tải đúng quyền |
| READ-AC05 | Server lỗi search hoặc mất mạng | Báo lỗi và retry; không báo “0 bài” |
| READ-AC06 | Gửi query B trước khi response A về | Chỉ B được hiển thị như kết quả hiện tại |
| READ-AC07 | Published article đã archive khi tải lại | UI bỏ body cũ, hiển thị ngừng áp dụng |
| READ-AC08 | Admin save draft của bài mới cập nhật hôm trước | Danh sách Viewer không đổi thứ tự theo thời gian draft |
