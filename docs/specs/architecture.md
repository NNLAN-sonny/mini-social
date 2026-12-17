# Kiến trúc dự kiến

Thiết kế MVP: React/Vite/TypeScript, ASP.NET Core theo module, EF Core/Npgsql, PostgreSQL và kho tệp riêng trong VPN. Hạ tầng cụ thể cần khảo sát theo D-12/D-13.

## Thiết kế chạy local

- Chạy React qua Vite, proxy /api sang một tiến trình ASP.NET Core. Worker chạy cùng tiến trình. PostgreSQL local là DB thật để thử sequence PA2, UNIQUE và cạnh tranh ghi.
- Lưu tệp trong thư mục riêng ngoài webroot. Seed Admin đầu tiên và bộ dữ liệu thử gồm hai Admin, một Viewer, một bài công khai, một nháp và tệp riêng của từng phiên bản.
- Adapter scanner local mô phỏng pending, Ready và rejected. Tra mã và lexical chạy trên seed; adapter semantic có thể trả kết quả định sẵn để thử UI và chế độ suy giảm. Mốc này kiểm luồng, quyền và dữ liệu. Nghiệm thu chất lượng tìm khác từ cần corpus và truy vấn thật.

## Sơ đồ

```mermaid
flowchart LR
    U[Admin / Viewer] --> W[React SPA]
    W --> A[ASP.NET Core API]
    A --> DB[(PostgreSQL)]
    A --> FS[Private file storage]
    A --> S[Module tra cứu trong app]
    S --> DB
    S --> E[Embedding adapter]
    J[Background worker trong backend] --> DB
    J --> FS
    J --> E
    J --> AV[File scan adapter]
    Old[Website nội bộ] -->|Menu link| W
```

Model và scanner xử lý nội bộ. Worker chạy cùng app, lấy job bền vững từ DB. React và API phát hành cùng origin.

## Ranh giới module

| Module | Trách nhiệm | Không sở hữu |
| --- | --- | --- |
| Identity | User/session/role/password/revocation | Bài và thuật toán search |
| Knowledge | Article/revision/publish/archive/metadata gắn bài | Scan blob, gọi model đồng bộ trong transaction |
| Attachments | Upload/quarantine/refs hợp lệ/storage access | Tự quyết bài đã public |
| Search | Projection, lexical/semantic/ranking/index status | Tự cấp quyền từ cache/vector |
| IncidentNotices | Active/pin/resolve/scope | Tự đổi trạng thái xuất bản bài |
| Catalog | Product/module/tag/alias | Bắt buộc Viewer chọn product |
| Vận hành | Health, metrics, log kỹ thuật đã lọc | Thống kê truy vấn và nhật ký quản trị sau MVP |
| Operations | Backup/migration/health/jobs | Nghiệp vụ ticket tương lai |

Backend tổ chức module trong một ứng dụng; không tạo microservice. Search/storage/model thông qua interface thay implementation khi có bằng chứng cần. Không tạo interface/generic framework cho từng CRUD vô điều kiện.

## API và frontend

- Frontend SPA, routing có thể dùng React Router; đây là lựa chọn đề xuất phải kiểm version/license lúc setup, chưa chốt dependency khác. Một API client tập trung xử lý cookie/CSRF/traceId/401.
- Ưu tiên same-origin để giảm cấu hình CORS và cookie, không bắt buộc same process khi production có hạ tầng khác.
- Frontend không giữ credential trong JS storage và không quyết quyền bằng ẩn nút. Route guard chỉ hỗ trợ UX, policy cuối ở API.
- Query cache phân vùng theo session/user, xóa khi logout; các bản draft không dùng chung cache với Viewer response.
- Hai vùng soạn dùng Tiptap JSON có phiên bản. Server kiểm schema, link và refs, trích text, lưu hai JSONB theo revision.

## Giao dịch và đồng thời

- API trả token rowVersion dạng Base64 của bộ đếm bigint do ứng dụng quản lý. UPDATE so phiên bản kỳ vọng, tăng bộ đếm nguyên tử; không khớp trả 409.
- PA2 dùng sequence + UNIQUE khi tạo bài. Publish khóa hàng Article, kiểm nháp và version, cập nhật revision, con trỏ, projection, job và receipt trong cùng giao dịch. Retry cùng khóa trả kết quả trước đó. Xem [quy tắc mã](001-article-code.md).
- Màn quản trị có thể lấy người tạo bài và người lưu nội dung nháp gần nhất. Bản công khai chỉ lấy người xuất bản từ revision hiện hành. Server lấy từ phiên Admin; thông tin được ghi cùng giao dịch publish. Metrics và log vận hành không lưu nội dung truy vấn.
- Outbox/job dùng lease/claim có timeout trong SQL, retry với backoff và attempt count (giả định 5 lần), chuyển Failed để Admin/runbook có thể retry. At-least-once, handler phải idempotent.
- Trước upsert vector/notice response kiểm current published revision; sau publish cạnh tranh không để worker cũ ghi đè version mới. Hydrate SQL ở response vẫn là hàng rào cuối.
- Create article dùng Idempotency-Key 24h, request fingerprint để network retry không tạo hai mã; payload khác cùng key trả 409. Không lưu mật khẩu tạm vào operation receipt.
- Publish idempotent theo DraftId/expected RowVersion và operation key; pin theo ArticleId + operation key. Resolve/unpin retry cùng state không làm mới thời gian sự kiện.

## Quy tắc đọc phiên bản công khai

- Viewer đọc qua hệ thống quyền phía server. Article phải đang published và revision được đọc phải trùng PublishedRevisionId của chính bài đó. Search áp dụng cùng quy tắc trước khi trả tiêu đề hoặc đoạn trích.
- Khi Viewer gọi URL tải file hoặc thumbnail, kiểm tệp Ready và có ref trong revision công khai hiện hành của bài sở hữu tệp. Tệp chỉ còn trong nháp hoặc lịch sử trả 404. Nếu revision mới vẫn tham chiếu cùng tệp, Viewer tiếp tục tải được. Archive chặn đọc body và tải tệp ở request mới.
- Knowledge quyết định revision công khai. Attachments kiểm trạng thái tệp và tham chiếu với revision đó trước khi stream từ kho riêng.

## Storage và session

- Blob bất biến, key ngẫu nhiên; SQL metadata là nguồn quyền, không public directory. LocalDiskStorage là adapter thử đầu tiên nếu D-13 cho phép; đường dẫn tuyệt đối và biện pháp giữ key trong storage root do server kiểm.
- Quarantine riêng logical/physical, FILE quy định transition. Session cookie trỏ tới session server-side hoặc ticket tương đương có thể revoke; xác minh User.IsActive/SecurityVersion và session ở mỗi request, không dựa vào interval mặc định của framework.
- File stream không dùng URL ký dài hạn trong MVP để thực hiện revoke ở request mới. Dữ liệu đã tới client hoặc stream đã bắt đầu không thể được thu hồi bằng khóa tài khoản.
- Nội dung internal dùng private/no-store; không embed remote images tự động. CSRF cho mutation cookie; HTML/link/file luôn validate ở server.

## Search dễ thay implementation

- Nguồn chuẩn là PostgreSQL. Lấy ứng viên lexical theo token/alias, semantic nội bộ theo độ tương đồng trên các đoạn đủ quyền. Chọn cấu hình bằng benchmark.
- Search cursor tham chiếu candidate snapshot ngắn hạn 5 phút; MVP một instance có thể giữ trong RAM với version, mất snapshot trả 409 tìm lại. Không giữ snapshot như nguồn quyền.
- In-memory vector rebuild từ SQL, metric index generation/lag. Nếu tăng instance, cần shared version/invalidation trước scale; chưa dùng Redis chỉ để dự phòng.
- Không có chatbot trong MVP. AI tạo văn bản, OCR và query rewrite sinh bằng LLM là nghiên cứu tương lai, không âm thầm thêm vào đường search production.

## Mở rộng có chủ đích

Sau này SupportRequests tham chiếu UserId và ArticleId/RevisionId bằng module riêng; quyền, SLA và trạng thái có spec mới. Không dự trữ bảng requests/comments/notifications hay event bus trước nhu cầu thực.

## Nguồn cần đối chiếu khi triển khai

Nguồn đối chiếu DB, mapping JSON và tích hợp danh tính nằm trong [đề xuất backend](../../demo/DE-XUAT-BACKEND.md).
