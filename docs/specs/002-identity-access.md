# 002 — Tài khoản, đăng nhập và quyền

CONFIRMED: hai role, Admin cấp tài khoản với vai trò được xác nhận, Viewer đọc mọi bài published. ASSUMPTION: tài khoản local, policy phiên/mật khẩu (D-01/D-02). BLOCKED: SSO thực tế theo D-14. Phụ thuộc: architecture, data-model, API.

## Luồng nghiệp vụ

1. Admin đầu tiên được khởi tạo từ dữ liệu seed trong PostgreSQL. Seed dùng thông tin đăng nhập từ cấu hình local, lưu hash qua ASP.NET Core Identity và chạy lại không tạo trùng hoặc đặt lại mật khẩu. MVP không có màn hình hoặc API tự đăng ký hay bootstrap công khai.
2. Admin nhập tên hiển thị và email công ty rồi chọn một vai trò (Viewer hoặc Admin) và xác nhận tên, email, quyền trước khi tạo. Form ban đầu để trống vai trò. Server tạo mật khẩu tạm ngẫu nhiên, trả đúng một lần; Admin chuyển bằng kênh công ty hiện có. Không lưu/ghi log bản rõ hoặc tự gửi email.
3. Tài khoản mới đăng nhập, phải đổi mật khẩu tạm trước khi đọc nội dung. Session hạn chế lúc này chỉ gọi me/change-password/logout.
4. Sau đổi mật khẩu, vào trang chủ hoặc đường dẫn nội bộ đã yêu cầu trước đó. Không chấp nhận returnUrl ra domain ngoài.
5. Admin khóa/mở khóa tài khoản hoặc reset mật khẩu khi cần. Reset hủy các session cũ và tạo mật khẩu tạm mới. Không có tự khôi phục qua email trong MVP.

## Quy tắc

- AUTH-R01: Mọi API dữ liệu nội bộ, nội dung bài và file yêu cầu đăng nhập. Chỉ login, antiforgery và liveness tối giản được anonymous; frontend shell không chứa dữ liệu bí mật.
- AUTH-R02: Admin có quyền Viewer và các thao tác quản trị. Viewer không gọi được API tạo/sửa bài, upload, ghim, taxonomy hoặc quản lý tài khoản, dù tự sửa request.
- AUTH-R03: LoginName chuẩn hóa trim/case, duy nhất; không tự suy ra domain email được phép. DisplayName ≤100 ký tự, LoginName ≤254. D-02 cần rà lại.
- AUTH-R04: Dùng cơ chế hash/xác thực của thư viện chuẩn; không tự lưu password/temporary password trong bảng nghiệp vụ. Mật khẩu tạm 24 giờ, chỉ được dùng để đổi mật khẩu; hết hạn cần Admin reset. Policy D-02 áp dụng cả Admin.
- AUTH-R05: Sai đăng nhập báo chung, không phân biệt email tồn tại, tài khoản khóa hay password sai. Mặc định 5 lần sai/account trong 15 phút dẫn đến khóa đăng nhập 15 phút; giới hạn theo IP thêm 20 lần/phút. Trả 429 khi throttle; tránh lộ account qua response.
- AUTH-R06: Khóa quản trị (IsActive=false) khác khóa tạm do sai password. Mở khóa quản trị không tự khôi phục session cũ. Request tiếp theo sau revoke/khóa/reset/logout phải bị từ chối; không chỉ kiểm security stamp theo chu kỳ dài.
- AUTH-R07: Session server-side, cookie Secure/HttpOnly/SameSite=Lax; idle 30 phút/absolute 8 giờ theo D-02. Kiểm active/security version/session còn hiệu lực mỗi request có quyền, gồm tải file. Không lưu access token/password ở localStorage.
- AUTH-R08: Bảo vệ CSRF cho mọi request thay đổi trạng thái dùng cookie, kể cả login/logout/upload; CORS không mở wildcard credential. API trả JSON 401/403, không redirect HTML.
- AUTH-R09: Chỉ Admin tạo tài khoản. Mỗi tài khoản được gán đúng một vai trò từ Roles qua UserRoles. Role bắt buộc là Viewer hoặc Admin; thiếu hoặc sai trả 422. PATCH thông tin chỉ nhận tên và phiên bản; đổi role sau khi tạo là quyết định riêng. Khóa tài khoản phải giữ ít nhất một Admin hoạt động: tuần tự hóa các yêu cầu khóa Admin trong DB, đếm lại trong cùng giao dịch rồi mới ghi, trả 409 nếu vi phạm. Runbook dành cho khôi phục quyền truy cập khẩn cấp.
- AUTH-R10: Đổi password yêu cầu password hiện tại (kể cả password tạm trong phiên hạn chế), revoke mọi phiên cũ và cấp phiên mới. Không thay LoginName trong MVP; sửa được DisplayName. Ghi log kỹ thuật đã loại credential.
- AUTH-R11: Khi session hết hạn, UI chuyển đăng nhập và giữ đường dẫn nội bộ; nội dung đang soạn không được âm thầm gửi lại dưới user khác. Xóa cache dữ liệu nhạy cảm khi logout/chuyển user.

## Ma trận quyền

| Tác vụ | Anonymous | Viewer | Admin |
| --- | --- | --- | --- |
| Đăng nhập | Có | Không cần | Không cần |
| Đọc/search bài published, xem thông báo | Không | Có | Có |
| Đọc nháp/lịch sử | Không | Không | Có |
| Upload/tạo/sửa/xuất bản/ghim/taxonomy | Không | Không | Có |
| Quản lý tài khoản | Không | Không | Có |
| Đổi password chính mình / logout | Không | Có | Có |

Session MustChangePassword không nhận quyền đọc theo bảng trên cho đến khi đổi xong.

## Trạng thái UI và lỗi

Login có loading chống submit lặp, lỗi chung và trạng thái throttle; không tự retry password. Quản lý tài khoản có danh sách/phân trang/tìm LoginName hoặc DisplayName, lọc active/locked; mật khẩu tạm chỉ ở kết quả thao tác thành công và được bỏ khỏi state khi đóng. Có cảnh báo cần giao mật khẩu qua kênh phù hợp. Nếu request tạo/reset timeout, không tự phát lại: kiểm tra danh sách tài khoản, dùng reset rõ ràng nếu không còn bản mật khẩu tạm.

## Nghiệm thu

| ID | Tình huống | Kỳ vọng |
| --- | --- | --- |
| AUTH-AC01 | Admin tạo email trùng khác hoa/thường | 409, không có account thứ hai |
| AUTH-AC02 | Viewer login bằng password tạm | Chỉ đổi password được; API bài trả 403 password_change_required |
| AUTH-AC03 | Admin khóa Viewer đang có phiên | Request kế tiếp, gồm download file, trả 401 |
| AUTH-AC04 | Viewer gọi API publish/upload/manage user | 403, không có thay đổi |
| AUTH-AC05 | Anonymous đoán mã bài/file | 401, không nhận dữ liệu |
| AUTH-AC06 | Thiếu/sai CSRF trên request ghi | Bị từ chối; không có side effect |
| AUTH-AC07 | Reset password | Phiên/password tạm cũ vô hiệu; password mới không có trong audit/log |
| AUTH-AC08 | Cookie cũ sau logout hoặc idle/absolute timeout | Bị từ chối; UI dẫn về login |
| AUTH-AC09 | Đăng nhập với returnUrl ngoài hệ thống | Không chuyển ra ngoài; về trang chủ |
| AUTH-AC10 | Session đổi user | Không thấy cache bài nháp/tài khoản của user trước |
| AUTH-AC11 | Admin chọn và xác nhận lần lượt Viewer và Admin; bỏ trống hoặc gửi role lạ | Hai tài khoản nhận đúng quyền sau đổi mật khẩu; thiếu/sai role trả 422, không tạo tài khoản |
| AUTH-AC12 | Hai Admin đồng thời khóa nhau | Còn ít nhất một Admin hoạt động; yêu cầu vi phạm trả 409 |

## Phụ thuộc và mở rộng

Tách UserId nội bộ khỏi ExternalSubject để SSO không buộc đổi liên kết người xuất bản. Không xây connector SSO trước khi D-14 rõ. Kiểm tra policy thư viện theo [Identity configuration](https://learn.microsoft.com/aspnet/core/security/authentication/identity-configuration) và [antiforgery](https://learn.microsoft.com/aspnet/core/security/anti-request-forgery); các con số ở đây là policy đề xuất, không khẳng định là mặc định framework.
