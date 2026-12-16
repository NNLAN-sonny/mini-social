# Kiến trúc dự kiến

Stack đã chốt: React + Vite + TypeScript / ASP.NET Core / SQL Server. Các lựa chọn chi tiết là ASSUMPTION, version/runtime và môi trường BLOCKED D-12/D-13. Không phải tài liệu xác nhận đã triển khai.

## Sơ đồ

```mermaid
flowchart LR
    U[Admin / Viewer] --> W[React SPA]
    W --> A[ASP.NET Core API]
    A --> DB[(SQL Server)]
    A --> FS[Private file storage]
    A --> S[Search service]
    S --> DB
    S --> E[Embedding adapter]
    J[Background worker trong backend] --> DB
    J --> FS
    J --> E
    J --> AV[File scan adapter]
    Old[Website nội bộ] -->|Menu link| W
```

Embedding/scan có thể là local service hoặc dịch vụ được duyệt; sơ đồ không mặc định gửi dữ liệu ra Internet. Worker có thể ở cùng process cho MVP nhưng mọi job quan trọng phải bền vững trong DB.

## Ranh giới module

| Module | Trách nhiệm | Không sở hữu |
| --- | --- | --- |
| Identity | User/session/role/password/revocation | Bài và thuật toán search |
| Knowledge | Article/revision/publish/archive/metadata gắn bài | Scan blob, gọi model đồng bộ trong transaction |
| Attachments | Upload/quarantine/refs hợp lệ/storage access | Tự quyết bài đã public |
| Search | Projection, lexical/semantic/ranking/index status | Tự cấp quyền từ cache/vector |
| IncidentNotices | Active/pin/resolve/scope | Tự đổi trạng thái xuất bản bài |
| Catalog | Product/module/tag/alias | Bắt buộc Viewer chọn product |
| Observability | Audit/insights/metrics | Trả nội dung bài từ log |
| Operations | Backup/migration/health/jobs | Nghiệp vụ ticket tương lai |

Backend tổ chức module trong một ứng dụng; không tạo microservice. Search/storage/model thông qua interface thay implementation khi có bằng chứng cần. Không tạo interface/generic framework cho từng CRUD vô điều kiện.

## API và frontend

- Frontend SPA, routing có thể dùng React Router; đây là lựa chọn đề xuất phải kiểm version/license lúc setup, chưa chốt dependency khác. Một API client tập trung xử lý cookie/CSRF/traceId/401.
- Ưu tiên same-origin để giảm cấu hình CORS và cookie, không bắt buộc same process khi production có hạ tầng khác.
- Frontend không giữ credential trong JS storage và không quyết quyền bằng ẩn nút. Route guard chỉ hỗ trợ UX, policy cuối ở API.
- Query cache phân vùng theo session/user, xóa khi logout; các bản draft không dùng chung cache với Viewer response.
- Hai editor có cấu hình sanitize/attachment giống nhau, nhưng state và validation riêng. Nội dung canonical server là sanitized HTML + text trích xuất; lựa chọn thư viện D-05.

## Giao dịch và đồng thời

- Save draft dùng optimistic concurrency SQL RowVersion, trả 409 khi stale.
- Publish: kiểm draft/version, snapshot nội dung + refs/metadata, cập nhật article pointer và search document, tạo outbox, audit trong một transaction. Không gọi storage/model/scan mạng trong transaction dài.
- Mọi mutation viết audit cùng transaction. Analytics search best-effort, không block request đọc.
- Outbox/job dùng lease/claim có timeout trong SQL, retry với backoff và attempt count (giả định 5 lần), chuyển Failed để Admin/runbook có thể retry. At-least-once, handler phải idempotent.
- Trước upsert vector/notice response kiểm current published revision; sau publish cạnh tranh không để worker cũ ghi đè version mới. Hydrate SQL ở response vẫn là hàng rào cuối.
- Create article dùng Idempotency-Key 24h, request fingerprint để network retry không tạo hai mã; payload khác cùng key trả 409. Không lưu mật khẩu tạm vào operation receipt.
- Publish idempotent theo DraftId/expected RowVersion và operation key; pin theo ArticleId + operation key. Resolve/unpin retry cùng state không làm mới thời gian sự kiện.

## Storage và session

- Blob bất biến, key ngẫu nhiên; SQL metadata là nguồn quyền, không public directory. LocalDiskStorage là adapter thử đầu tiên nếu D-13 cho phép; đường dẫn tuyệt đối và biện pháp giữ key trong storage root do server kiểm.
- Quarantine riêng logical/physical, FILE quy định transition. Session cookie trỏ tới session server-side hoặc ticket tương đương có thể revoke; xác minh User.IsActive/SecurityVersion và session ở mỗi request, không dựa vào interval mặc định của framework.
- File stream không dùng URL ký dài hạn trong MVP để thực hiện revoke ở request mới. Dữ liệu đã tới client hoặc stream đã bắt đầu không thể được thu hồi bằng khóa tài khoản.
- Nội dung internal dùng private/no-store; không embed remote images tự động. CSRF cho mutation cookie; HTML/link/file luôn validate ở server.

## Search dễ thay implementation

- Nguồn chuẩn là article/revision trong SQL. Native vector không phải điều kiện bắt đầu, full-text cần inventory. Lexical và semantic tạo candidate độc lập.
- Search cursor tham chiếu candidate snapshot ngắn hạn 5 phút; MVP một instance có thể giữ trong RAM với version, mất snapshot trả 409 tìm lại. Không giữ snapshot như nguồn quyền.
- In-memory vector rebuild từ SQL, metric index generation/lag. Nếu tăng instance, cần shared version/invalidation trước scale; chưa dùng Redis chỉ để dự phòng.
- Không có chatbot trong MVP. AI tạo văn bản, OCR và query rewrite sinh bằng LLM là nghiên cứu tương lai, không âm thầm thêm vào đường search production.

## Mở rộng có chủ đích

Sau này SupportRequests tham chiếu UserId và ArticleId/RevisionId bằng module riêng; quyền, SLA và trạng thái có spec mới. Không dự trữ bảng requests/comments/notifications hay event bus trước nhu cầu thực.

## Nguồn cần đối chiếu khi triển khai

[Identity](https://learn.microsoft.com/aspnet/core/security/authentication/identity-configuration), [CSRF](https://learn.microsoft.com/aspnet/core/security/anti-request-forgery), [SQL full-text](https://learn.microsoft.com/en-us/sql/relational-databases/search/get-started-with-full-text-search), [hybrid ranking](https://learn.microsoft.com/en-us/azure/search/hybrid-search-ranking). Framework package/version/support phải ghi trong inventory, không suy ra từ ngày lập spec.
