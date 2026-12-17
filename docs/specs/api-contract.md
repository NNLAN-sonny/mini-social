# Contract API dự kiến v1

Base URL: /api/v1, có thể nằm dưới base path cấu hình. REST/JSON UTF-8; timestamps ISO-8601 UTC, UUID dạng string, ArticleCode JSON number trong miền int dương. Contract này dùng để triển khai sau review, chưa phải OpenAPI sinh từ server.

## Quy ước chung

- Cookie session + CSRF theo AUTH. Tất cả endpoint trừ login/csrf/liveness yêu cầu auth; session MustChangePassword chỉ được me/change-password/logout/csrf.
- API /admin yêu cầu Admin. Không chấp nhận Role/ActorId/PublishedBy/StorageKey tùy ý từ client để quyết quyền.
- Request ghi entity có rowVersion dạng token Base64 của bigint do server tăng; stale trả 409 concurrency_conflict. Mất rowVersion bắt buộc trả 422, không mặc định ghi đè. Upload append không đổi body draft, ref gắn khi save draft.
- Idempotency-Key bắt buộc cho create article, publish, pin; random key do client tạo cho một thao tác, giữ qua retry cùng payload, TTL 24h. Key cùng payload trả lại resource hiện hành tương ứng; cùng key khác payload trả 409 idempotency_conflict. Hết TTL phải kiểm trạng thái trước thử lại. Receipt không lưu password.
- Page=1/pageSize=20/max50 cho danh sách thông thường, trả items/page/pageSize/totalCount. Search dùng cursor riêng và totalCandidates là số trong retrieval window, không tổng corpus.
- Input trim/length/sanitize/validate FK ở server. Error 401/403 trả JSON, không HTML login redirect. Không lộ tên bảng, path file, stack trace, prompt/model credential.
- Frontend gửi X-CSRF-TOKEN với mọi request thay đổi trạng thái. Lấy token mới sau login/logout/chuyển user. Kiểm cả login; thiếu/sai trả 403 csrf_invalid.
- Query string luôn encode bằng URLSearchParams/tương đương; #123 phải gửi dưới dạng q=%23123, không thành URL fragment. Tên file, tiếng Việt và ký tự &/+ không ghép chuỗi URL thủ công.
- GET response nội dung nội bộ private/no-store; metrics và log request không ghi toàn querystring chứa nội dung search mặc định.

### Lỗi chuẩn (Problem Details mở rộng)

```json
{
  "type": "about:blank",
  "title": "Không thể xuất bản bài",
  "status": 422,
  "code": "validation_failed",
  "traceId": "request-trace",
  "errors": {"resolution": ["Cần có phương án xử lý"]}
}
```

| HTTP | Ý nghĩa |
| --- | --- |
| 400 | JSON/cấu trúc request không đọc được |
| 401 | Chưa đăng nhập/session không hợp lệ hoặc đã revoke |
| 403 | Thiếu role, password_change_required hoặc csrf_invalid |
| 404 | Không tìm thấy tài nguyên được phép truy cập; draft và nonexistent như nhau với Viewer |
| 409 | RowVersion/idempotency conflict, file_expired, working_draft_exists, search_restart_required |
| 410 | Link bài từng public đã archived; chỉ minimal ArchivedArticleDto |
| 413 | Vượt kích thước body/file |
| 415 | File/media type không hỗ trợ |
| 422 | Field/domain invalid, file chưa Ready, ref sai, filter không hợp lệ |
| 429 | Throttle, kèm Retry-After |
| 503 | Storage/DB/search cốt lõi/maintenance không sẵn sàng; không giả empty success |

Lỗi bất ngờ trả 500 có traceId, không nguyên nhân nội bộ. Scan bị reject không phải HTTP lỗi bất ngờ, xem status metadata.

## Xác thực và quản lý tài khoản

Admin đầu tiên có sẵn từ seed. POST /admin/users là điểm tạo tài khoản duy nhất qua API. MVP không có endpoint tự đăng ký.

| Method + path | Request | Response chính | Quyền / ghi chú |
| --- | --- | --- | --- |
| GET /auth/csrf | Không | 200 {headerName,token} | Anonymous hoặc user, no-store |
| POST /auth/login | {loginName,password} | 200 {user,mustChangePassword}; Set-Cookie | Anonymous + CSRF; lỗi chung 401 hoặc 429 |
| GET /auth/me | Không | 200 UserDto | Session hợp lệ, kể cả hạn chế |
| POST /auth/change-password | {currentPassword,newPassword} | 200 UserDto, rotate session | User/session hạn chế, CSRF |
| POST /auth/logout | Không | 204, revoke session/xóa cookie | Session; logout lặp cookie hết hạn có thể trả 204 không tác dụng |
| GET /admin/users | q?,state?,page?,pageSize? | 200 Paged<AccountDto> | Admin; state active/disabled/temporarily_locked |
| POST /admin/users | {loginName,displayName,role} | 201 {account,temporaryPassword,expiresAt} | Chỉ Admin; role bắt buộc Viewer hoặc Admin, thiếu/sai trả 422; password trả một lần, 409 loginName trùng |
| PATCH /admin/users/{id} | {displayName,rowVersion} | 200 AccountDto | Admin; chỉ sửa tên, từ chối role trong PATCH |
| POST /admin/users/{id}/disable | {rowVersion} | 200 AccountDto | Admin, revoke sessions cùng transaction; 409 nếu khóa Admin hoạt động cuối |
| POST /admin/users/{id}/enable | {rowVersion} | 200 AccountDto | Admin, không hồi sinh sessions |
| POST /admin/users/{id}/reset-password | {rowVersion} | 200 {account,temporaryPassword,expiresAt} | Admin, revoke phiên cũ; không tự retry sau timeout |

UserDto: id, displayName, loginName, role, mustChangePassword. AccountDto thêm isActive, temporaryPasswordExpiresAt (không password), lockoutUntil, createdAt, rowVersion. Không trả hash/security version/session secrets. Tạo account/reset dùng CSRF, không cache payload; nếu mất response thì thao tác reset mới có chủ đích, không replay credential từ receipt.

## Browse, mã bài và đọc

| Method + path | Query | Response |
| --- | --- | --- |
| GET /articles | page?,pageSize?,productId?,moduleId?,tagId?,includeUnclassified=false | 200 Paged<ArticleCardDto>, chỉ published, sort LastPublishedAt desc/code desc |
| GET /articles/by-code/{code} | Không | 200 PublishedArticleDto hoặc 404/410, auth |
| GET /articles/{code} | Không | Cùng semantics by-code; dùng cho trang chi tiết |
| GET /notices | page?,pageSize? (mặc định 3) | 200 Paged<PublicNoticeDto>, chỉ active+pinned+article published |
| GET /catalog | Không | 200 {products,modules,tags}, các mục dùng được hoặc có bài public |

ArticleCardDto: code, title, publishedByDisplayName, descriptionSnippet, product/module/tags khi có, appliedVersions, verifiedAt, publishedAt, url; không draft status/body. PublishedArticleDto thêm revisionId, descriptionDoc, resolutionDoc, richTextVersion, attachments (id,name,mime,byteSize,section,caption,contentUrl,thumbnailUrl). Hai doc là JSON Tiptap đã kiểm schema. DTO chi tiết thêm activeNotice nếu bài có thông báo active đang ghim.

ArchivedArticleDto chỉ code, state=archived, message và replacement {code,title,url} nếu replacement hiện public. Bài chưa từng public trả 404 dù Admin đã archive draft. API public không nhận includeDraft flag.

## Search

GET /search?q=...&productId=...&moduleId=...&tagId=...&includeUnclassified=false&pageSize=20&cursor=...

- Auth user, rate limit SEARCH-R19. q bắt buộc 1–300 ký tự sau trim; không keyword→model instruction injection vào tool, không chạy raw SQL.
- #code trả mode=code, directArticle, results=[]; directArticle là thẻ bài chứ không tự chuyển trang. Nếu archived thì trả codeLookupStatus=archived và minimal archived info; nếu draft/missing thì codeLookupStatus=not_found không lộ nội dung. API lookup trực tiếp vẫn dùng 404/410.
- Số thuần thêm directArticle nếu published; kết quả keyword vẫn ở results. Mã bài direct lookup không bị bộ lọc nội dung che; UI ghi rõ “Bài có mã 123”.
- pageSize là kích thước trong retrieval window. Cursor gắn query/filter/pageSize/index generation; không dùng chung cursor cho query khác. Cursor invalid/expired trả 409 search_restart_required.

```json
{
  "query": "bam luu don quay mai",
  "mode": "hybrid",
  "degraded": false,
  "message": null,
  "codeLookupStatus": null,
  "directArticle": null,
  "results": [
    {"code":123,"title":"Không lưu được đơn hàng","publishedByDisplayName":"Nguyễn Văn A","descriptionSnippet":"...","product":null,"module":null,"tags":[],"appliedVersions":null,"verifiedAt":"2026-12-15T03:00:00Z","publishedAt":"2026-12-15T03:00:00Z","url":"/articles/123"}
  ],
  "totalCandidates": 1,
  "nextCursor": null,
  "requestId": "request-trace"
}
```

Mode enum: code/lexical/hybrid. Lexical cốt lõi không hoạt động thì trả 503 theo SEARCH-R16; MVP không thêm semantic-only fallback chưa được đánh giá. Không đưa provider/vector score ra response. Highlights nếu có dùng text range, không raw HTML từ query.

## Soạn và quản lý bài

| Method + path | Request/query | Response / điều kiện |
| --- | --- | --- |
| GET /admin/articles | q?,state?,hasDraft?,page?,pageSize? | 200 danh sách riêng cho Admin |
| POST /admin/articles | {title?} + Idempotency-Key | 201 ArticleEditorDto, tạo article + working draft, được trống |
| GET /admin/articles/{code} | Không | 200 ArticleEditorDto gồm current public summary, draft, articleVersion, indexStatus |
| POST /admin/articles/{code}/draft/from-current | {articleVersion} | 200 draft hiện có hoặc tạo từ current published; không ghi đè draft |
| PUT /admin/articles/{code}/draft | DraftSaveDto | 200 ArticleEditorDto, validate sanitize/refs, chưa publish |
| DELETE /admin/articles/{code}/draft | {draftId,draftVersion,articleVersion} | 204, chỉ hủy working draft; cần confirm UI; không xóa article/mã |
| POST /admin/articles/{code}/publish | {draftId,draftVersion,articleVersion,confirmVerified:true,confirmRestore?:true} + Idempotency-Key | 200 {code,publishedRevisionId,publishedAt,indexStatus,articleVersion} |
| POST /admin/articles/{code}/archive | {articleVersion,replacementCode?} | 200 admin summary; unpin cùng transaction |
| GET /admin/articles/{code}/revisions | page?,pageSize? | 200 published history, không dùng cho Viewer |
| GET /admin/articles/{code}/revisions/{revisionId} | Không | 200 immutable revision snapshot cho Admin, gồm publishedByDisplayName và publishedAt của bản đó |
| POST /admin/articles/{code}/draft/from-revision/{revisionId} | {articleVersion} | 200 draft mới; nếu có working draft trả 409 working_draft_exists, không ghi đè |

DraftSaveDto:

```json
{
  "draftId":"uuid",
  "articleVersion":"AAAAAAAAAAE=",
  "draftVersion":"AAAAAAAAAAE=",
  "title":"Không lưu được đơn hàng",
  "richTextVersion":1,
  "descriptionDoc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Bấm lưu nhưng màn hình tiếp tục chờ."}]}]},
  "resolutionDoc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Kiểm tra điều kiện trong hướng dẫn."}]}]},
  "metadata":{"productId":null,"moduleId":null,"tagIds":[],"appliedVersions":null,"errorCodes":[],"alternativePhrases":[]},
  "attachmentRefs":[]
}
```

AttachmentRefDto: attachmentId, section (description/resolution), position, caption optional. JSON có node tham chiếu tệp phải khớp refs; không chứa arbitrary storage URL. ArticleEditorDto không bị giới hạn như ArticleCardDto nhưng chỉ Admin nhận; không expose storage absolute path.

ArticleEditorDto gồm createdByDisplayName, publishedByDisplayName (null nếu chưa xuất bản), code, state, articleVersion, currentPublishedRevisionId, hasEverPublished, draft (id/draftVersion/title/descriptionDoc/resolutionDoc/richTextVersion/metadata/attachmentRefs/updatedByDisplayName/updatedAt, hoặc null), lastPublishedAt và indexStatus. File status DTO gồm id, originalName, mime, byteSize, status, safeReasonCode, rowVersion, contentUrl/thumbnailUrl chỉ khi Ready và có quyền. Không serialize trực tiếp EF entity/navigation để vô tình lộ hash, revision hay storage key.

DELETE draft với bài chưa từng publish để article tồn tại và draft=null; Admin có thể tạo draft trống lại hoặc archive bài. Hành vi from-current với article chưa từng public tạo draft trống. Publish archived cần confirmRestore=true để tránh phục hồi vô tình.

## Tệp

| Method + path | Request/query | Response |
| --- | --- | --- |
| POST /admin/articles/{code}/attachments | multipart file | 202 {id,status,originalName,byteSize}; Admin, CSRF, quota FILE |
| GET /admin/articles/{code}/attachments/{id} | Không | 200 metadata/status; Admin, xác nhận thuộc article |
| DELETE /admin/articles/{code}/attachments/{id} | {rowVersion} | 204 chỉ staged không refs; 409 nếu referenced, không purge lịch sử |
| GET /files/{id}/content | Không | 200 bytes/stream, kiểm AUTH + current refs; lỗi không lộ blob |
| GET /files/{id}/thumbnail | Không | 200 raster nếu có; cùng quyền gốc, 404 nếu không có thumbnail |

File status pending scan không được download như Ready; Admin có thể xem metadata để biết lý do. Không endpoint “download arbitrary URL”. Trả Content-Type xác minh, nosniff và Content-Disposition theo FILE. Không khẳng định hỗ trợ HTTP range/resumable upload ở MVP.

## Thông báo sự cố

| Method + path | Request/query | Response |
| --- | --- | --- |
| GET /admin/notices | status?,isPinned?,articleCode?,page?,pageSize? | 200 Paged<AdminNoticeDto> |
| POST /admin/articles/{code}/pin | {articleVersion} + Idempotency-Key | 200 AdminNoticeDto, create/re-pin active, không bắt nhập summary |
| PATCH /admin/notices/{id} | {customTitle?,customSummary?,scopeText?,rowVersion} | 200 AdminNoticeDto; null để dùng lại default; không đổi articleId/status |
| POST /admin/notices/{id}/unpin | {rowVersion} | 200 AdminNoticeDto |
| POST /admin/notices/{id}/resolve | {rowVersion} | 200 AdminNoticeDto, resolved và unpinned |

PublicNoticeDto: id, articleCode, title, summary, scopeText, status=active, updatedAt, pinnedAt, articleUrl. AdminNoticeDto thêm isPinned, createdBy/At, resolvedBy/At, rowVersion. Re-pin resolved phải dùng /articles/{code}/pin để tạo lần sự cố mới, không sửa lịch sử cũ.

## Danh mục, cách gọi khác và trạng thái chỉ mục

| Method + path | Request/query | Response |
| --- | --- | --- |
| GET /admin/catalog/{kind} | kind=products/modules/tags; q?,includeInactive?,page?,pageSize? | 200 Paged<CatalogItemDto> |
| POST /admin/catalog/{kind} | {name,productId?} | 201 CatalogItemDto |
| PATCH /admin/catalog/{kind}/{id} | {name,isActive,rowVersion} | 200 CatalogItemDto; không chuyển module sang product khác khi đang dùng |
| GET /admin/search-aliases | productId?,q?,includeInactive?,page?,pageSize? | 200 paged alias |
| POST /admin/search-aliases | {productId?,sourcePhrase,expansionPhrase} | 201 alias |
| PATCH /admin/search-aliases/{id} | {sourcePhrase,expansionPhrase,isActive,rowVersion} | 200 alias; scope không đổi, tạo bản khác nếu cần |
| GET /admin/search-index/{code} | Không | 200 {currentRevisionId,lexicalState,semanticState,updatedAt,errorCode?} |
| POST /admin/search-index/{code}/retry | {revisionId} | 202, idempotent enqueue retry current revision; Admin |

CatalogItemDto: id,name,isActive,productId nếu module,rowVersion. Không HTTP DELETE danh mục referenced.

## Health và maintenance

/health/live ngoài /api/v1 trả tối giản 200/503; /health/ready chỉ vận hành được truy cập theo cấu hình D-13, không đưa secret. Maintenance nhận đọc được nếu dependencies an toàn, mutation trả 503 maintenance. Không thêm API công khai bật/tắt backup/restore/migration.

## Kiểm contract

Sinh OpenAPI từ implementation và so sánh schema/path/status với tài liệu này khi hoàn thành từng lát. Kiểm auth/CSRF/stale/idempotency trên API thật. Mọi thay đổi contract ảnh hưởng frontend phải sửa tài liệu và acceptance cases trong cùng thay đổi.
