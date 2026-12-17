# 004 — Hình ảnh và tệp đính kèm

CONFIRMED: lưu ảnh/tệp lâu dài trong mô tả và phương án. ASSUMPTION: giới hạn/retention D-06/D-07. BLOCKED: storage production D-13, scanner D-19, editor integration D-05.

## Luồng upload và tải

1. Admin lưu bài nháp để có ArticleId rồi chọn/kéo thả/dán ảnh hoặc thêm tệp trong một editor.
2. Upload có progress, status pending, ready, rejected hoặc failed; chưa ready không được publish. Upload không đồng nghĩa tự xuất bản file.
3. Server kiểm giới hạn, ghi blob vào quarantine bằng key ngẫu nhiên, kiểm MIME/nội dung/checksum và scan; thành công mới chuyển Ready.
4. Editor nhận AttachmentId, hiển thị preview hoặc link. Khi save draft, server kiểm tất cả ID thuộc bài và ghi refs kèm section (description/resolution).
5. Khi Viewer tải, server xác thực và xác nhận file được tham chiếu bởi revision đang published của một bài còn published; sau đó stream. Tệp chỉ có trong draft/history không được Viewer đọc.

## Quy tắc

- FILE-R01: Chỉ Admin upload. Tối đa 20 MiB/tệp, 20 file khác nhau/revision và 100 MiB tổng/revision theo D-06. Giới hạn body trên proxy/server tương thích và chặn sớm; kiểm tổng dung lượng lại khi publish.
- FILE-R02: Allowlist JPEG, PNG, WebP, PDF, TXT, LOG, CSV, DOCX, XLSX. Kiểm extension, MIME, signature/cấu trúc khi có; không tin filename/header của client. File text xử lý như download, không HTML. Không chạy macro hay trích nội dung file để search trong MVP.
- FILE-R03: Scanner unavailable thì giữ pending, không Ready; failed sau retry giới hạn vẫn không được publish. Rejected có lý do an toàn cho UI, không lộ đường dẫn máy chủ. D-19 chặn bật upload production nếu chưa có giải pháp.
- FILE-R04: Blob nằm ngoài thư mục static/public; tên lưu ngẫu nhiên, filename gốc chỉ dùng hiển thị sau escape. Không nhận arbitrary path/URL do client đưa làm storage key. Không global dedup giữa bài trong MVP để tránh quyền chéo khó kiểm soát.
- FILE-R05: File gắn với ArticleId. Tái dùng cùng file trong các revision của cùng bài được phép, không copy blob; không dùng AttachmentId bài khác. Ref giữ section và thứ tự. Xóa ảnh khỏi draft chỉ bỏ ref draft, không xóa file còn ở published/history.
- FILE-R06: API file/thumbnail kiểm quyền mỗi request; Admin đọc file draft/history thuộc bài tồn tại, Viewer chỉ current published refs. Unauthorized/file không thuộc phạm vi trả lỗi chung; không lộ metadata, checksum hay trạng thái upload cho Viewer.
- FILE-R07: MVP stream qua API có kiểm session, không cấp URL file công khai/URL dài hạn. Các response file riêng tư không được public-cache. Session bị revoke thì request tải mới bị từ chối; không thể thu hồi byte đã tải hoặc response đang stream.
- FILE-R08: Ảnh raster đã xác minh được inline; tạo thumbnail có giới hạn kích thước/pixel để chống ảnh nén kích thước giải nén quá lớn. File còn lại Content-Disposition attachment, nosniff. Tên Unicode cần header an toàn. Thumbnail có cùng quyền và vòng đời với bản gốc.
- FILE-R09: Upload được lưu nhưng chưa có revision ref là staged. Job sau 24h có thể xóa staged mồ côi bằng cơ chế claim/lock, kiểm lại không có ref trước xóa. Save đang đua với job phải thành công giữ ref hoặc trả 409 file_expired; không tạo ref trỏ blob mất. Không purge file đã được bất kỳ revision nào tham chiếu theo D-07.
- FILE-R10: Blob và SQL không có transaction chung: persist blob xong mới Ready metadata; save ref chỉ nhận Ready. Cleanup lỗi giữ trạng thái để retry, không báo đã xóa nếu blob còn. Upload đứt giữa chừng dọn bằng manifest/job, không để file partial thành Ready.
- FILE-R11: Kiểm attachmentRefs theo đúng ArticleId, revision, vùng và trạng thái Ready. Tệp trong demo nằm ở danh sách riêng của từng vùng; nếu JSON có node tham chiếu tệp thì ID phải khớp refs. Server dựng URL tải có kiểm quyền.
- FILE-R12: Backup file gốc + metadata + revision refs; thumbnail có thể tái sinh. Lưu SHA-256 để kiểm phục hồi, không dùng checksum thay kiểm quyền. Admin chịu trách nhiệm che thông tin khách hàng trong ảnh trước publish; không tự nhận hệ thống đã ẩn danh.

## Lỗi và trải nghiệm

413 quá dung lượng, 415 loại không hỗ trợ, 422 validation/scan rejected, 409 ref hoặc version xung đột, 503 storage/scanner chưa sẵn sàng. Retry upload là thao tác rõ của Admin, mỗi lần có thể tạo staged file mới rồi cleanup; UI không chèn attachment trùng khi callback đến muộn. Save/publish báo file nào chưa Ready và giữ nội dung đang soạn.

## Nghiệm thu

| ID | Tình huống | Kỳ vọng |
| --- | --- | --- |
| FILE-AC01 | Upload hợp lệ rồi gắn vào mô tả và publish | Viewer thấy/tải đúng file; thumbnail đúng quyền |
| FILE-AC02 | File nằm trong draft mới hoặc revision cũ không còn current | Viewer đoán URL vẫn không tải được |
| FILE-AC03 | Đổi đuôi HTML thành PNG hoặc MIME giả | Bị từ chối, không render nội dung thực thi |
| FILE-AC04 | Vượt giới hạn tệp/tổng revision | 413 hoặc 422 tương ứng; bài cũ không thay đổi |
| FILE-AC05 | Scanner chết/quarantine pending | Không publish được refs đó; không tự cho qua |
| FILE-AC06 | Bỏ ảnh khỏi draft nhưng còn trong public/history | Blob không bị xóa; current public vẫn đọc được |
| FILE-AC07 | Cleanup đồng thời save ref | Không có dangling ref; kết quả save/expired rõ ràng |
| FILE-AC08 | Đăng xuất/khóa account rồi dùng URL cũ | Request mới bị từ chối |
| FILE-AC09 | Khôi phục backup vào nơi riêng | Checksum file gốc khớp; mở được ảnh và tải tệp đúng quyền |
| FILE-AC10 | Upload network interrupted hoặc storage full | Không có Ready partial; UI báo lỗi và cho thử lại |
