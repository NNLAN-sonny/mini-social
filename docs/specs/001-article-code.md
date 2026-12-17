# 001 — Tra cứu bài bằng mã ngắn

Trạng thái: DRAFT FOR REVIEW; mở rộng từ ví dụ thực hành thành spec chức năng trong bộ MVP, chưa triển khai/nghiệm thu. CONFIRMED (17/12/2026): PA2, mã số chung tăng dần cho toàn kho. Các chi tiết tra cứu bên dưới là đặc tả để nghiệm thu.
Nguồn yêu cầu: docs/product-spec.md, mục 4.1.
Ngày: 15/12/2026.

## Hai phương án cấp mã

**Đã chọn PA2 cho MVP ngày 17/12/2026.** Mỗi bài có ArticleId nội bộ bất biến và một mã số dương duy nhất trong toàn kho. Cấp mã trong giao dịch tạo bài/nháp đầu tiên để UI có thể upload và lưu nháp theo mã. Xuất bản hoặc phục hồi chỉ tạo phiên bản mới của cùng bài.

| Quyết định | PA1 · Tiền tố tác giả + số riêng | PA2 · Mã số chung |
|---|---|---|
| Ví dụ | Nguyễn Văn A có namespace NVA và các mã NVA-001, NVA-002. Ba chữ số là độ rộng tối thiểu. Đếm lần cấp mã của tác giả, kể cả bài đã lưu trữ. | Bài 123 của A và bài 124 của B. Hiển thị tên tác giả riêng ở thẻ/chi tiết. |
| Tạo mã an toàn | Cấp prefix bất biến duy nhất cho mỗi tác giả; khi trùng chữ đầu, xác nhận biến thể như NVA2, giữ cả khi đổi tên hay khóa tài khoản. Khởi tạo hàng bộ đếm theo AuthorUserId khi cấp prefix. Tăng nguyên tử một hàng theo tác giả và insert bài trong cùng giao dịch. UNIQUE(prefix), UNIQUE(authorUserId, serial) và UNIQUE(articleCode chuẩn hóa). | Dùng sequence tăng, không cycle, cấp tại DB và UNIQUE(ArticleCode). Chấp nhận khoảng trống khi rollback. Hai request tạo bài khác nhau nhận số riêng. Tránh MAX+1, COUNT+1, mutex trong bộ nhớ và khóa toàn bảng. |
| Tác động sử dụng | Nhận ra tác giả từ mã, nhưng cần quy tắc trùng tên. Đổi DTO code sang chuỗi, route và parser nhận #NVA-001, giữ tra số thuần, link /articles/123 và #123 cho mã cũ bằng ánh xạ duy nhất. Khi nhập bài cũ cần chủ nội dung xác nhận tác giả. | Giữ nguyên mã số, link, cú pháp tìm và API hiện tại. Thêm trường tác giả để tra người viết. |

**Lý do chọn PA2.** Mã số chung giữ được link bài và cách tra #123. Tên tác giả được lưu riêng để ghi nhận người viết. PA1 được giữ trong bảng để tham khảo lịch sử quyết định. [PostgreSQL sequence](https://www.postgresql.org/docs/current/functions-sequence.html) · [SQL Server sequence](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-sequence-transact-sql)

**Quy tắc publish áp dụng cho cả hai phương án.** Trong giao dịch ngắn, lấy khóa ghi trên hàng Article (PostgreSQL SELECT FOR UPDATE hoặc SQL Server UPDLOCK trong transaction), đọc lại articleVersion, draftId và draftVersion rồi chuyển nháp thành revision đã đăng. Mọi thao tác sửa/bỏ nháp hoặc thay con trỏ public cùng tuân theo thứ tự khóa bài trước, nháp sau. Khác ArticleId có thể tiến hành song song. Ghi revision, con trỏ, người publish, job index và receipt cùng commit; UNIQUE(articleId, revisionNumber) là ràng buộc cuối. Trùng idempotency key cùng actor, scope và payload trả lại kết quả đã commit trước khi xét stale; key khác trên nháp đã đổi trả 409 để tải lại. Thả khóa lúc commit/rollback, không giữ khóa trong lúc Admin soạn hoặc khi chạy model/scan.

**Ca nghiệm thu bổ sung**

| Tình huống | Kỳ vọng |
|---|---|
| A và B đồng thời tạo hai bài rồi publish | Hai mã riêng, hai bài đúng tác giả, cả hai lần publish thành công. |
| A và B publish cùng nháp bằng hai request riêng | Một revision mới, một job index, người publish đúng phiên thắng; phiên còn lại nhận 409. Retry cùng key sau mất phản hồi nhận lại kết quả cũ. |
| Một Admin tạo hai bài từ hai tab bằng hai yêu cầu độc lập | DB cấp hai mã số khác nhau. Cả hai bài ghi đúng cùng một tác giả. |
| A tạo, B sửa rồi publish, sau đó tài khoản A bị khóa | Bài còn ghi A là tác giả, lịch sử ghi B là người xuất bản. |

## A. SPEC — Cần đạt điều gì?

### Mục tiêu

Admin có thể nói “Em tra mã 123”; Viewer nhập mã và mở đúng hướng dẫn mà không phải nhớ tiêu đề.

### Phạm vi

- Mỗi bài có một mã số cố định do hệ thống cấp.
- Tra chính xác qua cú pháp #123 và truy cập liên kết bài.
- Hiển thị mã trên bài và kết quả tra cứu.
- Kiểm tra quyền, trạng thái xuất bản và tình huống không tìm thấy.

Không bao gồm trong feature này: thuật toán semantic/full-text, upload, ghim và màn quản trị bài; xem các spec tương ứng. Feature này bao gồm kết nối lookup với search khi nhập số thuần, không tự chuyển trang.

### Quy tắc có thể kiểm chứng

- CODE-R01: Mỗi bài nhận một ArticleCode nguyên dương duy nhất từ database; không dùng số thứ tự trong danh sách.
- CODE-R02: Mã không đổi khi sửa tiêu đề, nội dung hoặc xuất bản revision mới.
- CODE-R03: Mã đã cấp không được tái sử dụng sau khi lưu trữ/xóa bài; số được phép không liên tục.
- CODE-R04: #123 chỉ tra mã chính xác; không sửa gần đúng sang mã khác và không bị bộ lọc từ khóa cũ che bài.
- CODE-R05: Viewer chỉ nhận nội dung revision đã xuất bản; draft và mã không tồn tại có cùng thông báo không tìm thấy bài có thể truy cập.
- CODE-R06: Liên kết bài archived thông báo đã ngừng áp dụng; không hiển thị hướng dẫn cũ như còn hiệu lực.
- CODE-R07: Mã hiển thị rõ trên trang chi tiết; có thao tác sao chép liên kết.
- CODE-R08: Nhập số thuần 123 ưu tiên thêm lối mở bài 123 nhưng vẫn giữ kết quả keyword/mã lỗi, không bị tự chuyển trang. Cú pháp #<số nguyên dương> mới xác định chỉ tra mã; số vượt miền int hoặc #abc báo lỗi nhập, không fuzzy.

### Tình huống nghiệm thu

| ID | Cho trước | Khi | Kết quả mong đợi | Quy tắc |
| --- | --- | --- | --- | --- |
| CODE-AC01 | Viewer đã đăng nhập, bài 123 đã xuất bản | Nhập #123 rồi chọn bài | Mở bài 123, hiển thị tiêu đề, mô tả lỗi và phương án xử lý đã xuất bản | CODE-R04, CODE-R05 |
| CODE-AC02 | Bài 123 đã xuất bản | Admin đổi tiêu đề, xuất bản bản sửa | Liên kết cũ và #123 vẫn dẫn tới bài 123 với bản đã xuất bản mới | CODE-R02 |
| CODE-AC03 | Bài 124 chỉ là draft | Viewer tra #124 hoặc mở liên kết | Không lộ tiêu đề/nội dung; cùng phản hồi với mã không tồn tại | CODE-R05 |
| CODE-AC04 | Bài 125 từng public rồi lưu trữ | Viewer mở liên kết cũ | Thấy thông báo ngừng áp dụng, không thấy body cũ; bài archived chưa từng public vẫn như 404 | CODE-R05, CODE-R06 |
| CODE-AC05 | Hai thao tác tạo bài chạy đồng thời | Database cấp mã | Hai mã khác nhau; không yêu cầu liên tiếp | CODE-R01 |
| CODE-AC06 | Mã đã được cấp cho bài cũ | Tạo thêm bài sau khi bài cũ bị loại khỏi sử dụng | Không cấp lại mã cũ | CODE-R03 |
| CODE-AC07 | Người chưa đăng nhập | Truy cập API/liên kết mã bài | Yêu cầu đăng nhập, không trả nội dung | CODE-R05 |
| CODE-AC08 | Đang lọc một sản phẩm khác | Tra rõ #123 | Tra bài theo mã, vẫn áp dụng quyền; không bị lọc sản phẩm cũ che mất | CODE-R04 |
| CODE-AC09 | Viewer đang xem bài 123 | Sao chép liên kết và mở lại khi đã đăng nhập | Mở đúng bài 123; nếu clipboard lỗi có cách sao chép thủ công | CODE-R07 |
| CODE-AC10 | Bài 123 và mã lỗi số 123 ở bài khác đều tồn tại | Nhập số 123 | Có lối mở bài 123 và danh sách keyword phù hợp, không tự navigation | CODE-R08 |

## B. PLAN — Dự kiến làm bằng cách nào?

Các lựa chọn dưới đây là kế hoạch kỹ thuật có thể điều chỉnh, không thay thế hành vi ở phần A.

- PostgreSQL cấp ArticleCode bằng sequence và ràng buộc duy nhất. Revision tham chiếu bài, không được cấp lại ArticleCode.
- Backend ASP.NET Core có một luồng lấy bài theo mã; kiểm tra đăng nhập và trạng thái ở server. Không phụ thuộc search engine.
- UI React + Vite + TypeScript nhận cú pháp #<số nguyên dương>, hiển thị lối mở bài chính xác; mã sai định dạng được báo rõ.
- Route chi tiết dự kiến /articles/123; endpoint và DTO đã mô tả trong api-contract.md. Chỉ kiểm quyền/current revision SQL, không đợi chỉ mục tìm kiếm cập nhật.
- Dùng dữ liệu thử có bài published, draft, archived và published kèm revision nháp, để chứng minh chỉ revision công khai được đọc.

### Phụ thuộc hiện chưa có

React demo dùng dữ liệu giả. Nghiệm thu PA2 trên PostgreSQL thật bằng hai phiên song song và một lần thử lại sau khi mất phản hồi.

## C. TASKS — Liên kết kế hoạch

Theo M1/M2/M4 trong implementation-plan.md: schema cấp mã, lookup có auth, UI #mã/số thuần và kiểm CODE AC. Chưa có task nào hoàn thành; kế hoạch chung là nguồn tiến độ duy nhất để tránh hai checklist lệch nhau.

## D. Kết quả và quản lý thay đổi

- Chưa có code/test thực thi; mọi task hiện chưa hoàn thành.
- Khi sửa yêu cầu, cập nhật phần A và tình huống AC liên quan trước, sau đó cập nhật plan/task và code.
- Nếu phát hiện lựa chọn kỹ thuật không phù hợp, có thể sửa phần B mà không đổi yêu cầu sản phẩm; ghi ngắn lý do.
- Chỉ đánh dấu hoàn thành sau khi có bằng chứng kiểm tra; ghi những trường hợp chưa chạy thay vì coi đã đạt.
