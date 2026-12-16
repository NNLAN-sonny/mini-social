# Sổ quyết định, giả định và blocker

Trạng thái cập nhật: 15/12/2026. Người rà nghiệp vụ: chủ dự án. Người rà hạ tầng: chủ dự án chỉ định sau. Chưa quyết định nào dưới đây được coi là đã duyệt chỉ vì được đưa vào spec.

## Bảng cần rà lại

| ID | Trạng thái | Điểm chưa rõ | Giả thuyết/phương án làm việc | Chặn giai đoạn nào / điều kiện mở khóa |
| --- | --- | --- | --- | --- |
| D-01 | ASSUMPTION | Tự đăng nhập hay SSO? | MVP tài khoản riêng bằng ASP.NET Core Identity, không đăng ký công khai; có adapter danh tính để tích hợp sau | Rà với người quản trị website trước production; nếu có SSO phù hợp thì thay luồng local và cập nhật AUTH/API |
| D-02 | ASSUMPTION | Định danh tài khoản, mật khẩu, phiên | LoginName là email công ty, không gửi email trong MVP; mật khẩu 12–128 ký tự, session idle 30 phút/absolute 8 giờ; reset bằng mật khẩu tạm một lần | Rà chính sách công ty trước production; không chặn code local |
| D-03 | ASSUMPTION | Giới hạn nhập và phạm vi metadata | Tiêu đề ≤200 ký tự; mỗi phần rich text ≤200 KiB UTF-8; mô tả/phương án đều có chữ nhìn thấy (chú thích cũng tính). Metadata tùy chọn | Rà với Admin bằng bài mẫu; cho lưu nháp thiếu trường, chỉ kiểm đủ khi publish |
| D-04 | ASSUMPTION | Đồng biên soạn và lịch sử | Một draft hiện hành/bài; optimistic concurrency; published revision bất biến; không có hard delete qua UI | Rà nhu cầu nhiều Admin; không chặn triển khai mô hình hiện tại |
| D-05 | BLOCKED | Chưa chọn rich-text editor và định dạng nhập/xuất | Canonical ở server là HTML được sanitize và plain text được trích xuất; editor cần hỗ trợ hai vùng, ảnh, tệp, undo và license phù hợp | Chặn chốt thư viện editor; mở khi POC hai editor/ảnh và kiểm tra license xong. Có thể làm UI prototype trước |
| D-06 | ASSUMPTION | Loại và kích thước tệp | 20 MiB/tệp, 20 tệp và tổng 100 MiB/revision; JPEG/PNG/WebP/PDF/TXT/LOG/CSV/DOCX/XLSX; không ZIP/video/macro/SVG/HTML | Rà dữ liệu thực, dung lượng proxy và storage; chặn chấp nhận tệp ngoài allowlist, không chặn MVP theo danh sách này |
| D-07 | ASSUMPTION | Giữ bài, revision và tệp bao lâu? | Giữ bài/revision cùng tệp đã được tham chiếu, không tự xóa; dọn upload mồ côi sau 24 giờ. Khởi đầu chưa có tính năng xóa vĩnh viễn | Rà ngân sách/quy định lưu trữ trước production; mọi purge dữ liệu tham chiếu bị chặn cho tới khi có chính sách |
| D-08 | ASSUMPTION | Chi tiết ghim/thông báo | Active/resolved + IsPinned; nhiều bài ghim, một thông báo active/bài; bỏ ghim không nghĩa resolved; title/summary mặc định từ bài | Rà với chủ dự án; không thêm form bắt buộc khi ghim |
| D-09 | ASSUMPTION | Phân loại và phiên bản sản phẩm | Product/Module/Tag tùy chọn; phiên bản là mô tả tự do, không so khoảng version tự động; aliases do Admin quản lý, mở rộng một bước | Rà số sản phẩm và cách phát hành; không chặn bài thiếu metadata |
| D-10 | BLOCKED | Model semantic tiếng Việt, vị trí chạy, chi phí và dữ liệu được gửi ra ngoài | Hybrid lexical + semantic là ứng viên ưu tiên để thử. Local trước với dữ liệu mẫu; API ngoài chỉ dùng dữ liệu thật sau khi chính sách được xác nhận | Chặn chốt model/provider và production semantic; mở bằng benchmark + chính sách dữ liệu + chi phí. Không được coi lexical đơn thuần đã đáp ứng ca không trùng keyword |
| D-11 | BLOCKED | Chưa có corpus/câu hỏi thực và baseline hỗ trợ | Thu 20–30 bài để spike; ít nhất 100 truy vấn gán nhãn để nghiệm thu, tách tuning/holdout theo acceptance-plan | Chặn tuyên bố chất lượng tìm kiếm và nghiệm thu nghiệp vụ; dữ liệu giả chỉ đủ kiểm tra chức năng |
| D-12 | BLOCKED | SQL Server version/edition, Full-Text, OS và runtime | Dùng SQL Server + EF Core; kiểm tra thành phần full-text/ngôn ngữ trên instance; chưa dùng tính năng vector chỉ có trên phiên bản mới | Chặn chốt migration phụ thuộc phiên bản và chạy production; mở khi có inventory + smoke test. Không ép nâng cấp database |
| D-13 | BLOCKED | Server/NAS/domain/TLS, nơi backup và ngân sách | Một ASP.NET Core app phục vụ React tĩnh và /api trên cùng origin, SQL Server và private file storage; ưu tiên máy sẵn có | Chặn triển khai Internet và phê chuẩn chi phí; mở khi có cấu hình, sizing và TCO; có thể code local |
| D-14 | BLOCKED | Công nghệ và cơ chế đăng nhập website hiện tại | Thêm menu dẫn sang ứng dụng, không iframe/không tin userId từ URL; chưa hứa SSO hay nhúng trực tiếp | Chặn tích hợp trực tiếp/SSO; menu-link có thể làm sau khi biết URL và người quản trị cho phép cập nhật website |
| D-15 | BLOCKED | Ai vận hành, mục tiêu phục hồi có phù hợp? | Backup hằng ngày, RPO ≤24h, RTO ≤1 ngày làm việc; có bản ngoài máy chạy; test restore DB + file | Chặn phát hành production nếu chưa có người phụ trách và bản phục hồi thử; không chặn code |
| D-16 | ASSUMPTION | Quyền xem/thời hạn log truy vấn | Admin xem, không lưu userId/IP trong search events; query chuẩn hóa vẫn có thể nhạy cảm, giữ tối đa 90 ngày; audit quản trị giữ 365 ngày | Rà chính sách trước production; không ghi password/token/HTML bài/file vào log |
| D-17 | ASSUMPTION | Thiết bị/trình duyệt | Desktop Chrome/Edge hai bản stable gần nhất tại thời điểm QA; responsive tối thiểu 360px; ngôn ngữ UI tiếng Việt | Rà thiết bị thực; không bao gồm offline/PWA hoặc app mobile native |
| D-18 | ASSUMPTION | Ai xác minh nội dung và bao lâu rà lại? | Admin tự xác nhận khi publish, lưu VerifiedBy/At; chỉnh bản nháp không đổi ngày xác minh; nhắc bằng badge sau 90 ngày | Rà chủ nội dung; không tự gắn “đã xác minh” chỉ vì autosave/lượt xem |
| D-19 | BLOCKED | Cơ chế scan file và công cụ vận hành | Upload vào quarantine; chỉ Ready sau kiểm tra/scan; thử local bằng fixture an toàn, production fail closed nếu scan không hoạt động | Chặn bật upload thật ở production; mở bằng chọn giải pháp scan, thử file mẫu và quy trình xử lý. Không bắt buộc một nhà cung cấp |
| D-20 | ASSUMPTION | Domain và base path | Thiết kế relative URL + cấu hình base path; ưu tiên domain riêng cùng-origin API; route sâu phải reload được | Khảo sát D-13/D-14 trước chốt hosting; không hardcode /knowledge trong code |
| D-21 | BLOCKED | Phương án khi instance không có full-text | Spike token/postings có index hoặc bổ sung full-text nếu phù hợp; UI/API search giữ contract | Chặn chốt lexical implementation, mở sau D-12 và benchmark; không thay bằng quét LIKE toàn bài như phương án production mặc định |
| D-22 | ASSUMPTION | Ngưỡng tốc độ/tải và giới hạn semantic | Target 10.000 bài, 20 request tìm đồng thời; lexical p95 ≤500ms, hybrid p95 ≤1.500ms; UI hybrid ≤2.500ms trên mạng test ghi rõ; semantic timeout 1 giây rồi fallback | Cần đo và rà với budget. Hybrid không bị ép đạt ngưỡng lexical cũ; thay đổi ngưỡng phải được ghi trước nghiệm thu |

## Cách xử lý khi giả định bị bác bỏ

Ghi lựa chọn thay thế, lý do, người quyết định, ngày; tìm D-xx trong toàn bộ spec để sửa requirement, contract, model và AC liên quan. Không làm mất lịch sử quyết định. Tới thời điểm này chưa có quyết định REJECTED.

## Điều kiện để bắt đầu và kết thúc

- Bắt đầu thiết kế/prototype ngay bằng các ASSUMPTION, dùng dữ liệu giả khi quyền sử dụng dữ liệu thật chưa rõ.
- Triển khai local cần có tooling và SQL Server thử nghiệm; các version/thư viện vẫn phải được xác nhận bằng inventory.
- Không chờ D-13/D-14 mới viết được spec hoặc logic nghiệp vụ.
- Không nghiệm thu tìm kiếm non-tech nếu D-10/D-11 chưa có bằng chứng, và không mở production nếu các blocker production D-12/D-13/D-15/D-19 chưa xử lý.
- Một dịch vụ semantic bị lỗi tạm thời có fallback là vận hành suy giảm; chủ động bỏ semantic khi nó là điều kiện đạt chất lượng cần quyết định lại phạm vi, không tự coi như tương đương.
