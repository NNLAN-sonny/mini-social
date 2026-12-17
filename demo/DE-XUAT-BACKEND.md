# Đề xuất backend cho cẩm nang xử lý sự cố VACOM

Kết luận kiến trúc MVP · 17/12/2026 · Phạm vi MVP theo React demo

**Chọn một ứng dụng ASP.NET Core tổ chức theo module, một PostgreSQL và một kho tệp riêng trong mạng công ty.** React và API dùng cùng origin. Giữ hai vùng nội dung dưới dạng JSON Tiptap có phiên bản. Đầu tư thử nghiệm sớm nhất vào tìm kiếm tiếng Việt trên bài thật. Với dưới 50 bài, phần khó là tìm đúng hướng dẫn khi nhân viên diễn đạt khác tác giả. Số lượng bản ghi chưa phải lý do mua dịch vụ tìm kiếm hay triển khai nhiều máy chủ.

Chốt thiết kế và ước lượng theo PostgreSQL với EF Core/Npgsql. Chỉ mở lại quyết định nếu IT chứng minh dùng SQL Server hiện có tiết kiệm đáng kể tổng chi phí và có người vận hành. MVP triển khai một provider.

## 1. Cơ sở và phạm vi

| Nguồn | Điều dùng cho đề xuất |
|---|---|
| Chủ dự án xác nhận | Dưới 50 người, trung bình dưới 30 người đồng thời, năm đầu dưới 50 bài. Có bài thật. Tìm khác từ là yêu cầu MVP. Tìm kiếm và xử lý truy vấn nội bộ. Tệp thường gặp là ảnh, PDF, tài liệu Word và TXT. Website hiện tại dùng VPN. Giữ luồng demo, hoãn thống kê truy vấn và nhật ký quản trị. |
| Mã React và mocks | Có trang kho, tìm, đọc bài, sự cố, quản lý Viewer, danh mục, soạn, lịch sử và thông báo. Bài có mã cố định, hai vùng mô tả lỗi và phương án, tệp theo vùng, phân loại tùy chọn. Các mẫu phân biệt bài đã đăng có nháp mới, bài lưu trữ, bài chưa phân loại và mã lỗi trùng giữa sản phẩm. Zustand, localStorage, tệp mẫu và bộ đếm thời gian mô phỏng dữ liệu/phiên/chỉ mục. Một số câu khác từ được khớp cứng với bài 123. |
| Đặc tả | Hai vai trò Admin/Viewer. Xuất bản tạo phiên bản bất biến. Có quy tắc mã bài, tìm số thuần, quyền tệp, xung đột, khôi phục, suy giảm tìm kiếm và phục hồi dữ liệu. Spec đã đồng bộ PostgreSQL/JSONB, hợp đồng JSON Tiptap và token phiên bản độc lập với DB. Các mục D-xx phân biệt giả định với quyết định đã duyệt. |
| Giả định để lập kế hoạch | Pilot giới hạn trong VPN, đăng nhập ứng dụng bằng tài khoản riêng, kết nối bằng menu. “Docs” ban đầu là DOCX, cần kiểm mẫu nếu có DOC cũ. Địa điểm chạy, IdP, chính sách giữ dữ liệu, ngân sách, công suất team và người nghiệm thu còn mở. Mức tải trung bình chưa cho biết tải đỉnh. |

Đường dẫn nguồn tính từ gốc repo. Đối chiếu màn hình với [App.tsx](../frontend/src/App.tsx), [mock bài](../frontend/src/mocks/articles.ts), [mock sự cố](../frontend/src/mocks/incidents.ts), [vòng đời bài](../frontend/src/features/authoring/workspace.ts), [tra cứu](../frontend/src/features/viewer/search.ts), [danh tính](../frontend/src/features/identity/identity.ts), [thông báo](../frontend/src/features/notices/notices.ts) và [danh mục](../frontend/src/features/catalog/catalog.ts). Phạm vi và tiêu chí gốc nằm trong [product spec](../docs/product-spec.md), [sổ quyết định](../docs/specs/00-decisions.md), [giả định demo](../demo/ASSUMPTIONS.md) và [kế hoạch nghiệm thu](../docs/specs/acceptance-plan.md).

Danh mục kịch bản, chuyển chế độ, đặt lại demo và mô phỏng lỗi chỉ phục vụ trình diễn/QA. Phạm vi MVP kết thúc ở việc nhân viên đọc hướng dẫn và liên hệ qua kênh hiện có. Thống kê truy vấn, màn hình nhật ký, ticket, bình luận và chat nằm ngoài đợt này.

## 2. Ba phương án triển khai

| Phương án | Lợi ích | Điểm khó và chi phí tương đối | Khi đáng chọn |
|---|---|---|---|
| A. Một ứng dụng .NET theo module, DB và thư mục tệp riêng | Một bản phát hành, một giao dịch cho xuất bản, chạy trong VPN, dễ lần lỗi. Tái dùng cơ chế sao lưu và quét tệp của IT nếu có. | Phát triển và vận hành thấp nhất khi có VM và người quản lý. Team chịu trách nhiệm cập nhật, sao lưu, phục hồi. Một máy ngừng sẽ làm kho tạm gián đoạn. | Phù hợp nhất với một người chính, một người hỗ trợ và giờ làm việc nội bộ. |
| B. .NET trên nền tảng quản lý, DB và kho đối tượng được quản lý | Giảm công việc vá máy và quản trị DB, có lựa chọn backup sẵn. Vẫn chạy tìm kiếm trong môi trường riêng được công ty duyệt. | Chi phí cố định của app, DB, mạng riêng/VPN, dung lượng, backup và giờ cấu hình. Phải xác nhận vị trí dữ liệu, đường truyền, cách quét tệp và thử restore cả bộ. Độ khó trung bình. | Khi thiếu người vận hành máy nhưng có ngân sách, kết nối riêng và đơn vị chịu trách nhiệm dịch vụ. |
| C. Tách API nội dung và dịch vụ tìm kiếm riêng | Model có thể chạy trên máy khác, phát hành và cấp CPU/RAM độc lập. | Cao nhất về phối hợp phiên bản, theo dõi job, retry và trực sự cố. Vẫn phải duy trì DB, kho tệp và backup. | Khi phép đo cho thấy chạy model gây trễ đọc/ghi dù đã giới hạn worker, hoặc nhiều ứng dụng cần cùng dịch vụ tìm kiếm. |

**Đề nghị A.** Chia mã theo Danh tính, Bài viết và tệp, Danh mục, Sự cố, Tra cứu. Dùng một bộ migration và một tiến trình web có worker nền đọc job từ DB. Bài và tệp cùng chịu kiểm tra quyền theo phiên bản nên để gần nhau. Tách worker thành tiến trình riêng là bước nhỏ đầu tiên nếu model làm nghẽn API. Chỉ cân nhắc C khi tách tiến trình trên máy hiện tại vẫn không đạt chỉ tiêu hoặc phát sinh nhu cầu dùng chung thực tế. B là lựa chọn vận hành độc lập với việc giữ nguyên các module.

## 3. Chọn DB và cách giữ định dạng

| Tiêu chí trên cùng dữ liệu | PostgreSQL | SQL Server |
|---|---|---|
| Lưu hai tài liệu Tiptap | Hai cột jsonb. DB kiểm cú pháp JSON; thứ tự phần tử mảng giữ thứ tự đoạn, danh sách và marks. Thứ tự khóa object và khoảng trắng của bản serialize có thể thay đổi. | Hai cột nvarchar(max) với CHECK ISJSON trên phiên bản hỗ trợ; kiểm tra compatibility trước khi chọn. Đường này đủ cho đọc/ghi cả tài liệu và tránh phụ thuộc kiểu JSON mới. |
| .NET và độ phức tạp | EF Core + Npgsql, dùng JsonDocument/JsonElement cho cây editor. Cần người biết backup và nâng cấp PostgreSQL. | EF Core SQL Server, lưu JSON Unicode qua serializer chung. Có lợi nếu IT đã quen restore, quản trị quyền và theo dõi SQL Server. |
| Tìm kiếm và tệp | Bảng mã lỗi, aliases, văn bản thuần và vector nhỏ đủ cho benchmark nội bộ. Chỉ thêm chỉ mục JSON khi có truy vấn vào cấu trúc node. | Cùng thiết kế. Có thể lưu vector dạng nhị phân và tính điểm ở .NET như PostgreSQL. Khả năng full-text tùy bản cài. |
| Giấy phép và chi phí | Giấy phép PostgreSQL cho phép sử dụng miễn phí. Compute, backup và công quản trị vẫn phải tính. | Express miễn phí cho ứng dụng production nhỏ, cần đối chiếu giới hạn theo edition/version; Standard tính theo quyền sử dụng. Developer dùng cho phát triển/kiểm thử. DB có sẵn có thể rẻ nhất về chi phí tăng thêm. |

Nguồn kỹ thuật và giấy phép: [PostgreSQL JSON](https://www.postgresql.org/docs/current/datatype-json.html), [Npgsql JSON mapping](https://www.npgsql.org/efcore/mapping/json.html), [SQL Server JSON](https://learn.microsoft.com/en-us/sql/relational-databases/json/json-data-sql-server), [PostgreSQL License](https://www.postgresql.org/about/licence/), [SQL Server editions](https://learn.microsoft.com/en-us/sql/sql-server/editions-and-components-of-sql-server-2025?view=sql-server-ver17), [Microsoft licensing](https://www.microsoft.com/licensing/guidance/sql).

**Điều bảo toàn định dạng là hợp đồng giữa editor, API và bộ hiển thị.** Lưu descriptionDoc, resolutionDoc, richTextVersion và plain text do server trích. File là tham chiếu có thứ tự và chú thích theo từng vùng. Kiểm các node, marks, thuộc tính, URL được hỗ trợ và giới hạn kích thước ở server. Từ chối phiên bản schema chưa hỗ trợ trước khi ghi để tránh mất node. Hiển thị bằng renderer tương thích; nếu cần HTML để tích hợp thì sinh từ JSON hợp lệ, làm sạch ở biên xuất. Khi thay editor, giữ bộ đọc phiên bản cũ, tạo nháp chuyển đổi và đối chiếu trước khi xuất bản. [Thiết kế rich text demo](../demo/RICH-TEXT-STORAGE.md) · [Tiptap JSON/HTML](https://tiptap.dev/docs/guides/output-json-html)

**Phép thử trước khi khóa schema.** Dùng bài thật có chữ Việt, liên kết, danh sách đánh số, in đậm, xuống dòng, ảnh có chú thích và tệp ở cả hai vùng. So sánh nội dung và thứ tự sau soạn → lưu → mở → sửa → xuất bản → phục hồi bản cũ. Thử bài cũ dạng text/list qua bộ chuyển đổi của demo. Đối chiếu màn đọc với bản soạn; backup/restore cũng phải qua phép thử này. Với dưới 50 bài, nhập thủ công có rà soát là một lựa chọn nếu nguồn thật không có cấu trúc đồng nhất.

## 4. Mô hình dữ liệu và giao dịch

ERD logic dưới đây biểu diễn cả nháp lẫn lịch sử bằng Revision. Tên chỉ mang ý nghĩa nghiệp vụ, chưa phải migration.

```mermaid
erDiagram
    AppUser ||--o{ Session : owns
    AppUser ||--o{ Article : authors
    AppUser ||--o{ Revision : publishes
    Article ||--o{ Revision : contains
    Article ||--o{ Attachment : owns
    Revision ||--o{ FileRef : references
    Attachment ||--o{ FileRef : used_by
    Product ||--o{ ProductModule : groups
    Product o|--o{ Revision : classifies
    ProductModule o|--o{ Revision : classifies
    Revision ||--o{ RevisionTag : has
    Tag ||--o{ RevisionTag : labels
    Revision ||--o{ ErrorCode : lists
    Revision ||--o{ AlternativePhrase : describes
    Product o|--o{ SearchAlias : scopes
    Article ||--o{ IncidentNotice : concerns
    Revision ||--o{ IndexJob : triggers
    Revision ||--o{ SearchChunk : indexes
```

| Bản ghi | Khóa, quan hệ và dữ liệu cần giữ |
|---|---|
| AppUser, Session | ID nội bộ cố định, email chuẩn hóa duy nhất, vai trò, trạng thái, cờ đổi mật khẩu; Identity quản lý hash. Phiên gắn user, thời hạn và trạng thái thu hồi. Khi có SSO thêm liên kết duy nhất (issuer, subject) → user. |
| Article, Revision | Article có authorUserId bất biến và mã số dương duy nhất do DB cấp theo PA2, trạng thái, currentPublishedRevisionId, replacementArticleId tùy chọn. Revision có FK article, số bản, hai JSON, schema version, text, tiêu đề, phạm vi version sản phẩm, người soạn/xác minh và thời gian. Unique từng cặp bài/số bản và nhiều nhất một working draft/bài. Con trỏ bản hiện hành chỉ nhận revision thuộc cùng bài. |
| Product, ProductModule, Tag | Module thuộc một sản phẩm; metadata và liên kết tag gắn theo revision. Cho phép bài chưa phân loại. Mã lỗi và cách mô tả khác thuộc revision; cùng mã lỗi có thể gặp ở nhiều sản phẩm. Alias một chiều có phạm vi toàn cục hoặc theo sản phẩm. Ngừng sử dụng danh mục vẫn giữ được tham chiếu lịch sử. |
| Attachment, FileRef | Attachment có articleId, khóa kho riêng, tên gốc, loại đã kiểm, số byte, checksum và trạng thái scan. FileRef gồm revisionId, attachmentId, vùng, vị trí và chú thích. Tệp gắn cùng bài; các revision dùng lại cùng bytes. |
| IncidentNotice | Gắn một Article; trạng thái active/resolved độc lập với pinnedAt; tiêu đề/tóm tắt thay thế tùy chọn. Một lần sự cố active/bài, nhiều bài có thể ghim đồng thời. |
| IndexJob, SearchChunk, receipt | Job duy nhất theo revision/model/thao tác, lưu trạng thái, lần thử và thời điểm thử lại. Chunk gắn revision, đoạn, phiên bản model và vector. Receipt lưu kết quả thao tác tạo/xuất bản/ghim để trả cùng kết quả khi retry, có scope theo user và thao tác. |

**Tác giả và mã bài.** Tên tác giả hiển thị ở thẻ và trang chi tiết. Giả định Admin A tạo bài thì A là tác giả gốc, Admin B được sửa hoặc xuất bản và được ghi tên ở lịch sử revision. Việc khóa tài khoản giữ nguyên liên kết tác giả. Chủ dự án đã chọn PA2 cho MVP. DB dùng sequence và ràng buộc UNIQUE để cấp mã số chung ngay khi tạo nháp đầu tiên. Mã giữ nguyên qua các lần xuất bản và phục hồi, tương thích với link bài và cú pháp #123. Khi publish, server khóa ngắn trên đúng bài và kiểm phiên bản nháp. [So sánh, cơ chế giao dịch và ca nghiệm thu](../docs/specs/001-article-code.md#hai-phương-án-cấp-mã)

**Soạn và xuất bản.** Tạo bài cấp mã cố định, cho lưu nháp thiếu trường. Admin xem trước đúng nháp. Khi publish, so phiên bản bài/nháp, kiểm tiêu đề, hai vùng có chữ, metadata, tệp Ready và xác nhận đã kiểm tra. Trong một giao dịch, đóng băng revision, chuyển con trỏ public, ghi người xác minh, tạo job index và receipt. Người đọc có thể mở bằng mã ngay. Nháp mới độc lập với phiên bản đang đọc. Ghi token phiên bản tăng dần ở server với điều kiện cập nhật khớp token cũ; xung đột trả 409 và cho mở bản mới trước khi sửa tiếp.

**Lịch sử và lưu trữ.** Phục hồi một bản cũ tạo nháp; nếu có nháp thì yêu cầu xử lý nháp hiện tại. Xuất bản nháp phục hồi tạo số bản mới, giữ mã bài. Archive giữ lịch sử và bỏ ghim trong cùng giao dịch. Link từng công khai trả thông báo ngừng áp dụng kèm bài thay thế còn công khai nếu có. Draft chưa từng đăng và mã lạ có cùng phản hồi 404.

**Sự cố.** Ghim bài đã đăng tạo hoặc ghim lại lần active. Bỏ ghim chỉ ẩn thông báo khỏi danh sách người đọc. Đánh dấu đã xử lý kết thúc lần đó và bỏ ghim. Tái diễn tạo lần mới. Trang kho lấy tối đa ba thông báo hiện hành, danh sách đầy đủ dùng phân trang.

## 5. Màn hình, quyền và API MVP

Prefix /api/v1. Trong bảng, A là /admin/articles/{code}, N là /admin/notices/{id}, V là /admin/users/{id}. GET đọc dữ liệu, các mutation dùng CSRF. Các màn quản trị đều kiểm role Admin ở server. Viewer và Admin có thể dùng các màn đọc với cùng phép chiếu public. [Hợp đồng API nền](../docs/specs/api-contract.md)

| Màn hình React | API cần có | Dữ liệu/điều kiện chính |
|---|---|---|
| /login, /change-password, thanh phiên | GET /auth/csrf, GET /auth/me, POST /auth/login, /auth/change-password, /auth/logout | Phiên bắt đổi mật khẩu chỉ có thể xem trạng thái, đổi mật khẩu, lấy CSRF và thoát. Giữ đường dẫn nội bộ để quay lại sau đăng nhập. |
| / | GET /articles, /notices, /catalog | Thẻ bài published hiện hành, mới nhất trước, phân trang/lọc; ba sự cố active đang ghim. |
| /search | GET /search?q=… với productId, moduleId, tagId, includeUnclassified, cursor; GET /catalog | Trả thẻ kết quả, trạng thái tra mã, mode, degraded và cursor. Cursor cũ khi chỉ mục đổi yêu cầu tìm lại. |
| /articles/:code | GET /articles/{code}, GET /files/{id}/content hoặc /thumbnail | Hai vùng nội dung, tệp và thông báo active đang ghim của bài nếu có (đề xuất thêm tóm tắt notice trong DTO). Bài archived từng public trả 410 tối giản. |
| /incidents | GET /notices?page=… | Chỉ hiện lần active đang ghim của bài còn public. |
| /admin, /admin/articles | GET /admin/articles, POST /admin/articles | Lọc trạng thái, có nháp; tạo trả mã và nháp ban đầu. |
| /admin/articles/new, /admin/articles/:code | GET A, POST A/draft/from-current, PUT A/draft, DELETE A/draft, POST A/publish, POST A/archive, POST A/pin | Lưu nháp, bỏ nháp, xem trước trên React, xác nhận xuất bản/khôi phục, ngừng áp dụng và chọn mã thay thế. DTO draft/read dùng descriptionDoc, resolutionDoc và richTextVersion. |
| Hai vùng tệp của trình soạn | POST A/attachments, GET hoặc DELETE A/attachments/{id}; GET /files/{id}/content hoặc /thumbnail | Multipart trả 202 và ID để poll scan. Xóa staged khi chưa có ref. Tách upload và save refs để thử lại tệp riêng. |
| /admin/articles/:code/history và /history/:number trong trang bài | GET A/revisions, GET A/revisions/{revisionId}, POST A/draft/from-revision/{revisionId} | Danh sách trả cả number và ID để UI ánh xạ URL. Admin đọc snapshot và tệp lịch sử. |
| /admin/notices | GET /admin/notices, POST A/pin, PATCH N, POST N/unpin, POST N/resolve | Sửa nội dung thay thế, kiểm version; cho quay về mặc định từ bài. |
| Quản lý tài khoản (demo cũ /admin/viewers) | GET hoặc POST /admin/users, PATCH V, POST V/disable, V/enable, V/reset-password | Chọn và xác nhận Viewer hoặc Admin khi tạo; sửa tên, khóa/mở, cấp lại mật khẩu tạm hiển thị một lần. |
| /admin/catalog | GET hoặc POST /admin/catalog/{kind}, PATCH /admin/catalog/{kind}/{id}; GET hoặc POST /admin/search-aliases, PATCH /admin/search-aliases/{id} | kind là products/modules/tags; đổi tên, ngừng dùng, aliases theo phạm vi. |
| Trạng thái chỉ mục sau publish | GET /admin/search-index/{code}, POST /admin/search-index/{code}/retry | Cho biết bản nào đang chờ và cho thử lại an toàn. |

Lỗi dùng Problem Details có mã nghiệp vụ và traceId. Phân biệt 401 hết phiên, 403 sai quyền, 409 xung đột, 413 quá cỡ, 415 sai loại, 422 sai dữ liệu, 429 quá tần suất và 503 phụ thuộc lỗi. Danh sách thường mặc định 20, tối đa 50. Tạo bài, publish và pin dùng Idempotency-Key; cùng khóa khác nội dung trả 409. Mật khẩu tạm chỉ cấp một lần. Không retry tự động thao tác reset khi client mất phản hồi.

## 6. Danh tính và tích hợp nội bộ

- Pilot trong VPN dùng HTTPS cùng origin, ASP.NET Core Identity, cookie Secure/HttpOnly, chính sách SameSite phù hợp luồng đăng nhập và CSRF cho thao tác ghi. Không mở tự đăng ký. IT khởi tạo Admin đầu tiên; Admin trong UI quản lý tài khoản và chọn rõ vai trò khi tạo. Bảo vệ Admin hoạt động cuối cùng theo AUTH-R09. Khóa hoặc reset thu hồi phiên đang dùng, mở khóa yêu cầu đăng nhập lại. Hạn phiên idle 30 phút, tuyệt đối 8 giờ theo giả định D-02; đối chiếu chính sách công ty trước pilot.
- Viewer được đọc mọi bản hiện hành đã đăng, tìm, xem sự cố và tải tệp được tham chiếu từ bản hiện hành. Admin được soạn và truy cập lịch sử. Endpoint file/thumbnail kiểm quyền theo ref mỗi lần, kể cả URL cũ sau archive. Tệp chỉ có trong nháp hoặc lịch sử không được lộ qua danh sách, chỉ mục hoặc đường tải trực tiếp của Viewer.
- Bước tích hợp đầu là mục menu dẫn tới URL ứng dụng trong VPN. Hỗ trợ base path cấu hình và refresh link sâu. Nếu portal cần cùng tên miền, có thể reverse proxy theo tiền tố, cô lập đường cookie và kiểm thử callback. Nếu cần chung phiên đăng nhập, khảo sát IdP trước; với OIDC dùng authorization code + PKCE phía server, map issuer/subject sang ID nội bộ rồi áp quyền ứng dụng. Có thể làm menu và SSO độc lập. Tài khoản chỉ dùng SSO phải đổi/reset ở IdP. Không suy ra danh tính từ kết nối VPN, userId trong URL hoặc email chưa liên kết. [Microsoft ASP.NET Core OIDC](https://learn.microsoft.com/en-us/aspnet/core/security/authentication/configure-oidc-web-authentication)

## 7. Tìm kiếm tiếng Việt trong mạng nội bộ

1. Tra mã bài qua unique index. “#123” chỉ tra mã, số thuần “123” còn trả kết quả từ khóa. Mã lỗi ưu tiên khớp chính xác, giữ dấu phân cách có nghĩa và lọc sản phẩm để phân biệt mã trùng. Các đường này hoạt động ngay sau commit.
2. Tạo văn bản tìm từ tiêu đề, triệu chứng, phương án, mã lỗi, tên và chú thích tệp, metadata và cách gọi khác. Chuẩn hóa hoa/thường, dấu tiếng Việt và chữ đ thành d khi tìm không dấu. Baseline dùng điểm từ khóa có trọng số và alias một bước theo sản phẩm. Với kho nhỏ có thể nạp token và trọng số của các bản public vào bộ nhớ từ DB khi khởi động, cập nhật theo revision. Không OCR hay lập chỉ mục toàn bộ bytes tệp trong MVP.
3. Thử thêm một mô hình embedding đa ngôn ngữ có tiếng Việt và giấy phép phù hợp, nạp trọng số trước, chạy inference nội bộ. Tách chunk theo phần/đoạn nếu bài dài, tính vector bài khi publish. Lúc tìm, tính vector câu hỏi tại máy, so cosine với toàn bộ chunk đủ quyền, gộp theo bài rồi hợp thứ hạng với baseline. Với dưới 50 bài, đo trước khi thêm vector DB, GPU hoặc reranker. Khóa phiên bản model, tiền xử lý và dimension; đổi model thì dựng lại chỉ mục và chuyển sau khi đo.
4. Worker chỉ đưa kết quả vào chỉ mục nếu revision còn hiện hành. Khi trả kết quả, kiểm lại trạng thái published và revisionId trong DB, kể cả sau archive. Lỗi/timeout model trả lexical kèm degraded; lexical lỗi trả 503 và cho thử lại. Theo dõi CPU/RAM, hàng đợi và độ trễ. Bài, truy vấn, vector và telemetry chứa nội dung chỉ xử lý trong mạng được duyệt.
5. **Điều kiện nghiệm thu.** Người hỗ trợ thu câu hỏi theo cách nhân viên thực sự hỏi; chủ nội dung gán bài đúng hoặc “chưa có đáp án”. Theo acceptance-plan, tối thiểu 100 truy vấn, chia tuning 40% và holdout 60%; holdout có ít nhất 20 câu khác từ đủ dữ kiện và 10 câu không có đáp án. So baseline với hybrid cùng corpus. Hit@5 mục tiêu ≥90% trên câu có đáp án và riêng nhóm khác từ, báo tử/mẫu, MRR@5 và lỗi trả nhầm ở nhóm không có đáp án. Chốt ngưỡng từ chối trả bài trên tập tuning. Nếu baseline đạt cả tiêu chí bằng dữ liệu chưa dùng để chỉnh, có thể bỏ model sau review; nếu hybrid trượt thì sửa dữ liệu/thuật toán và đánh giá lại bằng tập độc lập. Chưa có số đo thực tế.
6. Đo thêm p95 ở 20 yêu cầu tìm đồng thời theo kịch bản spec, phân biệt với 30 người đang dùng web. Mốc thử lexical ≤500 ms, hybrid ≤1,5 giây, UI qua VPN ≤2,5 giây. Ghi rõ phần cứng, cache nóng/lạnh và thời gian từ publish đến tìm được bài. Chất lượng khác từ bắt buộc dù model đang được cân nhắc.

## 8. Bài toán vận hành, hệ quả và cách xử lý

| Bài toán | Hệ quả nếu bỏ sót | Cách xử lý và phép kiểm |
|---|---|---|
| Tệp riêng và kiểm tra tải lên | Tệp nhạy cảm lộ qua URL, hoặc tệp chưa được kiểm tra đi vào hướng dẫn | ASP.NET stream vào vùng cách ly ngoài webroot; xác minh loại thực và scan nội bộ trước Ready. Scanner hỏng thì giữ pending/failed, vẫn đọc được bài cũ. Khởi đầu theo demo 20 MiB/tệp, 20 tệp và 100 MiB/revision tính cả hai vùng. Kiểm lại quota ở server lúc gắn ref và publish. Đối chiếu danh sách ảnh/PDF/DOCX/TXT và các loại demo còn hỗ trợ với IT. |
| Tệp trùng giữa lịch sử, upload dở | Sao chép ảnh qua mỗi lần sửa làm tăng dung lượng; dọn nhầm làm hỏng lịch sử | Ghi tệp bất biến một lần, nhiều revision tham chiếu cùng ID. Dọn staged quá 24 giờ khi chưa có ref, kiểm lại trong lúc dọn. Giữ tệp còn tham chiếu tới khi có chính sách retention. |
| Hỏng máy hoặc mất DB/kho tệp | Phục hồi được bài nhưng thiếu PDF/ảnh, phiên hoặc chỉ mục lỗi thời | Hằng ngày tạm dừng ghi ngắn, chờ tác vụ ghi xong, backup DB và lập manifest file/checksum, sao chép đủ tệp tới nơi khác rồi xác nhận hoàn thành. Bảo vệ khóa ứng dụng. Thử restore ra môi trường sạch, mở bài, tải đúng bytes, kiểm quyền Viewer và dựng lại search. RPO 24 giờ/RTO một ngày làm việc là mục tiêu tạm. |
| Một máy và nhóm bán thời gian | Hết đĩa, chứng chỉ hết hạn, backup lỗi hoặc model làm nghẽn API mà không có người xử lý | App chạy như service, restart có kiểm soát, giới hạn concurrency worker. Health liveness/readiness, cảnh báo backup age, dung lượng, scan queue, lỗi API và job trễ tới người vận hành được chỉ định. Log kỹ thuật tối thiểu theo traceId; bỏ query string/nội dung, token, mật khẩu. Hoãn tính năng thống kê và nhật ký nghiệp vụ theo quyết định chủ dự án. |
| Nhiều Admin, mất mạng VPN | Ghi đè nháp, publish hai lần, hiện lại bài đã archive | Token đồng thời trên bài/nháp/notice, receipt trong giao dịch, chỉ mục đối chiếu bản hiện hành. Thử hai tab sửa cùng bài, mất phản hồi sau commit và tải link tệp cũ sau archive. |
| Hướng dẫn lỗi thời | Nhân viên làm theo quy trình đã ngừng áp dụng | Xác minh khi publish; hiển thị người/ngày và mã bài thay thế khi lưu trữ. Chủ nội dung rà bài quá hạn; D-18 đề nghị 90 ngày, cần duyệt khi pilot. |

**Triển khai.** Một VM có thể phục vụ React build + /api qua HTTPS, DB và tệp bền vững trên volume riêng có quyền hệ điều hành phù hợp. Dùng DB/NAS hiện có nếu IT quản lý. DB và kho tệp chỉ mở cho ứng dụng và vận hành. SPA fallback chỉ áp dụng route UI. Tách cấu hình và dữ liệu pilot/production; bản phát hành gồm app, frontend và migration tương thích. Backup trước thay schema, chạy migration một lần trong bước deploy, smoke test đăng nhập, link sâu, publish, download và search. Nếu lỗi, quay về app tương thích hoặc phục hồi bộ DB + tệp đã kiểm. Chọn phiên bản .NET được hỗ trợ cùng EF/provider tương thích vào thời điểm khởi động.

**Ước chi phí trước khi mua.** TCO/tháng = compute + license gia tăng + storage chính + backup ngoài máy + mạng/VPN + scan/model + giờ vận hành × đơn giá giờ. Ví dụ để tính sức chứa: 50 bài × 3 revision × 8 MiB tệp mới mỗi revision ≈ 1,17 GiB bytes gốc; nếu từng revision dùng lại tệp thì thấp hơn. Cộng DB, log, trọng số model, vùng cách ly, tăng trưởng và bản backup. Không dùng số bài để suy ra RAM model. Nếu có VM/DB sẵn, tính phần dung lượng, backup và nhân công tăng thêm; nếu thuê, lấy báo giá cùng dung lượng và RPO/RTO cho A/B. Với cùng mức dịch vụ, phần phí quản lý tăng thêm chỉ có lợi khi thấp hơn số giờ IT tiết kiệm × đơn giá giờ. Chưa có inventory hoặc ngân sách để chốt số tiền/tháng.

## 9. Lộ trình MVP

Bước đầu gồm bốn ticket thiết kế local, tổng 11 giờ. Chốt kiến trúc, ERD và hợp đồng API, sau đó đối chiếu luồng UI bằng seed và ước lượng từng ticket triển khai theo giờ. Mốc tiếp theo là Admin tạo và xuất bản bài có tệp, Viewer tìm theo mã và đọc được trên máy local. Team sẽ lên lịch pilot khi có dữ liệu thật và thông tin hạ tầng. [Danh sách ticket và phụ thuộc](../docs/specs/implementation-plan.md)
