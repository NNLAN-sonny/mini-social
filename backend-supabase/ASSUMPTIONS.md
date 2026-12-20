# Các điểm chuyển đổi cần theo dõi

| Quyết định | Lý do | Luồng ảnh hưởng |
| --- | --- | --- |
| Supabase mặc định, .NET giữ riêng | Người dùng đã chọn chuyển backend cho bản dùng thử | Tất cả API; không fallback ngầm |
| Token chỉ trong bộ nhớ | Frontend GitHub Pages không có application server đặt cookie HttpOnly | Reload cần đăng nhập lại |
| Tệp demo kiểm định dạng và kích thước; chưa antivirus | Người dùng yêu cầu dùng thử đủ upload/publish/download, không cảnh báo antivirus trên UI ngày 19/12/2026 | Tệp Ready có safeReasonCode=demo_validation_only; ảnh và file private |
| Allowlist PDF/DOCX/TXT/JPG/JPEG/PNG/WebP | Theo phạm vi mới của người dùng; “docs” được hiểu DOCX theo spec, không phải định dạng DOC nhị phân cũ | Upload; tối đa 20 MiB |
| Dùng ảnh gốc, chưa sinh thumbnail | Không thêm thư viện xử lý raster khi chưa được duyệt | Xem ảnh; thumbnail riêng trả 404 nếu không có |
| Auth Admin API và SQL là hai giao dịch | Không sửa trực tiếp hash bảng auth.users trong ứng dụng | Create có bù trừ; reset revoke trước khi đổi Auth; lỗi đồng bộ cần thao tác lại chủ động |
| Chưa chuyển dữ liệu/hash/session .NET | Chuyển code không đồng nghĩa nhập database cũ hoặc cấp lại mật khẩu hàng loạt | Data migration riêng |
| SQL kiểm trên PostgreSQL 18 với fixture Auth/Storage | Máy có PostgreSQL 18, Docker chưa chạy; không dùng cloud làm môi trường thử | Cần kiểm cloud PostgreSQL 17/GoTrue/Storage sau deploy |
| Lockout và giới hạn Auth do Supabase quản lý | Chưa port bộ đếm lỗi đăng nhập .NET; không tuyên bố tương đương production | Đăng nhập/rate limits |

Không sửa docs/. Khác biệt tệp demo được ghi thêm tại demo/ASSUMPTIONS.md.