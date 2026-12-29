# Seed bài viết từ nguồn thật

Bộ dữ liệu gồm **292 bài, không áp trần số lượng hoặc quota nhóm**: Thuế – Kế toán; lỗi phần mềm kế toán; Windows/IIS/SQL Server/.NET; trao đổi cộng đồng. Mỗi bài có bản tóm tắt tiếng Việt 335–460 ký tự và đường dẫn gốc, không sao chép toàn văn. Có cả tài liệu lịch sử; đây không phải danh sách các bản vá mới nhất.

Có **44 bài từ VACOM chính thức**, gồm văn bản thuế, HTKK, hướng dẫn và lỗi plugin, cùng cảnh báo ASP.NET/IIS. Ưu tiên 2025–2026: 268/292 bài có ngày nguồn trong giai đoạn này. Phân bố cuối: Thuế – Kế toán 90; hỗ trợ lỗi 40; hạ tầng 126; cộng đồng 36. Chi tiết kiểm tra, liên kết và đối chiếu mã CVE: [vacom_review.md](vacom_review.md).

## Phân loại VACOM đã áp dụng

44 bài VACOM hiện có **40 Tin tức, 1 Báo lỗi, 3 Đào tạo (HDSD)**; 13 bài đổi loại so với seed trước. Tag chi tiết theo [vacom_tag_review.md](vacom_tag_review.md), cấu hình máy đọc [vacom_tag_review.json](vacom_tag_review.json). Seed tái sử dụng tag theo normalized_name và tạo nhãn còn thiếu trong 21 tên chuyên môn đã duyệt; không tự kích hoạt tag đã vô hiệu hóa. Tối đa 5 tag/bài VACOM, trong giới hạn 10 của hệ thống. product/module giữ NULL theo bảng rà.

## Nhập riêng 44 bài VACOM trước

Chạy **[seed-vacom.sql](seed-vacom.sql)** trong Supabase SQL Editor bằng role `postgres`, sau khi áp đầy đủ migrations và có Admin hợp lệ. File này chỉ nhập 44 bài VACOM đã phân loại (40 Tin tức, 1 Báo lỗi, 3 Đào tạo), resolve/tạo tag cần thiết, giữ lịch sử khi nâng cấp bản VACOM cũ và không tạo trùng khi chạy lại. Không có bước lưu trữ demo hoặc bài MISA; bài từ nguồn khác được giữ nguyên. Chưa chạy trên database thật.

Sau khi nhập, tải lại bảng tin và tìm VACOM. Để tái tạo riêng bộ này từ dữ liệu đã duyệt:

```powershell
python -B -X utf8 backend-supabase/scripts/real-news/crawl_articles.py build-vacom
```

[articles-vacom.json](articles-vacom.json) là manifest 44 bài; không phải payload API. Khi muốn nhập thêm các nguồn còn lại, có thể dùng seed-real-news.sql; UUID bài/revision dùng chung nên không tạo trùng 44 bài VACOM đã nhập.

## Phạm vi MISA sau rà soát

Đã rà 104 bài MISA, giữ **43 bài** (20 khắc phục lỗi kỹ thuật; 23 kiến thức kế toán, thuế và hồ sơ lao động áp dụng chung), loại 61 bài. Theo nguồn còn 30 SME Help, 4 AMIS, 9 meInvoice. Chi tiết từng quyết định và lý do: [misa_review.md](misa_review.md); dữ liệu máy đọc: misa_review.json.

Giữ bài chẩn đoán SQL Server, kết nối ký số, font/bộ gõ, quyền thư mục, PDF/Excel, định dạng hóa đơn; cùng kiến thức thuế, tài khoản, tiền lương/BHXH và thủ tục trên cổng cơ quan nhà nước. Loại bài giới thiệu tính năng, trợ lý AVA, menu/phân hệ, danh mục, bảng lương, giấy phép, mẫu in và hướng dẫn lấy số liệu báo cáo riêng của MISA. FAQ hỗn hợp được đánh giá theo mục đích chính, không dựa chỉ vào từ khóa “lỗi”.

Validator yêu cầu duyệt tường minh URL, phân loại và hash tiêu đề/tóm tắt của bài MISA. Bài mới hoặc nội dung đổi cần rà lại trong misa_review.json; discover/refresh không tự đưa bài bị loại vào seed.

## Schema nhận diện trước khi thu thập

Đã đọc schema, toàn bộ chuỗi migrations, API authoring và seed SQL của repo. Nguồn cấu trúc:

- `../../supabase/migrations/20261218000100_private_baseline.sql`: bảng bài, revision, tags, khóa ngoại, sequence.
- `../../supabase/migrations/20261225000100_freeform_revision_schema.sql`: `article_format`, `content_doc`, `content_text`.
- `../../supabase/migrations/20261226000100_optional_freeform_sections.sql`: freeform không còn bắt buộc hai section. Tài liệu contract v2 cũ vẫn mô tả section bắt buộc; migration mới hơn là cấu trúc đang dùng.
- `../../supabase/migrations/20261226000400_unified_article_editor.sql`: bộ soạn bài và kiểm tra Rich Text.
- `../../supabase/migrations/20261226000500_article_types.sql`, `20261226000600_manage_article_types.sql`: loại bài là danh mục quản lý được, không còn enum cố định ba giá trị.
- `../seed-demo.sql`: format bàn giao SQL transaction, Admin nhập bài, revision và các con trỏ công khai.
- `../../../frontend/src/mocks/articles.ts`: kiểu dữ liệu UI camelCase, không phải định dạng import DB.

### Bảng `mini_social.articles`

| Trường | Kiểu / ràng buộc | Cách dùng trong seed |
|---|---|---|
| `id` | UUID PK, bắt buộc | UUID v5 ổn định từ URL chuẩn hóa |
| `article_code` | integer unique > 0, mặc định sequence | Để DB tự cấp, không tái sử dụng mã mock UI |
| `state` | text: draft/published/archived, bắt buộc | Tạo draft rồi chuyển published sau khi tạo revision |
| `has_ever_published` | boolean, mặc định false | true khi đã gắn revision công khai |
| `published_revision_id`, `working_draft_id` | UUID nullable, FK `(article.id, revision.id)` | Gắn revision công khai, không tạo nháp bổ sung |
| `replacement_article_id` | UUID nullable FK articles, khác chính nó | NULL |
| `created_by_user_id` | UUID bắt buộc FK users | Admin hoạt động sẵn có, liên kết `auth.users` |
| `created_at` | timestamptz bắt buộc, mặc định now | Thời gian import |
| `last_published_at` | timestamptz nullable | Thời gian import |
| `pinned_at`, `archived_at` | timestamptz nullable | NULL đối với bài mới |
| `row_version` | bigint > 0, mặc định 1 | Giữ mặc định |

### Bảng `mini_social.article_revisions`

| Trường | Kiểu / ràng buộc | Cách dùng trong seed |
|---|---|---|
| `id`, `article_id` | UUID PK / FK article, bắt buộc | ID revision ổn định theo URL, tham chiếu bài tương ứng |
| `revision_number`, `state` | integer nullable > 0; working/published | `1`, `published`; bản working mới được để revision_number NULL |
| `title` | text NOT NULL; API giới hạn 200 ký tự | Tiêu đề tiếng Việt biên tập từ nguồn thật |
| `article_type` | text nullable FK `article_types.id` | VACOM theo bảng duyệt: news/issue/training; nguồn khác giữ mapping nhóm cũ |
| `article_format`, `rich_text_version` | structured/freeform; integer > 0 | `freeform`, `2` |
| `content_doc`, `content_text` | JSONB nullable theo format; text NOT NULL | Rich Text JSON Tiptap/ProseMirror; chỉ mục lấy bằng `freeform_text()` |
| `description_doc`, `resolution_doc` | JSONB NOT NULL | Hai tài liệu rỗng tương thích freeform |
| `description_text`, `resolution_text` | text NOT NULL | DB trích từ hai section trong `content_doc` bằng `freeform_sections()` |
| `product_id`, `module_id` | UUID nullable; module phải thuộc product | NULL; không gán tin MISA/Microsoft thành sản phẩm VACOM |
| `applied_versions` | text nullable | NULL; phạm vi hệ thống được nhắc trong tóm tắt, không suy ra phiên bản sản phẩm nội bộ |
| `error_codes`, `alternative_phrases` | text[] NOT NULL, mặc định `{}` | KB/mã hex thực sự có trong bản tóm tắt; cụm từ thay thế để rỗng |
| `created_at`, `updated_at`, `updated_by_user_id` | timestamptz bắt buộc mặc định / timestamptz nullable / UUID nullable FK users | Thời gian import và Admin nhập dữ liệu |
| `published_at`, `published_by_user_id` | nullable nhưng bắt buộc với state published | Thời gian import và Admin; không giả danh tác giả nguồn |
| `verified_at` | timestamptz nullable | NULL; không giả lập thao tác xác minh của biên tập viên |
| `restored_from_revision_id` | UUID nullable FK revision cùng bài | NULL |
| `publish_operation_id` | UUID nullable | NULL |
| `row_version` | bigint > 0, mặc định 1 | Giữ mặc định |

Quan hệ tags là `revision_tags(revision_id UUID, tag_id UUID)`, khóa chính kép. Không có `categoryId`, slug, excerpt hoặc sourceUrl riêng. Nhóm thu thập và tag hiển thị được tách biệt: VACOM dùng mảng tagNames đã duyệt; các nguồn khác giữ một tag nhóm/bài. Tái sử dụng tag theo normalized_name hoặc tạo nhãn còn thiếu. Loại bài lấy `news`, `issue`, `training` từ danh mục hiện có; seed dừng nếu loại cần dùng đã bị vô hiệu hóa. Seed dừng và rollback nếu tag trùng tên nhưng bị vô hiệu hóa.

`content_doc` gồm H1 `Tóm tắt` (sectionKind description), đoạn tóm tắt, H1 `Nguồn tham khảo` (sectionKind resolution), tên nguồn/ngày nguồn nếu lấy được và URL có mark link. Việc giữ hai section giúp chỉ mục và card tương thích, dù schema mới không bắt buộc. Nội dung đi qua validator thật của DB, giới hạn tài liệu 200 KiB, sâu 24. Mọi dấu nháy trong nội dung được đóng gói JSONB trong dollar quote, không nối dữ liệu nguồn thành câu SQL.

### Ngày, tác giả và provenance

Ngày tại nguồn được giữ nguyên nếu có; thiếu thì `sourceDate: null`, không suy đoán từ URL. Ngày trong ứng dụng là ngày import. Admin là người nhập/xuất bản trong ứng dụng, không phải tác giả bài gốc. Mã KB và mã lỗi nằm trong `error_codes` và đoạn tóm tắt; nguồn và hệ thống bị ảnh hưởng nằm trong nội dung. `articles.json` là manifest trung gian có provenance, **không** phải payload API; file import trực tiếp là `seed-real-news.sql`.

## Chạy seed

Áp toàn bộ migrations sẵn có của repo và có ít nhất một Admin hợp lệ liên kết Supabase Auth. Mở **toàn bộ `seed-real-news.sql`** trong Supabase SQL Editor với role postgres rồi chạy. Hoặc dùng psql với connection do bạn quản lý:

```powershell
psql -v ON_ERROR_STOP=1 -f backend-supabase/scripts/real-news/seed-real-news.sql
```

Seed chạy trong transaction, có advisory lock, dùng sequence cấp mã. Chạy lại giữ nguyên bài đã có metadata đúng. Với VACOM từ seed cũ còn nguyên (đúng revision, nội dung, loại/tag cũ, row_version ban đầu, không có nháp hoặc revision khác), seed tạo revision 2 với phân loại mới và giữ nguyên revision 1. Bài đã sửa, có nháp, lưu trữ hoặc khác baseline được giữ để rà thủ công qua NOTICE; lần chạy tiếp không tạo thêm revision. Dữ liệu nguồn được cập nhật trong JSON không tự ghi đè bài đã nhập; nếu muốn đưa phiên bản mới lên ứng dụng, biên tập qua luồng revision hiện có.

Seed có thêm danh sách 61 ID MISA bị loại để lưu trữ các bản đã nhập còn nguyên: đúng bài và revision seed, tiêu đề gốc, row_version ban đầu và chưa có nháp đang làm. Bài đã sửa, đã có revision mới hoặc có nháp được giữ để rà thủ công; NOTICE báo số trường hợp đó. Đây là danh sách phục vụ lưu trữ, không phải dữ liệu bài mới được nhập. Không xóa lịch sử.

Sau khi nhập thành công, seed **lưu trữ** các bài `[DEMO]` đang công khai có đúng 12 ID thuộc `seed-demo.sql`; không xóa lịch sử. Bài đã được đổi tiêu đề, bài ngoài tập ID đó và bản nháp cũ được giữ nguyên. Không chạy lại seed-demo sau seed thật nếu muốn tiếp tục dùng bảng tin nguồn thật. Không sửa schema hay tạo tài khoản trong seed bàn giao. Bộ dữ liệu này phục vụ backend; các mock frontend không kết nối Supabase vẫn giữ nguyên để các kịch bản kiểm thử UI tiếp tục hoạt động.

## Chạy lại thu thập và chuyển đổi

Python 3.11+; chỉ dùng thư viện chuẩn, không cần cài package.

```powershell
cd backend-supabase/scripts/real-news
python -X utf8 crawl_articles.py discover
python -X utf8 crawl_articles.py refresh
python -X utf8 crawl_articles.py validate
python -X utf8 crawl_articles.py build
```

- `discover`: thử RSS, Atom, WordPress REST hoặc Reddit JSON theo `sources.json`, rồi lấy liên kết HTML khi cần. Xuất `candidates.json` để duyệt. Không tự coi link điều hướng là bài đã xác minh.
- `refresh`: đọc lại toàn bộ URL đang chọn; với Reddit thử `.json` trước HTML. Ghi `source_evidence.json`, checksum phản hồi, kiểm tra mã KB/hex và trạng thái từng request. Bước này không tự sửa tóm tắt.
- `validate` và `build`: không truy cập mạng. Kiểm tra tập bài có đủ bốn nhóm, không giới hạn số lượng, URL và tiêu đề không trùng, nhóm/host hợp lệ, tiêu đề tối đa 200 ký tự, tóm tắt 300–800 ký tự, bằng chứng nguồn tồn tại và mã lỗi xuất hiện trong nội dung đã lấy. Build xuất `articles.json`, SQL tự chứa và báo cáo.
- Tất cả request tuần tự, User-Agent rõ ràng, delay mặc định 1,5 giây giữa request (tùy chọn `--delay 1` đến `--delay 2`), timeout mặc định 20 giây. 401/403/406/429 ghi BLOCKED, các lỗi khác ghi FAILED rồi tiếp tục. Không vượt trang đăng nhập/challenge.

`editorial.json` chứa các bản tóm tắt đã biên tập từ nội dung nguồn, không dùng một đoạn văn mẫu để giả lập nội dung khác nhau. Khi chọn bài mới từ candidates, cần đọc bài và biên tập tiếng Việt vào editorial; chạy refresh rồi validate/build. Không tự dịch bài tiếng Anh bằng quy tắc cắt chuỗi. Có thể bổ sung bất kỳ số bài phù hợp nào; cần có đủ bốn nhóm, không chia đều hay giữ số lượng cố định. Riêng bài MISA phải qua kiểm tra phạm vi trong misa_review.json. Cùng bài hỗ trợ ở các thư mục phiên bản MISA khác nhau được loại trùng.

287 bài có bằng chứng lấy qua HTTP, RSS hoặc object bài viết trong WordPress REST API. Bằng chứng API/RSS lưu endpoint, URL bài và checksum phản hồi; không giả lập việc đọc lại HTML. Năm bài Reddit đã đọc qua công cụ web trong đợt chuẩn bị này, còn kết nối trực tiếp tới cả JSON/HTML lỗi trong môi trường. `external_evidence.json` ghi rõ phương thức bổ sung; crawler không giả lập web retrieval. Nếu refresh lỗi, bằng chứng HTTP/API thành công trước đó được giữ với isCached và lastAttemptStatus/At để không mất provenance; các lỗi hiện tại vẫn nằm trong request_log. Nếu chỉ có manifest nguồn web đã đọc, báo cáo ghi fallback riêng. Nếu không có cả hai loại bằng chứng, build dừng. `request_log.json` giữ cả lỗi của endpoint RSS/API và kết quả HTML thành công. `crawl_report.md/json` ghi số bài từng nguồn và lý do lỗi.

Build không thay thế việc đọc lại nội dung nếu nguồn có đính chính; checksum giúp nhận diện phản hồi đã dùng, không phải bằng chứng nội dung còn nguyên nghĩa sau mọi cập nhật. Riêng phạm vi IIS/HTTP.sys sau KB5066835 đã dùng đính chính Microsoft: Windows 11 24H2/25H2 bị ảnh hưởng; Windows Server 2025 không bị sự cố đó.

## Phân trang không quota và phạm vi thu thập

```powershell
python -X utf8 collect_candidates.py --since 2025-01-01 --until 2027-01-01 --max-pages 0
```

Lệnh này theo các archive API/HTML đã nhận diện, không có trần số bài. Mặc định tiếp tục đến khi hết trang, gặp ranh giới thời gian, trang lặp hoặc endpoint lỗi. Có thể lọc `--source helpsme` (lặp tùy chọn cho nhiều nguồn) và đặt `--max-pages` khi kiểm thử. Kết quả `archive_candidates.json` là metadata cần biên tập; không tự xuất bản ứng viên. Các nguồn không có API phù hợp vẫn được dò qua `crawl_articles.py discover`.

Đợt biên tập đã xét 481 URL ứng viên mở rộng; [collection_inventory.json](collection_inventory.json) ghi trạng thái chọn/loại, URL và hash tiêu đề. Bộ seed còn chứa các bài đã xác minh từ đợt dò ban đầu và tìm kiếm web, vì vậy số ứng viên trong inventory không phải toàn bộ tập nguồn. Các bài ngoài trọng tâm, nội dung quảng bá, tài liệu cũ và cảnh báo chưa đủ đối chiếu được loại. Có giữ 24 bài tham khảo cũ hoặc chưa rõ ngày từ tập ban đầu khi còn hữu ích; không đổi ngày nguồn thành 2025/2026. Không tuyên bố đã vét hết mọi bài trên Internet hay mọi archive của các website; số lượng có thể tiếp tục tăng bằng quy trình trên, không áp quota số lượng.

## Kiểm tra đã thực hiện

- Python validate/build: 292 URL/tiêu đề/phiên bản duy nhất, đủ bốn nhóm, độ dài 335–460 ký tự.
- PostgreSQL 18 cục bộ, cơ sở dữ liệu mới, áp toàn bộ migrations hiện có: seed phải từ chối và rollback khi chưa có Admin.
- Nhập với Admin fixture cục bộ: toàn bộ 292 bài, đúng khóa ngoại, loại bài và tổng 391 liên kết tag hiện hành; validator Rich Text thật, chỉ mục và public_card hoạt động.
- VACOM: kiểm tra đúng toàn bộ tag/type, tái sử dụng Đồng bộ, tạo 44 revision mới khi nâng cấp baseline cũ và giữ nguyên revision/tag lịch sử; chạy lại không đổi dữ liệu; giữ bài đã sửa/lưu trữ/có nháp; tag HTKK vô hiệu hóa làm rollback.
- Tái sử dụng tag có sẵn; lưu trữ đúng bài demo công khai; giữ nguyên nháp và bài không liên quan.
- Đã import seed cũ thật 353 bài rồi áp seed mới: 292 bài công khai, 61 lưu trữ, giữ đủ 353 revisions; chạy lại không đổi dữ liệu.
- Kiểm tra nâng cấp từ seed cũ: lưu trữ bài MISA bị loại còn nguyên; giữ trường hợp đổi tiêu đề, revision mới và nháp đang làm, cùng toàn bộ lịch sử.
- Bảy kiểm tra offline bao gồm chặn bài MISA đã loại, bài chưa duyệt và nội dung đã thay đổi.
- Sửa một tiêu đề sau import rồi chạy lại: không thêm bài, không ghi đè sửa đổi hay thời gian công khai.

Có thể chạy lại trên PostgreSQL cục bộ đang hoạt động:

```powershell
.\test-seed-real-news.ps1 -Port 55439
```

Runner luôn tạo database mới ở loopback, không đọc `.env` hay thông tin Supabase thật. Chỉ file test tạo Admin giả; **không** chạy `test-seed-real-news.sql` trong dự án Supabase thật. Không thay đổi giao diện nên không chạy build frontend hoặc kiểm tra giao diện bằng mắt. Chưa import bộ dữ liệu này vào database thật.
