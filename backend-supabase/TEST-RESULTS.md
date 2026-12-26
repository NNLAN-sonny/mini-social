# Kết quả kiểm tra — 19/12/2026

## Hợp nhất editor

- Frontend build đạt. Đã bỏ nhánh editor hai trường khỏi DatabaseDrafts, route tạo mới luôn mở editor tự do; các bản lịch sử vẫn đọc được.
- Toàn bộ migrations và các suite SQL đạt trong database tạm `mini_social_check_93d03c5d7e5d4a76a280dcfb3aebd064` (PostgreSQL 18). Suite `unified-editor.sql` kiểm chuyển nháp, giữ textSize qua labStyle, chặn stale version, clone/restore revision structured thành freeform, giữ nguyên snapshot published. Instance đã dừng.
- Migration `20261226000400_unified_article_editor.sql` đã dry-run và áp cloud. Không chạy fixture tests lên cloud; chưa thử UI trực quan hoặc deploy frontend.

## Cloud migration — 26/12/2026

- Đã áp lên project `ywzpqkofcznicwgnvjuv` (NNLAN-sonny's Project, CLI environment production), PostgreSQL 17.12.
- Dry-run ban đầu phát hiện 8 migration thiếu trong history. Lần push đầu dừng ở `20261223000100` vì index đã tồn tại. SELECT metadata xác nhận cả hai index product/module đúng định nghĩa và valid/ready; đã repair riêng history phiên bản này thành applied.
- Push tiếp thành công `20261223000200` và sáu migration `20261225000100` đến `20261225000600`. Migration list xác nhận đủ 14 phiên bản local/remote khớp nhau; dry-run cuối trả upToDate=true, migrations=[]. Không chạy seed/tests lên cloud.
- SELECT sau triển khai xác nhận article_format text, content_doc jsonb, content_text text; CHECK đã validated; authoring có clientDraftId; search_api dùng search_fields; public_card trả articleFormat. Quyền search helper và file RPC vẫn private đối với authenticated.
- Trước và sau đều 20 articles, 36 revisions; toàn bộ 36 revision cũ vẫn structured. Đây là đối chiếu số lượng/schema, không phải so sánh từng byte của dữ liệu cũ.
- Truy vấn thử gọi freeform_sections bằng read-only management role bị permission denied; không thay đổi quyền. Xác minh tiếp bằng metadata thành công.
- Phạm vi hoàn tất là migration database. Chưa deploy frontend/Edge Function trong đợt này; chưa thử tạo/lưu/upload/xuất bản qua UI với tài khoản thật. Lỗi HMR/404 module và cảnh báo blocker đã báo trước vẫn là vấn đề frontend riêng.

## Bổ sung bước 6: tìm kiếm, quyền và xung đột

- Đạt 15/15 test frontend: thêm kiểm tra reset trang/cursor và gợi ý sau thay đổi bản công khai; lưu nháp không xóa cache tìm kiếm công khai. Kiểm generation ngăn kết quả gợi ý trước invalidate được dùng lại.
- Đạt 31/31 gateway/transport/Auth/files hiện có; frontend TypeScript/Vite build đạt (còn cảnh báo bundle lớn).
- Đạt toàn bộ migrations, schema và sáu suite SQL API trong database tạm `mini_social_check_01ca420465cd431a90a0e892076d27b8` trên PostgreSQL 18, loopback 55440; instance đã dừng.
- Suite mới `freeform-search-access.sql`: tìm không dấu/nội dung codeBlock/ngoài section/cross-section/prefix/alias/mã lỗi; không dùng contentText giả từ client; filter product/module/tag/publisher; cursor có cả hai định dạng; lookup mã bài.
- Xác nhận nháp mới và thay đổi nháp không xuất hiện trong search/public. Hai tài khoản Admin mở cùng version: stale save/publish/discard/archive bị 409 và không thay nội dung mới; reload cho phép ghi hợp lệ. Đây là mô phỏng optimistic concurrency nối tiếp, không phải test race nhiều kết nối.
- Viewer bị chặn admin/history/direct-table-write/private-RPC; ảnh chỉ thuộc nháp hoặc revision lịch sử không tải được. Publish mới bỏ kết quả cũ; archive trả 410 và chặn ảnh; restore cần confirmRestore, giữ snapshot lịch sử và khôi phục search. Inactive/revoked viewer bị 401. Bộ legacy tiếp tục đạt.
- Chưa đo tải/xem query plan thực tế; chưa kiểm UI bằng mắt hoặc Storage/Auth cloud. Không tự chạy frontend; chưa áp migration mới lên cloud.

## Bổ sung bước 5: luồng chính thức

- Đạt 13/13 test frontend cho tài liệu, gate, upload, chọn editor theo revision, điều kiện xuất bản v1/v2 và chuyển dữ liệu cục bộ (giữ bản gốc, tách ảnh thành File, từ chối ảnh ngoài/tệp không hỗ trợ).
- Đạt 31/31 test gateway/transport/Auth/files; frontend TypeScript/Vite build đạt, vẫn có cảnh báo bundle lớn.
- Đạt toàn bộ migrations, schema và năm suite SQL API trên database tạm `mini_social_check_5f9924bdec7546709e4e4ab2db7b9ee5` (PostgreSQL 18). Kiểm tra public summary trả articleFormat để chọn editor đúng khi không có nháp.
- Đã cập nhật kịch bản smoke luồng cũ để chọn Hai phần riêng sau Tạo bài, nhưng chưa chạy kịch bản browser. Không có frontend sẵn ở localhost:5173; giữ yêu cầu không tự chạy ứng dụng. Chưa kiểm bố cục bằng mắt, chưa deploy/ghi cloud. PostgreSQL kiểm thử đã dừng.

## Bổ sung ensureDraft: tạo nháp theo thao tác đầu tiên

- Đạt 9/9 test tài liệu/upload/gate; gate khởi tạo không gọi API, ensure đồng thời dùng một Promise, upload chờ kết quả, retry dùng cùng UUID sau lỗi và không tự lặp request.
- Đạt 31/31 test gateway/transport/Auth/files hiện có; frontend TypeScript/Vite build thành công.
- Đạt toàn bộ migrations, schema và năm suite SQL API trong database tạm `mini_social_check_aaab278dfd3a4d0bab282c83f2342267` trên PostgreSQL 18 cục bộ. Suite mới kiểm UUID do client cấp thực sự là articles.id, không tạo revision trùng khi replay/key khác/receipt hết hạn, từ chối UUID sai và UUID thuộc tài khoản khác.
- Instance PostgreSQL tạm đã dừng. Chưa thử gõ/chọn tệp trực quan trên trình duyệt hoặc ghi Supabase cloud. Migration mới `20261225000400_lazy_freeform_drafts.sql` chưa áp lên cloud.

## Bổ sung bước 4: editor Storage

- Đạt frontend build (TypeScript + Vite; còn cảnh báo bundle lớn).
- Đạt 6/6 test `document.test.mjs` và `storage-document.test.mjs`: định danh phần, ảnh tải lệch thứ tự, vị trí sau khi sửa/move block, cancel và kết quả đến muộn không làm sống lại placeholder.
- Đạt 31/31 test gateway/transport/Auth/files hiện có.
- Đạt toàn bộ migrations, kiểm tra schema và bốn suite SQL API trên database tạm `mini_social_check_b4eba14950c84d81859f4a3a8ee47212`, PostgreSQL 18 loopback 55440. Suite freeform bổ sung xác nhận byteSize được trả từ metadata server.
- Instance PostgreSQL kiểm thử đã dừng. Chưa kiểm UI bằng mắt, clipboard/retry qua trình duyệt hoặc Storage cloud thật; chưa áp/deploy cloud. Không chạy frontend dev server trong bước này.

## Bổ sung bước 3: API bài viết tự do

- Đạt: 31/31 kiểm thử gateway/transport/Auth/files (`npm.cmd --prefix backend-supabase test`).
- Đạt: toàn bộ migrations, kiểm tra schema freeform và bốn suite SQL API trên database tạm `mini_social_check_754832da403f45068dd544a2a30ebc40` (PostgreSQL 18 cục bộ, fixture Supabase tối thiểu).
- Suite mới `freeform-api.sql`: tạo/lưu/đọc v2, nháp rỗng, server trích text, dữ liệu sai, thiếu/trùng phần khi xuất bản, replay/stale version, public/history, clone/restore, sửa nháp không đổi public, quyền Viewer; ảnh thiếu ref/sai MIME/pending/thuộc bài khác bị từ chối, ảnh hợp lệ lưu/đọc lại đúng.
- Instance PostgreSQL tạm đã dừng. Chưa áp migration lên Supabase cloud và chưa nối frontend chính thức; không có kiểm thử trình duyệt ở bước API này.

## Bổ sung bước 2: schema bài viết tự do

- Đạt: toàn bộ migrations cùng kiểm tra `freeform-before-migration.sql` / `freeform-schema.sql` và ba suite API cũ trong database tạm `mini_social_check_3118619bdee0491c90644e2aab5120ba`.
- Kiểm tra nháp/bản công khai có từ trước migration giữ nguyên mọi cột cũ; mặc định structured; freeform v2 cho phép nháp rỗng; từ chối SQL NULL/JSON null, root hoặc content sai kiểu, thiếu khóa, version và format không hợp lệ.
- PostgreSQL 18 cục bộ trên loopback port 55440, dùng fixture Supabase tối thiểu. Instance tạm đã dừng sau kiểm tra. Chưa áp migration lên cloud PostgreSQL 17; chưa triển khai API freeform.

| Kiểm tra | Kết quả | Bằng chứng và giới hạn |
| --- | --- | --- |
| npm.cmd --prefix backend-supabase test | 28/28 đạt | Gateway, adapter, Auth admin và file; fetch giả, không chứng minh cloud |
| npm.cmd --prefix frontend run build | Đạt | TypeScript và Vite; còn cảnh báo bundle lớn |
| TypeScript strict core.ts và module phụ | Đạt | Web APIs/DOM types; chưa chạy Deno runtime cloud |
| scripts/test-local-sql.ps1 | Đạt | Áp cả 6 migrations vào database mới; 3 SQL suites rollback fixture |
| tests/api.sql | Đạt | Pin/browse, version/idempotency, Viewer không quản trị, phiên revoke |
| tests/migration-flows.sql | Đạt | Catalog, create/save/publish/replay/stale, tìm exact/fuzzy/alias, history/archive, user list, Admin cuối |
| tests/file-access.sql | Đạt | Chỉ server gọi privileged RPC; file private, gắn/publish, quyền Viewer trước/sau archive, Admin history, cấp profile/đổi cờ mật khẩu |
| tests/browser-flow.cjs qua Playwright | Đạt | UI thật: login/create/save/upload TXT và PNG/publish/xem ảnh/download. Supabase bị chặn và trả fixture; không ghi cloud |
| Quan sát bố cục 1440px | Đã xem | Trang bài có TXT và ảnh fixture; screenshot trong .playwright-mcp |
| Auth admin, Storage, migrations trên Supabase thật | Chưa chạy | Người dùng đã đăng nhập bản trước; chưa deploy các thay đổi mới |

PostgreSQL kiểm thử riêng ở loopback port 55439, phiên bản 18.3; project config dùng 17. Fixture platform mô tả tối thiểu auth.users/auth.sessions/auth.uid và storage.buckets, không thay thế GoTrue/Storage thật. Không dùng hash/session .NET hay dữ liệu người dùng làm fixture.

Lệnh kiểm SQL tạo database mới theo GUID; không xóa hoặc chạm database/project hiện có. Không chạy local-platform.sql trên Supabase cloud.

## Article types — 2026-12-26

- `npm run build --prefix frontend`: PASS (existing bundle-size warning).
- Disposable PostgreSQL: all migrations, historical contract suites before classification migration, and `article-types.sql`: PASS. Tests cover all 3 values, empty draft classification, invalid type rejection, stale save rejection, public snapshot isolation, search/admin filters, historical serialization, clone/restore preservation, required type on publication, Viewer write denial, private function access denial.
- Supabase linked project `ywzpqkofcznicwgnvjuv`: migration `20261226000500_article_types.sql` applied. Follow-up dry run reports up to date. No existing revision types backfilled.
- Browser visual verification not completed: Computer Use cannot access the Chrome window (reports minimized).

## Managed article types — 2026-12-26

- Build: PASS, existing bundle-size warning only.
- Disposable PostgreSQL: all historical suites and classification suites pass. Added `article-type-catalog.sql` for catalog creation, normalization/duplicate/empty-name checks, rename with stable IDs, stale-version conflict, deactivate/reactivate, public label availability, retired-type search, retaining an existing assignment, rejecting a new retired assignment, Viewer write denial and direct-table access denial.
- Migration `20261226000600_manage_article_types.sql` applied to linked Supabase project `ywzpqkofcznicwgnvjuv`. Seeds preserve the three existing IDs; no article content rewritten.
- No browser visual check completed: Chrome access remains blocked by the Computer Use window-state error. No cloud test articles were created.
