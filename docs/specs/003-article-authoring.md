# 003 — Soạn, xuất bản và quản lý bài

CONFIRMED: Admin viết, ba trường chính, hai phần nội dung có ảnh/tệp. ASSUMPTION: revision/state/giới hạn theo D-03/D-04/D-18. D-05 kiểm định dạng JSON Tiptap trên bài thật.

## Màn hình và luồng

- Danh sách Admin: mã, tiêu đề hiện hành, trạng thái, có bản nháp hay không, người tạo, người cập nhật nháp và thời gian lưu, người xuất bản bản hiện hành; lọc draft/published/archived và tra mã/tiêu đề. Không dùng danh sách này làm endpoint Viewer.
- Form có Tiêu đề, Mô tả lỗi, Phương án xử lý. Hai editor độc lập, thêm ảnh/tệp ngay trong từng phần. Metadata thu gọn và tùy chọn. Không thêm form yêu cầu nguyên nhân/kiểm tra/kết quả thành trường bắt buộc riêng.
- Lưu nháp, xem trước, xuất bản; khi chỉnh bài published, chỉ sửa draft. UI chỉ rõ “Đang sửa bản nháp — người xem vẫn thấy bản đã xuất bản”.
- Ghim là thao tác trên bài đã published, không thêm điều kiện cho việc viết bài thường.

## Quy tắc

- Mọi Admin có thể sửa, xuất bản, lưu trữ và phục hồi bài. Khi publish thành công, server lấy PublishedByUserId từ phiên Admin và ghi PublishedAt vào revision. Thẻ và chi tiết công khai hiển thị người xuất bản bản hiện hành; lịch sử hiển thị người xuất bản của từng bản. Khi A tạo nháp và B lưu sửa, màn quản trị có thể ghi Người tạo: A, Người cập nhật: B. Nếu C xuất bản, thông tin công khai ghi Người xuất bản: C.
- ART-R01: Tạo bài cấp mã CODE-R01; cho lưu draft thiếu cả ba trường. Phải save thành công lần đầu trước upload để file có ArticleId.
- ART-R02: Publish yêu cầu title sau trim có 1–200 ký tự và cả ErrorDescription/Resolution có chữ hiển thị sau sanitize; chú thích ảnh được tính. Chỉ ảnh/file hoặc placeholder không tính là đủ theo D-03. Mỗi phần ≤200 KiB UTF-8; server kiểm lại, không chỉ UI.
- ART-R03: Mỗi vùng là một tài liệu Tiptap JSON. Kiểm version, node, mark, thuộc tính, URL, giới hạn UTF-8 và refs ở server; từ chối cấu trúc chưa hỗ trợ, trích plain text. Khôi phục bản cũ bằng bộ đọc đúng version.
- ART-R04: Mỗi bài có tối đa một working draft. Draft có thể sửa tại chỗ bằng RowVersion; revision đã publish là bất biến. Metadata và attachment reference cùng thuộc revision để sửa draft không rò vào Viewer.
- ART-R05: Hai Admin save cùng version: người tới sau nhận 409, giữ nội dung local để so sánh/tải lại; không ghi đè tự động và không merge rich text âm thầm.
- ART-R06: Publish atomically xác nhận nội dung/file Ready, tạo nội dung revision bất biến, đổi PublishedRevisionId, cập nhật trạng thái/published metadata, search projection, job, người publish và receipt. Nếu transaction thất bại thì bản cũ vẫn công khai. Index semantic lỗi không rollback publish; UI báo index đang cập nhật.
- ART-R07: Publish đồng thời/retry cùng revision không tạo bản xuất bản lặp. Bài đang published có thể có draft mới độc lập; yêu cầu publish mang DraftId và RowVersion. Retry cùng khóa và payload nhận lại kết quả; yêu cầu độc lập dùng version cũ trả 409.
- ART-R08: Archive loại bài khỏi browse/search và unpin notice trong cùng giao dịch. Viewer vào link cũ chỉ nhận dấu hiệu ngừng áp dụng, không xem body cũ. Nội dung/history giữ cho Admin; không hard delete qua UI.
- ART-R09: Admin có thể bắt đầu draft từ revision cũ để phục hồi, nhưng phải xem trước và publish rõ ràng. Restore không đổi mã bài, không hồi sinh ghim tự động và không làm revision cũ thành current chỉ bằng thao tác xem. Nếu đã có working draft, trả 409 working_draft_exists; Admin phải chủ động xử lý/hủy draft đó trước, không ghi đè bản đang soạn.
- ART-R10: Bài archived có thể được publish lại sau khi Admin tạo/kiểm tra draft, xác nhận rõ phục hồi. Bài thay thế là tùy chọn, phải tham chiếu bài khác đang published; không tự redirect khi chưa có người dùng chọn.
- ART-R11: Publish có thao tác xác nhận Admin đã kiểm tra nội dung; server ghi PublishedBy, PublishedAt và thời điểm xác minh trên revision đó. Save draft không đổi VerifiedAt. Sau 90 ngày có badge cần rà lại theo D-18, không tự archive. Nội dung kỹ thuật nhạy thao tác phải có cảnh báo/vai trò thực hiện do Admin biên soạn; không hứa hệ thống tự suy ra an toàn.
- ART-R12: Lưu explicit trong MVP, hiển thị trạng thái chưa lưu và cảnh báo rời trang. Không hứa autosave/offline. Save lỗi giữ state hiện tại trong tab; không tự lưu bài nội bộ vào localStorage. Đổi tab/đóng trình duyệt vẫn có thể mất phần chưa lưu, UI cần báo rõ.
- ART-R13: Trang history chỉ Admin; hiển thị revision, người/ngày xuất bản và xem nội dung riêng. Diff rich text tự động OUT OF SCOPE; có thể xem hai revision bằng hai trang.

## State transition

| Trạng thái trước | Thao tác | Sau / khả năng Viewer |
| --- | --- | --- |
| Chưa có | Tạo/lưu draft | Draft; Viewer không thấy |
| Draft | Publish hợp lệ | Published; thấy revision vừa publish |
| Published | Save draft | Published + draft; vẫn thấy revision cũ |
| Published | Publish draft | Published; thấy revision mới |
| Published | Archive | Archived; không thấy body; ghim bị ẩn |
| Archived | Tạo/save draft | Archived + draft; chưa xuất hiện lại |
| Archived | Publish draft có xác nhận | Published; không tự ghim |
| Published + draft | Hủy draft có xác nhận | Published; revision public không đổi |

Draft bài chưa từng publish có thể bỏ khỏi danh sách bằng archive, giữ mã đã cấp. Chỉ Admin có thể biết bản này; Viewer vẫn nhận 404 vì bài chưa bao giờ công khai. API đọc dùng HasEverPublished để phân biệt với link bài archived từng công khai.

## Nghiệm thu

| ID | Tình huống | Kỳ vọng |
| --- | --- | --- |
| ART-AC01 | Lưu draft chỉ có title | Thành công; Viewer không thấy |
| ART-AC02 | Publish thiếu một trong hai phần, chỉ script hoặc khung trống | 422 theo từng field; không đổi published pointer |
| ART-AC03 | Sửa draft của bài public | Viewer/search/file không thấy nội dung/tệp draft |
| ART-AC04 | Publish có file pending/rejected hoặc file không thuộc bài | 422, bản cũ không thay đổi |
| ART-AC05 | Hai Admin save cùng RowVersion | Một thành công, một 409; không mất bản của người sau trong UI |
| ART-AC06 | Publish thành công nhưng semantic worker lỗi | Bài đọc bằng mã được ngay; có trạng thái index chưa xong; retry worker được |
| ART-AC07 | Archive bài đang ghim | Request Viewer tiếp theo không nhận body/search hit/notice/file chỉ thuộc bài đó |
| ART-AC08 | Phục hồi revision | Có draft để xem trước; mã không đổi; chỉ public sau publish |
| ART-AC09 | Save chứa script/link javascript/ảnh ngoài | 422, giữ nguyên bản đã lưu và không tải ảnh ngoài |
| ART-AC10 | Publish lại sau timeout cùng DraftId/version | Không tạo revision hay job trùng |
| ART-AC11 | Rời editor chưa lưu hoặc save 500 | Cảnh báo/giữ nội dung tại tab; không hiển thị nhầm “đã lưu” |
| ART-AC12 | A tạo, B sửa, C xuất bản; D phục hồi và xuất bản lại | Mã giữ nguyên. Thẻ và chi tiết ghi C rồi D theo bản hiện hành. Lịch sử giữ C và D trên từng bản |
| ART-AC13 | Mở lại hai vùng có danh sách, dấu tiếng Việt, link, tệp và chú thích | Thứ tự/định dạng còn đúng sau save, publish và restore; schema version lạ trả 422 |

## Dữ liệu và phụ thuộc

articles + article_revisions, revision_attachment_refs, metadata relations, RowVersion. Chi tiết tại data-model. Quyền theo AUTH, file theo FILE, search theo SEARCH, mã theo CODE. Thực hiện theo M1–M3 trong implementation-plan.
