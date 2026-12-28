# Giả định cho bản mẫu VACOM

## Bài viết tự do — hợp đồng nội dung

- Theo yêu cầu hợp nhất: Tạo bài mở thẳng editor tự do, bỏ lựa chọn hai trường. Nháp structured cũ được chuyển khi người dùng bấm Mở để chỉnh sửa; bản published structured chỉ chuyển ở nháp mới khi Soạn bản sửa hoặc phục hồi lịch sử. Nội dung hai phần giữ dưới tiêu đề H1 có thể sửa/xóa, textSize chuyển thành labStyle, refs/tệp và caption giữ nguyên. Không tự thay đổi revision published; chưa thêm hoặc bắt buộc tag loại bài.

- Điều chỉnh theo yêu cầu mới: freeform không bắt buộc hai phần description/resolution hoặc giới hạn số lần lặp. Hai mục slash chỉ là mẫu tùy chọn; xuất bản yêu cầu tiêu đề và văn bản không rỗng. Structured vẫn kiểm đủ hai trường. Migration bổ sung: `20261226000100_optional_freeform_sections.sql`.

- Bước 6 tìm cả văn bản ngoài hai section bắt buộc từ content_text do server trích, chỉ trên bản đang công khai. Giữ thứ tự ưu tiên tiêu đề/mô tả/xử lý hiện có và thêm toàn bài ở mức ưu tiên thấp hơn. Lưu nháp không thay cache search; publish/archive làm mới gợi ý và bắt đầu lại phân trang. Không thay chính sách quyền: Admin có thể cùng biên tập, version cũ bị từ chối; Viewer chỉ đọc nội dung/tệp hiện hành được công khai.

- Bước 5 đưa lựa chọn tự do/hai phần riêng vào Tạo bài, chọn editor theo format của revision; preview/public/history dùng chung tài liệu tự do. Chuyển bài cục bộ là thao tác chủ động sao chép sang nháp mới, không xóa bản gốc; ảnh data URL chuyển thành tệp upload. Nhãn H1 cũ không tự gắn định danh khi nhập; cần chèn lại từ menu `/` nếu chưa có sectionKind.

- Bước Storage cung cấp màn nháp riêng từ link trong Bài viết tự do. Theo yêu cầu người dùng, mở editor chỉ sinh UUID client; ensureDraft tạo nền khi nhập chữ/chọn tệp đầu tiên, upload chờ có mã. Không có nút tạo nháp trước; rời editor chưa thao tác không có bản ghi. Danh sách/xuất bản chính thức nối ở bước tiếp theo. Các upload phải hoàn tất hoặc được bỏ trước khi lưu nháp; phần nội dung chữ vẫn được phép chưa hoàn chỉnh.
- Upload server giữ allowlist gateway hiện có, không GIF; bài thử local cũ giữ nguyên. Bỏ tệp khỏi bài gỡ tham chiếu sau khi lưu, không xóa blob thuộc lịch sử. Chưa có worker dọn staged blob khi upload bị ngắt/rời trang trước khi lưu.

- Hai phần bắt buộc khi xuất bản được nhận diện bằng `heading.attrs.sectionKind` (`description`/`resolution`), hiển thị H1. Đổi chữ tiêu đề không đổi loại phần.
- Nội dung phần kết thúc ở H1 kế tiếp; H2/H3 nằm trong phần hiện tại. Chỉ cho phép một phần mỗi loại và mỗi phần có chữ khi xuất bản; nháp được phép chưa hoàn chỉnh.
- Bài thử cũ có H1 chỉ mang nhãn chưa có định danh không được tự chuyển theo tên; người dùng cần chèn lại tiêu đề từ menu `/` khi chuyển sang luồng mới.
- Đây là quy ước triển khai từ kế hoạch người dùng đã đồng ý; ảnh hưởng editor tự do, xem trước và validator xuất bản sắp triển khai. Spec trong docs/ giữ nguyên.

## Bổ sung UX02-S — 20/12/2026

Người dùng đã đồng ý bổ sung gợi ý khi đang gõ vào kế hoạch. Các lựa chọn chi tiết sau là giả định thiết kế để thử, không phải cấu hình backend đã duyệt.

| Giả định | Lý do | Màn hình ảnh hưởng |
| --- | --- | --- |
| Gợi ý từ 2 ký tự, debounce khoảng 350 ms, tối đa 5 bài; không gọi lúc bộ gõ đang composition | Giảm nhiễu, giữ nhập tiếng Việt và tránh request mỗi phím | Trang chủ, kết quả tra cứu |
| Tạm giới hạn request gợi ý trong tab: cách nhau ít nhất 3 giây, tối đa 10/60 giây; TTL bộ nhớ cùng query/bộ lọc tối đa 15 giây | Code search có ngưỡng 30 lượt/phút/actor, chưa có quota gợi ý riêng; cần thử runtime và nhiều tab | Combobox và phản hồi giới hạn tần suất |
| Gợi ý theo query/bộ lọc đang nhập, kết quả chính chỉ đổi khi submit; Enter chỉ mở bài nếu chủ động chọn dòng | Phân biệt gợi ý với kết quả đã áp dụng và tránh mở nhầm bài | Trang chủ, kết quả tra cứu |
| Tái dùng API search chỉ là gợi ý bài theo phần đã nhập; chưa cam kết hoàn thành từ đang gõ dở | Implementation hiện có token/fuzzy/exact, chưa có prefix endpoint riêng. Nếu thử không đạt thì ghi phụ thuộc backend; không tự mở rộng scope | Gợi ý bài, nghiệm thu UX02-S |

Chi tiết API, hành vi và ca kiểm tra tại [UX02-S trong kế hoạch](UX-UI-METRONIC-PLAN.md#ux02-s--gợi-ý-bài-khi-đang-gõ-bổ-sung-20122026). Các giả định mô phỏng lịch sử bên dưới cần được đọc theo bối cảnh bản mẫu cũ.

**Phạm vi demo đã được duyệt theo [kế hoạch](PLAN.md).** Bảng dưới ghi cách mô phỏng và các giả định dùng để trình diễn. Trạng thái của từng quyết định nghiệp vụ hoặc kỹ thuật cho sản phẩm thật được theo dõi tại [sổ quyết định của spec](../docs/specs/00-decisions.md).

| Giả định đề xuất | Lý do | Màn hình bị ảnh hưởng |
| --- | --- | --- |
| Seed Supabase dùng Admin Auth đã liên kết làm người tạo/xuất bản, 12 bài có tiền tố [DEMO], mã bài do sequence cấp và không tạo tệp giả. | Yêu cầu seed bằng SQL Editor ngày 20/12/2026 chưa chỉ định tài khoản/số lượng; tái sử dụng các tình huống mẫu trong frontend, không tạo mật khẩu hay metadata trỏ tới blob không tồn tại. | Trang chủ, tra cứu, danh mục, quản lý bài, nháp và lịch sử |
| Bản Supabase dùng thử chỉ nhận PDF, DOCX, TXT, JPG/JPEG, PNG, WebP; kiểm định dạng/kích thước rồi cho gắn và xuất bản tệp, không hiển thị cảnh báo antivirus. | Người dùng chọn phạm vi demo/dùng thử và yêu cầu giữ trọn luồng upload/publish/download ngày 19/12/2026. Chưa tích hợp antivirus; đây là ngoại lệ FILE-R03 cho bản dùng thử, không sửa spec. | Soạn bài, xem trước, xuất bản, đọc bài và tải tệp |
| Dùng thẻ hướng dẫn, ô tra cứu và thao tác soạn của Quản trị viên trong bố cục ba cột. Bỏ tương tác xã hội và dùng lưu trữ có xác nhận. | [AGENTS.md](../AGENTS.md) mô tả bảng tin, còn [phạm vi MVP §3](../docs/product-spec.md) giới hạn Người xem ở đọc, tìm, tải tệp và loại trừ bảng tin, bình luận. Lưu trữ giữ được liên kết cũ và lịch sử bài. | Cẩm nang xử lý sự cố, chi tiết bài, quản lý bài, soạn bài |
| Đặt danh mục luồng ở `/demo`, giữ `/` cho nhân viên. Thanh công cụ có thể nạp sẵn phiên Người xem/Quản trị viên mẫu. | Người trình bày cần bắt đầu lại từng kịch bản. READ-R01 yêu cầu người đọc thấy ngay sự cố và ô tìm kiếm sau đăng nhập. | Danh mục luồng, cẩm nang, thanh công cụ |
| Giữ màu nút chính xanh theo AGENTS.md và dùng nguyên logo đỏ có khẩu hiệu đen. Thiết kế máy tính trước, bố cục co giãn khi hẹp. | Tệp thương hiệu không có màu xanh để đối chiếu. AGENTS.md và D-17 khác nhau về kích thước màn hình cần nghiệm thu. | Khung chung, đăng nhập, các bảng quản trị |
| Dùng dữ liệu giả gồm bài 123 đã xuất bản, bài có nháp mới, bài chưa từng xuất bản, bài đã lưu trữ, bài chưa phân loại và hai sản phẩm có cùng mã lỗi. Dùng kết quả định sẵn cho kịch bản tìm khác từ và lỗi dịch vụ. | Đây là các trường hợp phân biệt được trên giao diện. D-10/D-11/D-12/D-21/D-22 còn thiếu dữ liệu, môi trường và phép đo chất lượng. | Cẩm nang xử lý sự cố, kết quả, chi tiết |
| Hướng dẫn mẫu nêu cách thu thập thông tin để chuyển kỹ thuật qua kênh hiện có. | Spec §5 chưa nêu địa chỉ liên hệ, đồng thời để chức năng gửi yêu cầu ngoài MVP. | Phương án xử lý trên chi tiết và xem trước |
| Dùng tài khoản và phiên mẫu theo luồng cục bộ. Thể hiện mật khẩu tạm một lần, đổi lần đầu, hết phiên, khóa và đặt lại. | Cần duyệt hành trình cấp quyền. Danh tính thật, chính sách công ty và đăng nhập một lần còn chờ D-01/D-02/D-14. | Đăng nhập, đổi mật khẩu, quản lý Người xem, mở liên kết nội bộ |
| Nháp cho phép thiếu trường. Khi xuất bản, tiêu đề và hai phần có chữ hiển thị, chú thích ảnh được tính. Quản trị viên xác nhận đã kiểm tra. Khôi phục tạo nháp và giữ nguyên mã. | D-03/D-04/D-18 đề xuất các hành vi này để phân biệt soạn dở, đã xác minh và đang áp dụng. Chu kỳ gắn nhãn cần rà lại sau 90 ngày là giả định. | Soạn, xem trước, lịch sử, chi tiết |
| Dùng tệp mẫu và mô phỏng tiến trình, trạng thái sẵn sàng, bị từ chối hoặc thất bại trong từng vùng soạn. Thử giới hạn 20 MiB/tệp, 20 tệp riêng biệt và 100 MiB/phiên bản. | D-05/D-06/D-07/D-13/D-19 còn mở về trình soạn, hạn mức, giữ tệp, hạ tầng và công cụ quét. Có thể duyệt hành vi lỗi và thử lại bằng kịch bản tệp mẫu. | Soạn, xem trước, chi tiết và tải tệp |
| Bỏ ghim chỉ ẩn. “Đã xử lý” đóng lần sự cố hiện tại. Lần tái diễn tạo thông báo mới. | D-08 tách trạng thái xử lý khỏi vị trí hiển thị. Cần để Quản trị viên và Người xem cùng kiểm tra hệ quả trong demo. | Quản lý sự cố, trang kho, chi tiết bài |
| Thông tin phân loại tùy chọn, phiên bản là mô tả tự do. Cách gọi khác có thể có phạm vi sản phẩm và một chiều. | D-09 chưa có quy ước phát hành chung. Điền thiếu thông tin phân loại vẫn cần xuất bản và tra cứu được. | Soạn, kết quả, chi tiết, danh mục |
| WP09 tạm hoãn. Khi triển khai lại, thống kê và nhật ký dùng sự kiện mẫu, chia riêng truy vấn không kết quả, suy giảm và lỗi. | D-16 chưa chốt chính sách nhật ký thật. Các nhóm riêng giúp Quản trị viên chọn đúng việc cần làm khi thấy một truy vấn bất thường. | Truy vấn tìm kiếm, nhật ký quản trị |
| Mã nguồn và tài nguyên chạy demo nằm ở `frontend/`. Danh mục luồng mở tại `/demo`, với `/frontend` là lối vào bổ sung. | WP00 đặt mã nguồn tại `frontend/`, còn sơ đồ điều hướng và §2 dùng `/demo` làm điểm vào danh mục. | Danh mục luồng, khung chung |
| Chế độ xem được lưu cục bộ. Kịch bản về bình thường sau khi đổi chế độ hoặc tải lại. Kịch bản lỗi đọc trả kết quả sau một lần bấm “Thử lại”. | Giao diện giữ hành vi bình thường và Demo cho lặp lại nhánh lỗi mà không cần máy chủ. | Nút chuyển chế độ, thanh công cụ, kết quả tra cứu, chi tiết bài |
| Ở WP03–WP04, nội dung tạo mới và tệp được giữ trong bộ nhớ của tab khi chuyển vai. Tải lại trang đưa kho bài về dữ liệu gốc. Hai vùng soạn hỗ trợ định dạng văn bản bằng Tiptap và hoàn tác. | Cần bấm hết hành trình trong cùng tab với bộ công nghệ hiện có. Tiptap được chọn cho bản mẫu. Quyết định triển khai thật còn mở ở D-05 và D-13, xem [lưu trữ định dạng](RICH-TEXT-STORAGE.md). | Quản lý bài, soạn, xem trước, chi tiết Người xem |
| Trạng thái tệp chờ kiểm tra, xung đột lưu và chỉ mục được điều khiển bằng kịch bản demo. Hoàn tất hoặc bỏ tệp chưa sẵn sàng trước khi lưu hoặc xuất bản. | Prototype minh họa cách Quản trị viên xử lý từng trạng thái. Khi dùng tệp tại máy, demo kiểm tra loại theo đuôi tệp, giới hạn dung lượng và khả năng đọc ảnh. | Soạn, xem trước, xuất bản, kết quả tra cứu |
| Trạng thái ghim và lịch sử sự cố được giữ trong bộ nhớ của tab khi đổi vai. Kịch bản năm sự cố ghim nạp thông báo trên năm bài mẫu đã xuất bản, dùng lại lần đang diễn ra nếu đã có. | Cần thử giới hạn ba thông báo ở trang kho và mở danh sách đầy đủ trong cùng một phiên demo. | Quản lý sự cố, cẩm nang, danh sách sự cố công khai |
| Các bài mẫu từng công khai bắt đầu từ phiên bản 1. Bản sửa, bản phục hồi, lịch sử và tham chiếu tệp được giữ trong bộ nhớ tab. | Dữ liệu mẫu ban đầu chỉ có một bản xuất bản cho mỗi mã. Cần giữ nội dung và tệp của từng phiên bản để so sánh, lưu trữ và phục hồi qua các vai trong cùng một phiên. | Quản lý bài, lịch sử phiên bản, soạn nháp, chi tiết Người xem |
| WP07 khởi tạo một Quản trị viên và một Người xem. Tài khoản mô phỏng, mã kiểm tra mật khẩu và phiên được lưu trong localStorage để giữ đăng nhập khi tải lại. Mật khẩu gốc không được lưu. Đổi vai qua đăng xuất và đăng nhập. Tệp mẫu phục vụ minh họa và giao diện kiểm tra phiên trước thao tác mở tệp. | Cần đánh giá hành trình cấp Người xem và giới hạn quyền theo phiên mô phỏng. | Cẩm nang xử lý sự cố, đăng nhập, đổi mật khẩu, quản lý Người xem, tải tệp từ bài |
| WP08 giữ danh mục bằng mã nội bộ ổn định trong tab. Khi không chọn bộ lọc sản phẩm, cách gọi theo sản phẩm chỉ được xét khi tìm bài thuộc sản phẩm đó. | Đổi tên danh mục cần phản ánh ngay ở bài và bộ lọc. Cùng một cách gọi có thể mang nghĩa khác nhau ở các sản phẩm. | Danh mục, màn soạn, kết quả tra cứu và chi tiết bài |

- Loại bài viết: mỗi bản sửa đổi có tối đa một loại. Ba loại khởi tạo có ID `news`, `issue`, `training`, nhãn lần lượt Tin tức, Báo lỗi, Đào tạo (HDSD); danh mục có thể bổ sung thêm theo yêu cầu quản lý sau đó. Bài cũ không tự gán loại; nháp được để trống, xuất bản mới yêu cầu chọn loại. Loại tách khỏi tag hiện tại và không áp đặt cấu trúc nội dung. Áp dụng cho soạn bài, xem trước, lịch sử, danh sách và tra cứu. Theo kế hoạch đã được người dùng chấp thuận.

- Theo yêu cầu quản lý Loại bài viết: danh mục cho phép thêm, sửa tên, ngừng sử dụng và dùng lại giống Sản phẩm/Phân hệ. Ba loại ban đầu giữ nguyên ID và liên kết bài. Loại đã ngừng dùng không được gán mới, nhưng bài/nháp đang gắn vẫn giữ và được lưu lại. Bộ lọc vẫn cho tra cứu loại đã ngừng dùng; Khám phá hiển thị loại đang dùng và loại ngừng dùng đang được chọn. Tên hiển thị lấy theo danh mục hiện tại giống các danh mục khác.

- Theo yêu cầu cập nhật theme mới nhất, ứng dụng chỉ hỗ trợ Sáng/Tối bằng nút icon chuyển trực tiếp trên header, bỏ dropdown và chế độ theo hệ thống. Mặc định Sáng; giá trị system cũ chuyển về Sáng. Lựa chọn lưu theo trình duyệt và đồng bộ giữa các tab. Dark mode dùng màu nhấn xanh lam dịu; logo và màu nội dung giữ nguyên, màu lỗi vẫn theo ngữ nghĩa cảnh báo.
# Điều chỉnh mục Sự cố đang diễn ra (2026-12-28)

- Theo yêu cầu người dùng mới nhất, mục trên trang chủ chỉ hiện bài đã xuất bản, đang ghim và có loại `issue` (Báo lỗi) ở phiên bản công khai. Riêng `/incidents` lấy tất cả bài đã xuất bản và đang ghim, không giới hạn loại bài.
- Đây là điều chỉnh so với spec 007 vốn lấy mọi bài ghim. `issue` là mã loại bài, không phải hashtag; không dùng tên hiển thị để lọc vì danh mục có thể đổi tên. Bộ lọc được áp dụng tại API trước khi đếm và phân trang.

## Tái kiểm tra phiên — 2026-12-28

- Theo kế hoạch chuyển đổi người dùng đã duyệt: các nghiệp vụ thuần database gọi RPC trực tiếp bằng token người dùng; Edge giữ tác vụ Auth đặc quyền và file. Không đổi nghiệp vụ hay quyền truy cập bảng, không chuyển upload/download sang Storage trực tiếp ở đợt này. Route matrix và cấu hình rollback trong `backend-supabase/SUPABASE-TRANSPORT.md`.

- Theo kế hoạch tối ưu người dùng đã duyệt: tái dùng kết quả xác minh trong bộ nhớ tối đa 30 giây cho chuyển URL/focus; không thay thời hạn token, idle hoặc phiên tuyệt đối ở server. Reload vẫn xác minh ngay, 401 và Thử lại bỏ qua TTL. Áp dụng cho shell/đăng nhập/màn hình bảo vệ; API luôn kiểm quyền hiện hành. Nếu Admin thu hồi quyền, request dữ liệu vẫn bị server từ chối; điều hướng shell có thể cập nhật quyền ở lần tái kiểm tra kế tiếp.
