# Bài viết tự do trên server

## Hợp nhất luồng soạn

Tạo bài mới luôn mở editor chung. DatabaseDrafts không còn nhánh Editor hai trường. Bản ghi structured vẫn được đọc cho lịch sử; các client/API cũ có lớp tương thích. Khi bấm sửa nháp cũ, endpoint POST draft/convert kiểm cả articleVersion và draftVersion rồi chuyển bản working; clone/from-current và restore/from-revision chuyển working revision tự động. Không sửa published revision. Migration `20261226000400_unified_article_editor.sql` đã áp cloud; build và SQL cục bộ đạt, chưa kiểm UI trực quan. Bộ browser fixture cũ dùng hai textbox cần được cập nhật cho editor chung trước khi chạy lại.

## Tiến độ

- [x] Bước 1: định danh hai phần qua `heading.attrs.sectionKind`; H1 là nhãn hiển thị; kiểm tra phần thiếu, trùng và thiếu chữ.
- [x] Bước 2: migration bổ sung format/content JSON trên revision, giữ nguyên bài cũ; chỉ áp dụng trong kiểm thử cục bộ.
- [x] Bước 3: API đọc/lưu/khôi phục/xuất bản và validator v2; kiểm thử SQL/gateway cục bộ, chưa deploy cloud.
- [x] Bước 4: nối upload/đọc ảnh và tệp qua gateway hiện có ở màn nháp Storage; chưa kiểm cloud hoặc trình duyệt.
- [x] Bước 5: chọn định dạng khi tạo bài, mở đúng editor, dùng chung preview/public/history, phân loại và PublicationActions; chuyển bài thử chủ động. Chưa kiểm UI trực quan/cloud.
- [x] Bước 6: tìm toàn văn freeform, làm mới cache sau publish/archive; kiểm thử SQL quyền, stale version giữa hai tài khoản và tương thích bài cũ. Chưa kiểm tải/concurrency song song hoặc browser/cloud.
- [x] Bước 7a: áp migration database lên Supabase cloud; 14 phiên bản local/remote khớp, dry-run không còn migration chờ (26/12/2026).
- [ ] Bước 7b: deploy frontend/Edge Function nếu cần và đi thử đầy đủ UI/Auth/Storage cloud. Chưa xác nhận hoàn tất nghiệm thu cloud.

## Hợp đồng nội dung v2

**Quy tắc cập nhật:** bài freeform không bắt buộc Mô tả lỗi/Phương án xử lý. Các mô tả “bắt buộc/đúng một phần” bên dưới là quyết định cũ đã được thay thế; hai section hiện là mẫu tùy chọn. Validator xuất bản chỉ yêu cầu tiêu đề và văn bản bài viết. Structured giữ nguyên hai trường bắt buộc. Migration `20261226000100_optional_freeform_sections.sql` cập nhật authoring tương ứng.

- Dùng Tiptap JSON document; `freeformVersion = 2`.
- Tiêu đề phần là node `heading`, `level: 1`, `sectionKind: description | resolution`.
- Đổi chữ tiêu đề không đổi định danh. H2/H3 thuộc phần hiện tại; H1 kế tiếp kết thúc phần hiện tại.
- Nháp được phép chưa đủ hai phần. Khi xuất bản cần đúng một phần mỗi loại và nội dung có chữ.
- H1 cũ không có định danh không được tự nhận diện theo nhãn; cần gắn loại phần chủ động khi chuyển bài cũ.
- Frontend helper chỉ phục vụ phản hồi UI; server phải kiểm tra lại trước khi lưu/xuất bản.

Kiểm tra hợp đồng: `node --experimental-strip-types --test frontend/src/features/article-lab/document.test.mjs`.

## Migration bước 2

`backend-supabase/supabase/migrations/20261225000100_freeform_revision_schema.sql` bổ sung vào `mini_social.article_revisions`:

- `article_format text NOT NULL DEFAULT 'structured'`: format theo từng phiên bản, cho phép `structured`/`freeform`.
- `content_doc jsonb`: tài liệu tự do; bài structured giữ NULL.
- `content_text text NOT NULL DEFAULT ''`: văn bản thuần sẽ được server trích để tìm kiếm ở bước sau.
- Freeform yêu cầu `rich_text_version = 2`, root `type = doc` và `content` là array. Kiểm tra sâu node, section và tệp thuộc bước API, không được xem CHECK này là đủ để xuất bản.
- Các cột cũ vẫn giữ nguyên, bao gồm NOT NULL của hai tài liệu cũ. API v2 cần điền tài liệu rỗng vào hai cột này khi tạo freeform và giữ default structured cho request cũ.
- Không thêm chỉ mục JSON khi chưa có truy vấn sử dụng; tìm kiếm freeform sẽ được tích hợp riêng.
- Migration schema không tự chuyển dữ liệu IndexedDB hoặc cập nhật nội dung bài cũ. API freeform được bổ sung riêng ở bước 3.

Chạy bộ SQL bằng `powershell -NoProfile -ExecutionPolicy Bypass -File backend-supabase/scripts/test-local-sql.ps1` khi PostgreSQL kiểm thử đang chạy. Harness chèn nháp/bản công khai trước migration, đối chiếu mọi cột cũ sau migration rồi kiểm tra các ràng buộc mới, dọn fixture và chạy các suite API cũ.

## API bước 3

Migration `20261225000200_freeform_authoring.sql` mở rộng các route hiện có, giữ kiểm quyền, version và idempotency. Hợp đồng request/response: `backend-supabase/contracts/freeform-articles.md`.

- Tạo nháp với articleFormat freeform; lưu contentDoc v2, trích plain text và hai phần ở server.
- Nháp được thiếu/trùng phần; xuất bản cần đúng một phần mỗi loại có chữ.
- Đọc nháp/công khai/lịch sử trả format và document; clone/restore sao chép đầy đủ các trường v2.
- Chỉ chấp nhận ảnh đã upload, cùng bài, ready, có attachmentRefs và MIME được phép; editor/frontend upload sẽ nối ở bước 4–5.
- `freeform-api.sql` kiểm tra vòng đời nháp/xuất bản/clone/restore, public snapshot bất biến khi sửa nháp, dữ liệu sai, ảnh tham chiếu sai, quyền Viewer và replay/stale version. Chạy cùng ba suite API cũ.

## Storage bước 4

- Route `/admin/article-lab/storage/:code?` cho tạo/mở nháp tự do và upload qua `useAttachmentUploads` dùng chung. Link từ màn bài thử cục bộ. Editor mới mở ngay, chưa tạo DB; `ensureDraft()` tạo nền khi nhập chữ hoặc chọn tệp đầu tiên, không chuyển route/reset nội dung trong lúc create. Giao diện quản lý/xuất bản đầy đủ nối ở bước 5.
- Ảnh toolbar/slash/paste/drop dùng placeholder có định danh; thay bằng labImage + attachmentId khi ready. Placeholder không được lưu lên server; hoàn tất/bỏ upload trước khi lưu. Không dùng vị trí số cố định nên upload lệch thứ tự không làm ảnh chèn nhầm đoạn.
- React NodeView dùng PrivateAttachment cho ảnh riêng tư trong soạn và xem trước, token/object URL dùng cơ chế hiện có. Local editor vẫn hỗ trợ data URL cho dữ liệu thử cũ.
- Upload có retry/check/cancel; không gắn tệp pending/rejected. Bỏ tệp ready khỏi bài cũng bỏ node ảnh dùng tệp đó; chỉ gỡ tham chiếu sau khi lưu, không xóa blob có thể còn thuộc lịch sử.
- Migration `20261225000300_attachment_sizes.sql` thêm byteSize vào response attachmentRefs để tính quota sau khi mở lại. Không thêm bảng hoặc bucket.
- Giữ giới hạn MIME của gateway PNG/JPEG/WebP/PDF/DOCX/TXT, không GIF trong luồng server. Cần worker riêng để dọn staged blob thất lạc khi upload bị ngắt hoặc rời trang trước khi lưu; không tuyên bố đã dọn tự động.

## Lazy draft theo yêu cầu người dùng

- Mỗi phiên editor mới sinh một crypto.randomUUID, không request trên mount/focus/đóng hộp chọn tệp không chọn gì. Một Promise dùng chung cho lần gõ/chọn tệp đồng thời. Khi lỗi, không tự gọi lại trên từng phím; retry dùng cùng UUID và body tạo cố định (title rỗng). Nội dung mới nhất được lưu bằng PUT riêng.
- Hàng chờ giữ File và uploadKey trước khi có mã; chỉ dispatch upload sau ensureDraft thành công. Hook upload nhận mã đích tường minh để không phụ thuộc một vòng React render; retry của từng file giữ mã đích đó.
- Migration `20261225000400_lazy_freeform_drafts.sql` nhận clientDraftId cho freeform; dùng UUID đó làm articles.id, tạo revision riêng ở server, lấy owner từ phiên. Khóa theo UUID bảo vệ cả các request dùng idempotency key khác nhau; UUID đã thuộc tài khoản khác hoặc nháp đã kết thúc trả 409. Request cũ tiếp tục sinh UUID ở server.
- Mở rồi rời editor chưa thao tác không tạo bản ghi. Khi đã thao tác rồi xóa hết chữ, nháp đã tạo vẫn tồn tại. URL chỉ chuyển sang mã bài sau khi lưu thành công để không remount làm mất nội dung đang gõ.

## Tích hợp bước 5

- `/admin/articles/new` cho chọn `?format=freeform` hoặc `?format=structured`. `/admin/articles/:code` chọn editor theo format của nháp, nếu không có nháp thì theo bản công khai. Các route Storage cũ chuyển hướng sang route chính thức.
- Migration `20261225000500_article_format_cards.sql` trả articleFormat trong public_card/currentPublicSummary để mở đúng editor sau xuất bản khi chưa có nháp mới.
- Freeform dùng MetadataFields và PublicationActions hiện có: phân loại, kiểm tra nội dung theo định danh phần, xác nhận xuất bản, lưu trữ, lịch sử, hủy nháp, sửa bản mới và phục hồi. Khóa nhập khi mutation đang chạy; reset xác nhận kiểm tra khi phiên bản nháp thay đổi.
- FreeformContent dùng chung cho preview, public và lịch sử qua ArticleBody; ảnh inline chỉ hiển thị một lần, tệp không inline nằm trong mục đính kèm. Heading section tạo anchor cho mục lục.
- Danh sách bài, tải editor, bài công khai và lịch sử dùng TanStack Query theo tài khoản; save/publish/archive/restore invalidate các cache liên quan.
- Bài IndexedDB chỉ được sao chép khi chọn “Chuyển thành nháp trên máy chủ”. Ảnh data URL được chuyển thành File + placeholder để upload, tệp giữ nguyên, bản cục bộ không bị xóa. GIF/URL ảnh bên ngoài/tệp không hợp lệ báo lỗi trước create. Tiêu đề cũ chưa có sectionKind cần chèn lại từ menu `/` trước khi xuất bản.

## Tìm kiếm và hồi quy bước 6

- Migration `20261225000600_freeform_search.sql`: structured giữ ba trường tìm kiếm cũ; freeform bổ sung content_text do server trích để tìm cả phần mở đầu, H1 khác và nội dung ngoài hai section bắt buộc. Chỉ đọc revision mà articles.published_revision_id trỏ tới. Không cập nhật lại dữ liệu hoặc nội dung các bản đã xuất bản.
- Giữ xếp hạng exact/prefix/fuzzy, alias, mã lỗi, bộ lọc và cursor. Đây là mở rộng trường tìm kiếm trên rank hiện có, không phải thêm GIN/full-text index hay đo tải.
- Publish/archive xóa cache gợi ý ở header, tăng generation để loại response cũ đang bay, reset infinite query về trang đầu rồi invalidate card/detail/list. Save draft chỉ invalidate dữ liệu quản trị và cover, không đổi cache tìm kiếm công khai.
- `freeform-search-access.sql` chạy đầy đủ tạo/lưu/xuất bản, phiên A/B đọc chung version, stale save/publish/discard/archive bị 409, tải lại rồi lưu thành công, giữ public snapshot trong khi sửa nháp, publish revision mới, archive và phục hồi revision cũ.
- Quyền: Viewer không đọc/ghi nháp, không đọc history qua admin, không ghi trực tiếp table/RPC nội bộ, không tra cứu body chưa công khai; quyền ảnh thay đổi theo current published refs. Inactive/revoked session không tra cứu được. File metadata test dùng privileged fixture như gateway, không phải thao tác blob Storage thật.
- Bài structured cũ được lưu/xuất bản/tìm kiếm cùng dữ liệu freeform, kiểm filter và phân trang hai định dạng. Các suite legacy vẫn chạy toàn bộ. Phiên A/B là mô phỏng stale-version bằng các request SQL nối tiếp; chưa phải benchmark/race test nhiều kết nối đồng thời.
