# Mô hình dữ liệu dự kiến

PostgreSQL + EF Core/Npgsql. Đây là logical schema của MVP; phiên bản và hạ tầng chờ D-12/D-13.

MVP local gồm **15 bảng logic**: 4 bảng tài khoản/vai trò/phiên, 3 bảng bài/phiên bản/nhãn gắn bài, 2 bảng tệp, 4 bảng danh mục/alias và 2 bảng job/receipt. Mã bài dùng sequence; ghim dùng Articles.PinnedAt.

## Quy ước

- EntityId dùng uuid. ArticleCode là integer dương, sequence không cycle và UNIQUE, chỉ cấp khi tạo lần đầu; chấp nhận gaps.
- Dùng text với DB UTF-8 và timestamptz cho thời điểm. UI hiển thị theo Asia/Ho_Chi_Minh.
- RowVersion là bigint ứng dụng khởi tạo và tăng nguyên tử khi ghi với phiên bản kỳ vọng. API biểu diễn 8 byte big-endian bằng Base64 như token opaque.
- Tên FK/index ở đây là logic. Các deletion FK là restrictive theo mặc định; không cascade xóa bài/revision/file/audit khi khóa tài khoản hoặc deactivate category.

## Identity

| Bảng | Trường chính | Invariant/index |
| --- | --- | --- |
| Users | Id, LoginName/NormalizedLoginName, DisplayName, IsActive, MustChangePassword, TempPasswordExpiresAt, SecurityVersion, CreatedAt/By, RowVersion; identity hash/lockout do thư viện quản lý | Unique NormalizedLoginName |
| Roles | Id, Name, NormalizedName | Unique NormalizedName; seed Admin và Viewer |
| UserRoles | UserId (FK Users), RoleId (FK Roles) | PK (UserId, RoleId), UNIQUE (UserId); mỗi tài khoản có tối đa một liên kết vai trò |
| UserSessions | Id, UserId, TicketReference/Hash, IssuedAt, LastSeenAt, AbsoluteExpiresAt, RevokedAt, SecurityVersion | Index UserId/RevokedAt/ExpiresAt; cookie chỉ tham chiếu không đoán được |

Dùng chức năng mật khẩu/lockout của Identity trên cùng bản ghi Users. Policy lấy tên vai trò qua UserRoles → Roles. Tạo user và liên kết vai trò trong cùng giao dịch (kể cả Admin đầu tiên từ seed); nếu gán vai trò thất bại thì rollback cả tài khoản. SSO để sau.

## Article và revision

| Bảng | Trường chính | Invariant/index |
| --- | --- | --- |
| Articles | Id, ArticleCode, State(draft/published/archived), HasEverPublished, PublishedRevisionId nullable, WorkingDraftId nullable, ReplacementArticleId nullable, CreatedAt/CreatedByUserId, LastPublishedAt, PinnedAt nullable (timestamptz), ArchivedAt, RowVersion | Unique ArticleCode; lookup code; browse State+LastPublishedAt+Code |
| ArticleRevisions | Id, ArticleId, RevisionNumber nullable cho draft, State(working/published), Title, DescriptionDoc jsonb, ResolutionDoc jsonb, RichTextVersion, DescriptionText, ResolutionText, ProductId/ModuleId nullable, AppliedVersions, ErrorCodes text[], AlternativePhrases text[], CreatedAt, UpdatedAt/UpdatedByUserId nullable (lần lưu nội dung gần nhất), PublishedAt/PublishedByUserId nullable (FK Users), VerifiedAt nullable, RestoredFromRevisionId nullable, PublishOperationId nullable, RowVersion | Unique ArticleId+RevisionNumber khi number không null; tối đa một working/bài; published content bất biến |
| RevisionTags | RevisionId, TagId | PK composite, không duplicate |

- PublishedRevisionId/WorkingDraftId phải thuộc đúng ArticleId; app kiểm trong transaction và thêm ràng buộc composite nếu schema khả thi. Không cho pointer cross-article chỉ vì FK Id tồn tại.
- Article.State=published yêu cầu PublishedRevisionId trỏ revision published. Archived giữ pointer để Admin/history/restore nhưng Viewer không nhận body. Draft chưa public không có public pointer; HasEverPublished=false vĩnh viễn cho tới publish lần đầu.
- RevisionNumber tăng trong từng bài khi publish, có thể có gap khi transaction retry; không dùng RevisionNumber thay ArticleCode. Khi publish draft, draft trở immutable và WorkingDraftId=null; lần edit tiếp theo copy nội dung sang working revision mới.
- Hai mảng text[] thuộc revision, NOT NULL, mặc định rỗng. Server kiểm giới hạn theo META-R02, trim, loại trùng theo khóa chuẩn hóa, giữ thứ tự và cách viết đầu tiên. Với mã lỗi giữ dấu phân cách có nghĩa và so khớp chính xác. Save nháp, publish và phục hồi sao chép metadata cùng nội dung.
- Metadata gắn revision. Đổi tên danh mục toàn cục giữ ID tham chiếu.
- PublishOperationId/request receipt giúp retry sau timeout trả lại revision đã publish, không publish lại working draft khác.

## File và reference

| Bảng | Trường chính | Invariant/index |
| --- | --- | --- |
| Attachments | Id, ArticleId, StorageKey, OriginalName, DetectedMime, ByteSize, Sha256, Status(uploading/pending/ready/rejected/failed/deleting/deleted), ScanResultCode, CreatedAt/By, ReadyAt, ThumbnailKey nullable, RowVersion | Unique StorageKey; index ArticleId/Status/CreatedAt; bytes>0 và quota FILE |
| RevisionAttachmentRefs | RevisionId, AttachmentId, Section(description/resolution), Position, Caption nullable | Ref cùng article; PK revision+attachment+section; một blob có thể ở hai section, count quota theo distinct file |

Blob không nằm trong row database. Save refs chỉ Ready, Status chuyển deleting chỉ khi claim thành công và không còn refs. Có index AttachmentId trên refs để kiểm GC. Scan metadata không lưu nội dung nhạy cảm không cần thiết. Ref cũ bảo vệ blob khỏi cleanup.

## Danh mục

| Bảng | Trường chính | Invariant/index |
| --- | --- | --- |
| Products | Id, Name, NormalizedName, IsActive, RowVersion | Unique normalized name |
| Modules | Id, ProductId, Name, NormalizedName, IsActive, RowVersion | Unique ProductId+normalized name |
| Tags | Id, Name, NormalizedName, IsActive, RowVersion | Unique normalized name |
| SearchAliases | Id, ProductId nullable, SourcePhrase, NormalizedSource, ExpansionPhrase, NormalizedExpansion, IsActive, UpdatedAt/By, RowVersion | Unique scope+source+expansion; null/global uniqueness xử lý rõ trong migration |

Mục Sự cố lọc Articles theo State=published và PinnedAt khác null rồi đọc PublishedRevisionId. Archive xóa PinnedAt cùng giao dịch.

## Search và tác vụ nền

| Bảng | Trường chính | Invariant/index |
| --- | --- | --- |
| BackgroundJobs | Id, Kind, EntityId, RevisionId nullable, VersionKey, Status, Attempts, NextAttemptAt, LeaseOwner/LeaseUntil, ErrorCode, CreatedAt | Index status+NextAttemptAt; dedup kind+entity+version cho job chưa xử lý |
| OperationReceipts | ActorId, Scope, IdempotencyKeyHash, RequestFingerprint, ResourceId, ResultVersion, CreatedAt, ExpiresAt | Unique actor+scope+key; giữ 24h; không lưu credential/plain password |

- Tìm trên Articles.State=published JOIN ArticleRevisions qua PublishedRevisionId. Tra #mã bằng UNIQUE(ArticleCode); dùng Title, DescriptionText, ResolutionText cùng mã lỗi và alias hiện có. PostgreSQL lọc theo product/module/tag, PublishedByUserId và PublishedAt; .NET xếp hạng tập bài nhỏ sau lọc.
- Không tạo bảng tài liệu search, chunk/vector hoặc trạng thái index ở MVP. BackgroundJobs dành cho tệp, OperationReceipts giữ nguyên cho thao tác ghi. Publish xong có thể tìm ngay trên dữ liệu đã commit.

Manifest phục hồi thuộc kế hoạch vận hành sau local và có thể lưu bằng file.

## Transaction invariant cần kiểm thử SQL thật

1. Cấp ArticleCode đồng thời không trùng và không reuse sau archive.
2. Archive xóa ghim và loại bài khỏi kết quả ở request mới sau commit.
3. Ref file không trỏ sang article khác hoặc blob bị GC mất.
4. Hai Admin không save ghi đè stale; hai lần ghim đồng thời giữ một thời điểm ghim.
5. Người xuất bản, con trỏ public và receipt cùng commit. Retry không tạo thêm revision.

Kiểm tra migration, constraint, mã số và cạnh tranh trên PostgreSQL thật.
