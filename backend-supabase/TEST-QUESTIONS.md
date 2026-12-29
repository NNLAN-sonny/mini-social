# Nghiệm thu Hỏi đáp nội bộ – Phase 4, ticket #20

Ngày kiểm thử 29/12/2026. Đợt QA20-1798514642382.

Kết quả gồm 29 nhóm kiểm thử production đạt, build TypeScript/Vite đạt,
26 kiểm thử frontend đạt, 45 kiểm thử backend đạt và toàn bộ migration / SQL hồi quy đạt.
Danh sách kết quả nằm trong tests/questions-production-results.json.

## Môi trường và cách kiểm tra

- Backend production ywzpqkofcznicwgnvjuv, sau khi đồng bộ ba migration và deploy Edge Function api.
- Frontend mã hiện tại chạy bằng Vite trên http://127.0.0.1:5173, Chromium headless.
  Auth, RPC, Edge và Storage đều kết nối production thật. Chưa xác minh bản frontend đang host trên GitHub Pages.
- Dùng hai tài khoản Admin và hai Viewer riêng, email thuộc example.invalid.
  Việc chuẩn bị phiên thử nghiệm không gửi email. Không dùng mật khẩu của nhân viên.
- Backend được kiểm tra bằng bearer token thật. Quyền đọc/ghi và tranh chấp kiểm tra qua HTTP.
- Kiểm thử bất đồng bộ trên trình duyệt dùng route.fetch để gửi yêu cầu thật tới production,
  sau đó giữ chậm hoặc hủy phản hồi trước khi trả về frontend.
- Không lưu mật khẩu, khóa API hoặc bearer token trong repository.
- Ảnh PNG nhỏ, TXT và PDF dùng dữ liệu tổng hợp. PDF phục vụ kiểm tra upload/download và đối chiếu byte.
  Chưa kiểm tra hiển thị PDF hoặc tất cả loại DOCX/JPEG/WebP trên production.
- Lượt chạy trình duyệt ban đầu dùng cổng 5192 bị CORS từ chối. Chạy lại cổng 5173 được phép đã đạt.
  Không thay đổi danh sách CORS production.

## Đối chiếu tiêu chí nghiệm thu

| Tiêu chí | Kết quả và bằng chứng |
| --- | --- |
| Viewer A đăng kèm ảnh/tệp, Viewer B đọc | Đạt trên production qua API và Chromium. Tag tự động, trạng thái ban đầu chưa phản hồi. |
| Tìm kiếm, hai trạng thái, phân trang, tải/rỗng/lỗi | Production kiểm tra tìm không dấu và phân trang. Trạng thái tải/rỗng/lỗi và quay lại giữ bộ lọc được kiểm tra ở bộ Chromium Phase 2/3. |
| Validation, giữ form khi lỗi, không tạo trùng khi retry | Production trả 422 khi thiếu tiêu đề/nội dung. Chromium thực sự bỏ phản hồi tạo đã thành công rồi gửi lại cùng dữ liệu, chỉ có một câu hỏi. |
| Popup giữ lựa chọn qua trang/lọc/tìm và mở lại | Bộ Chromium Phase 3 nối PostgreSQL cục bộ đã kiểm tra. Production kiểm tra chọn qua tìm kiếm và lưu liên kết khi soạn bài mới. |
| Bài nháp không đổi trạng thái, xuất bản hiển thị phản hồi | Đạt production, bài nháp không lộ trong danh sách bài liên quan. |
| Liên kết độc lập sau xuất bản | Đạt production. Thêm/bỏ liên kết không đổi revisionId. |
| Bỏ liên kết/lưu trữ tính theo bài còn xuất bản | Đạt production với một câu hỏi và hai bài. |
| Nhiều–nhiều, lưu lặp không trùng, lỗi không cập nhật một phần | Đạt production. ID không hợp lệ trả 422 và giữ tập cũ. |
| Viewer không quản trị/xuất bản, bảo vệ bài nháp và tệp | Đạt production. Tệp chưa đăng không lộ cho Viewer B, tệp bài nháp không thể gắn vào câu hỏi. |
| Bài viết hiện có và định dạng cũ hoạt động | Bộ SQL hồi quy trên database cục bộ độc lập đạt. Không sửa bài của nhân viên để thử nghiệm. |
| Không giao diện/API bình luận | Phạm vi mã Hỏi đáp chỉ có tạo/đọc/tìm/liên kết. Không bổ sung bình luận. |
| Build, kiểm tra và luồng đầu cuối | Build đạt. Chromium hoàn thành Viewer đăng và tải tệp, Admin liên kết/xuất bản, Viewer đọc phản hồi trên backend production. |

## Bất đồng bộ

| Tình huống | Kết quả |
| --- | --- |
| Hai POST cùng tác giả và requestId chạy đồng thời | Hai phản hồi cùng ID, database chỉ tạo một câu hỏi. |
| Gửi lại sau khi máy chủ đã tạo | Cùng requestId và dữ liệu trả câu hỏi đã có. Nội dung khác với cùng khóa trả 409. |
| Hai Admin lưu tập khác nhau từ cùng version | Một thành công và một 409, không cập nhật lẫn hai tập. |
| Hai câu hỏi khác requestId cùng nhận một attachment | Một 201, một 422. Không chia sẻ quyền sở hữu tệp sai. |
| PNG và TXT upload đồng thời từ giao diện | Hai tệp sẵn sàng, ảnh hiển thị, Viewer B tải TXT khớp nội dung. |
| Người dùng bỏ tệp khi máy chủ upload xong nhưng phản hồi bị chậm | Form bỏ tệp và không tự gắn lại sau phản hồi muộn. Có thể để lại tệp tạm trên Storage. |
| Trình duyệt mất phản hồi tạo câu hỏi | Form giữ nguyên dữ liệu, gửi lại cùng requestId, chỉ một câu hỏi. |
| Cache sau xuất bản | Sau tải lại, câu hỏi hiện đã phản hồi và bài liên quan. |
| Xung đột popup và lỗi mạng | Bộ Chromium Phase 3 kiểm tra giữ lựa chọn khi lỗi, tải lại phiên bản đã lưu khi 409. |

## Upload và quyền truy cập thực tế

- PNG, TXT và PDF upload qua Edge trả 202, trạng thái ready.
- Download qua Edge trả 200, dữ liệu khớp byte gốc và Cache-Control private, no-store.
- Tệp rỗng, quá 20 MiB và tệp giả PNG bị từ chối.
- Tệp TXT đúng 20 MiB upload/download thành công, xóa tệp tạm trả 204.
- Tệp câu hỏi đã đăng không xóa được qua API tệp tạm.
- Chưa đăng nhập không đọc tệp hoặc gọi RPC Hỏi đáp được.
- Viewer không đọc tệp bài nháp và không dùng tệp của người khác để tạo câu hỏi.
- Chưa kiểm thử scanner thật hoặc chế độ quarantine. Production hiện trả ready theo cấu hình kiểm định demo.

## Dọn dữ liệu

Đã xóa bốn tài khoản Auth và hồ sơ ứng dụng, câu hỏi, bài viết, liên kết và tệp của đợt QA.
Đã kiểm tra chín khóa Storage thuộc tài khoản QA, gồm tệp bị bỏ trong lúc upload và tệp đã xóa qua API.
Truy vấn sau dọn xác nhận số tài khoản Auth, hồ sơ, câu hỏi, bài và metadata tệp QA đều bằng 0.
Danh sách object tại các thư mục thử nghiệm không còn các khóa được tạo.
Dữ liệu thử được xóa theo danh tính tài khoản QA và quan hệ cụ thể, không xóa theo tiền tố tên của nhân viên.
Sequence mã bài/câu hỏi đã tăng trong quá trình kiểm thử và được giữ nguyên.

## Điểm còn cần theo dõi

1. Upload thành công nhưng client hủy hoặc mất phản hồi có thể để lại tệp private chưa được gắn.
   Hệ thống chưa có lịch tự dọn theo tuổi tệp. Dữ liệu của đợt QA này đã được dọn.
2. Vite cảnh báo JavaScript bundle lớn hơn 500 kB. Build vẫn đạt.
3. Chưa chạy production với nhiều chục người dùng cùng lúc, chưa đo p95 tải tệp hoặc tìm kiếm.
4. Bằng chứng E2E dùng frontend cục bộ nối backend production. Bản frontend public cần được
   triển khai từ chuỗi PR #21–#23 theo quy trình phát hành.

## Triển khai và phục hồi

Database production đã áp dụng 20261228000100, 20261228000200 và 20261229000100.
Migration ảnh bìa hỗ trợ trường hợp hàm đã được triển khai trước đó. Edge Function api đã được deploy.

Khi phát hành frontend, giữ cấu hình VITE_DATA_TRANSPORT=rpc và origin trong ALLOWED_ORIGINS.
Kiểm tra danh sách Hỏi đáp, tạo câu hỏi có ảnh và truy cập từ Viewer thứ hai sau phát hành.

Nếu cần phục hồi phiên bản ứng dụng, redeploy frontend và Edge Function từ commit phát hành trước,
giữ các bảng dữ liệu Hỏi đáp để bảo toàn dữ liệu. Mọi bước gỡ schema cần có bản sao lưu và đánh giá
các quan hệ dữ liệu đang tồn tại. Không có down migration tự xóa câu hỏi.

## Lệnh kiểm tra cục bộ

Chạy npm.cmd --prefix frontend run build, node --experimental-strip-types --test "src/**/*.test.mjs"
từ frontend, npm.cmd --prefix backend-supabase test và scripts/test-local-sql.ps1 trong backend-supabase.

Bộ production đã chạy bằng công cụ kiểm thử cục bộ có quyền quản trị dự án để tạo/dọn fixture.
Không chạy lại bộ tạo tài khoản/dữ liệu production trong CI. JSON và ảnh kèm theo chỉ chứa dữ liệu tổng hợp.
