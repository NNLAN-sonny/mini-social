# Contract API dự kiến v1

Base URL: /api/v1, có thể nằm dưới base path cấu hình. REST/JSON UTF-8; timestamps ISO-8601 UTC, UUID dạng string, ArticleCode JSON number trong miền int dương. Contract này dùng để triển khai sau review, chưa phải OpenAPI sinh từ server.

## Quy ước chung

- Cookie session + CSRF theo AUTH. Tất cả endpoint trừ login/csrf/liveness yêu cầu auth; session MustChangePassword chỉ được me/change-password/logout/csrf.
- API /admin yêu cầu Admin. Không chấp nhận Role/ActorId/PublishedBy/StorageKey tùy ý từ client để quyết quyền.
- Request ghi entity có rowVersion dạng token Base64 của bigint do server tăng; stale trả 409 concurrency_conflict. Mất rowVersion bắt buộc trả 422, không mặc định ghi đè. Upload append không đổi body draft, ref gắn khi save draft.
- Idempotency-Key bắt buộc cho create article, publish, pin; random key do client tạo cho một thao tác, giữ qua retry cùng payload, TTL 24h. Key cùng payload trả kết quả của thao tác đã commit; cùng key khác payload trả 409 idempotency_conflict. Hết TTL phải kiểm trạng thái trước thử lại. Receipt không lưu password.
- Page=1/pageSize=20/max50 cho danh sách thông thường, trả items/page/pageSize/totalCount. Search dùng cursor riêng; totalCandidates đếm số bài khớp sau lọc, trước phân trang.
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
| GET /articles | page?,pageSize?,productId?,moduleId?,tagId?,includeUnclassified=false,pinnedOnly=false | 200 Paged<ArticleCardDto>, chỉ published, sort LastPublishedAt desc/code desc |
| GET /articles/{code} | Không | 200 PublishedArticleDto hoặc 404/410; endpoint đọc chi tiết theo mã |
| GET /catalog | Không | 200 {products,modules,tags,publishers}, các mục dùng được hoặc có bài public |

ArticleCardDto: code, title, publishedByDisplayName, descriptionSnippet, product/module/tags khi có, appliedVersions, verifiedAt, publishedAt, url; không draft status/body. PublishedArticleDto thêm revisionId, descriptionDoc, resolutionDoc, richTextVersion, attachments (id,name,mime,byteSize,section,caption,contentUrl,thumbnailUrl). Hai doc là JSON Tiptap đã kiểm schema. Thẻ và chi tiết đều có pinnedAt (UTC hoặc null). Với pinnedOnly=true, lọc PinnedAt khác null và sắp pinnedAt desc, code desc.

ArchivedArticleDto chỉ code, state=archived, message và replacement {code,title,url} nếu replacement hiện public. Bài chưa từng public trả 404 dù Admin đã archive draft. API public không nhận includeDraft flag.

## Search

GET /search?q=...&productId=...&moduleId=...&tagId=...&publishedByUserId=...&publishedFrom=YYYY-MM-DD&publishedTo=YYYY-MM-DD&includeUnclassified=false&pageSize=20&cursor=...

- Auth user; giới hạn đề xuất 30 request/phút/user. q tối đa 300 ký tự sau trim; cho phép q trống khi có bộ lọc sản phẩm/phân hệ/nhãn/người/ngày. Nếu q trống và không chọn bộ lọc, trả 422. UUID/ngày không hợp lệ, khoảng ngày đảo hoặc module sai sản phẩm trả 422.
- publishedByUserId lọc người xuất bản bản hiện hành. publishedFrom/To độc lập, bao gồm cả ngày đầu và cuối theo Asia/Ho_Chi_Minh; server đổi thành cận UTC đầu ngày và đầu ngày kế tiếp (loại trừ). GET /catalog trả thêm publishers [{id,displayName}] lấy từ người đã xuất bản bài hiện hành, dùng cho cả Viewer; không trả danh sách tài khoản quản trị.
- #code trả mode=code, directArticle, results=[]; directArticle là thẻ bài chứ không tự chuyển trang. Nếu archived thì trả codeLookupStatus=archived và minimal archived info; nếu draft/missing thì codeLookupStatus=not_found không lộ nội dung. API lookup trực tiếp vẫn dùng 404/410.
- Số thuần thêm directArticle nếu published; kết quả keyword vẫn ở results. Mã bài direct lookup không bị bộ lọc nội dung che; UI ghi rõ “Bài có mã 123”.
- pageSize mặc định 20, tối đa 50. Cursor opaque gắn với query, mọi bộ lọc, thứ tự và pageSize; kiểm lại trạng thái public khi tải trang tiếp. Cursor sai hoặc hết hạn trả 409 search_restart_required.

```json
{
  "query": "luu don",
  "mode": "lexical",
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

Mode gồm code (tra #mã) và lexical (từ khóa/fuzzy hoặc chỉ lọc). results chỉ chứa bản công khai hiện hành. DB/search lỗi trả 503. Quy tắc xếp hạng và seed nghiệm thu theo [feature 006](006-search.md).

## Soạn và quản lý bài

| Method + path | Request/query | Response / điều kiện |
| --- | --- | --- |
| GET /admin/articles | q?,state?,hasDraft?,page?,pageSize? | 200 danh sách riêng cho Admin |
| POST /admin/articles | {title?} + Idempotency-Key | 201 ArticleEditorDto, tạo article + working draft, được trống |
| GET /admin/articles/{code} | Không | 200 ArticleEditorDto gồm current public summary, draft, articleVersion |
| POST /admin/articles/{code}/draft/from-current | {articleVersion} | 200 draft hiện có hoặc tạo từ current published; không ghi đè draft |
| PUT /admin/articles/{code}/draft | DraftSaveDto | 200 ArticleEditorDto, validate sanitize/refs, chưa publish |
| DELETE /admin/articles/{code}/draft | {draftId,draftVersion,articleVersion} | 204, chỉ hủy working draft; cần confirm UI; không xóa article/mã |
| POST /admin/articles/{code}/publish | {draftId,draftVersion,articleVersion,confirmVerified:true,confirmRestore?:true} + Idempotency-Key | 200 {code,publishedRevisionId,publishedAt,articleVersion} |
| POST /admin/articles/{code}/archive | {articleVersion,replacementCode?} | 200 admin summary; unpin cùng transaction |
| GET /admin/articles/{code}/revisions | revisionNumber?,page?,pageSize? | 200 Paged<RevisionSummaryDto>, Admin |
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

metadata.errorCodes và metadata.alternativePhrases là hai mảng chuỗi, dùng [] khi rỗng. Khi lưu nháp, server kiểm giới hạn META-R02 và loại trùng theo giá trị chuẩn hóa. DTO đọc giữ cách viết và thứ tự của lần xuất hiện đầu tiên.

AttachmentRefDto: attachmentId, section (description/resolution), position, caption optional. JSON có node tham chiếu tệp phải khớp refs; không chứa arbitrary storage URL. ArticleEditorDto không bị giới hạn như ArticleCardDto nhưng chỉ Admin nhận; không expose storage absolute path.

RevisionSummaryDto gồm revisionId, revisionNumber, publishedByDisplayName, publishedAt và restoredFromRevisionNumber nếu có. Màn chi tiết lịch sử dùng cùng metadata.

ArticleEditorDto gồm createdByDisplayName, publishedByDisplayName (null nếu chưa xuất bản), code, state, articleVersion, currentPublishedRevisionId, hasEverPublished, draft (id/draftVersion/title/descriptionDoc/resolutionDoc/richTextVersion/metadata/attachmentRefs/updatedByDisplayName/updatedAt, hoặc null), lastPublishedAt. File status DTO gồm id, originalName, mime, byteSize, status, safeReasonCode, rowVersion, contentUrl/thumbnailUrl chỉ khi Ready và có quyền. Không serialize trực tiếp EF entity/navigation để vô tình lộ hash, revision hay storage key.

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

## Ghim bài

- POST /admin/articles/{code}/pin nhận {articleVersion} và Idempotency-Key. Chỉ Admin, chỉ bài published. Trả 200 {code,pinnedAt,articleVersion}.
- POST /admin/articles/{code}/unpin nhận {articleVersion}. Chỉ Admin. Trả cùng DTO với pinnedAt=null.
- Version khớp và đã đúng trạng thái đích: trả 200, giữ nguyên version và thời điểm. Version stale: 409; replay cùng key của pin theo quy ước chung. Viewer: 403. Ghim draft hoặc archived: 422.
- GET /articles?pinnedOnly=true&pageSize=3 phục vụ trang chủ. GET /articles?pinnedOnly=true&page=… phục vụ trang Sự cố. GET /admin/articles hỗ trợ pinnedOnly=true để lọc bài đang ghim; mỗi mục quản trị trả pinnedAt và articleVersion.

## Danh mục và cách gọi khác

| Method + path | Request/query | Response |
| --- | --- | --- |
| GET /admin/catalog/{kind} | kind=products/modules/tags; q?,includeInactive?,page?,pageSize? | 200 Paged<CatalogItemDto> |
| POST /admin/catalog/{kind} | {name,productId?} | 201 CatalogItemDto |
| PATCH /admin/catalog/{kind}/{id} | {name,isActive,rowVersion} | 200 CatalogItemDto; không chuyển module sang product khác khi đang dùng |
| GET /admin/search-aliases | productId?,q?,includeInactive?,page?,pageSize? | 200 paged alias |
| POST /admin/search-aliases | {productId?,sourcePhrase,expansionPhrase} | 201 alias |
| PATCH /admin/search-aliases/{id} | {sourcePhrase,expansionPhrase,isActive,rowVersion} | 200 alias; scope không đổi, tạo bản khác nếu cần |

CatalogItemDto: id,name,isActive,productId nếu module,rowVersion. Không HTTP DELETE danh mục referenced.

## Ánh xạ màn hình React và API

Các đường dẫn API dưới đây có tiền tố /api/v1. Màn quản trị yêu cầu Admin. Màn đọc yêu cầu phiên đã hoàn tất đổi mật khẩu nếu được yêu cầu.

| Route UI | Hành động và API |
| --- | --- |
| /login, /change-password, khung ứng dụng | GET /auth/csrf trước thao tác ghi, POST /auth/login, GET /auth/me khi tải lại, POST /auth/change-password và POST /auth/logout. Làm mới CSRF sau khi đổi danh tính hoặc xoay phiên. |
| / | GET /articles cho bài gần đây, GET /articles?pinnedOnly=true&pageSize=3 cho thông báo ghim. |
| /search | GET /catalog cho sản phẩm, phân hệ, nhãn và người xuất bản, GET /search với q và filter. Giữ filter khi mở bài rồi quay lại. Dùng nextCursor để tải tiếp. Query/filter mới bắt đầu từ trang đầu. |
| /articles/:code | GET /articles/{code}; ảnh, thumbnail và tải tệp qua GET /files/{id}/content hoặc /thumbnail. |
| /incidents | GET /articles?pinnedOnly=true với page và pageSize. |
| /admin, /admin/articles | GET /admin/articles cho danh sách. POST /admin/articles khi lưu lần đầu để nhận mã. Archive và pin qua endpoint hành động của bài. |
| /admin/articles/new, /admin/articles/:code | GET /admin/articles/{code}; khi cần nháp dùng POST …/draft/from-current; PUT/DELETE …/draft; POST …/publish. Xem trước dùng trạng thái editor trên React. Upload, đọc trạng thái và xóa tệp staged qua …/attachments. Lấy sản phẩm/phân hệ/nhãn qua GET /admin/catalog/{kind}. |
| /admin/articles/:code/history và /history/:number | GET …/revisions để lấy revisionNumber và revisionId. Khi refresh link sâu, lọc danh sách theo revisionNumber để lấy ID đúng kể cả khi bản cũ nằm ngoài trang đầu. Dùng GET …/revisions/{revisionId} để đọc bản tương ứng. POST …/draft/from-revision/{revisionId} để tạo nháp phục hồi. |
| /admin/notices (route UI demo) | GET /admin/articles; POST /admin/articles/{code}/pin hoặc /unpin. Hiển thị bài, thời điểm ghim và nút đổi trạng thái. |
| /admin/viewers trong demo | Màn Quản lý tài khoản dùng GET/POST /admin/users, PATCH /admin/users/{id}, POST …/disable, …/enable hoặc …/reset-password. |
| /admin/catalog | GET/POST/PATCH /admin/catalog/{kind} và /admin/search-aliases theo các endpoint danh mục bên dưới. |
| /demo và /frontend | Chế độ minh họa seed và kịch bản trong React. Không có API reset dữ liệu của backend. |

## Ba luồng cần kiểm cùng frontend

### 1. Admin cấp tài khoản

Seed tạo Admin đầu tiên. Admin đang đăng nhập chọn một role rồi xác nhận trên UI trước khi gửi. Server lấy quyền người gọi từ session. Mật khẩu tạm chỉ có trong response thành công, không đi vào cache hoặc log.

```json
{
  "loginName": "nhanvien@example.invalid",
  "displayName": "Nhân viên mẫu",
  "role": "Viewer"
}
```

POST /admin/users trả 201 với account, temporaryPassword và expiresAt; dùng cùng request shape để cấp Admin mới. Thử thiếu role → 422, trùng loginName đã chuẩn hóa → 409, Viewer gọi → 403. Nếu mất phản hồi, tải lại danh sách để đối chiếu trước khi Admin chủ động reset. Tài khoản dùng mật khẩu tạm phải đổi trước khi gọi API bài viết.

### 2. Soạn và xuất bản khi có hai Admin

1. POST /admin/articles nhận title tùy chọn và Idempotency-Key, trả code, draft.id, draft.draftVersion và articleVersion. Giữ mã để upload qua endpoint tệp của bài. Tệp 202 cần poll cho tới khi Ready hoặc bị từ chối.
2. Nếu editor còn thay đổi, khi bấm Xuất bản UI lưu trước bằng PUT …/draft và dùng đúng token server trả về. Nếu lưu trả 409, giữ nội dung đang nhập và cho đối chiếu với nháp trên server. Chỉ gửi publish khi nháp đã lưu thành công. Nếu draft đã lưu và không đổi, gọi publish trực tiếp.
3. Publish lấy người xuất bản từ session, khóa bài, kiểm token và ref Ready rồi ghi phiên bản công khai. Hai request khác khóa cho cùng một nháp chỉ tạo một revision. Request đến sau trả 409 concurrency_conflict. Sau timeout của publish, gửi lại đúng body và key đã gửi, không tự lưu lại draft hoặc tạo key mới. Replay cùng actor, scope, key và payload trả kết quả của lần commit trước, kể cả khi bài đã có phiên bản mới hơn.

Ví dụ body của POST /admin/articles/123/publish.

```json
{
  "draftId": "67cc2f36-96d5-4cd2-ac80-c81fca1a4318",
  "draftVersion": "AAAAAAAAAAM=",
  "articleVersion": "AAAAAAAAAAI=",
  "confirmVerified": true
}
```

Với bài archived, UI thêm confirmRestore sau xác nhận phục hồi. Sau 200, dùng mã để mở bài hoặc tìm bản vừa xuất bản. Nếu cùng key nhưng payload khác, báo idempotency_conflict và đối chiếu trạng thái trước khi tạo thao tác mới.

### 3. Đọc bài và tải tệp đúng phiên bản

A tạo, B sửa, C xuất bản revision 1. Màn quản trị có thể hiện A là người tạo, B là người cập nhật nháp. GET /articles/123 và các kết quả tra cứu trả C trong publishedByDisplayName. Nếu D xuất bản revision 2, lần đọc tiếp theo trả D, còn lịch sử revision 1 giữ C. Nếu chỉ có nháp mới, lần đọc tiếp theo vẫn trả thông tin của revision công khai trước đó.

Ví dụ các trường hiển thị trên thẻ hoặc chi tiết ở hai thời điểm. Các phần dưới đây là trích đoạn response.

```json
{"code":123,"publishedByDisplayName":"Admin C","publishedAt":"2026-12-17T03:00:00Z"}
```

```json
{"code":123,"publishedByDisplayName":"Admin D","publishedAt":"2026-12-17T06:00:00Z"}
```

Sau publish revision 2, Viewer gọi URL cũ của tệp chỉ thuộc revision 1 → 404. Nếu cùng tệp vẫn được revision 2 tham chiếu và Ready → 200. Link bài archived từng công khai → 410 với thông báo ngừng áp dụng; URL tải tệp của bài → 404 với Viewer. Tài khoản mất phiên gọi API bài hoặc tệp → 401. Search lọc lại kết quả theo phiên bản hiện hành, nên chỉ mục cũ không được làm lộ tiêu đề, đoạn trích hoặc tệp cũ.


## Health và maintenance

/health/live ngoài /api/v1 trả tối giản 200/503; /health/ready chỉ vận hành được truy cập theo cấu hình D-13, không đưa secret. Maintenance nhận đọc được nếu dependencies an toàn, mutation trả 503 maintenance. Không thêm API công khai bật/tắt backup/restore/migration.

## Kiểm contract

Sinh OpenAPI từ implementation và so sánh schema/path/status với tài liệu này khi hoàn thành từng lát. Kiểm auth/CSRF/stale/idempotency trên API thật. Mọi thay đổi contract ảnh hưởng frontend phải sửa tài liệu và acceptance cases trong cùng thay đổi.
