# Kế hoạch kiểm thử và nghiệm thu

Trạng thái: chưa chạy. Không có test pass chỉ vì đã viết scenario. Mỗi kết quả phải ghi commit/build, môi trường, dữ liệu, thời điểm, cách chạy và bằng chứng. Requirement chi tiết/AC ở từng feature spec là nguồn chính.

## Mức kiểm tra

| Mức | Kiểm gì | Không dùng thay cho |
| --- | --- | --- |
| Unit có chọn lọc | Parser #code, normalization đ/d/Unicode, alias bounded expansion, cursor/version và pure ranking | SQL constraint, quyền endpoint, chất lượng semantic thực |
| Integration SQL thật | Unique code, RowVersion, revision pointer, auth/session, file refs/GC, publish/receipt và pin concurrency | Trải nghiệm non-tech và tốc độ production |
| API contract | JSON/status, role/CSRF, idempotency, validation/error, không rò draft/file | Tính dễ dùng trên trình duyệt |
| Browser smoke | Login/đổi password, tạo bài hai phần, upload/publish, #code, search, pin/unpin, deep link | Đánh giá toàn corpus hoặc kiểm restore |
| Search benchmark | Khả năng retrieve/rank bằng câu hỏi thực | Đảm bảo từng phương án xử lý trong bài đúng kỹ thuật |
| Restore/load/security checks | Dữ liệu DB+file, performance và các abuse case cụ thể | Chứng nhận compliance hoặc SLA chưa chốt |

Không viết test chỉ để sao chép implementation. Tập trung invariant, rò quyền, lỗi đồng thời và luồng tạo giá trị.

## Ma trận truy vết

| Chức năng | Requirement | Acceptance | Bằng chứng cần |
| --- | --- | --- | --- |
| Mã bài | CODE-R01–R08 | CODE-AC01–AC10 | SQL concurrent insert, UI lookup, code không đổi |
| Tài khoản/quyền | AUTH-R01–R11 | AUTH-AC01–AC12 | API integration/session/CSRF, browser login |
| Soạn/publish/history | ART-R01–R13 | ART-AC01–AC13 | SQL transaction, stale write, hai editor, sanitize |
| Tệp | FILE-R01–R12 | FILE-AC01–AC10 | Fake MIME/quota/quarantine/GC race/restore |
| Người đọc | READ-R01–R12 | READ-AC01–AC08 | Browser desktop/mobile width/deep link/errors |
| Tìm kiếm | SEARCH-R01–R08 | SEARCH-AC01–AC06 | Seed, xếp hạng, lỗi gõ, kết hợp bộ lọc và quyền |
| Ghim sự cố | NOTICE-R01–R11 | NOTICE-AC01–AC08 | Pin retry/concurrency/archive + homepage |
| Metadata | META-R01–R10 | META-AC01–AC07 | Optional fields, FK, inactive, alias scope |
| Tích hợp/vận hành | OPS-R01–R19 | OPS-AC01–AC07 | Deploy/health/backup/restore/runbook/TCO |

## Bộ dữ liệu chức năng tối thiểu

- Hai Admin tạo hai bài song song; hai Admin publish cùng nháp; replay cùng key sau commit. Kiểm mã, số revision, người publish và phản hồi 409.
- Admin hoạt động, Viewer thường, Viewer disabled, Viewer must-change-password, session hết hạn/revoked.
- Article published 123, published có draft mới, draft chưa public, archived từng public, archived draft chưa public, bài có replacement, bài thiếu metadata.
- Hai sản phẩm có cùng mã lỗi; alias global và product-scoped; product/tag inactive đang được dùng.
- Ảnh raster hợp lệ, PDF/TXT hợp lệ, fake PNG, HTML/SVG bị cấm, file quá quota, file pending/rejected, file ở history và staged GC.
- Năm bài đang ghim, một bài vừa bỏ ghim, một bài bị archive trong lúc đọc danh sách ghim hoặc tìm kiếm.
- Dữ liệu mẫu không chứa credential hoặc thông tin khách hàng thật khi quyền dùng chưa được xác nhận.

## Nghiệm thu search MVP

Chạy SEARCH-AC01–AC06 trong [feature 006](006-search.md) trên PostgreSQL local và seed, gồm hai người xuất bản cùng tên hiển thị nhưng khác ID, các revision khác ngày và bài archived. Kiểm mã chính xác, chuẩn hóa, fuzzy nhẹ, thứ tự ba trường, khoảng ngày và bộ lọc kết hợp. Phân biệt 200 rỗng, 422 và 503. Có thể đo p95 mục tiêu 500 ms ở 20 request đồng thời, ghi rõ máy và corpus.

Sau MVP, thu câu hỏi thực tế và gán nhãn trước khi so phiên bản lexical với embedding local. Kết quả thử nghiệm đó không chặn nghiệm thu local.

## Fault và security cases bắt buộc

CSRF; XSS qua rich text/query/filename; đoán ID draft/file; session revoked; cross-article attachment; concurrent publish/pin/save; worker cũ sau publish mới; storage full/partial upload; scan unavailable; backup thiếu blob; cursor stale; timeout sau mutation rồi retry. Test trên môi trường được kiểm soát, không thử phá website công ty đang chạy.

## Definition of Done cho từng lát

Spec/contract/schema nhất quán; requirement liên quan có acceptance chạy được; kiểm phù hợp đã chạy và ghi kết quả; demo luồng nghiệp vụ; blocker liên quan đã resolved hoặc được ghi rõ là phần chưa hoàn thành. Không đánh dấu production-ready khi chỉ chạy mock identity/storage/search.

## Điều kiện phát hành

- Chức năng CONFIRMED chạy end-to-end với PostgreSQL thật và data phù hợp; không có lỗi rò quyền/draft/file chưa xử lý.
- Các ca tra cứu bằng mã, từ khóa, fuzzy và bộ lọc đạt theo feature 006.
- D-12/D-13/D-15/D-19 giải quyết; D-01/D-02/D-06/D-07 được rà trước dữ liệu thật.
- Có domain/TLS, budget, người vận hành, backup/restore đã chạy và runbook; không còn secret trong repo/frontend.
- Pilot đề xuất 5–10 sales/triển khai trong một tuần làm việc, đo thời gian tìm và số lần phải hỏi kỹ thuật so baseline tương đương; đây là kế hoạch cần xác nhận, không tự tạo lịch hay mời người tham gia.
- Chủ dự án xem báo cáo acceptance và các ASSUMPTION còn lại để quyết định phát hành. Đây là bước nghiệm thu dự án dự kiến, không phải yêu cầu xin phép dừng việc viết spec.
