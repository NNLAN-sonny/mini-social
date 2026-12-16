# 007 — Ghim bài và thông báo sự cố hiện tại

CONFIRMED: Admin ghim, mọi người vào web thấy lỗi đang xảy ra. ASSUMPTION: vòng đời active/resolved, mặc định và danh sách theo D-08. Phụ thuộc ART, READ, AUTH.

## Luồng

Admin chọn “Ghim — sự cố đang diễn ra” ở bài published. Hệ thống tạo/ghim notice active, lấy title và mô tả ngắn từ published revision nên không bắt Admin nhập thêm form. Admin có thể sửa tóm tắt/phạm vi nếu cần. Viewer thấy notice ở trang chủ, mở đúng bài. Khi xử lý xong Admin chọn “Đã xử lý”.

## Quy tắc

- NOTICE-R01: Notice là dữ liệu độc lập tham chiếu ArticleId, không phải trạng thái lỗi vĩnh viễn của bài. Một bài có thể có nhiều lần sự cố theo thời gian, tối đa một notice active hiện hành.
- NOTICE-R02: Chỉ bài published được ghim. Draft/archived không hợp lệ dù biết ID. Chỉ Admin tạo/sửa/ghim/bỏ ghim/resolve; API kiểm quyền.
- NOTICE-R03: Pin tạo notice active nếu chưa có, hoặc re-pin active đang ẩn. Title mặc định từ title published, summary lấy plain text mô tả (tối đa 300 ký tự); ScopeText tùy chọn ≤300, mặc định “Phạm vi chưa xác định”. CustomTitle ≤200/CustomSummary ≤500 là tùy chọn. Các giá trị mặc định được dựng từ revision public hiện hành, không đọc draft.
- NOTICE-R04: Có Status=active/resolved và IsPinned độc lập. Unpin chỉ ẩn, status vẫn active; resolve đặt resolved/IsPinned=false/ResolvedAt. Re-pin một notice đã resolved không sửa lịch sử: tạo notice active mới cho lần tái diễn.
- NOTICE-R05: Pin notice đã active+pinned là idempotent, không đổi PinnedAt nếu retry. Sau unpin rồi pin lại cập nhật PinnedAt. Tạo đồng thời bị chặn bởi invariant unique active/ArticleId, response trả notice hiện hành thay vì duplicate.
- NOTICE-R06: Trang chủ hiện 3 notice đầu, có “Xem tất cả” khi nhiều hơn, sắp PinnedAt giảm dần/Id ổn định. Không cần kéo thả, severity hay realtime. Mỗi mục có mã bài, title, summary, scope, chữ “Đang diễn ra” và UpdatedAt.
- NOTICE-R07: Admin xem được cả active unpinned và resolved trong danh sách quản trị; Viewer chỉ nhận active+pinned của bài public. Không có trang lịch sử sự cố Viewer trong MVP.
- NOTICE-R08: Mọi request list/hydrate kiểm lại trạng thái bài; archive unpin atomically. Publish lại bài không tự ghim; sự cố cũ active/unpinned có thể cần Admin resolve hoặc pin lại rõ ràng.
- NOTICE-R09: Resolve không archive bài, sửa bài không resolve notice. Unpin/resolve không thay điểm liên quan trong search. Notice có thể cảnh báo tình trạng hiện tại nhưng không tự làm hướng dẫn cũ thành phương án đã xác minh.
- NOTICE-R10: Không tự resolve theo thời gian; UpdatedAt hiển thị rõ. Kết quả load mới sau commit phản ánh trạng thái; trang đã mở chỉ cập nhật khi reload/điều hướng. Không hứa push/realtime.
- NOTICE-R11: Thao tác sửa/resolve/unpin có RowVersion; stale trả 409 và tải trạng thái mới. Audit người/thời gian/hành động, không log toàn bài.

## Nghiệm thu

| ID | Tình huống | Kỳ vọng |
| --- | --- | --- |
| NOTICE-AC01 | Pin bài published không nhập thêm | Notice hợp lệ hiện ở trang chủ với mã và link bài |
| NOTICE-AC02 | Unpin rồi reload | Không ở trang chủ; Admin vẫn thấy active unpinned |
| NOTICE-AC03 | Resolve rồi ghim cùng bài lần sau | Notice mới; lịch sử resolved không bị ghi đè |
| NOTICE-AC04 | Hai Admin pin đồng thời/retry | Chỉ một active notice, không đổi thứ tự vô cớ |
| NOTICE-AC05 | Archive bài đang pin | List request kế tiếp không thấy notice; link bài báo ngừng áp dụng |
| NOTICE-AC06 | Sửa draft khi notice dùng summary mặc định | Không lộ mô tả draft; chỉ dùng published revision |
| NOTICE-AC07 | Viewer gọi pin/resolve | 403; không thay trạng thái |
| NOTICE-AC08 | Có 5 notice | Thấy 3 đầu và mở đủ danh sách, search vẫn dễ thấy |
