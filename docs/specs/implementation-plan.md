# Kế hoạch triển khai theo spec

## Mốc hiện tại · thiết kế cho bản chạy local

Team dùng dữ liệu seed và mô phỏng các phụ thuộc hạ tầng. Tổng ước lượng cho bốn ticket thiết kế là **11 giờ**. Người chính chốt thiết kế, người hỗ trợ đối chiếu với React demo.

1. [TK-01 · Chốt kiến trúc backend local (2 giờ)](https://github.com/NNLAN-sonny/mini-social/issues/1)
2. [TK-02 · Chốt ERD, người xuất bản và phiên bản bài (3 giờ)](https://github.com/NNLAN-sonny/mini-social/issues/2)
3. [TK-03 · Chốt hợp đồng API theo màn hình (4 giờ)](https://github.com/NNLAN-sonny/mini-social/issues/3)
4. [TK-04 · Rà UI, API, ERD và chia backlog phát triển theo giờ (2 giờ)](https://github.com/NNLAN-sonny/mini-social/issues/4)

TK-04 sẽ tách các lát triển khai thành ticket theo giờ sau khi ERD và API ổn định. Các đầu việc về dữ liệu thật, VPN/SSO, deploy, backup và vận hành production được giữ để rà sau giai đoạn local. Seed phục vụ kiểm thử chức năng; chất lượng tìm khác từ cần đo lại trên bài thật.

## M0 — Khảo sát và thử nghiệm phần rủi ro

- [ ] M0-01: Inventory website/PostgreSQL/runtime/storage/license/domain/backup/budget, ghi D-12/D-13/D-14/D-15. Không tự mua hay nâng cấp hạ tầng.
- [ ] M0-02: Thu 20–30 bài và câu hỏi sales để spike; xác nhận quyền dùng dữ liệu, D-10/D-11/D-16.
- [ ] M0-03: Thử normalization + lexical trên instance thử; đo token/alias trên corpus thật, đóng D-21.
- [ ] M0-04: So sánh model semantic tiếng Việt chạy nội bộ, corpus khác từ, đo chi phí/latency/quality. Ghi lựa chọn và lý do D-10, không coi thử nghiệm dữ liệu giả là nghiệm thu.
- [ ] M0-05: Thử round-trip hai vùng Tiptap JSON, ảnh/tệp, revision cũ và license; chốt D-05. Chọn scanner/storage phù hợp D-19/D-13.

Đầu ra: báo cáo spike, inventory, các quyết định được cập nhật. Task độc lập có thể triển khai đồng thời trong thực tế, tài liệu này không yêu cầu tạo agent hay chạy song song tự động.

## M1 — Nền tảng và tài khoản

- [ ] M1-01: Nối React demo với ứng dụng ASP.NET Core, chọn version còn được hỗ trợ theo inventory; tạo config dev/test và API error/trace convention.
- [ ] M1-02: Tạo SQL schema identity/session, migration và seed Admin đầu tiên vào PostgreSQL; kiểm chạy seed hai lần và giữ nguyên mật khẩu đã đổi. Chỉ Admin đăng nhập mới tạo tài khoản qua API.
- [ ] M1-03: Implement login/me/change-password/logout/CSRF/revoke, policy và UI states theo AUTH.
- [ ] M1-04: Implement quản lý tài khoản/create (chọn Viewer hoặc Admin)/lock/reset, không log password; kiểm hai vai trò và bảo vệ Admin cuối.
- [ ] M1-05: Thiết lập API client/session cache cleanup, SPA deep-link và base path. Chạy AUTH-AC + OPS-AC01 phần route (restore OPS-AC03 để M7).

Điều kiện ra lát: đăng nhập/quyền có bằng chứng trên API thật. D-01 local có thể dùng theo giả định, SSO chưa chốt không kéo thêm scope.

## M2 — Bài viết, revision và mã bài

- [ ] M2-01: Schema article/revision/code/concurrency, catalog tối thiểu nullable và operation receipts.
- [ ] M2-02: API create/save draft/publish/archive/history/restore draft; người xuất bản theo revision, invariant pointer, receipt và outbox.
- [ ] M2-03: Hai editor và metadata thu gọn; validate/title/mô tả/phương án, preview và unsaved warning.
- [ ] M2-04: Viewer detail/list, #code exact và số thuần directArticle, copy link; dữ liệu draft không public.
- [ ] M2-05: Chạy CODE/ART/READ AC liên quan, concurrency SQL và publish retry. Upload dùng sau M3, không giả file Ready để nghiệm thu.

Điều kiện ra lát: Admin xuất bản hướng dẫn text, Viewer tra mã và đọc đúng revision; mã ổn định và không leak draft.

## M3 — File riêng tư và editor integration

- [ ] M3-01: Storage adapter, quarantine, validator/scan adapter và durable jobs.
- [ ] M3-02: Upload progress/status/retry, ref ở từng section, quota và publish file Ready.
- [ ] M3-03: Download/thumbnail qua auth/current refs, nosniff/disposition/cache policy.
- [ ] M3-04: Staged cleanup/claim race và manifest dữ liệu file; không purge lịch sử.
- [ ] M3-05: Chạy FILE-AC với scanner/storage thật ở staging, gồm fake MIME/quota/GC và revoked user.

Điều kiện ra lát: ảnh/tệp hoạt động và riêng tư; D-19 phải đóng trước bật upload production.

## M4 — Search non-tech và metadata

- [ ] M4-01: Catalog CRUD/deactivate + article metadata/aliases theo META; optional vẫn publish/tìm được.
- [ ] M4-02: Lexical retrieval, safe query parser, error-code exact, normalization/alias scope và candidate window.
- [ ] M4-03: Publish projection/outbox, chunk/model version, embedding worker/rebuild và trạng thái Admin.
- [ ] M4-04: Semantic independent retrieval, fusion/dedup/hydrate current revision, cursors và degraded fallback.
- [ ] M4-05: Search UI mobile/desktop, filter rõ, no-result/error khác nhau, không tự sinh lời giải.
- [ ] M4-06: Benchmark tuning/holdout, SEARCH-AC, performance/fault cases; thử rerank chỉ nếu có bằng chứng cần.

Điều kiện ra lát: requirement tìm khác từ đạt trên dữ liệu thực theo acceptance-plan. Nếu model/provider chưa chốt thì ghi BLOCKED, không đánh dấu full search hoàn thành chỉ vì lexical có kết quả.

## M5 — Sự cố đang diễn ra

- [ ] M5-01: Schema/endpoint pin/unpin/resolve/custom summary, unique active + idempotency.
- [ ] M5-02: Homepage notice 3 mục + xem tất cả, mã bài/link/current update; Admin list/history trạng thái.
- [ ] M5-03: Archive unpin transaction, draft default summary không rò, stale conflict, NOTICE-AC.

Phụ thuộc M1/M2, có thể làm trước M4 xong nếu search đang chờ dữ liệu/model.

## M6 — Sau MVP · thống kê truy vấn và nhật ký quản trị

- [ ] M6-01: Search events phân biệt success/no_results/degraded/error/code, redaction/no userId.
- [ ] M6-02: Admin insights 7/30/90 ngày và audit filter, quyền riêng.
- [ ] M6-03: Retention jobs, metric lỗi, OBS-AC và rà dữ liệu log D-16.

M6 được tách khỏi điều kiện pilot. M1–M5 giữ thông tin người thao tác trên bản ghi nghiệp vụ.

## M7 — Vận hành và nghiệm thu

- [ ] M7-01: Build/deploy staging same-origin, HTTPS/domain/base path/deep-link/health, không secrets trong frontend.
- [ ] M7-02: Backup DB+file có manifest, restore riêng, ghi RPO/RTO thực và người chịu trách nhiệm.
- [ ] M7-03: Fault/load/browser/security checks toàn bộ acceptance-plan, report chưa chạy/thất bại rõ.
- [ ] M7-04: Link menu website khi có quyền và thông tin D-14; SSO chỉ làm nếu được chốt trong scope mới.
- [ ] M7-05: Pilot bằng nội dung đã xác minh, so baseline, cập nhật chi phí thật và các quyết định còn mở.
- [ ] M7-06: Tổng hợp nghiệm thu và quyết định phát hành theo acceptance-plan; đóng blocker production trước triển khai dữ liệu thật.

## Cách cập nhật mỗi task

Ghi requirement/AC liên quan, file code/migration, cách kiểm tra và kết quả. Task thất bại vì thiếu thông tin: tham chiếu D-xx và nêu có thể tiếp tục phần nào. Có thay đổi nghiệp vụ: sửa spec và acceptance trước, không chỉ chỉnh implementation rồi để tài liệu cũ.
