# Bài viết tự do (thử nghiệm)

## Luồng soạn chung — cập nhật

Tạo bài mở trực tiếp editor tự do, không chọn kiểu bài. Với nháp cũ, chọn Mở để chỉnh sửa để chuyển nội dung và tệp. Với bài đã xuất bản, chọn Soạn bản sửa; với lịch sử, chọn Phục hồi thành nháp. Các trường hợp đều mở nháp tự do, bản công khai cũ giữ nguyên cho đến lần xuất bản mới. Tag phân biệt báo lỗi/bài viết/đào tạo chưa áp đặt. Cần migration `20261226000400_unified_article_editor.sql` (đã áp cloud).

Các hướng dẫn chọn Hai phần riêng bên dưới là mô tả lịch sử, đã được thay thế bởi luồng chung trên. Chưa kiểm tra UI bằng mắt trong đợt hợp nhất.

Chạy frontend theo hướng dẫn tại `RUN-LOCAL.md` ở gốc repo, đăng nhập bằng tài khoản Admin và chọn **Bài viết tự do · Thử nghiệm** trong điều hướng. Có thể mở trực tiếp `/#/admin/article-lab` khi dùng hash router.

## Nháp và tệp trên máy chủ (bước 4)

Cần áp lần lượt các migration `20261225000100` đến `20261225000600` và cấu hình gateway/Storage hiện có trước khi dùng với cloud. Code chưa tự áp migration hay ghi cloud.

1. Chọn **Tạo bài → Bài viết tự do** (route `/#/admin/articles/new?format=freeform`), hoặc **Soạn bài viết tự do trên máy chủ** trong trang bài thử. Route Storage cũ tự chuyển sang route chính thức. Editor mở ngay; nếu chưa nhập chữ/chọn tệp thì không có request tạo bài. UUID được giữ trong bộ nhớ của phiên soạn. Gõ tiêu đề/nội dung hoặc chọn ảnh/tệp đầu tiên sẽ gọi `ensureDraft()` chạy nền; không cần bấm tạo/lưu nháp trước khi upload.
2. Dùng menu `/` chèn hai phần nội dung. Chọn ảnh trên toolbar hoặc `/ảnh`, dán ảnh bằng Ctrl+V, kéo ảnh vào editor. Ảnh đang tải có chỗ giữ; có thể tiếp tục gõ/move block trong khi tải. Khi ready, JSON chỉ giữ attachmentId, không lưu ảnh base64.
3. Thêm PDF/DOCX/TXT/ảnh ở khu vực đính kèm; thử tệp không hợp lệ, tệp quá 20 MiB, lỗi kết nối và nút **Thử lại**/**Kiểm tra lại**/**Bỏ tệp**. Giới hạn 20 tệp và tổng 100 MiB, server kiểm tra lại khi lưu.
4. Thử gõ và chọn nhiều tệp khi create đang chậm: các thao tác dùng chung một request, nội dung vẫn sửa được, upload chờ có mã bài. Nếu create lỗi, nội dung/tệp vẫn giữ; bấm **Thử lại kết nối bản nháp** hoặc **Thử lại** ở hàng tệp để dùng lại UUID cũ. Sau khi tải xong, chọn **Lưu nháp**; URL chuyển sang mã bài đã lưu. Đọc tệp qua gateway bearer, không dùng URL Storage công khai.
5. Tải lại trang (đăng nhập lại nếu cần), mở đúng URL có mã bài hoặc mở bài từ **Quản lý bài viết** để kiểm tra nội dung/ảnh/tệp vẫn giữ đúng.
6. Bỏ ảnh/tệp khỏi bài rồi lưu lại. Tham chiếu trong nháp bị bỏ; blob không được xóa ngay vì phiên bản lịch sử có thể còn dùng. Nếu chỉ xóa block ảnh trong editor khi đang tải, tệp ready vẫn hiện trong danh sách đính kèm để người dùng giữ hoặc bỏ chủ động.
7. Thử rời trang khi còn thay đổi/upload, chọn ở lại hoặc xác nhận rời. Chưa có worker tự dọn blob tải xong nhưng chưa được lưu tham chiếu; upload bị ngắt có thể cần dọn tệp tồn sau này.

## Luồng chính thức (bước 5)

1. Tạo bài tự do, dùng `/` chèn Mô tả lỗi và Phương án xử lý; thêm chữ/ảnh/tệp, điền Thông tin bổ sung và lưu nháp.
2. Chọn Xem trước: tiêu đề, phân loại, tài liệu và ảnh dùng cùng cách hiển thị với trang đọc. Thử thiếu/trùng phần để xem lỗi kiểm tra xuất bản. Sửa rồi lưu trước khi xác nhận đã kiểm tra và Xuất bản.
3. Mở bài công khai; kiểm ảnh inline không bị lặp lại ở mục đính kèm. Mở Quản lý bài → Soạn bản sửa: phải mở editor tự do, bản công khai không đổi trong lúc sửa nháp.
4. Xuất bản lần hai; mở Lịch sử, xem từng phiên bản. Phục hồi phiên bản khi không còn nháp hiện tại; rà soát rồi xuất bản lại. Thử Lưu trữ, sau đó phục hồi và xác nhận phục hồi bài trước khi xuất bản.
5. Tạo bài bằng lựa chọn Hai phần riêng để kiểm tra luồng cũ vẫn hoạt động.
6. Trong danh sách bài thử cục bộ đã lưu, chọn Chuyển thành nháp trên máy chủ. Chờ upload rồi lưu; bản cục bộ vẫn giữ nguyên. Bài cũ có H1 chưa định danh cần chèn lại tiêu đề từ `/` trước khi xuất bản. Dữ liệu không hỗ trợ được báo lỗi trước khi tạo nháp.

Các bước kiểm thử tự động và giới hạn kiểm tra cloud được ghi trong `backend-supabase/TEST-RESULTS.md`. Chưa đi thử trực quan trên trình duyệt ở bước này.

## Tìm kiếm và quyền (bước 6)

1. Thêm một H1 không gắn sectionKind sau phần xử lý và một đoạn chữ riêng bên dưới. Lưu/xuất bản, tra cứu bằng chữ trong đoạn đó, chữ không dấu, prefix, alias hoặc mã lỗi; thử bộ lọc sản phẩm/phân hệ/nhãn/người xuất bản.
2. Mở bản sửa, thêm từ khóa mới nhưng chỉ lưu nháp: Viewer vẫn thấy kết quả/nội dung phiên bản cũ. Xuất bản bản sửa: từ khóa mới được tìm thấy, gợi ý header và phân trang được làm mới.
3. Mở cùng bài trong hai phiên Admin. A lưu, B lưu/xuất bản/hủy/lưu trữ bằng version cũ phải nhận lỗi; B tải lại để tiếp tục. Nội dung A và bản công khai không bị ghi đè.
4. Viewer không vào màn quản trị/nháp/history. Ảnh chỉ nằm trong nháp hoặc lịch sử không đọc được; lưu trữ bài làm kết quả thường biến mất và liên kết công khai trả thông báo ngừng áp dụng. Phục hồi/xuất bản lại cập nhật kết quả theo revision được chọn.
5. Kiểm tra bài Hai phần riêng vẫn tìm kiếm và xuất bản bình thường. Chạy test tự động theo `backend-supabase/TEST-RESULTS.md`; các thao tác browser trên đây chưa được đi thử trực quan ở bước này.

## Bài thử lưu trên trình duyệt

Kịch bản thử:

1. Chọn **Tạo bài thử**, nhập tiêu đề và viết nội dung bất kỳ trong editor Tiptap. Chọn một đoạn chữ, nhấn **S₂** để mở thanh trượt cỡ chữ rồi chọn mức 1–4 (mặc định là 2). Thử màu chữ, in đậm/nghiêng/gạch chân, căn trái/giữa/phải/đều, H1/H2/H3, danh sách, checklist, trích dẫn, khối mã và hoàn tác/làm lại.
2. Ở đầu một dòng trống, gõ **/** để mở menu chèn khối. Gõ tiếp để lọc, dùng **↑/↓** và **Enter** để chọn hoặc **Esc** để đóng. Thử hai mẫu **Mô tả lỗi** và **Phương án xử lý**: mỗi mẫu chèn tiêu đề H1 cùng một dòng trống để viết tiếp.
3. Chụp màn hình, đặt con trỏ trong vùng nội dung và nhấn **Ctrl+V** để chèn ảnh tại vị trí đó. Có thể kéo thả ảnh vào vùng nội dung hoặc chọn nút **Chèn ảnh trong nội dung**. Kéo thả tệp vào khu vực đính kèm hoặc chọn **Chọn tệp** để thêm tệp riêng. Xem trước ảnh, thử tệp vượt giới hạn để kiểm tra thông báo. Sau đó chọn **Lưu bài thử**.
4. Chọn **Xem trước** để đối chiếu cỡ chữ, heading, căn lề và chiều rộng nội dung với vùng soạn thảo; mở/tải tệp rồi quay lại trang soạn để sửa.
5. Tải lại trang, mở bài đã lưu để kiểm tra định dạng chữ, màu, căn lề, nội dung và tệp vẫn còn.
6. Xóa một bài hoặc chọn **Xóa tất cả** và xác nhận để đặt lại dữ liệu thử.

Dữ liệu nằm trong IndexedDB của trình duyệt, được tách theo tài khoản Admin và không gửi tới API bài viết. Ảnh chèn trong nội dung được lưu cùng văn bản; tệp chọn ở khu vực đính kèm nằm trong danh sách riêng. Chế độ này không xuất bản hay đưa bài thử vào tìm kiếm. Giới hạn ảnh trong nội dung: 20 MB mỗi ảnh, định dạng PNG/JPEG/WebP/GIF. Giới hạn đính kèm: 20 tệp, 20 MB mỗi tệp, 100 MB mỗi bài; dung lượng lưu thực tế còn phụ thuộc trình duyệt.
