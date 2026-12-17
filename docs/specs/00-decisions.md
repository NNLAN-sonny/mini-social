# Sổ quyết định, giả định và blocker

Trạng thái cập nhật: 17/12/2026. Người rà nghiệp vụ: chủ dự án. Người rà hạ tầng: chủ dự án chỉ định sau. Chưa quyết định nào dưới đây được coi là đã duyệt chỉ vì được đưa vào spec.

## Quyết định đã duyệt

**D-23 · CONFIRMED · 17/12/2026.** Chủ dự án chọn PA2 cho MVP. Toàn kho dùng một dãy mã số dương. DB cấp mã bằng sequence khi tạo nháp đầu tiên và bảo đảm duy nhất bằng UNIQUE. Chấp nhận khoảng trống giữa các mã. [Quy tắc và ca nghiệm thu](001-article-code.md#hai-phương-án-cấp-mã)

**D-24 · CONFIRMED.** Người xem chỉ đọc nội dung của revision công khai hiện hành trên bài đang published. Mỗi yêu cầu tải tệp hoặc thumbnail phải xác minh tệp Ready và có tham chiếu trong revision công khai hiện hành của bài sở hữu tệp. Tìm kiếm cũng kiểm lại cùng điều kiện trước khi trả kết quả. [Quy tắc kiến trúc](architecture.md#quy-tắc-đọc-phiên-bản-công-khai)

**D-25 · CONFIRMED.** Bài công khai hiển thị Admin đã xuất bản thành công phiên bản hiện hành và thời điểm xuất bản. Màn quản trị có thể hiển thị người tạo và người cập nhật nháp để hỗ trợ biên tập.

## Bảng cần rà lại

| ID | Trạng thái | Điểm chưa rõ | Giả thuyết/phương án làm việc | Chặn giai đoạn nào / điều kiện mở khóa |
| --- | --- | --- | --- | --- |
| D-01 | ASSUMPTION | Tự đăng nhập hay SSO? | MVP tài khoản riêng bằng ASP.NET Core Identity, không đăng ký công khai; có adapter danh tính để tích hợp sau | Rà với người quản trị website trước production; nếu có SSO phù hợp thì thay luồng local và cập nhật AUTH/API |
| D-02 | ASSUMPTION | Định danh tài khoản, mật khẩu, phiên | LoginName là email công ty, không gửi email trong MVP; mật khẩu 12–128 ký tự, session idle 30 phút/absolute 8 giờ; reset bằng mật khẩu tạm một lần | Rà chính sách công ty trước production; không chặn code local |
| D-03 | ASSUMPTION | Giới hạn nhập và phạm vi metadata | Tiêu đề ≤200 ký tự; mỗi phần rich text ≤200 KiB UTF-8; mô tả/phương án đều có chữ nhìn thấy (chú thích cũng tính). Metadata tùy chọn | Rà với Admin bằng bài mẫu; cho lưu nháp thiếu trường, chỉ kiểm đủ khi publish |
| D-04 | ASSUMPTION | Đồng biên soạn và lịch sử | Một draft hiện hành/bài; optimistic concurrency; published revision bất biến; không có hard delete qua UI | Rà nhu cầu nhiều Admin; không chặn triển khai mô hình hiện tại |
| D-05 | THIẾT KẾ MVP | Định dạng nội dung | Tiptap JSON có phiên bản, lưu JSONB từng vùng và plain text do server trích | Thử round-trip bài thật, lịch sử và link/tệp trước khi khóa schema |
| D-06 | ASSUMPTION | Loại và kích thước tệp | 20 MiB/tệp, 20 tệp và tổng 100 MiB/revision; JPEG/PNG/WebP/PDF/TXT/LOG/CSV/DOCX/XLSX; không ZIP/video/macro/SVG/HTML | Rà dữ liệu thực, dung lượng proxy và storage; chặn chấp nhận tệp ngoài allowlist, không chặn MVP theo danh sách này |
| D-07 | ASSUMPTION | Giữ bài, revision và tệp bao lâu? | Giữ bài/revision cùng tệp đã được tham chiếu, không tự xóa; dọn upload mồ côi sau 24 giờ. Khởi đầu chưa có tính năng xóa vĩnh viễn | Rà ngân sách/quy định lưu trữ trước production; mọi purge dữ liệu tham chiếu bị chặn cho tới khi có chính sách |
| D-08 | ASSUMPTION | Chi tiết ghim/thông báo | Active/resolved + IsPinned; nhiều bài ghim, một thông báo active/bài; bỏ ghim không nghĩa resolved; title/summary mặc định từ bài | Rà với chủ dự án; không thêm form bắt buộc khi ghim |
| D-09 | ASSUMPTION | Phân loại và phiên bản sản phẩm | Product/Module/Tag tùy chọn; phiên bản là mô tả tự do, không so khoảng version tự động; aliases do Admin quản lý, mở rộng một bước | Rà số sản phẩm và cách phát hành; không chặn bài thiếu metadata |
| D-10 | BLOCKED | Model tiếng Việt nội bộ | So lexical với hybrid nội bộ; chọn model, license, phần cứng theo benchmark | Chặn nghiệm thu chất lượng cho tới khi đo trên holdout |
| D-11 | BLOCKED | Đã có bài thật; cần câu hỏi và nhãn | Mục tiêu 20–30 bài cho thử nghiệm, ít nhất 100 câu hỏi gán nhãn để nghiệm thu | Chủ nội dung duyệt nhãn và tập holdout |
| D-12 | BLOCKED | Phiên bản PostgreSQL, Npgsql, runtime và máy chạy | PostgreSQL là lựa chọn kỹ thuật MVP; xác nhận phiên bản được hỗ trợ và khả năng vận hành | Chạy thử migration, backup và restore trên môi trường đích |
| D-13 | BLOCKED | VM/NAS/TLS/backup và ngân sách | Một app .NET, React cùng origin, PostgreSQL, kho tệp riêng, pilot qua VPN | Chốt hạ tầng và chi phí trước phát hành |
| D-14 | BLOCKED | Công nghệ và cơ chế đăng nhập website hiện tại | Thêm menu dẫn sang ứng dụng, không iframe/không tin userId từ URL; chưa hứa SSO hay nhúng trực tiếp | Chặn tích hợp trực tiếp/SSO; menu-link có thể làm sau khi biết URL và người quản trị cho phép cập nhật website |
| D-15 | BLOCKED | Ai vận hành, mục tiêu phục hồi có phù hợp? | Backup hằng ngày, RPO ≤24h, RTO ≤1 ngày làm việc; có bản ngoài máy chạy; test restore DB + file | Chặn phát hành production nếu chưa có người phụ trách và bản phục hồi thử; không chặn code |
| D-16 | SAU MVP | Chính sách log truy vấn và audit nghiệp vụ | Hoãn thu search events, API và màn hình insights/audit; MVP giữ metadata xuất bản và các trạng thái nghiệp vụ và log kỹ thuật đã loại dữ liệu nhạy cảm | Rà retention nếu mở lại feature 009 |
| D-17 | ASSUMPTION | Thiết bị/trình duyệt | Desktop Chrome/Edge hai bản stable gần nhất tại thời điểm QA; responsive tối thiểu 360px; ngôn ngữ UI tiếng Việt | Rà thiết bị thực; không bao gồm offline/PWA hoặc app mobile native |
| D-18 | ASSUMPTION | Ai xác minh nội dung và bao lâu rà lại? | Admin tự xác nhận khi publish, lưu VerifiedBy/At; chỉnh bản nháp không đổi ngày xác minh; nhắc bằng badge sau 90 ngày | Rà chủ nội dung; không tự gắn “đã xác minh” chỉ vì autosave/lượt xem |
| D-19 | BLOCKED | Cơ chế scan file và công cụ vận hành | Upload vào quarantine; chỉ Ready sau kiểm tra/scan; thử local bằng fixture an toàn, production fail closed nếu scan không hoạt động | Chặn bật upload thật ở production; mở bằng chọn giải pháp scan, thử file mẫu và quy trình xử lý. Không bắt buộc một nhà cung cấp |
| D-20 | ASSUMPTION | Domain và base path | Thiết kế relative URL + cấu hình base path; ưu tiên domain riêng cùng-origin API; route sâu phải reload được | Khảo sát D-13/D-14 trước chốt hosting; không hardcode /knowledge trong code |
| D-21 | THỬ NGHIỆM | Baseline từ khóa tiếng Việt | .NET dựng chỉ mục token/alias từ projection đã xuất bản | Đo cùng bộ câu hỏi với semantic nội bộ |
| D-22 | ASSUMPTION | Ngưỡng tốc độ/tải và giới hạn semantic | Corpus thật của pilot, 20 request tìm đồng thời; lexical p95 ≤500ms, hybrid p95 ≤1.500ms; UI hybrid ≤2.500ms trên mạng test ghi rõ; semantic timeout 1 giây rồi fallback | Cần đo và rà với budget. Hybrid không bị ép đạt ngưỡng lexical cũ; thay đổi ngưỡng phải được ghi trước nghiệm thu |

## Cách xử lý khi giả định bị bác bỏ

Ghi lựa chọn thay thế, lý do, người quyết định, ngày; tìm D-xx trong toàn bộ spec để sửa requirement, contract, model và AC liên quan. Không làm mất lịch sử quyết định. Tới thời điểm này chưa có quyết định REJECTED.

## Điều kiện để bắt đầu và kết thúc

- Bắt đầu thiết kế/prototype ngay bằng các ASSUMPTION, dùng dữ liệu giả khi quyền sử dụng dữ liệu thật chưa rõ.
- Triển khai thử cần PostgreSQL và phiên bản .NET/EF Core/Npgsql tương thích.
- Không chờ D-13/D-14 mới viết được spec hoặc logic nghiệp vụ.
- Không nghiệm thu tìm kiếm non-tech nếu D-10/D-11 chưa có bằng chứng, và không mở production nếu các blocker production D-12/D-13/D-15/D-19 chưa xử lý.
- Một dịch vụ semantic bị lỗi tạm thời có fallback là vận hành suy giảm; chủ động bỏ semantic khi nó là điều kiện đạt chất lượng cần quyết định lại phạm vi, không tự coi như tương đương.
