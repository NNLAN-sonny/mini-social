# 001 — Tra cứu bài bằng mã ngắn

Trạng thái: DRAFT FOR REVIEW; mở rộng từ ví dụ thực hành thành spec chức năng trong bộ MVP, chưa triển khai/nghiệm thu. CONFIRMED: mã ngắn để trao đổi; ASSUMPTION: cú pháp, lookup và mã tăng dần như bên dưới.
Nguồn yêu cầu: docs/product-spec.md, mục 4.1.
Ngày: 15/12/2026.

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

- SQL Server cấp ArticleCode bằng identity/sequence và ràng buộc duy nhất. Revision tham chiếu bài, không được cấp lại ArticleCode.
- Backend ASP.NET Core có một luồng lấy bài theo mã; kiểm tra đăng nhập và trạng thái ở server. Không phụ thuộc search engine.
- UI React + Vite + TypeScript nhận cú pháp #<số nguyên dương>, hiển thị lối mở bài chính xác; mã sai định dạng được báo rõ.
- Route chi tiết dự kiến /articles/123; endpoint và DTO đã mô tả trong api-contract.md. Chỉ kiểm quyền/current revision SQL, không đợi chỉ mục tìm kiếm cập nhật.
- Dùng dữ liệu thử có bài published, draft, archived và published kèm revision nháp, để chứng minh chỉ revision công khai được đọc.

### Phụ thuộc hiện chưa có

Workspace mới có tài liệu; chưa có ứng dụng React/.NET, schema SQL Server hay đăng nhập. Muốn triển khai thật phải khởi tạo nền tảng và mô hình bài/revision, rồi mới nghiệm thu luồng end-to-end. Có thể làm prototype với dữ liệu giả trước, nhưng prototype không chứng minh quyền và tính duy nhất đồng thời của SQL Server.

## C. TASKS — Liên kết kế hoạch

Theo M1/M2/M4 trong implementation-plan.md: schema cấp mã, lookup có auth, UI #mã/số thuần và kiểm CODE AC. Chưa có task nào hoàn thành; kế hoạch chung là nguồn tiến độ duy nhất để tránh hai checklist lệch nhau.

## D. Kết quả và quản lý thay đổi

- Chưa có code/test thực thi; mọi task hiện chưa hoàn thành.
- Khi sửa yêu cầu, cập nhật phần A và tình huống AC liên quan trước, sau đó cập nhật plan/task và code.
- Nếu phát hiện lựa chọn kỹ thuật không phù hợp, có thể sửa phần B mà không đổi yêu cầu sản phẩm; ghi ngắn lý do.
- Chỉ đánh dấu hoàn thành sau khi có bằng chứng kiểm tra; ghi những trường hợp chưa chạy thay vì coi đã đạt.

