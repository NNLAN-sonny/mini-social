# Mô hình dữ liệu dự kiến

SQL Server, EF Core. Đây là logical schema để viết migration sau khi kiểm D-12; chưa phải DDL đã chạy. Các giới hạn theo D-02/D-03/D-06/D-09/D-16, representation vector D-10 còn BLOCKED.

## Quy ước

- EntityId dùng uniqueidentifier, ArticleCode dùng int dương tự cấp tăng dần và unique. Mã số không phải PK hiển thị theo vị trí. Không reset/reseed/reuse counter như thao tác nghiệp vụ.
- Text tiếng Việt dùng nvarchar. UTC timestamp datetimeoffset; UI hiển thị Asia/Ho_Chi_Minh, không cộng giờ cứng trong dữ liệu.
- Bảng có mutation cạnh tranh có rowversion, DTO trả Base64; client phải gửi expected version. Không dùng client UpdatedAt thay rowversion.
- Tên FK/index ở đây là logic. Các deletion FK là restrictive theo mặc định; không cascade xóa bài/revision/file/audit khi khóa tài khoản hoặc deactivate category.

## Identity

| Bảng | Trường chính | Invariant/index |
| --- | --- | --- |
| Users | Id, LoginName/NormalizedLoginName, DisplayName, IsActive, MustChangePassword, TempPasswordExpiresAt, SecurityVersion, CreatedAt/By, RowVersion; identity hash/lockout do thư viện quản lý | Unique NormalizedLoginName; không lưu password rõ |
| Roles/UserRoles | Admin hoặc Viewer | Không role tùy ý do client tạo; không nâng role qua update Viewer |
| UserSessions | Id, UserId, TicketReference/Hash, IssuedAt, LastSeenAt, AbsoluteExpiresAt, RevokedAt, SecurityVersion | Index UserId/RevokedAt/ExpiresAt; cookie chỉ tham chiếu không đoán được |

Nếu triển khai Identity tables tiêu chuẩn, ánh xạ các trường bổ sung thay vì tạo hai kho password. ExternalSubject/Issuer chỉ thêm khi D-14 chốt SSO, không giả định email là khóa SSO bất biến.

## Article và revision

| Bảng | Trường chính | Invariant/index |
| --- | --- | --- |
| Articles | Id, ArticleCode, State(draft/published/archived), HasEverPublished, PublishedRevisionId nullable, WorkingDraftId nullable, ReplacementArticleId nullable, CreatedAt/By, LastPublishedAt, ArchivedAt, RowVersion | Unique ArticleCode; lookup code; browse State+LastPublishedAt+Code |
| ArticleRevisions | Id, ArticleId, RevisionNumber nullable cho draft, State(working/published), Title, ErrorDescriptionHtml/Text, ResolutionHtml/Text, ProductId/ModuleId nullable, AppliedVersions, CreatedAt/By, UpdatedAt/By, PublishedAt/By nullable, VerifiedAt/By nullable, RestoredFromRevisionId nullable, PublishOperationId nullable, RowVersion | Unique ArticleId+RevisionNumber khi number không null; tối đa một working/bài; published content bất biến |
| RevisionTags | RevisionId, TagId | PK composite, không duplicate |
| RevisionErrorCodes | RevisionId, Value, NormalizedExactValue | Unique RevisionId+NormalizedExactValue, index exact value |
| RevisionAlternativePhrases | Id, RevisionId, Value, NormalizedValue | Unique revision+normalized value |

- PublishedRevisionId/WorkingDraftId phải thuộc đúng ArticleId; app kiểm trong transaction và thêm ràng buộc composite nếu schema khả thi. Không cho pointer cross-article chỉ vì FK Id tồn tại.
- Article.State=published yêu cầu PublishedRevisionId trỏ revision published. Archived giữ pointer để Admin/history/restore nhưng Viewer không nhận body. Draft chưa public không có public pointer; HasEverPublished=false vĩnh viễn cho tới publish lần đầu.
- RevisionNumber tăng trong từng bài khi publish, có thể có gap khi transaction retry; không dùng RevisionNumber thay ArticleCode. Khi publish draft, draft trở immutable và WorkingDraftId=null; lần edit tiếp theo copy nội dung sang working revision mới.
- Metadata gắn revision để không leak sửa draft. Catalog label toàn cục có thể đổi trực tiếp, được audit theo META.
- PublishOperationId/request receipt giúp retry sau timeout trả lại revision đã publish, không publish lại working draft khác.

## File và reference

| Bảng | Trường chính | Invariant/index |
| --- | --- | --- |
| Attachments | Id, ArticleId, StorageKey, OriginalName, DetectedMime, ByteSize, Sha256, Status(uploading/pending/ready/rejected/failed/deleting/deleted), ScanResultCode, CreatedAt/By, ReadyAt, ThumbnailKey nullable, RowVersion | Unique StorageKey; index ArticleId/Status/CreatedAt; bytes>0 và quota FILE |
| RevisionAttachmentRefs | RevisionId, AttachmentId, Section(description/resolution), Position, Caption nullable | Ref cùng article; PK revision+attachment+section; một blob có thể ở hai section, count quota theo distinct file |

Blob không nằm trong row database. Save refs chỉ Ready, Status chuyển deleting chỉ khi claim thành công và không còn refs. Có index AttachmentId trên refs để kiểm GC. Scan metadata không lưu nội dung nhạy cảm không cần thiết. Ref cũ bảo vệ blob khỏi cleanup.

## Notice và catalog

| Bảng | Trường chính | Invariant/index |
| --- | --- | --- |
| IncidentNotices | Id, ArticleId, Status(active/resolved), IsPinned, CustomTitle/CustomSummary nullable, ScopeText nullable, PinnedAt, CreatedAt/By, UpdatedAt/By, ResolvedAt/By nullable, RowVersion | Unique filtered ArticleId khi Status=active; pinned+active index; resolved luôn IsPinned=false |
| Products | Id, Name, NormalizedName, IsActive, RowVersion | Unique normalized name |
| Modules | Id, ProductId, Name, NormalizedName, IsActive, RowVersion | Unique ProductId+normalized name |
| Tags | Id, Name, NormalizedName, IsActive, RowVersion | Unique normalized name |
| SearchAliases | Id, ProductId nullable, SourcePhrase, NormalizedSource, ExpansionPhrase, NormalizedExpansion, IsActive, UpdatedAt/By, RowVersion | Unique scope+source+expansion; null/global uniqueness xử lý rõ trong migration |

Notice không lưu raw copy draft. Default title/summary dựng từ current public revision; custom text là dữ liệu Admin riêng theo NOTICE. Không overwrite notice resolved khi tái diễn.

## Search và tác vụ nền

| Bảng | Trường chính | Invariant/index |
| --- | --- | --- |
| ArticleSearchDocuments | Id, ArticleId, RevisionId, IsCurrent, TitleText, DescriptionText, ResolutionText, NormalizedFields, FileNamesCaptions, ProjectionVersion, CreatedAt | Unique RevisionId; index ArticleId+IsCurrent; full-text key duy nhất một cột khi dùng FTS |
| SearchChunks | Id, ArticleId, RevisionId, Section, Ordinal, Text, ChunkVersion, ModelKey, EmbeddingDimension, EmbeddingPayload, Status, UpdatedAt | Unique revision+section+ordinal+chunkVersion+model; dimension hợp model |
| SearchIndexStates | RevisionId, TargetModelKey, State(pending/processing/ready/failed), Attempts, LastErrorCode, UpdatedAt | Không trả stack/provider secret ra UI |
| BackgroundJobs | Id, Kind, EntityId, RevisionId nullable, VersionKey, Status, Attempts, NextAttemptAt, LeaseOwner/LeaseUntil, ErrorCode, CreatedAt | Index status+NextAttemptAt; dedup kind+entity+version cho job chưa xử lý |
| OperationReceipts | ActorId, Scope, IdempotencyKeyHash, RequestFingerprint, ResourceId, ResultVersion, CreatedAt, ExpiresAt | Unique actor+scope+key; giữ 24h; không lưu credential/plain password |

- Search document chỉ dùng logic current public; full-text physical index có thể còn cũ. Truy vấn join Articles.State và PublishedRevisionId=SearchDocument.RevisionId, hydrate/check lại trước trả snippet.
- Publish tạo document mới theo revision, đánh dấu document cũ IsCurrent=false và ghi outbox/job; không ghi đè document revision cũ thành nội dung mới dưới cùng ID gây nhầm version.
- EmbeddingPayload chưa chốt: binary/JSON hoặc native vector nếu instance hỗ trợ và được chọn. Không viết migration dựa tính năng chưa xác nhận. SQL giữ nguồn tái tạo index, không chỉ cache RAM.
- Job có thể dùng cùng bảng cho outbox và retry của scan/index, nhưng state machine/loại phải phân biệt. File scan chưa Ready không làm article public được, semantic pending thì không chặn publish.
- Dữ liệu index cũ có thể dọn vì tái sinh được, khác với revision/file nghiệp vụ phải giữ. Mỗi lần dọn/rebuild luôn kiểm quyền bằng nguồn chuẩn.

## Insights/audit

| Bảng | Trường chính | Invariant/index |
| --- | --- | --- |
| SearchEvents | Id, RequestId, QueryNormalized nullable, QueryKind, FilterJson allowlist, CandidateCount, ReturnedCount, Mode, Outcome, LatencyMs, OccurredAt | Không UserId/IP; index occurredAt/outcome; retention 90 ngày |
| AuditEvents | Id, ActorUserId, Action, EntityType, EntityId, SafeChangesJson, TraceId, OccurredAt | Không API update; index time/actor/entity; retention 365 ngày |
| BackupManifests hoặc file manifest vận hành | RecoveryPointId, timestamp, schema/app version, DB backup ref, list file key/checksum, status | Không yêu cầu thêm DB table nếu công cụ backup quản lý đủ |

## Transaction invariant cần kiểm thử SQL thật

1. Cấp ArticleCode đồng thời không trùng và không reuse sau archive.
2. Publish và archive không để notice/search projection mâu thuẫn với current article state sau commit.
3. Ref file không trỏ sang article khác hoặc blob bị GC mất.
4. Hai Admin không save ghi đè stale; hai pin đồng thời không tạo hai active notice.
5. Mutation quan trọng và audit cùng commit/rollback; vector job chạy lại không tạo current duplicate.

Không dùng EF in-memory provider làm bằng chứng cho unique/index/rowversion/SQL full-text. Migration cụ thể và enum storage sẽ được kiểm trên SQL Server version đã inventory.
