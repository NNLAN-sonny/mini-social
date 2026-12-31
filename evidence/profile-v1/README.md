# Bằng chứng Profile bản đầu

Chromium kiểm tra frontend trên branch `feature/profile-v1`, RPC/gateway của ứng dụng và PostgreSQL 18 cục bộ. Auth và các HTTP endpoint Supabase được chặn bằng fixture; không ghi cloud.

- [Kết quả E2E](results.json): 16 nhóm đạt, 92 yêu cầu RPC thật qua bridge PostgreSQL, không có lỗi JavaScript.
- [Hồ sơ 1440 px](profile-1440.png).
- [Hồ sơ tên dài 1280 px](profile-1280-long-name.png).
- [Quản lý bài 1440 px](admin-1440.png).
- [Quản lý bài 1280 px](admin-1280.png).

Đã xem trực tiếp ảnh hồ sơ và quản lý bài ở 1280/1440 px; không tràn ngang. Báo cáo, hợp đồng và cách chạy lại: [TEST-PROFILE.md](../../backend-supabase/TEST-PROFILE.md).


## Đồng bộ component và bố cục

Hồ sơ dùng chung `ListPage` với trang quản lý, bỏ giới hạn chiều rộng riêng. Menu tài khoản tái sử dụng `CardActions`; avatar/tên/email trong menu dùng `AccountIdentity` chung với Quản lý tài khoản. Tab Tất cả/Của tôi dùng `ScopeTabs` và `Button`. Form, thẻ và nút dùng component chung, không còn `profile.css`.

- [Menu tài khoản 1440 px](account-menu-1440.png).
- [Câu hỏi của tôi 1440 px](questions-1440.png).
- [Câu hỏi của tôi 1280 px](questions-1280.png).

E2E bổ sung kiểm tra hồ sơ thẳng lề và đủ chiều rộng vùng nội dung, trạng thái tab đang chọn và thành phần tài khoản ở cả lưới/danh sách. Kiểm tra bộ lọc, sửa tên/xung đột, điều hướng, phân quyền và hết phiên tiếp tục đạt.


## Email và Vai trò

Trang hồ sơ hiển thị Email và Vai trò bằng `Input disabled` nền xám, không nhận focus hoặc thao tác sửa. Đã bỏ dòng “Email và vai trò chỉ đọc.” Tên hiển thị vẫn chỉnh sửa bình thường. Build đạt; kiểm tra Admin/Viewer tại 1280/1440 px đạt cả 4 trường hợp, không có lỗi JavaScript.

- [Admin 1280 px](profile-disabled-admin-1280.png).
- [Viewer 1440 px](profile-disabled-viewer-1440.png).
- [Kết quả kiểm tra trường bị vô hiệu hóa](disabled-fields.json).


## Bố cục trường hiện tại

Ba hàng theo thứ tự Vai trò → Email → Tên hiển thị; mỗi hàng đặt nhãn bên trái và field bên phải, cùng đường ngang. Hai trường đầu disabled nền xám; tên có ghi chú “Tối đa 100 ký tự.” Đã kiểm tra Admin/Viewer tại 1280/1440 px: đúng thứ tự, không tràn ngang, không lỗi JavaScript. Build đạt.

[Ảnh hiện tại — nhãn và field cùng hàng, Admin 1280 px](profile-inline-labels.png).
