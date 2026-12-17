# Kế hoạch kiểm thử và nghiệm thu

Trạng thái: chưa chạy. Không có test pass chỉ vì đã viết scenario. Mỗi kết quả phải ghi commit/build, môi trường, dữ liệu, thời điểm, cách chạy và bằng chứng. Requirement chi tiết/AC ở từng feature spec là nguồn chính.

## Mức kiểm tra

| Mức | Kiểm gì | Không dùng thay cho |
| --- | --- | --- |
| Unit có chọn lọc | Parser #code, normalization đ/d/Unicode, alias bounded expansion, cursor/version và pure ranking | SQL constraint, quyền endpoint, chất lượng semantic thực |
| Integration SQL thật | Unique code, RowVersion, revision pointer, auth/session, file refs/GC, publish/outbox/receipt và notice concurrency | Trải nghiệm non-tech và tốc độ production |
| API contract | JSON/status, role/CSRF, idempotency, validation/error, không rò draft/file | Tính dễ dùng trên trình duyệt |
| Browser smoke | Login/đổi password, tạo bài hai phần, upload/publish, #code, search, pin/resolve, deep link | Đánh giá toàn corpus hoặc kiểm restore |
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
| Tìm kiếm | SEARCH-R01–R20 | SEARCH-AC01–AC12 + quality gates | Benchmark/API/race index/fallback/load |
| Ghim sự cố | NOTICE-R01–R11 | NOTICE-AC01–AC08 | Pin retry/concurrency/archive + homepage |
| Metadata | META-R01–R10 | META-AC01–AC07 | Optional fields, FK, inactive, alias scope |
| Tích hợp/vận hành | OPS-R01–R19 | OPS-AC01–AC07 | Deploy/health/backup/restore/runbook/TCO |

## Bộ dữ liệu chức năng tối thiểu

- Hai Admin tạo hai bài song song; hai Admin publish cùng nháp; replay cùng key sau commit. Kiểm mã, tác giả, số revision/job, người publish và phản hồi 409.
- Admin hoạt động, Viewer thường, Viewer disabled, Viewer must-change-password, session hết hạn/revoked.
- Article published 123, published có draft mới, draft chưa public, archived từng public, archived draft chưa public, bài có replacement, bài thiếu metadata.
- Hai sản phẩm có cùng mã lỗi; alias global và product-scoped; product/tag inactive đang được dùng.
- Ảnh raster hợp lệ, PDF/TXT hợp lệ, fake PNG, HTML/SVG bị cấm, file quá quota, file pending/rejected, file ở history và staged GC.
- Nhiều notice active/pinned/unpinned/resolved, bài bị archive trong lúc notice list/search đang xử lý.
- Dữ liệu mẫu không chứa credential hoặc thông tin khách hàng thật khi quyền dùng chưa được xác nhận.

## Benchmark tìm kiếm — BLOCKED D-10/D-11

1. Spike ban đầu với 20–30 bài thực hoặc nội dung đã loại dữ liệu nhạy cảm để so lexical/hybrid, không dùng spike này làm kết quả nghiệm thu cuối.
2. Tối thiểu 100 truy vấn do sales/triển khai viết trước khi đọc title, có đủ nhóm: đúng từ, khác từ, không dấu, lỗi gõ/viết tắt, mã lỗi, số dễ nhầm mã bài, mơ hồ và không có bài phù hợp. Một truy vấn có thể thuộc nhiều nhóm.
3. Chia tuning 40% / holdout 60%, ghi split trước tuning. Holdout có ≥20 truy vấn khác từ đủ dấu hiệu và ≥10 negative; thiếu nhóm thì bổ sung dataset vượt 100 chứ không giảm nhóm. Không tạo toàn bộ truy vấn bằng AI từ chính bài.
4. Người hiểu sản phẩm gán danh sách bài phù hợp/điều kiện áp dụng; ambiguous được gán nhiều bài hoặc nhãn cần bổ sung thông tin. Nếu nhận diện được nhiều nguyên nhân, không ép một đáp án duy nhất.
5. So sánh A=lexical+aliases, B=A+semantic, C=B+reranker nếu cần trên cùng corpus/split. Không tune trên holdout; sau nhiều lần xem holdout phải tạo tập đánh giá mới trước tuyên bố cải thiện.

### Chỉ số và mục tiêu đề xuất

- Hit@5 = số truy vấn answerable có ít nhất một bài đúng trong top5 / tổng answerable. Target ≥90% tổng và ≥90% riêng nhóm khác từ trên holdout; báo cả tử/mẫu để tránh che tập quá nhỏ.
- MRR@5 = trung bình nghịch đảo vị trí bài đúng đầu trong top5, không có thì 0. Báo để so phương án, chưa đặt ngưỡng cứng khi chưa có baseline.
- Nhóm exact error code kèm product: bài liên quan mã chính xác đứng trước bài chỉ gần giống. Không áp dụng yêu cầu top1 một bài nếu nhiều bài cùng mã đều có điều kiện hợp lệ.
- Nhóm negative/mơ hồ: báo tỷ lệ kết quả dễ gây hiểu nhầm do người đánh giá chấm; target 0 trường hợp UI khẳng định đã tìm đúng nguyên nhân/cách xử lý khi chưa đủ căn cứ. Không hứa semantic biết chắc corpus không có đáp án.
- Đo latency và chi phí/1.000 query, chi phí tạo/reindex 1.000 bài, RAM/CPU/worker backlog. Không gọi “rẻ” nếu chưa có số liệu và budget D-13.
- Nếu B không đạt nhóm khác từ, tìm nguyên nhân coverage/content/model/retrieval. Có thể bổ sung mô tả triệu chứng có căn cứ, đổi model hoặc pipeline rồi kiểm lại. Không mặc định thêm chatbot.

## Kiểm hiệu năng — target ASSUMPTION D-22

- Corpus pilot thật, dưới 50 bài năm đầu với độ dài/file metadata/chunk theo corpus đã đo; có report kích thước index/dimension và máy test.
- 20 request search đồng thời, test chạy đủ ≥1.000 request/mode, không chỉ query lặp cache hit; ghi tỷ lệ cold/warm và query mix.
- Lexical p95 ≤500ms; hybrid p95 ≤1.500ms; UI hybrid nhận kết quả ≤2.500ms trên mạng đã mô tả. Nếu chưa đo UI/network thì chỉ báo API, không suy ra trải nghiệm tổng.
- Publish-to-lexical visibility target ≤60 giây; semantic target ≤5 phút khi model bình thường và queue thấp (giả định cần rà D-22). Backlog/degraded phải nhìn thấy, tra code ngay sau publish vẫn được.
- Archive/revoke có hiệu lực request mới sau commit dù index còn cũ; đây là yêu cầu đúng quyền, không nới theo target delay index.
- Kiểm semantic timeout 1s/reranker timeout và storage scan pending không làm hệ thống giả thành success đầy đủ.

## Fault và security cases bắt buộc

CSRF; XSS qua rich text/query/filename; đoán ID draft/file; session revoked; cross-article attachment; concurrent publish/pin/save; worker cũ sau publish mới; storage full/partial upload; scan unavailable; backup thiếu blob; cursor stale; timeout sau mutation rồi retry. Test trên môi trường được kiểm soát, không thử phá website công ty đang chạy.

## Definition of Done cho từng lát

Spec/contract/schema nhất quán; requirement liên quan có acceptance chạy được; kiểm phù hợp đã chạy và ghi kết quả; demo luồng nghiệp vụ; blocker liên quan đã resolved hoặc được ghi rõ là phần chưa hoàn thành. Không đánh dấu production-ready khi chỉ chạy mock identity/storage/search.

## Điều kiện phát hành

- Chức năng CONFIRMED chạy end-to-end với PostgreSQL thật và data phù hợp; không có lỗi rò quyền/draft/file chưa xử lý.
- D-10/D-11 có bằng chứng đạt chất lượng search; nếu cần thay phạm vi phải có quyết định của chủ dự án, không lấy fallback làm bằng chứng tương đương.
- D-12/D-13/D-15/D-19 giải quyết; D-01/D-02/D-06/D-07 được rà trước dữ liệu thật.
- Có domain/TLS, budget, người vận hành, backup/restore đã chạy và runbook; không còn secret trong repo/frontend.
- Pilot đề xuất 5–10 sales/triển khai trong một tuần làm việc, đo thời gian tìm và số lần phải hỏi kỹ thuật so baseline tương đương; đây là kế hoạch cần xác nhận, không tự tạo lịch hay mời người tham gia.
- Chủ dự án xem báo cáo acceptance và các ASSUMPTION còn lại để quyết định phát hành. Đây là bước nghiệm thu dự án dự kiến, không phải yêu cầu xin phép dừng việc viết spec.
