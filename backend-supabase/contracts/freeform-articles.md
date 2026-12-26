# Bài viết tự do — API v2

Migration: `20261225000100_freeform_revision_schema.sql`, `20261225000200_freeform_authoring.sql`, `20261225000300_attachment_sizes.sql`, `20261225000400_lazy_freeform_drafts.sql`, `20261225000500_article_format_cards.sql`.

Tìm kiếm toàn văn freeform cần thêm migration `20261225000600_freeform_search.sql`. Route `GET search` và response giữ nguyên; không có endpoint riêng cho freeform. Xếp hạng đọc title/description_text/resolution_text như v1 và bổ sung content_text cho freeform, luôn từ revision đang công khai. Nội dung ở ngoài hai section bắt buộc vẫn được tìm thấy; không nhận văn bản chỉ mục từ client. Chỉ tiêu đề/đoạn mô tả, format và URL của bản công khai được trả trong card; không trả tài liệu nháp.
Các route hiện có giữ nguyên; gateway, quyền Admin/Viewer, version và Idempotency-Key không đổi.

## Tạo bài

`POST admin/articles`, header `Idempotency-Key`: gửi `title` và `articleFormat: "freeform"`.
API tạo nháp trống v2. Không gửi nội dung/tệp trong bước tạo; lưu chúng ở PUT sau khi có mã bài.
Request cũ không có `articleFormat` tiếp tục tạo bài structured v1.

Luồng lazy gửi `{ "title":"", "articleFormat":"freeform", "clientDraftId":"UUID-v4-client" }` cùng Idempotency-Key bằng UUID đó, chỉ sau thao tác nhập chữ/chọn tệp đầu tiên. Server dùng clientDraftId làm articles.id và trả articleId trong response editor. Revision có UUID riêng do server sinh. Owner được lấy từ phiên, không nhận từ client.

Payload tạo cố định qua các lần retry, dù người dùng tiếp tục gõ. Cùng UUID dùng key khác hoặc sau khi receipt hết hạn cũng nhận lại cùng nháp của đúng tài khoản, không ghi đè nội dung; UUID đã thuộc tài khoản khác/không còn nháp chưa xuất bản trả 409 `client_draft_conflict`. UUID sai định dạng hoặc gửi cho structured trả 422 `invalid_client_draft_id`. Request cũ bỏ clientDraftId tiếp tục sinh ID ở server.

## Lưu nháp

`PUT admin/articles/{code}/draft`:

```json
{
  "draftId": "uuid-from-response",
  "draftVersion": "version-from-response",
  "articleVersion": "version-from-response",
  "articleFormat": "freeform",
  "richTextVersion": 2,
  "title": "Không lưu được đơn hàng",
  "contentDoc": {
    "type": "doc",
    "content": [
      {"type":"heading","attrs":{"level":1,"sectionKind":"description"},"content":[{"type":"text","text":"Mô tả lỗi"}]},
      {"type":"paragraph","content":[{"type":"text","text":"Màn hình báo lỗi khi lưu đơn."}]},
      {"type":"heading","attrs":{"level":1,"sectionKind":"resolution"},"content":[{"type":"text","text":"Phương án xử lý"}]},
      {"type":"paragraph","content":[{"type":"text","text":"Kiểm tra cấu hình kết nối."}]}
    ]
  },
  "metadata": {"productId":null,"moduleId":null,"tagIds":[],"errorCodes":[],"alternativePhrases":[]},
  "attachmentRefs": []
}
```

- Cho phép lưu nháp chưa đủ hai phần. Trường `contentText` do server trích, client gửi vào sẽ không được sử dụng.
- Không gửi `descriptionDoc`/`resolutionDoc` cho freeform: server điền tài liệu trống vào hai cột cũ, và trích description_text/resolution_text cho khả năng tương thích.
- Nếu bỏ `articleFormat` khi lưu, API giữ format của nháp hiện tại. Muốn đổi format phải gửi tường minh cùng tài liệu/version phù hợp.
- Giới hạn tài liệu 200 KiB, sâu tối đa 24. Node: doc, paragraph, heading H1–H3, bulletList/orderedList/listItem, taskList/taskItem, blockquote, codeBlock, horizontalRule, hardBreak, text, labImage.
- Mark: bold, italic, underline, strike, code, link và labStyle (cỡ chữ, kiểu chữ, màu theo allowlist của editor).
- `sectionKind` chỉ gắn lên H1 ở cấp đầu của document. Đổi chữ tiêu đề không đổi định danh. H1 kế tiếp kết thúc phần.
- Ảnh dùng node `labImage`, attrs gồm `attachmentId`, `alt` tùy chọn, `src` tùy chọn (rỗng hoặc `/api/v1/files/{attachmentId}/content`). Không nhận data URL, blob URL hay URL bên ngoài.
- Ảnh phải có trong `attachmentRefs`, cùng bài, trạng thái ready và MIME PNG/JPEG/WebP. Tệp vẫn dùng section description/resolution của gateway hiện có. Giới hạn 20 tệp và tổng 100 MiB giữ nguyên.

## Đọc, lịch sử và xuất bản

Response nháp, revision, lịch sử và bài công khai thêm `articleFormat`, `contentDoc`, `contentText`, giữ các trường v1 hiện có.
`POST .../publish` vẫn nhận draftId/draftVersion/articleVersion, confirmVerified và Idempotency-Key.
Freeform phải có đúng một section description và một section resolution, mỗi section có chữ; ảnh đơn thuần không đáp ứng điều kiện này.
Tạo nháp từ bản hiện hành hoặc phục hồi lịch sử sao chép format, version, document, text và tham chiếu tệp của revision nguồn.

## Lỗi

- 422 `invalid_article_format`: format không hợp lệ.
- 422 `invalid_content`: version hoặc title không hợp lệ.
- 422 `invalid_document`: node/mark/attrs/cấu trúc vượt allowlist hoặc giới hạn.
- 422 `invalid_image_reference`: ảnh nhúng hoặc tham chiếu ảnh không hợp lệ.
- 422 `freeform_sections_required`: xuất bản khi phần bắt buộc thiếu, trùng hoặc không có chữ.
- Version, metadata, file quota, quyền và phiên vẫn dùng mã lỗi hiện có.

Frontend chính thức hỗ trợ chọn định dạng, lưu/xuất bản/clone/restore và metadata. public_card/currentPublicSummary bổ sung articleFormat để chọn editor khi không có nháp. Các migration vẫn cần được áp lên môi trường đích; không áp các file tests lên cloud.
