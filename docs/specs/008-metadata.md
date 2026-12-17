# 008 — Phân loại và cách gọi khác

CONFIRMED: Admin quản trị bài; nội dung soạn đơn giản. ASSUMPTION: danh mục sản phẩm/phân hệ/nhãn và aliases là hỗ trợ tùy chọn theo D-09, không làm tăng trường bắt buộc.

## Quy tắc

- META-R01: Bài không cần chọn product/module/tag/version/error code để save/publish. Thông tin bổ sung thu gọn mặc định.
- META-R02: Mỗi revision có tối đa một ProductId, một ModuleId thuộc product, nhiều tags (đề xuất tối đa 10), AppliedVersions text ≤300, ErrorCodes tối đa 20 mục mỗi mục ≤100 ký tự và AlternativePhrases tối đa 20 mục mỗi mục ≤200. Các giới hạn là giả định để bảo vệ UI/API, cần review D-09.
- META-R03: Product/Module/Tag có name ≤100, normalized name duy nhất trong scope, IsActive. Admin tạo/sửa/vô hiệu hóa, không hard delete referenced item. Đổi label danh mục có hiệu lực ở lần đọc tiếp theo, không cần xuất bản lại toàn bộ bài; việc gắn/bỏ danh mục trên bài vẫn chỉ thay khi publish revision.
- META-R04: Deactivate chỉ ngăn chọn mới; bài/revision cũ giữ liên kết và label, vẫn đọc/tìm được. Khi sửa draft cũ giữ lựa chọn inactive nếu chưa đổi; có badge để Admin biết. Không tự chuyển bài sang sản phẩm khác.
- META-R05: Nếu đổi product phải bỏ/chọn lại module không thuộc product. Save/publish với cặp không khớp trả 422. Category inactive trong filter chỉ hiện khi có bài public liên quan hoặc đã được người dùng chọn; tránh làm mất bài cũ.
- META-R06: Null metadata là chưa phân loại, không phải áp dụng tất cả. Version text chỉ mô tả; không parse semver/range trong MVP vì cách phát hành chưa biết.
- META-R07: AlternativePhrases thuộc revision, có thể chứa “bấm lưu quay mãi”; được lưu dạng text[] như ErrorCodes. Hai mảng mặc định rỗng và được tìm trên revision đang công khai. Không ép nhập lại các từ đã có trong body.
- META-R08: SearchAlias dùng khi một cách gọi áp dụng cho nhiều bài: scope product hoặc global, phrase, expansion, IsActive, UpdatedBy. Mở rộng query một bước tối đa 5 biến thể, longest phrase trước, không suy rộng triệu chứng sang nguyên nhân thiếu căn cứ. Cho cấu hình A→B một chiều để tránh buộc coi mọi từ là đồng nghĩa hai chiều.
- META-R09: Không fuzzy/alias đổi ArticleCode hoặc mã lỗi. Cùng một source phrase có thể khác nghĩa theo product; scope cụ thể được ưu tiên, global chỉ bổ sung khi không xung đột. UI Admin phải hiện mapping trước khi save.
- META-R10: Admin thay alias tác động query mới, invalidate alias cache theo version; không đổi body bài. Ghi người cập nhật và thời điểm; Viewer không có API chỉnh danh mục.

## Nghiệm thu

| ID | Tình huống | Kỳ vọng |
| --- | --- | --- |
| META-AC01 | Publish bài không metadata | Thành công; search mặc định vẫn tìm được |
| META-AC02 | Module không thuộc product | 422; không ghi cặp sai |
| META-AC03 | Vô hiệu hóa product/tag đang được dùng | Bài cũ còn liên kết; không chọn mới, không mất kết quả |
| META-AC04 | Sửa metadata trong draft | Viewer chỉ thấy metadata của published revision |
| META-AC05 | Hai alias tạo vòng A→B/B→A | Query expansion không đệ quy, không treo/tăng không giới hạn |
| META-AC06 | Alias khác nghĩa theo product | Scope có hiệu lực, không áp dụng ngầm sang sản phẩm khác |
| META-AC07 | Viewer sửa taxonomy | 403; không đổi dữ liệu |
