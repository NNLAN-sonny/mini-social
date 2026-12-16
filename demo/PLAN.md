# Kế hoạch demo cẩm nang xử lý sự cố VACOM

**Phạm vi đợt này gồm 6 luồng, chia thành 9 gói công việc (WP00–WP08).** WP08 là mốc bàn giao cuối. Mốc bàn giao đầu tiên là hành trình nhân viên triển khai tìm hướng dẫn khi khách hàng báo “bấm lưu đơn cứ quay mãi”. Người dùng cần xác định được triệu chứng có khớp, bước nào mình được làm và cần gửi gì cho kỹ thuật nếu vẫn gặp lỗi. [Đặc tả tổng quan, §1, §5 và §11](../docs/product-spec.md)

## 1. Vai trò, luồng và điều hướng

| Người dùng | Công việc trong demo |
| --- | --- |
| Người xem — nhân viên kinh doanh hoặc nhân sự triển khai | Tra triệu chứng, mã lỗi hoặc mã bài. Đối chiếu điều kiện áp dụng, đọc phương án, xem ảnh và tải tệp thuộc bản đang xuất bản. Khi cần, làm theo chỉ dẫn liên hệ trong bài qua kênh hiện tại của công ty. |
| Quản trị viên | Có quyền đọc của Người xem. Biên soạn, xác minh, xuất bản và lưu trữ hướng dẫn. Ghim sự cố đang diễn ra, quản lý tài khoản Người xem, danh mục và cách gọi khác. |

PO, khách hàng và lập trình viên đăng nhập bằng tài khoản ban đầu tương ứng với vai trò cần thử. Trang **Danh mục luồng** tại `/demo` mở từng kịch bản với dữ liệu mẫu. Trang **Cẩm nang xử lý sự cố** tại `/` là nơi nhân viên bắt đầu làm việc sau đăng nhập. Trong chế độ Demo, thanh công cụ cho chọn kịch bản và đặt lại dữ liệu có xác nhận.

```mermaid
flowchart TD
    Demo["Danh mục luồng · /demo"] -->|Chọn kịch bản Viewer| Home["Cẩm nang xử lý sự cố · /"]
    Demo -->|Thử đăng nhập| Login["Đăng nhập mô phỏng"]
    Login -->|Mật khẩu tạm| Password["Đổi mật khẩu"]
    Login -->|Phiên đầy đủ| Home
    Password -->|Tiếp tục| Home
    Home -->|Tra triệu chứng hoặc mã| Search["Kết quả tra cứu"]
    Search -->|Chọn bài| Detail["Hướng dẫn theo mã bài"]
    Home -->|Chọn bài gần đây hoặc sự cố ghim| Detail
    Home -->|Xem tất cả sự cố ghim| Notices["Sự cố đang diễn ra"]
    Notices --> Detail
    Detail -->|Bài đã lưu trữ và có bài thay thế| Detail
    Demo -->|Chọn kịch bản Admin| Articles["Quản lý bài"]
    Articles --> Editor["Soạn hoặc sửa nháp"]
    Editor --> Preview["Xem trước"]
    Preview -->|Sửa tiếp| Editor
    Preview -->|Xác minh và xuất bản| Detail
    Articles --> History["Lịch sử phiên bản"]
    History -->|Khôi phục thành nháp| Editor
    Articles -->|Ghim bài đã xuất bản| ManageNotices["Quản lý sự cố"]
    ManageNotices -->|Kiểm tra dưới vai Viewer| Home
    Demo -->|Admin| Users["Quản lý Viewer"]
    Users -->|Thử vai Viewer vừa cấp| Login
    Demo -->|Admin| Catalog["Danh mục và cách gọi khác"]
    Catalog -->|Kiểm tra bộ lọc hoặc cách gọi| Search
```

## 2. Mỗi màn hình đối chiếu với spec

Tên đường dẫn quản trị và cách nhóm tab là đề xuất cho bản mẫu. Các mã ở cột cuối dẫn đến quy tắc và tình huống nghiệm thu chi tiết.

| Màn hình | Hành động chính và kết quả cần quan sát | Căn cứ |
| --- | --- | --- |
| Danh mục luồng · `/demo` | Chọn luồng theo vai trò và mục tiêu. Người trình bày có thể quay lại đây từ mọi màn. | [AGENTS.md, Hỗ trợ demo](../AGENTS.md). Đây là màn riêng của bản mẫu. |
| Cẩm nang xử lý sự cố · `/` | Nhập mã bài, triệu chứng hoặc mã lỗi. Sự cố ghim xuất hiện ngay trước các bài mới xuất bản. Khi hết ghim, khu vực này tự thu lại. | [005, READ-R01–R02](../docs/specs/005-reader-experience.md), [007, NOTICE-R06](../docs/specs/007-incident-notices.md) |
| Kết quả tra cứu · `/search?q=…` | Chọn bài sau khi đọc mã, đoạn trích, sản phẩm, phiên bản và ngày xác minh. Lọc sản phẩm, phân hệ, nhãn hoặc thêm bài chưa phân loại. Quay lại từ bài vẫn giữ truy vấn và bộ lọc. | [006, SEARCH-R01–R08, R16–R20](../docs/specs/006-search.md), [001, CODE-R04–R08](../docs/specs/001-article-code.md), [005, READ-R07–R09](../docs/specs/005-reader-experience.md) |
| Hướng dẫn · `/articles/:code` | Đối chiếu **Mô tả lỗi** rồi đọc **Phương án xử lý**. Hiện người và ngày xác minh, hình và tệp theo từng phần, chỉ dẫn dành cho kỹ thuật do tác giả viết. Sao chép mã hoặc liên kết. Link cũ của bài từng xuất bản hiện “Ngừng áp dụng” và cho chọn bài thay thế nếu còn hiệu lực. Bài nháp và mã lạ cùng hiện “Không tìm thấy bài có thể truy cập”. | [005, READ-R03–R06, R11–R12](../docs/specs/005-reader-experience.md), [001, CODE-AC03–AC04, AC09](../docs/specs/001-article-code.md), [004, FILE-R06–R08](../docs/specs/004-attachments.md) |
| Sự cố đang diễn ra · mở từ “Xem tất cả” | Mở đúng bài theo mã, phạm vi ảnh hưởng và thời điểm cập nhật. Trang chủ hiển thị tối đa ba mục, liên kết xuất hiện khi còn mục khác. | [007, NOTICE-R03, R06–R07, AC08](../docs/specs/007-incident-notices.md) |
| Quản lý bài · `/admin/articles` | Tạo bài hoặc tìm bài theo mã, tiêu đề, trạng thái và dấu hiệu có nháp. Menu bài cho sửa, xem lịch sử, ghim và lưu trữ. Xác nhận lưu trữ, tùy chọn bài thay thế. | [003, Màn hình và luồng, ART-R08–R10](../docs/specs/003-article-authoring.md), [001, CODE-R01–R03](../docs/specs/001-article-code.md) |
| Soạn hoặc sửa nháp | Lưu nháp để nhận mã cố định, kể cả khi mới có tiêu đề. Hai vùng soạn riêng có thao tác chèn ảnh/tệp theo từng phần sau lần lưu đầu. “Thông tin bổ sung” thu gọn. Khi lưu lỗi hoặc xung đột, giữ nội dung tại tab để xử lý. Cảnh báo khi rời trang còn thay đổi. | [003, ART-R01–R05, R12](../docs/specs/003-article-authoring.md), [004, FILE-R01–R05 và mục Lỗi](../docs/specs/004-attachments.md), [008, META-R01–R07](../docs/specs/008-metadata.md) |
| Xem trước bản nháp | Xem bài theo bố cục người đọc, quay lại sửa hoặc xác nhận đã kiểm tra để xuất bản. Báo lỗi tại trường thiếu, chỉ rõ tệp đang chờ hoặc bị từ chối. Sau khi thành công, mở bài bằng mã đã cấp. | [003, ART-R02, R06–R07, R11](../docs/specs/003-article-authoring.md), [004, FILE-AC01, AC04–AC05](../docs/specs/004-attachments.md) |
| Lịch sử phiên bản và chi tiết phiên bản | Chọn phiên bản theo người và ngày xuất bản, xem lại rồi tạo nháp phục hồi. Nếu đã có nháp, cho Quản trị viên xử lý nháp hiện tại trước. Xuất bản lại là bước riêng. | [003, ART-R09–R10, R13 và AC08](../docs/specs/003-article-authoring.md) |
| Quản lý sự cố · `/admin/notices` | Ghim bài đã xuất bản với tóm tắt mặc định. Có thể sửa phạm vi, bỏ ghim, ghim lại hoặc đánh dấu “Đã xử lý”. Danh sách hiện cả sự cố đang diễn ra đã ẩn và các lần đã xử lý. | [007, NOTICE-R01–R11](../docs/specs/007-incident-notices.md) |
| Đăng nhập · `/login` và đổi mật khẩu · `/change-password` | Dùng tài khoản mẫu. Mật khẩu tạm dẫn tới bước đổi trước khi được xem bài. Phiên hết hạn dẫn về đăng nhập rồi quay lại đường dẫn nội bộ đã yêu cầu. | [002, Luồng nghiệp vụ, AUTH-R04–R07, R10–R11](../docs/specs/002-identity-access.md), [005, Màn hình](../docs/specs/005-reader-experience.md) |
| Quản lý Người xem · `/admin/viewers` | Cấp tài khoản, hiển thị mật khẩu tạm mẫu một lần. Tìm Người xem, sửa tên, khóa/mở khóa hoặc đặt lại mật khẩu. Xác nhận thao tác làm mất quyền truy cập hoặc thu hồi phiên. | [002, AUTH-R03, R06, R09–R11, AC01–AC03 và AC07](../docs/specs/002-identity-access.md) |
| Danh mục và cách gọi khác · `/admin/catalog` | Tạo, sửa, ngừng sử dụng sản phẩm, phân hệ và nhãn. Tab “Cách gọi khác” cho xem cụm gốc → cụm mở rộng và phạm vi sản phẩm trước khi lưu. | [008, META-R02–R10](../docs/specs/008-metadata.md) |

Trạng thái tải dùng khung chờ tải. Danh sách rỗng có chỉ dẫn theo vai trò. Lỗi đọc có mã tra soát mẫu và nút “Thử lại”. Lỗi xuất bản giữ bản nháp và bản đang công khai, cho Quản trị viên chủ động thử lại. Người xem mở đường dẫn quản trị thấy thông báo thiếu quyền. Điều khiển ngoài phạm vi dùng thông báo “Chưa có trong demo”. Các tình huống lấy từ [hợp đồng lỗi](../docs/specs/api-contract.md) và [bộ dữ liệu nghiệm thu](../docs/specs/acceptance-plan.md).

## 3. Các lựa chọn đã duyệt cho bản mẫu

| Điểm thiếu hoặc mâu thuẫn | Phương án dùng cho demo |
| --- | --- |
| **Bảng tin xã hội.** AGENTS.md yêu cầu ô đăng bài, thích, bình luận, xóa và xu hướng. Spec §3 đặt bảng tin và bình luận ngoài MVP, Người xem chỉ đọc, Quản trị viên quản lý vòng đời bài. | Giữ bố cục ba cột trên trang kho: trái điều hướng, giữa khoảng 600 px cho tra cứu, sự cố và thẻ bài gần đây, phải hướng dẫn tra theo mã. Chuyển ô soạn sang khu Quản trị viên. Dùng “Lưu trữ” có xác nhận. Đề nghị bỏ thích, bình luận, xóa vĩnh viễn và bảng xu hướng khỏi demo. |
| **Hai mục đích của trang chủ.** Người góp ý cần chọn luồng, nhân viên cần thấy sự cố ngay. | Dùng hai điểm vào như sơ đồ. Thanh công cụ mô phỏng cho phép bắt đầu giữa một phiên mẫu để thử luồng đọc trước khi dựng luồng đăng nhập. |
| **Logo và màu chính.** Tệp gốc hiển thị chữ VACOM đỏ, khẩu hiệu đen. Không có sắc xanh trong logo để lấy mẫu. | Giữ màu chính `#2563EB` với chữ trắng, khi di chuột `#1D4ED8` theo yêu cầu trắng xanh. Khi dựng khung, sao chép nguyên [logo gốc](../public/logo.png) sang `demo/public/logo.png`; dùng `/logo.png` ở đầu trang nền trắng, màn đăng nhập và biểu tượng trang. Header cao logo khoảng 32 px, rộng tự động, alt “VACOM”. |
| **Chiều rộng.** AGENTS.md ưu tiên máy tính 1440/1280 px. READ-R10 và D-17 nêu mức 360 px. | Thiết kế và duyệt từng luồng ở 1440 và 1280 px. Khi thu hẹp, xếp lại cột phụ, cho bảng cuộn và giữ thứ tự đọc. Ghi riêng phần kiểm tra 360 px nếu cần nghiệm thu theo spec sản phẩm. |
| **Chất lượng tìm kiếm và kênh chuyển kỹ thuật.** Chưa có tập câu hỏi thật, mô hình được duyệt hoặc địa chỉ kênh liên hệ. | Dùng truy vấn và kết quả mẫu để duyệt cách trình bày, gồm cả câu khác từ và chế độ suy giảm. Đo chất lượng thực theo D-10/D-11 sau. Cuối bài mẫu ghi thông tin cần thu thập và hướng dẫn chuyển theo kênh nội bộ hiện tại. |
| **Các chính sách còn mở.** Tài khoản/SSO, trình soạn, mức giới hạn tệp, chu kỳ xác minh, cách đóng sự cố đều có quyết định chờ rà. | Mô phỏng biểu hiện trên màn hình theo D-01–D-09, D-18, D-19 và contract. Dùng hai vùng soạn với bộ công nghệ đã duyệt. Việc chọn thêm thư viện trình soạn cần xin ý kiến riêng. |

Các giả định, lý do và màn hình chịu ảnh hưởng được ghi trong [ASSUMPTIONS.md](ASSUMPTIONS.md). [Sổ quyết định](../docs/specs/00-decisions.md) giữ trạng thái gốc. Hạ tầng, backup, quét tệp, phân quyền phía máy chủ và benchmark thuộc [kiến trúc](../docs/specs/architecture.md), [mô hình dữ liệu](../docs/specs/data-model.md) và [vận hành](../docs/specs/010-integration-operations.md). Prototype chỉ dùng dữ liệu giả trong trình duyệt.

## 4. Thứ tự làm và điểm dừng

Bắt đầu từ khung React, Vite, TypeScript, React Router, Tailwind CSS, shadcn/ui, lucide-react và Zustand theo AGENTS.md. Dùng bài mẫu đã xuất bản để PO thử ngay luồng đọc. Các phụ thuộc của hệ thống thật được ghi tại [kế hoạch triển khai M0–M7](../docs/specs/implementation-plan.md).

| Thứ tự | Luồng và kịch bản bấm thử để duyệt |
| --- | --- |
| **1 · Người xem tìm và xử lý sự cố** | Từ trang kho, nhập “bấm lưu đơn cứ quay mãi” → chọn bài → đối chiếu triệu chứng, sản phẩm và phiên bản → làm theo phần xử lý, mở ảnh hoặc tải tệp mẫu → nếu còn lỗi, đọc chỉ dẫn chuyển kỹ thuật. Thử thêm `#123` khi đang lọc sản phẩm khác, rồi nhập `123` để thấy cả lối mở bài lẫn kết quả mã lỗi số. So sánh truy vấn mơ hồ, rỗng kết quả, suy giảm và lỗi có thể thử lại. |
| **2 · Quản trị viên xuất bản hướng dẫn có ảnh/tệp** | Tạo nháp thiếu trường → lưu lấy mã → thêm nội dung vào hai phần và một tệp → xem lỗi khi tệp còn chờ → xem trước, xác minh, xuất bản → đổi sang Người xem và mở bằng mã. Thử lỗi lưu/xuất bản rồi thử lại, kiểm tra chỉ có một bản được xuất bản. |
| **3 · Quản trị viên thông báo sự cố** | Ghim bài → Người xem thấy sự cố khi vào trang kho và mở đúng hướng dẫn → bỏ ghim rồi kiểm tra bài vẫn tìm được → ghim lại và đánh dấu “Đã xử lý”. Thử kịch bản có năm ghim để mở “Xem tất cả”. |
| **4 · Quản trị viên sửa, lưu trữ và phục hồi bài** | Sửa nháp của bài đang xuất bản → Người xem vẫn đọc phiên bản trước → xuất bản bản sửa với cùng mã → lưu trữ bài đang ghim → Người xem mở liên kết cũ thấy trạng thái và bài thay thế → khôi phục từ lịch sử thành nháp rồi chủ động xuất bản lại. |
| **5 · Quản trị viên cấp quyền, Người xem đăng nhập** | Cấp Người xem → đăng nhập bằng mật khẩu tạm → đổi mật khẩu → trở lại bài đã yêu cầu → thử mô phỏng hết phiên. Kiểm tra từ chối đường dẫn Quản trị viên khi dùng vai Người xem. |
| **6 · Quản trị viên phân loại và bổ sung cách gọi** | Tạo sản phẩm/phân hệ và cách gọi theo sản phẩm → gắn vào nháp rồi xuất bản → Người xem thử bộ lọc và cách gọi đó → ngừng dùng nhãn → đối chiếu bài cũ còn nhãn, bài mới chọn được các mục đang dùng. |


## 5. Gói công việc và subtask

Mỗi ô đánh dấu là một việc có thể kiểm tra độc lập. Các WP được làm theo thứ tự dưới đây. WP00–02 cùng tạo ra luồng Người xem đầu tiên. WP03–04 cùng tạo ra luồng xuất bản. Từ WP05, mỗi WP kết thúc một luồng. Chỉ chuyển sang luồng kế tiếp sau khi đã báo cáo và nhận phản hồi.

| Mốc bàn giao | WP | Kết quả PO bấm thử |
| --- | --- | --- |
| 1 · Tra cứu | WP00 → WP01 → WP02 | Từ câu khách mô tả đến bài, tệp và chỉ dẫn chuyển kỹ thuật |
| 2 · Xuất bản | WP03 → WP04 | Từ nháp trống đến bài có ảnh/tệp mà Người xem mở được bằng mã |
| 3 · Thông báo sự cố | WP05 | Từ lần ghim của Quản trị viên đến lúc sự cố biến mất khỏi trang kho |
| 4 · Vòng đời bài | WP06 | So sánh bản nháp và bản đang đọc, thử liên kết cũ và phục hồi bài |
| 5 · Truy cập | WP07 | Cấp Người xem, đổi mật khẩu lần đầu, trở lại bài, thử hết phiên |
| 6 · Phân loại | WP08 | Thay danh mục và cách gọi, kiểm tác động bằng một truy vấn cụ thể |

### WP00 · Khung trình diễn và dữ liệu khởi đầu

**Đầu ra:** ứng dụng mở được tại `/frontend`, chuyển được sang kho với vai trò và kịch bản đã chọn. WP đầu tiên, dùng chung cho cả sáu luồng. [Quy ước dự án](../AGENTS.md)

- [x] **00.1** Khởi tạo project trong `frontend/` theo bộ công nghệ đã duyệt, đối chiếu cách cài với tài liệu chính thức. Tổ chức các thư mục UI, component dùng chung, tính năng và dữ liệu mẫu theo AGENTS.md.
- [x] **00.2** Khai báo token màu, khoảng cách, bo góc và font. Đặt logo gốc tại đầu trang và biểu tượng trang. Kiểm tra logo đúng tỉ lệ, đầu trang và ba cột hiển thị vừa ở cả hai kích thước máy tính.
- [x] **00.3** Dựng danh mục sáu luồng, điều hướng theo vai trò và lối quay lại danh mục. Mục đang chờ triển khai hiện “Chưa có trong demo” khi chọn.
- [x] **00.4** Chuẩn bị dữ liệu gốc dùng lại được qua nhiều vai trò: bài 123 đã xuất bản kèm ảnh/tệp, bài nháp, bài đã lưu trữ, bài thiếu thông tin phân loại, hai sản phẩm trùng mã lỗi, Quản trị viên và Người xem mẫu.
- [x] **00.5** Nối thanh công cụ với trạng thái demo. Đổi vai trò giữ thay đổi đã lưu để kiểm kết quả ở phía người đọc. Đặt lại dữ liệu có xác nhận, chọn hủy phải giữ tình huống đang trình diễn.

**Kiểm tra bàn giao cho WP01:** mở danh mục → vào kho với vai Người xem → đổi sang Quản trị viên → quay lại danh mục. Thử cả hủy và xác nhận đặt lại, rồi kiểm tra bài 123 có đúng dữ liệu ban đầu.

### WP01 · Trang kho và tìm kiếm cho Người xem

**Đầu vào:** khung và bài mẫu của WP00. **Đầu ra:** từ trang kho, Người xem chọn được một kết quả có mã bài, tiêu đề và điều kiện áp dụng. [READ-R01–R02, R07–R09](../docs/specs/005-reader-experience.md) · [CODE-R04–R08](../docs/specs/001-article-code.md) · [SEARCH-R01–R08, R16–R20](../docs/specs/006-search.md)

- [x] **01.1** Bố trí ô tra cứu, sự cố ghim và bài gần đây theo thời gian xuất bản. Chuẩn bị kịch bản kho trống, kho có bài nhưng hết ghim và kho có bài đang ghim.
- [x] **01.2** Nhận truy vấn khi nhấn Enter hoặc nút tìm. Kiểm tra khoảng trắng, độ dài và mã sai cú pháp. Giữ truy vấn và bộ lọc trong đường dẫn để dùng được nút Quay lại.
- [x] **01.3** Phân biệt ba kiểu tra cứu. `#123` tìm đúng mã dù đang lọc sản phẩm khác. `123` hiện lối mở bài và kết quả từ khóa. `E101` giữ đúng mã lỗi và cho chọn sản phẩm khi trùng mã.
- [x] **01.4** Dựng thẻ kết quả và bộ lọc sản phẩm, phân hệ, nhãn. Cho bỏ lọc và thêm bài chưa phân loại. Dùng câu mẫu có dấu, không dấu và khác từ trong bài để Người xem thử cách diễn đạt.
- [x] **01.5** Nối bộ chọn kịch bản với các trạng thái đang tải, truy vấn mơ hồ, không có kết quả, kết quả suy giảm và lỗi đọc có “Thử lại”. Khi đổi câu tìm nhanh, chỉ hiển thị kết quả của câu vừa gửi.

**Kiểm tra bàn giao cho WP02:** tra “bấm lưu đơn cứ quay mãi” và chọn được bài từ danh sách. Tra lại bằng hai dạng mã 123 và so sánh kết quả. Gây lỗi đọc, thử lại và kiểm tra vẫn giữ câu tìm.

### WP02 · Đọc, đối chiếu và chuyển kỹ thuật

**Đầu vào:** kết quả tra cứu của WP01. **Đầu ra:** Người xem đi hết luồng 1 và biết làm gì khi hướng dẫn chưa giải quyết được tình huống. [READ-R03–R06, R10–R12](../docs/specs/005-reader-experience.md) · [FILE-R05–R08](../docs/specs/004-attachments.md)

- [x] **02.1** Mở `/articles/:code` từ kết quả, bài gần đây, sự cố ghim hoặc liên kết trực tiếp. Hiện mã bài, thông tin áp dụng, người và ngày xác minh, trạng thái sự cố khi có.
- [x] **02.2** Trình bày “Mô tả lỗi” trước “Phương án xử lý”. Soạn bài mẫu đủ để Người xem đối chiếu tình huống, nhận biết bước dành cho kỹ thuật và biết cần thu thập gì để chuyển qua kênh hiện tại.
- [x] **02.3** Mở ảnh, đọc chú thích và tải được tệp mẫu đúng phần của bản đang xuất bản. Kiểm tra Người xem chỉ tiếp cận tệp của phiên bản đang công khai qua các thao tác mô phỏng.
- [x] **02.4** Thử sao chép mã và liên kết, có cách sao chép tay khi clipboard lỗi. Kiểm tra tải lại đường dẫn sâu và quay về kết quả còn nguyên từ khóa, bộ lọc.
- [x] **02.5** Cho bài nháp và mã lạ cùng trạng thái thiếu bài. Link tới bài từng xuất bản đã lưu trữ chỉ hiện thông báo ngừng áp dụng và lối mở bài thay thế hợp lệ nếu có.

**Điểm dừng luồng 1:** bắt đầu bằng lời khách mô tả, mở đúng bài, chỉ ra điều kiện áp dụng, tải tệp và tìm được chỉ dẫn chuyển kỹ thuật. Chạy quy trình bàn giao cuối mục 5, gửi báo cáo và chờ phản hồi.

### WP03 · Quản lý bài và soạn bản nháp

**Đầu vào:** bài mẫu, bố cục đọc và chuyển vai từ luồng 1. **Đầu ra:** Quản trị viên có thể lưu, mở lại và sửa một bản nháp theo mã bài cố định. [ART-R01–R05, R12](../docs/specs/003-article-authoring.md) · [CODE-R01–R03](../docs/specs/001-article-code.md) · [META-R01–R07](../docs/specs/008-metadata.md)

- [x] **03.1** Dựng danh sách quản trị có tra mã/tiêu đề, lọc trạng thái và nhận biết bài đang có nháp. Thử danh sách có dữ liệu và danh sách rỗng.
- [x] **03.2** Tạo bài mới và lưu nháp thiếu trường. Hiện mã được cấp ở lần lưu đầu thành công. Mở lại, đổi tiêu đề rồi lưu vẫn giữ đúng mã.
- [x] **03.3** Dựng tiêu đề và hai vùng soạn độc lập. Cho nhập nội dung, định dạng đoạn, danh sách bước và hoàn tác trong vùng đang soạn. Mở phần thông tin bổ sung để gắn sản phẩm, phân hệ, phiên bản, mã lỗi, cách gọi và nhãn mẫu.
- [x] **03.4** Thể hiện đang sửa, chưa lưu, đang lưu và đã lưu. Khi lỗi lưu, giữ nội dung để thử lại. Khi phiên bản xung đột, giữ phần vừa nhập để Quản trị viên đối chiếu trước khi tải lại.
- [x] **03.5** Cảnh báo khi rời nháp có thay đổi. Kiểm tra hai nhánh “Ở lại” và rời trang có chủ ý.

**Kiểm tra bàn giao cho WP04:** lưu nháp chỉ có tiêu đề, đổi vai để tra mã rồi quay lại Quản trị viên. Người xem nhận trạng thái thiếu bài, Quản trị viên mở lại đúng nháp vừa lưu.

### WP04 · Đính kèm, xem trước và xuất bản

**Đầu vào:** nháp có mã ở WP03 và trang đọc của WP02. **Đầu ra:** người đọc thấy đúng nội dung và tệp mà Quản trị viên vừa xác minh. [ART-R02, R06–R07, R11](../docs/specs/003-article-authoring.md) · [FILE-R01–R06 và FILE-AC01–AC05, AC10](../docs/specs/004-attachments.md)

- [x] **04.1** Cho thêm ảnh/tệp sau lần lưu nháp đầu tiên, chọn đúng phần mô tả hoặc xử lý, thêm chú thích và bỏ đính kèm khỏi nháp.
- [x] **04.2** Mô phỏng tiến trình và trạng thái tệp. Hiển thị tên tệp cùng lý do khi loại bị từ chối, quá giới hạn hoặc tải lỗi. Cho Quản trị viên thử lại và kiểm tra mỗi lần thành công chỉ chèn tệp một lần.
- [x] **04.3** Dùng bố cục chi tiết để xem trước cả hai phần và thông tin phân loại của nháp. Quay về soạn vẫn giữ nội dung. Khi xuất bản, chỉ rõ trường thiếu chữ hiển thị hoặc tệp chưa sẵn sàng.
- [x] **04.4** Thêm bước xác nhận đã kiểm tra nội dung. Lưu người và ngày xác minh, cập nhật phiên bản công khai, bài gần đây và tệp đính kèm trong cùng thao tác.
- [x] **04.5** Mô phỏng lỗi xuất bản và thử lại. Giữ nháp khi lỗi, chặn nhấn lặp khi đang gửi. Khi chỉ mục đang cập nhật, cho mở ngay bản mới bằng mã.

**Điểm dừng luồng 2:** từ nháp có một ảnh và một tệp, thử xuất bản lúc tệp đang chờ, hoàn tất tệp rồi xuất bản. Đổi vai, mở bài bằng mã và tải đúng tệp. Kiểm tra thử lại chỉ tạo một phiên bản. Bàn giao và chờ phản hồi.

### WP05 · Ghim, bỏ ghim và đóng sự cố

**Đầu vào:** bài đã xuất bản từ WP04 và khu vực ghim của WP01. **Đầu ra:** Quản trị viên điều khiển được sự cố nào hiện ngay khi Người xem mở kho. [NOTICE-R01–R11](../docs/specs/007-incident-notices.md)

- [x] **05.1** Thêm thao tác ghim vào bài đã xuất bản. Lấy tiêu đề và tóm tắt mặc định từ phiên bản công khai, cho sửa phạm vi khi có thêm thông tin.
- [x] **05.2** Dựng danh sách quản trị theo trạng thái và tình trạng ghim. Khi ghim lặp, giữ một thông báo đang diễn ra cho bài đó.
- [x] **05.3** Nối trang kho với danh sách quản trị. Hiện ba sự cố ghim gần nhất, có mã bài, trạng thái bằng chữ và liên kết đúng hướng dẫn. Với năm ghim, “Xem tất cả” mở đủ năm.
- [x] **05.4** Tách hai thao tác “Bỏ ghim” và “Đã xử lý”, giải thích tác động trước khi xác nhận. Ghim lại sự cố đã ẩn và tạo lần sự cố mới khi tái diễn sau khi đã xử lý.
- [x] **05.5** Kiểm tra lại ở vai Người xem sau mỗi chuyển trạng thái. Đối chiếu tóm tắt với bản đang xuất bản khi Quản trị viên có sửa nháp.

**Điểm dừng luồng 3:** ghim → mở bài từ trang kho → bỏ ghim → tra lại bài → ghim lại → đánh dấu đã xử lý. Quản trị viên xem được lần đã đóng và Người xem vẫn tìm được bài. Bàn giao và chờ phản hồi.

### WP06 · Phiên bản, lưu trữ và phục hồi

**Đầu vào:** bài đã xuất bản có tệp từ WP04 và có thể đang ghim ở WP05. **Đầu ra:** Quản trị viên thay đổi vòng đời bài và kiểm được hệ quả ở góc nhìn Người xem. [ART-R04–R13](../docs/specs/003-article-authoring.md) · [READ-R05–R06](../docs/specs/005-reader-experience.md) · [NOTICE-R08](../docs/specs/007-incident-notices.md)

- [x] **06.1** Sửa bài đang xuất bản thành nháp. Đổi một đoạn, một nhãn và một tệp rồi đối chiếu chi tiết, kết quả tìm và ngày xác minh ở vai Người xem trước và sau khi xuất bản.
- [x] **06.2** Liệt kê lịch sử theo phiên bản, người và ngày xuất bản. Mở từng bản để đọc lại hai phần nội dung và tệp của thời điểm đó.
- [x] **06.3** Khôi phục phiên bản cũ thành nháp. Khi đang có nháp, cho Quản trị viên xử lý rõ ràng, gồm xác nhận nếu hủy nháp, rồi mới tạo nháp phục hồi.
- [x] **06.4** Xác nhận lưu trữ, cho chọn bài khác đang xuất bản làm bài thay thế. Kiểm tra bài rời danh sách gần đây, kết quả tìm và vùng ghim. Mở liên kết cũ để kiểm nội dung ngừng áp dụng.
- [x] **06.5** Xem trước và xác nhận xuất bản lại bài lưu trữ. Kiểm mã gốc, tệp đúng phiên bản, lịch sử phiên bản và tình trạng ghim sau phục hồi.

**Điểm dừng luồng 4:** lưu trữ một bài đang ghim, mở liên kết cũ, chọn bài thay thế, sau đó phục hồi bài gốc từ lịch sử. Người xem mở được lại cùng mã và trang kho chỉ hiện thông báo khi Quản trị viên chủ động ghim. Bàn giao và chờ phản hồi.

### WP07 · Cấp Người xem và mô phỏng đăng nhập

**Đầu vào:** chuyển vai từ WP00, liên kết bài và tệp từ WP02. **Đầu ra:** thử được hành trình từ cấp tài khoản đến thu hồi quyền đọc trong phiên mẫu. [AUTH-R02–R07, R09–R11](../docs/specs/002-identity-access.md)

- [x] **07.1** Dựng danh sách Người xem, tìm theo email/tên, phân trang. Cho Quản trị viên cấp tài khoản thử, kiểm trường bắt buộc và email trùng, sửa tên hiển thị.
- [x] **07.2** Hiện mật khẩu tạm mẫu một lần sau khi cấp. Đóng hộp thoại thì bỏ giá trị khỏi màn hình. Mô phỏng mất kết quả cấp để Quản trị viên kiểm tra danh sách tài khoản.
- [x] **07.3** Dựng màn đăng nhập có logo, trạng thái đang gửi, lỗi chung và tạm giới hạn số lần thử. Phiên dùng mật khẩu tạm phải đổi mật khẩu trước khi mở bài.
- [x] **07.4** Thử mở trực tiếp bài bằng phiên hết hạn rồi đăng nhập lại. Khôi phục đường dẫn nội bộ hợp lệ. Dọn trạng thái riêng khi đăng xuất hoặc đổi người và thử Người xem mở đường dẫn Quản trị viên.
- [x] **07.5** Kiểm tra đăng xuất và mô phỏng hết phiên khi đang mở bài.

**Điểm dừng luồng 5:** cấp Người xem, đăng nhập từ liên kết bài, đổi mật khẩu, tải tệp. Mô phỏng hết phiên và kiểm tra màn đăng nhập giữ được liên kết bài. Bàn giao và chờ phản hồi.

### WP08 · Danh mục, bộ lọc và cách gọi khác

**Đầu vào:** bộ lọc tìm kiếm WP01 và phần thông tin bổ sung WP03. **Đầu ra:** thay đổi danh mục của Quản trị viên có tác dụng quan sát được ở màn soạn và tra cứu. [META-R01–R10](../docs/specs/008-metadata.md) · [SEARCH-R03–R06](../docs/specs/006-search.md)

- [x] **08.1** Dựng các tab sản phẩm, phân hệ và nhãn. Cho tạo, sửa tên và xác nhận ngừng sử dụng. Kiểm trùng tên trong phạm vi tương ứng.
- [x] **08.2** Ràng buộc phân hệ theo sản phẩm trong màn soạn. Thử đổi sản phẩm khi đã chọn phân hệ và xuất bản bài có thông tin phân loại bỏ trống.
- [x] **08.3** Giữ liên kết cũ khi ngừng dùng một mục, đánh dấu mục đó trên nháp cũ và loại khỏi lựa chọn mới. Kiểm tra kết quả lọc khi vẫn có bài công khai thuộc mục đã ngừng dùng.
- [x] **08.4** Dựng ánh xạ cụm từ một chiều với phạm vi toàn kho hoặc sản phẩm. Cho xem hướng ánh xạ trước khi lưu và thử cùng cụm từ với hai sản phẩm khác nhau.
- [x] **08.5** Nối cách gọi với truy vấn mới, mở rộng một bước, giữ nguyên mã bài và mã lỗi.

**Điểm dừng luồng 6:** tạo cách gọi theo sản phẩm, xuất bản bài có phân hệ, tìm bằng cách gọi rồi đổi bộ lọc. Ngừng dùng một nhãn và đối chiếu bài cũ với lựa chọn trên nháp mới. Bàn giao và chờ phản hồi.

### Bàn giao sau mỗi luồng

1. Chạy `npm run build` trong `demo/` và ghi kết quả cho luồng vừa hoàn thành.
2. Bắt đầu từ danh mục demo, chọn vai trò và kịch bản, bấm đến kết quả cuối. Thử lại nhánh lỗi liên quan và kiểm ở 1440 px, 1280 px. Khi công việc sửa luồng trước, bấm lại bước bị ảnh hưởng, chẳng hạn lưu trữ bài đang ghim ở WP06.
3. Cập nhật `demo/README.md` với cách chạy, dữ liệu đầu vào, từng bước bấm và kết quả mong đợi. Nếu phát sinh điểm spec chưa rõ, ghi giả định, lý do và màn hình liên quan vào [ASSUMPTIONS.md](ASSUMPTIONS.md).
4. Báo cáo ngắn cho PO gồm đường dẫn bắt đầu, kịch bản nên thử, kết quả bản dựng, phần đã kiểm trên trình duyệt và phần còn vướng. Nếu môi trường chặn kiểm tra bằng mắt, nêu rõ bước chưa xác minh. Dừng tại mốc bàn giao để nhận phản hồi.

## 6. Tính năng nâng cao

### Quản lý quyền truy cập Người xem

- [ ] Khóa và mở khóa tài khoản, thu hồi phiên khi khóa.
- [ ] Đặt lại mật khẩu, cấp mật khẩu tạm mới và thu hồi phiên cũ.

### WP09 · Truy vấn thiếu bài và nhật ký quản trị

**Trạng thái: tạm hoãn, chưa lên lịch.** Khi đưa WP09 trở lại kế hoạch, bổ sung ghi nhận sự kiện cho thao tác tìm kiếm của WP01 và các thay đổi quản trị của WP03–08. **Đầu ra:** Quản trị viên lần theo được một khoảng trống nội dung đến bài bổ sung và người đã xuất bản. [OBS-R01–R10](../docs/specs/009-insights-audit.md)

- [ ] **09.1** Nối sự kiện mẫu với từng lần gửi truy vấn. Phân biệt tra mã, kết quả rỗng, suy giảm và lỗi. Kiểm tra quay lại hoặc tải trang kết quả tiếp theo giữ đúng số lần tìm.
- [ ] **09.2** Dựng thống kê 7/30/90 ngày, nhóm theo truy vấn chuẩn hóa và bộ lọc. Hiện số lần, lần gần nhất và ba tab cho kết quả rỗng, suy giảm, lỗi. Chuẩn bị dữ liệu mẫu ở các khoảng ngày khác nhau để kiểm bộ lọc.
- [ ] **09.3** Từ nhóm truy vấn chưa có kết quả, mở quản lý bài để Quản trị viên tự bổ sung nội dung. Dùng một từ khóa trong bài mẫu mới để kiểm tra lượt tìm tiếp theo sau xuất bản.
- [ ] **09.4** Dựng nhật ký chỉ đọc, lọc theo thời gian, người, thao tác, đối tượng. Đối chiếu bản ghi vừa phát sinh với mã bài và người xuất bản.
- [ ] **09.5** Thử dưới cả hai vai trò, gồm trường hợp danh sách rỗng và lỗi đọc. Đối chiếu bản ghi khóa/reset với dữ liệu hiển thị để bảo đảm mật khẩu tạm và nội dung bài không xuất hiện trong nhật ký.

**Kịch bản khi triển khai lại:** tìm một từ khóa đang thiếu bài, xem thống kê, bổ sung hướng dẫn, tìm lại rồi mở bản ghi xuất bản trong nhật ký.

| Màn hình dự kiến | Mục đích | Căn cứ |
| --- | --- | --- |
| Truy vấn tìm kiếm · `/admin/insights` | Xem nhóm truy vấn chưa có kết quả trong 7/30/90 ngày để chọn bài cần bổ sung. Các tab riêng cho kết quả suy giảm và lỗi dịch vụ. | [009, OBS-R01–R06](../docs/specs/009-insights-audit.md) |
| Nhật ký quản trị · `/admin/audit` | Lọc theo ngày, người, thao tác và đối tượng. Đọc bản ghi mẫu phát sinh từ hành động vừa thực hiện, chẳng hạn xuất bản bài. | [009, OBS-R07–R10](../docs/specs/009-insights-audit.md) |
