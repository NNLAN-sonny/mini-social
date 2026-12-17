# Kế hoạch triển khai theo spec

## Mốc hiện tại · thiết kế cho bản chạy local

Team dùng dữ liệu seed và mô phỏng các phụ thuộc hạ tầng. Tổng ước lượng cho bốn ticket thiết kế là **11 giờ**. Người chính chốt thiết kế, người hỗ trợ đối chiếu với React demo.

1. [TK-01 · Chốt kiến trúc backend local (2 giờ)](https://github.com/NNLAN-sonny/mini-social/issues/1)
2. [TK-02 · Chốt ERD, người xuất bản và phiên bản bài (3 giờ)](https://github.com/NNLAN-sonny/mini-social/issues/2)
3. [TK-03 · Chốt hợp đồng API theo màn hình (4 giờ)](https://github.com/NNLAN-sonny/mini-social/issues/3)
4. [TK-04 · Rà UI, API, ERD và chia backlog phát triển theo giờ (2 giờ)](https://github.com/NNLAN-sonny/mini-social/issues/4)

## Ticket #4 · Kết quả rà soát và backlog MVP local

Đối chiếu tĩnh các route trong [App.tsx](../../frontend/src/App.tsx), mã feature, [hợp đồng API](api-contract.md) và [15 bảng logic](data-model.md). Các nhận xét dưới đây mô tả việc cần làm khi nối backend. Chưa chạy nghiệm thu runtime.

### Checklist khi nối UI với backend

- [ ] **Phiên và tài khoản (#6–#7).** Thay phiên localStorage bằng cookie và GET /auth/me. Gửi CSRF khi ghi. Form tạo tài khoản bắt buộc chọn Viewer hoặc Admin; kiểm tra tải lại trang vẫn đúng quyền và khóa tài khoản làm request tiếp theo trả 401.
- [ ] **Soạn và lưu nháp (#8).** Lấy mã PA2 và token phiên bản từ API. Khi lưu gặp 409, giữ nội dung đang gõ để Admin đối chiếu. Kiểm tra hai tab cùng sửa một nháp.
- [ ] **Xuất bản và lịch sử (#9).** Lưu các thay đổi trước khi publish; nếu mất phản hồi, gửi lại cùng payload và Idempotency-Key. Thẻ bài, trang đọc và lịch sử hiển thị người xuất bản đúng revision. Mở lại link sâu của bản cũ sau khi refresh.
- [ ] **Danh mục (#10).** Gửi UUID từ catalog; chuyển mã lỗi và cách diễn đạt riêng từ các dòng nhập thành hai mảng chuỗi. Kiểm tra sửa metadata trong nháp chưa làm đổi thẻ bài công khai.
- [ ] **Tệp (#11).** Sau upload 202, theo dõi trạng thái và chỉ gắn tệp Ready. Dùng URL tải do API trả. Khi bản mới bỏ tệp, Viewer mở URL cũ nhận 404; Admin vẫn đọc được qua lịch sử.
- [ ] **Sự cố (#12).** Bỏ form sửa thông báo và nút “Đã xử lý” khỏi luồng MVP. Dùng pin/unpin theo mã bài; trang chủ lấy ba bài ghim mới nhất. Bỏ ghim xong vẫn tìm và đọc được bài.
- [ ] **Tìm kiếm (#13).** Thay kết quả gán sẵn và thông báo chờ chỉ mục bằng GET /search. Thêm người xuất bản, khoảng ngày và chế độ chỉ lọc; đổi query/filter phải bỏ cursor cũ. Phân biệt không có kết quả (200), nhập sai (422) và dịch vụ lỗi (503).
- [ ] **Demo và kiểm tra cuối (#5, #14).** Nút reset ở chế độ demo chỉ tác động dữ liệu mock. Chạy lại luồng bằng seed PostgreSQL, tải lại trang và kiểm tra đúng quyền, bài, tệp.

### Ticket triển khai

Ước lượng theo giờ công cả nhóm, gồm tích hợp React và kiểm tra của từng lát. Người chính chịu trách nhiệm backend; người hỗ trợ tập trung UI, seed và QA. Đây là dự toán trước triển khai, hiệu chỉnh sau khi hoàn thành luồng bài chữ ở #9.

1. [#5 · Nền tảng local, migration và seed PostgreSQL](https://github.com/NNLAN-sonny/mini-social/issues/5) — **6 giờ**. Người chính. Bắt đầu ngay.
2. [#6 · Đăng nhập, đổi mật khẩu và thu hồi phiên](https://github.com/NNLAN-sonny/mini-social/issues/6) — **8 giờ**. Người chính. Sau #5.
3. [#7 · Quản lý tài khoản và chọn một vai trò](https://github.com/NNLAN-sonny/mini-social/issues/7) — **6 giờ**. Người hỗ trợ chính phần UI; người chính phụ trách API. Sau #6.
4. [#8 · Soạn hai vùng JSON, lưu nháp và cấp mã PA2](https://github.com/NNLAN-sonny/mini-social/issues/8) — **10 giờ**. Người chính. Sau #6.
5. [#9 · Xuất bản, trang đọc, lịch sử và lưu trữ](https://github.com/NNLAN-sonny/mini-social/issues/9) — **12 giờ**. Người chính; người hỗ trợ nối màn đọc/lịch sử. Sau #8.
6. [#10 · Danh mục, metadata của phiên bản và alias](https://github.com/NNLAN-sonny/mini-social/issues/10) — **7 giờ**. Người hỗ trợ; người chính rà ràng buộc DB. Sau #8.
7. [#11 · Upload riêng tư, kiểm tra tệp local và quyền tải](https://github.com/NNLAN-sonny/mini-social/issues/11) — **12 giờ**. Người chính; người hỗ trợ nối hai vùng upload. Sau #9.
8. [#12 · Ghim/bỏ ghim bài và danh sách Sự cố](https://github.com/NNLAN-sonny/mini-social/issues/12) — **5 giờ**. Người hỗ trợ. Sau #9.
9. [#13 · Tra mã, từ khóa, fuzzy nhẹ và bộ lọc](https://github.com/NNLAN-sonny/mini-social/issues/13) — **10 giờ**. Người chính phụ trách xếp hạng; người hỗ trợ nối bộ lọc. Sau #9, #10.
10. [#14 · Nghiệm thu local xuyên suốt UI–API–PostgreSQL](https://github.com/NNLAN-sonny/mini-social/issues/14) — **7 giờ**. Người hỗ trợ chạy kịch bản; người chính xử lý đối chiếu. Sau #7, #9, #10, #11, #12, #13.

**Tổng 83 giờ công** ngoài 11 giờ thiết kế. Mốc đầu là đăng nhập, tạo nháp, xuất bản và đọc bài chữ local (#5 → #6 → #8 → #9, 36 giờ công trên chuỗi này). #7 có thể làm song song với #8; #10 có thể bắt đầu khi #8 xong. Khi #9 hoàn tất, có thể chia phần tệp và ghim cho hai người. #13 cần cả #9 lẫn #10. #14 nghiệm thu toàn bộ. Lịch theo tuần phụ thuộc số giờ thực tế mỗi người dành cho dự án.

M0–M7 bên dưới là checklist tham chiếu. Quản lý thực thi local bằng 10 issue trên. Dữ liệu thật, SSO/VPN, deploy, scan/restore production, embedding và thống kê/audit được để sau.

## M0 — Khảo sát và thử nghiệm phần rủi ro

- [ ] M0-01: Inventory website/PostgreSQL/runtime/storage/license/domain/backup/budget, ghi D-12/D-13/D-14/D-15. Không tự mua hay nâng cấp hạ tầng.
- [ ] M0-02: Chuẩn bị seed cho mã chính xác, typo, ba trường nội dung, người/ngày xuất bản và bài lưu trữ.
- [ ] M0-03: Kiểm chuẩn hóa tiếng Việt và fuzzy nhẹ theo feature 006.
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
- [ ] M4-03: Lọc theo sản phẩm/phân hệ/nhãn và PublishedByUserId/PublishedAt của revision công khai.
- [ ] M4-04: Xếp hạng title → description → resolution; phân trang, hydrate đúng revision sau publish/archive.
- [ ] M4-05: Search UI mobile/desktop, filter rõ, no-result/error khác nhau, không tự sinh lời giải.
- [ ] M4-06: Chạy SEARCH-AC01–AC06 trên seed và đo thời gian đáp ứng.

Điều kiện hoàn thành: MVP vượt các ca seed feature 006. Chỉ thử embedding local sau khi có dữ liệu thật.

## M5 — Sự cố đang diễn ra

- [ ] M5-01: Thêm Articles.PinnedAt và hai thao tác pin/unpin theo articleVersion; kiểm retry.
- [ ] M5-02: Trang chủ hiện 3 bài ghim, danh sách đầy đủ có phân trang; Admin ghim/bỏ ghim bài.
- [ ] M5-03: Archive unpin transaction, bản nháp không lộ qua thẻ ghim, stale conflict, NOTICE-AC.

Phụ thuộc M1/M2; có thể làm cùng giai đoạn M4.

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
