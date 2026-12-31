# Profile bản đầu — PRO-01 đến PRO-09

Các đường dẫn dưới đây là đường dẫn logic, dùng qua RPC `mini_social_api` hoặc gateway `/functions/v1/api/`. Gateway và RPC giữ cùng danh tính từ bearer token/phiên ứng dụng. Frontend có ba chế độ `rpc`, `rpc-read`, `edge`; GET/PATCH hồ sơ đã được thêm vào danh sách RPC được phép.

## Hồ sơ cá nhân

`GET me/profile` trả `id`, `loginName`, `displayName`, `role`, `mustChangePassword`, `rowVersion` của chính người gọi. Email đăng nhập (`loginName`) và vai trò chỉ đọc. Không nhận ID tài khoản mục tiêu từ client.

`PATCH me/profile` chỉ nhận đúng hai trường:

```json
{"displayName":"Nguyễn An","rowVersion":"<phiên bản từ GET>"}
```

- Trim theo cùng tập khoảng trắng Unicode như `String.trim()` của frontend. Tên sau trim có 1–100 ký tự Unicode.
- Từ chối trường thừa, `id`, `email`, `loginName`, `role`, tên không phải chuỗi hoặc thiếu `rowVersion`.
- Giữ khóa hàng tài khoản, kiểm tra trạng thái/phiên bản trước khi ghi. Thành công tăng phiên bản và trả hồ sơ mới.
- `401`: phiên không hợp lệ hoặc tài khoản bị khóa. `403`: bắt buộc đổi mật khẩu. `409`: phiên bản cũ. `422`: payload không hợp lệ. Phương thức ngoài GET/PATCH trả `405`.
- Frontend giữ tên đang nhập khi xung đột. So sánh cần GET mới; giữ tên nhập chỉ cập nhật phiên bản cơ sở, phải bấm Lưu lần nữa. Khi mất phản hồi, GET đối chiếu trước khi gửi lại PATCH.

## Câu hỏi của tôi

`GET questions?scope=mine&keyword=...&status=unanswered&page=2&pageSize=20`.

`scope` thiếu mặc định `all`; chỉ chấp nhận `all`/`mine`. `mine` lọc bằng `author_id` của phiên trước tổng số và phân trang. Các bộ lọc keyword/status và thứ tự thời điểm tạo/mã giảm dần giữ nguyên. Hai tài khoản trùng tên có danh sách riêng; đổi tên không đổi quyền sở hữu. Câu hỏi vẫn thuộc Hỏi đáp chung.

Giao diện dùng `/questions?scope=mine`. Đổi phạm vi giữ từ khóa/trạng thái và về trang đầu. Xóa bộ lọc giữ phạm vi. Nếu tổng số thay đổi, trang vượt giới hạn được đưa về trang hợp lệ cuối cùng. Tạo thành công mở chi tiết câu mới với lối về `/questions?scope=mine`; hủy tạo giữ URL danh sách ban đầu.

Trạng thái phản hồi vẫn được tính bằng các bài Báo lỗi đã xuất bản còn liên kết. Nháp không tính phản hồi; gỡ liên kết cuối hoặc lưu trữ bài phản hồi cuối đưa câu về Chưa phản hồi.

## Bài do tôi tạo

`GET admin/articles?scope=mine&q=...&state=published&articleType=issue&unpinnedOnly=true&page=2&pageSize=12`.

Phạm vi được xác định bởi `created_by_user_id` ban đầu, không phải người sửa/xuất bản. Bộ lọc phạm vi kết hợp q/state/articleType/pinnedOnly/unpinnedOnly/hasDraft trước tổng số và phân trang. `scope` lạ bị từ chối; Viewer bị từ chối tại API. Các Admin tiếp tục có quyền biên tập chung như trước.

Giao diện dùng `/admin/articles?scope=mine`. Có nháp → Mở nháp; đã xuất bản chưa có nháp → Chỉnh sửa; lưu trữ chưa có nháp → Mở bài. Xem bản đã đăng chỉ có khi đang xuất bản. Ghim/Bỏ ghim dùng kiểm phiên bản và cơ chế chống lặp hiện có, bổ sung xác nhận phạm vi Sự cố toàn công ty. Lịch sử và editor nhận đường dẫn danh sách trả về cùng bộ lọc.

## Migration và phạm vi phát hành

Áp lần lượt `20261231000100_profile.sql`, `20261231000200_my_questions.sql`, `20261231000300_my_articles.sql` sau các migration hiện có. Các migration mở rộng dispatcher, thu hồi quyền gọi trực tiếp dispatcher cũ và giữ bảng nghiệp vụ riêng tư.

Cần triển khai Edge Function cùng thay đổi mapping HTTP `405`, sau đó frontend. Không chạy file `supabase/tests/` lên database thật. Không thêm lưu bài riêng tư trong bản đầu (#43/#44 thuộc đợt 2).
