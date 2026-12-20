# Kế hoạch cải thiện UX và áp dụng UI Metronic cho cẩm nang VACOM

Ngày lập: 20/12/2026. Cập nhật: đã triển khai các thay đổi UX chính, kiểm tra hành trình bằng fixture và áp khung UI sáng chọn lọc theo Demo 1. Báo cáo và giới hạn nghiệm thu tại [evidence/ux-ui/README.md](../evidence/ux-ui/README.md). Thứ tự đã thống nhất: UX trước, kiểm tra hành trình, UI sau.

## 1. Kết quả cần đạt và phạm vi

Viewer tìm đúng bài, đối chiếu được triệu chứng và điều kiện áp dụng, đọc phương án và lấy tệp cần thiết. Admin tìm bài cần sửa, biết mình đang sửa nháp hay bản công khai, lưu và xuất bản mà không nhầm trạng thái.

- Cải thiện frontend React/Vite/TypeScript tại `frontend/`, giữ luồng Supabase hiện tại.
- Tham khảo khung Metronic React Demo 1 sáng, Search Results List và Team Members; chuyển từng pattern cần thiết vào component hiện có.
- Giữ ba trường bắt buộc: tiêu đề, mô tả lỗi, phương án xử lý. Metadata tùy chọn, mặc định thu gọn.
- Giữ mã bài, route công khai, API và kiểm tra quyền hiện tại. Đường dẫn phải tiếp tục hoạt động khi có base path triển khai.
- Không bổ sung ticket, bình luận, chat, thống kê sử dụng, AI, autosave, diff rich text hoặc lịch sử từng lần phát sinh sự cố.
- Không sửa `docs/`. Khi cần quyết định nghiệp vụ mới, ghi vào `demo/ASSUMPTIONS.md`, nêu màn ảnh hưởng và phần bị chặn.

Nguồn nghiệp vụ: `docs/product-spec.md`, `docs/specs/001` đến `008`. Tài liệu demo cũ chỉ tham khảo; không dùng các mô tả đã lệch spec làm yêu cầu mới.

## 2. Baseline và điều kiện bắt đầu

Mã đang chạy dùng `DatabasePublicCatalog`, `DatabaseSearch`, `DatabasePublicArticle`, `DatabaseArticleList`, `DatabaseArticleEditor`, `AccountsAdmin`, `CatalogAdmin`. Không lấy các màn mô phỏng cũ làm điểm sửa mặc định.

Tại thời điểm khảo sát có thay đổi chưa commit ở `DatabasePublication.tsx`, `CatalogAdmin.tsx`, `MetadataFields.tsx`, `AccountsAdmin.tsx`, component mới `ArticleCopyActions.tsx` và báo cáo `evidence/issue-9-report.md`. Trước mỗi gói công việc phải đọc lại diff liên quan, giữ các thay đổi này và kiểm tra chức năng đã có trước khi bổ sung.

Các phát hiện cần xác nhận qua trình duyệt ở UX00:

- Header còn tên “Bảng tin thời sự truyền hình Vacom”.
- Bộ lọc Viewer mở nhiều điều kiện ngay từ đầu; trang chủ có cả tìm từ khóa và thao tác áp dụng lọc riêng.
- Vùng ghim vẫn render empty state khi không có bài.
- Thao tác sao chép mới được bổ sung: kiểm tra tích hợp và fallback, không tạo bản thứ hai.
- Nút quay lại dùng lịch sử trình duyệt chung; cần làm rõ đường về kết quả tra cứu.
- Danh sách quản trị đã có trạng thái công khai kèm nháp; cần làm nổi rõ trạng thái này.

Bản Metronic React local đã khởi động nhưng chưa render do thiếu `supabaseUrl`. Trước khi chốt hình thức UI phải có preview hoạt động hoặc dựng trang preview độc lập cho component đã chọn. Không thay cấu hình Auth/Supabase của mini-social để chạy mẫu Metronic.

## 3. Kiến trúc thông tin và bố cục mục tiêu

| Khu vực | Viewer | Admin |
| --- | --- | --- |
| Cẩm nang `/` | Tìm hướng dẫn, thấy sự cố, đọc bài gần đây | Như Viewer |
| Sự cố `/incidents` | Danh sách bài đang ghim | Như Viewer |
| Quản lý bài `/admin/articles` | Không hiện điều hướng | Tìm, lọc, mở nháp, sửa, ghim, xem lịch sử |
| Soạn và lịch sử | Không truy cập | Tạo/sửa nháp, xem trước, xuất bản, lưu trữ, phục hồi |
| Tài khoản `/admin/users` | Không hiện điều hướng | Quản lý theo khả năng API hiện có |
| Danh mục `/admin/catalog` | Không hiện điều hướng | Sản phẩm, phân hệ, nhãn, cách gọi khác |

Sidebar chia hai nhóm Cẩm nang và Quản trị, mục quản trị chỉ hiện cho Admin. Header gồm logo VACOM, tên ứng dụng và khu tài khoản. Không thêm menu ứng dụng, chat hay chuông thông báo không có nghiệp vụ.

Trang tra cứu và quản trị dùng vùng nội dung rộng. Trang bài giới hạn chiều dài dòng để đọc; chỉ thêm mục lục bên phải khi bài đủ dài. Không ép mọi màn thành ba cột. Đề xuất này theo định hướng cẩm nang đã được người dùng chọn, thay cho bố cục mạng xã hội trong hướng dẫn prototype ban đầu.

## 4. Các gói triển khai

### UX00 — Chốt hiện trạng và bộ kịch bản kiểm tra

**Việc làm:**

1. Đọc diff hiện tại và xác định phần đã hoàn thành; ghi danh sách route/component đang chạy.
2. Chạy frontend, chụp hiện trạng ở 1440px và 1280px: trang chủ, tìm kiếm, chi tiết, quản lý bài, editor, lịch sử, tài khoản, danh mục, đăng nhập.
3. Dùng dữ liệu thử được cấp hoặc fixture cục bộ; không tự seed/reset hay thực hiện thay đổi phá hủy trên cloud.
4. Lập bảng API trả gì cho từng màn, nhất là metadata kết quả tìm kiếm, `VerifiedAt`, trạng thái ghim và lỗi validation.
5. Ghi nhận số bước, chỗ người thử do dự và lỗi hoàn thành của ba tác vụ: tìm bài bằng triệu chứng; tra mã và quay về kết quả; sửa nháp rồi xem trước.

**Đầu ra:** baseline và checklist trong `evidence/ux-ui/`; quyết định còn mở ghi tại ASSUMPTIONS.

**Hoàn thành khi:** phân biệt được lỗi giao diện, lỗi dữ liệu và chức năng chưa có API; có kịch bản lặp lại trước/sau. Chưa có tài khoản phù hợp thì kiểm tra qua fixture và ghi rõ giới hạn.

### UX01 — Tên gọi, điều hướng và khung trang

- Đổi tên ứng dụng thành “Cẩm nang xử lý sự cố”, thống nhất VACOM và các nhãn theo nghiệp vụ.
- Thêm điểm vào Sự cố; nhóm điều hướng quản trị, trạng thái đang chọn, breadcrumb cho màn sâu.
- Gom thao tác tài khoản vào khu vực rõ ràng; đổi mật khẩu và đăng xuất vẫn dễ tìm.
- Giữ skip link, focus bàn phím, đăng nhập trở lại route đang mở và cảnh báo rời editor.
- Chuẩn hóa tiêu đề trang, mô tả ngắn và một hành động chính theo màn.

**Mã liên quan:** `App.tsx`, `layout/PageLayout.tsx`, `BackButton.tsx`, `index.css`.

**Nghiệm thu:** Viewer chỉ thấy điều hướng được phép; Admin chuyển qua lại cẩm nang/quản trị rõ ràng; route sâu và base path hoạt động; điều hướng không làm mất cảnh báo nội dung chưa lưu.

### UX02 — Trang chủ, tra cứu và sự cố

- Một form tìm kiếm dùng chung: placeholder “Nhập mã bài, triệu chứng hoặc mã lỗi”, submit bằng Enter hoặc nút Tra cứu.
- Trang chủ: form tìm kiếm → tối đa ba sự cố đang ghim → bài cập nhật gần đây. Không có ghim thì ẩn khu vực, không suy ra “hệ thống hoạt động bình thường”. Trang Sự cố riêng vẫn có empty state.
- Sản phẩm/Phân hệ dễ tiếp cận; Nhãn, người xuất bản, ngày và tùy chọn bài chưa phân loại trong bộ lọc nâng cao. Điều kiện đã chọn vẫn nhìn thấy khi nhóm thu gọn, có xóa từng điều kiện và xóa tất cả.
- Chọn một quy ước nhất quán: sửa điều kiện trong form, bấm Tra cứu/Áp dụng mới cập nhật URL và chạy kết quả chính. Gợi ý khi đang gõ gọi request riêng, không đổi URL/kết quả chính; không trình bày kết quả cũ như đã áp dụng điều kiện mới.
- Đổi sản phẩm bỏ phân hệ không còn hợp lệ. Xóa bộ lọc giữ từ khóa; có thao tác xóa từ khóa riêng.
- Kết quả dạng danh sách; tiêu đề và triệu chứng là trọng tâm. Ảnh minh họa nhỏ, có fallback; không bắt buộc ảnh mới tìm được bài.
- Tra `#123` có thẻ mã bài riêng, không bị bộ lọc che. Số `123` giữ cả lối tra mã và kết quả từ khóa theo contract. Không tự chuyển trang.
- Không kết quả có gợi ý đổi mô tả/mã lỗi; lỗi dịch vụ có Thử lại và giữ truy vấn. Không biến lỗi API thành danh sách rỗng.
- Tải thêm giữ kết quả, ngăn nhấp lặp; phản hồi truy vấn cũ không ghi đè truy vấn mới.

**Mã liên quan:** `DatabaseSearch.tsx`, `DatabasePublication.tsx`, `Viewer.tsx` (form đang được tái sử dụng), `ArticleCover.tsx`.

**Nghiệm thu:** READ-AC01/02/05/06, SEARCH-AC01–06 và NOTICE-AC08 theo phần UI. Không thêm bộ đếm tổng kết quả nếu API chỉ có cursor; không đổi ranking tìm kiếm trong gói frontend.

**Phụ thuộc dữ liệu:** metadata sản phẩm/phiên bản/ngày xác minh chỉ hiển thị khi response có nguồn xác thực. Nếu thiếu, ghi nhận giới hạn; không gọi từng API bài cho mỗi hàng để bù dữ liệu hoặc suy luận từ snippet.

#### UX02-S — Gợi ý bài khi đang gõ (bổ sung 20/12/2026)

Người dùng đã đồng ý bổ sung tính năng. Ngưỡng và cách bố trí dưới đây là đề xuất UX để kiểm chứng, xem `demo/ASSUMPTIONS.md`.

**Hành vi:**

1. Combobox dùng chung ở trang chủ và trang kết quả. Ô trống có ví dụ tĩnh `#123`, `E101`, `không lưu được đơn`; không gọi API cho query trống, không giả làm kết quả thật.
2. Từ thông thường từ 2 ký tự sau trim: chờ ngừng gõ khoảng 350 ms rồi cân nhắc gọi theo ngân sách bên dưới. Không gọi khi bộ gõ tiếng Việt đang composition. Mã hợp lệ như `#1`, `123`, `E101` dùng exact hiện có; riêng `#` hoặc mã bài sai cú pháp không phát request gợi ý.
3. Dropdown tối đa 5 bài: tiêu đề, mã bài, sản phẩm nếu có dữ liệu. Thiếu sản phẩm có thể ghi Chưa phân loại. Gộp `directArticle` trước `results`, loại trùng theo mã, giới hạn tổng số dòng; không trình bày archived như hướng dẫn đang áp dụng.
4. Gợi ý dùng query và bộ lọc đang nhập, kể cả điều kiện chưa submit; ghi rõ “Gợi ý theo nội dung và bộ lọc đang chọn”. Kết quả chính vẫn theo URL đã submit. Tra `#mã` bỏ qua bộ lọc cho thẻ mã đúng quy tắc server.
5. Click hoặc Enter khi đang chọn dòng mở bài; ↑/↓ chọn dòng, Esc đóng, Tab đi tiếp không tự chọn. Không tự chọn dòng đầu. Enter khi chưa chọn dòng hoặc nút Tra cứu chạy kết quả đầy đủ; dropdown có lối “Xem kết quả tra cứu”.
6. Có trạng thái đang lấy gợi ý, không có gợi ý và lỗi nhẹ tại dropdown. Không gợi ý thì nhắc nhấn Tra cứu; lỗi gợi ý không chặn nhập hay thay kết quả chính. Đóng khi chọn bài, submit, Esc hoặc rời vùng combobox.
7. AbortController và định danh request loại phản hồi cũ theo query/bộ lọc/phiên. Hủy timer/request khi đóng, điều hướng hoặc logout. Không lưu truy vấn/nội dung nội bộ vào localStorage.
8. Có semantics combobox/listbox/option, aria-expanded/controls/activedescendant, focus giữ ở input khi dùng mũi tên và status không đọc lặp gây gián đoạn.

**Kiểm tra API hiện tại — đọc implementation trong repo, chưa gọi cloud:**

| Hạng mục | Bằng chứng | Kết luận |
| --- | --- | --- |
| Route | `frontend/src/lib/supabase-transport.ts` → `/functions/v1/api/search`; `backend-supabase/supabase/functions/api/core.ts` chuyển query vào RPC | Có thể dùng GET `search?q=...&pageSize=5` qua transport đã đăng nhập; không cần đọc DB trực tiếp |
| Response | `backend-supabase/supabase/migrations/20261219000200_search.sql`, hàm `search_api`: pageSize 1–50, results/directArticle/codeLookupStatus/nextCursor/totalCandidates | Lấy 5 results, gộp directArticle, loại trùng và cắt còn 5; không tải cursor tiếp cho dropdown |
| Dữ liệu dòng | `20261218000200_supabase_api.sql`, hàm `public_card`: code/url/title/descriptionSnippet/product/module/verifiedAt/appliedVersions | Đủ tiêu đề, mã và sản phẩm; type frontend hiện dùng ít trường hơn response. Khi triển khai cập nhật type và xác minh response thực, không gọi chi tiết từng bài để bù |
| Quyền | Search gọi caller(), kiểm yêu cầu đổi mật khẩu; ứng viên chỉ lấy article published/current revision | Dùng cùng API đọc cho Admin/Viewer, không lấy danh sách draft làm nguồn gợi ý; nghiệm thu quyền trên môi trường thử |
| Gõ dở | rank() so token đầy đủ, fuzzy token chữ từ 4 ký tự, alias theo phạm vi; mã exact | Chưa có prefix matching chuyên dụng. `tha` không được bảo đảm gợi ý “thanh”; `E10` không được coi là `E101`. Tái dùng API là gợi ý bài theo phần đã nhập, chưa phải autocomplete hoàn thành từ |
| API riêng | Không thấy route suggest/autocomplete/typeahead trong implementation/contract đã kiểm tra | Nếu cần gợi ý tốt khi từ cuối đang gõ dở, ghi phụ thuộc endpoint riêng; không tự mở rộng backend trong đợt frontend |
| Tần suất | search_api có cấu hình đếm theo actor/phút, nhánh PT429 khi hơn 30 lượt; vẫn chạy ranking/count và có thể tạo cursor | Không gọi mỗi phím; pageSize=5 không chứng minh giảm công xử lý. Giới hạn hiệu dụng và reset/rollback cần kiểm runtime, chưa kết luận rate limiter đã hoạt động chỉ qua đọc SQL |
| Hủy/lỗi | Transport chuyển RequestInit.signal tới fetch; gateway ánh xạ PT429 nhưng chưa đặt Retry-After riêng | Bỏ request/response cũ phía client, không giả định hủy RPC server hoặc hoàn lại lượt. Phải có fallback khi không có Retry-After |

**Phương án frontend ban đầu để thử:**

- Debounce khoảng 350 ms, tối thiểu 3 giây giữa hai request gợi ý trong tab; tối đa 10 request gợi ý trong cửa sổ trượt 60 giây. Đây là giả định thử, không bảo đảm tránh 429 khi nhiều tab hoặc nhiều thao tác cùng actor.
- Tái sử dụng kết quả trong bộ nhớ cho đúng query + bộ lọc, TTL tối đa 15 giây, chỉ cùng phiên; xóa khi logout/đổi phiên. Không lấy query khác giả làm prefix match. Mở bài vẫn đọc trạng thái mới qua API.
- Hết ngân sách thì dừng gọi tự động, nhắc “Nhấn Tra cứu để xem kết quả”. Submit luôn được phép thử, không bị budget gợi ý chặn.
- Nhận 429 thì ngừng tự động thử lại; theo Retry-After nếu có, nếu không tạm dừng gợi ý 60 giây và có thao tác thử lại rõ ràng. Lỗi gợi ý không được chặn kết quả chính.
- Nếu thử UX chứng minh prefix là điều kiện để tính năng hữu ích, ghi phần này phụ thuộc backend riêng, giữ exact cho mã. Không đánh dấu autocomplete đầy đủ chỉ vì đã dựng dropdown; không tự sửa ranking/rate limit backend trong phạm vi này.

**Task và nghiệm thu:**

- [ ] S01 — Xác minh trên fixture/môi trường thử: pageSize, DTO, published-only, directArticle, 401/403/422/429/503 và trạng thái deploy migration.
- [ ] S02 — Combobox chung, debounce/composition, bàn phím, focus và trạng thái; tận dụng component hiện có, không tự thêm thư viện.
- [ ] S03 — Request gợi ý độc lập với submit, budget, cleanup phiên và response đảo thứ tự; đang gõ không đổi URL/kết quả chính.
- [ ] S04 — Thử có dấu/không dấu, từ gõ dở, alias theo sản phẩm, `#123`, `123`, `E101`, `E10`, đổi bộ lọc, tối đa 5 dòng không trùng, click/Enter/Esc/Tab.
- [ ] S05 — Mất mạng/429/hết phiên: không lộ nháp hoặc dữ liệu phiên trước; giữ nhập và thao tác tra cứu chủ động khi dịch vụ cho phép.
- [ ] S06 — Ghi kết quả thử prefix và tần suất, chốt mức bàn giao gợi ý bài theo API hiện có hoặc đầu việc backend tiếp theo. Chưa xác minh cloud thì không ghi đã hỗ trợ live.

### UX03 — Đọc hướng dẫn và quay về tra cứu

- Đầu bài: mã, tiêu đề, người/thời điểm xuất bản, thông tin áp dụng có sẵn; thiếu phiên bản không được hiểu là áp dụng mọi phiên bản.
- Kiểm tra và dùng `ArticleCopyActions` hiện có; sao chép mã, URL có base path và text fallback khi clipboard thất bại.
- Giữ hai phần Mô tả lỗi và Phương án xử lý. Nhắc đối chiếu triệu chứng trước khi thao tác; cảnh báo kỹ thuật lấy từ nội dung tác giả, không tự phân loại thao tác.
- Với bài dài, mục lục trỏ đến heading; ảnh xem lớn, tệp giữ đúng phần nội dung và trạng thái tải/lỗi.
- “Về kết quả tra cứu” khôi phục query, bộ lọc và kết quả đã tải khi phù hợp; ưu tiên khôi phục vị trí cuộn. Không có ngữ cảnh tra cứu thì có đường về Cẩm nang rõ ràng.
- Khi bài ngừng áp dụng: bỏ body cũ, hiển thị thông báo và bài thay thế nếu được trả về; người đọc tự chọn mở bài thay thế.

**Mã liên quan:** `DatabasePublication.tsx`, `ArticleContent.tsx`, `ArticleCopyActions.tsx`, `PrivateAttachment.tsx`, `BackButton.tsx`.

**Nghiệm thu:** READ-AC03/04/07, CODE và FILE theo khả năng UI. Mở URL trực tiếp, reload, quay lại, ảnh lỗi, clipboard lỗi và bài archived đều có kết quả rõ ràng. `VerifiedAt` và liên kết sự cố chỉ thêm khi dữ liệu API hỗ trợ đúng nghĩa; không lấy ngày xuất bản thay ngày xác minh.

### UX04 — Quản lý bài và ghim

- Tìm mã/tiêu đề, lọc trạng thái, lọc ghim trong toolbar thống nhất; giữ điều kiện và trang khi quay từ editor/history.
- Bảng ưu tiên mã, tiêu đề, trạng thái công khai và dấu Có bản nháp. Ảnh nhỏ là thông tin phụ.
- Mỗi hàng có Mở nháp/Soạn bản sửa/Mở bài phù hợp; menu phụ chứa lịch sử và ghim/bỏ ghim. Trạng thái ghim có chữ, không chỉ màu.
- Giữ xác nhận với thao tác phá hủy; ngăn gửi lặp, báo thành công/lỗi ngay tại ngữ cảnh.
- Sự cố vẫn là bài được ghim. Không thêm trạng thái “Đã xử lý”, tiêu đề riêng hay lịch sử sự cố.

**Mã liên quan:** `DatabaseDrafts.tsx`, `draft-api.ts` chỉ khi cần chuẩn hóa tham số UI.

**Nghiệm thu:** bài public có nháp thể hiện đồng thời hai trạng thái; chỉ public được ghim; bỏ ghim không mất bài; archive bỏ ghim, phục hồi không tự ghim. Kiểm NOTICE-AC01/02/03/05/07 qua môi trường thử.

### UX05 — Soạn bài, xem trước, xuất bản và lịch sử

- Thứ tự form: tiêu đề → mô tả lỗi → phương án xử lý → thông tin bổ sung thu gọn. Giữ thao tác upload trong đúng phần.
- Thanh thao tác dễ tiếp cận khi cuộn: Lưu nháp, Xem trước; trong xem trước có xác minh và Xuất bản. Không để thanh cố định che editor hoặc focus.
- Phân biệt Chưa lưu, Đang lưu, Đã lưu và Lưu thất bại. Hiển thị mã sau lưu lần đầu; giải thích cần lưu trước khi đính kèm, không tự thêm autosave.
- Sửa bài public có thông báo “Bạn đang sửa bản nháp; người đọc vẫn xem bản đã xuất bản”. Xem trước có nhãn Bản nháp.
- Lỗi thiếu trường đặt cạnh trường và có tổng hợp dẫn focus. Nếu API chưa có field errors, chỉ thêm validation frontend theo quy tắc đã xác nhận, server vẫn là nguồn quyết định.
- Upload có trạng thái/lỗi và thử lại theo API hiện có. Xung đột giữ nội dung đang nhập; cho xem bản server trước khi tải lại, không âm thầm ghi đè.
- Lịch sử hiển thị phiên bản, người/thời điểm; phục hồi tạo nháp và phải xuất bản riêng. Có nháp hiện tại phải xử lý rõ trước khi phục hồi.
- Lưu trữ và hủy nháp là thao tác phụ có xác nhận; phục hồi bài archived cần xác nhận riêng.

**Mã liên quan:** `DatabaseDrafts.tsx`, `DatabasePublication.tsx`, `RichEditor.tsx`, `PrivateUpload.tsx`, `MetadataFields.tsx`.

**Nghiệm thu:** ART-AC01–08/10–13 theo phần UI; nháp thiếu nội dung vẫn lưu được, xuất bản thiếu trường/tệp chưa sẵn sàng bị chặn, lỗi lưu không mất nội dung, Viewer tiếp tục đọc bản cũ đến khi publish thành công. Không thay mô hình revision.

### UX06 — Tài khoản, danh mục và kiểm tra hành trình UX

- Đọc và giữ các thay đổi đang có ở AccountsAdmin/CatalogAdmin/MetadataFields.
- Thống nhất toolbar, tìm/lọc, empty state, lỗi form, xác nhận và phản hồi thành công.
- Tài khoản giữ lựa chọn vai trò rõ ràng theo API; không tự mặc định nâng quyền. Danh mục giữ quan hệ Sản phẩm → Phân hệ, mục ngừng dùng và các cách gọi theo phạm vi.
- Cập nhật README để phân biệt chế độ Supabase đang dùng với các kịch bản mô phỏng lịch sử; không hướng dẫn dùng tài khoản demo cũ cho Supabase.
- Đi thử toàn bộ hành trình UX trước khi áp Metronic; nếu còn nhầm trạng thái hoặc không hoàn thành tác vụ thì sửa tại gói tương ứng.

**Nghiệm thu:** người thử tìm được điểm bắt đầu, hoàn thành ba tác vụ baseline mà không cần người hướng dẫn bấm hộ; ghi thời gian, số lần đi sai và câu hỏi phát sinh. Mục tiêu là giảm vướng mắc so với baseline, chưa cam kết phần trăm khi chưa đo.

### UI01 — Áp dụng Metronic sau khi luồng UX ổn định

1. Làm preview khung Demo 1 sáng và một trang tra cứu, một bảng quản trị, một editor trên component hiện có.
2. Chuẩn hóa CSS variables: nền, chữ, viền, primary, trạng thái, spacing, radius, shadow và typography. Giữ màu hiện tại; nếu cần đổi primary để khớp logo thì đề xuất riêng theo AGENTS.md trước khi đổi.
3. Khung: sidebar gọn, header/logo đúng tỷ lệ, breadcrumb, chiều rộng nội dung theo loại trang.
4. Component: Button/Input/Select, toolbar, bộ lọc, badge, menu, dialog, bảng, phân trang, skeleton, thông báo lỗi và empty state.
5. Áp cho Viewer trước, rồi Admin và đăng nhập/đổi mật khẩu. Chỉ light mode.
6. Dùng font hiện có phù hợp tiếng Việt; kiểm đủ dấu, dòng dài, bảng và nội dung Tiptap.

**Nguyên tắc tích hợp:** lấy pattern bố cục, không chép toàn bộ app/provider/router/auth hoặc package.json Metronic. Bảng quy mô nhỏ tận dụng implementation đang có; không mặc định thêm TanStack Table. Thư viện mới chỉ đề xuất khi thật cần và hỏi trước theo AGENTS.md.

**Nghiệm thu:** đồng bộ thành phần giữa các màn, hành động chính nổi bật, focus nhìn thấy, trạng thái có chữ, dialog dùng bàn phím được; không tràn ngang trang ở 1280/1440. Màn hẹp kiểm khả năng đọc và thao tác theo READ-R10, không cam kết redesign mobile đầy đủ trong đợt này.

## 5. Trình tự và mốc bàn giao

| Mốc | Gói | Bản bàn giao có thể xem |
| --- | --- | --- |
| A | UX00–UX01 | Baseline, điều hướng, tên gọi, khung trang |
| B | UX02–UX03 | Viewer: tìm → chọn → đọc → quay về; sự cố và nhánh lỗi |
| C | UX04–UX05 | Admin: tìm → sửa nháp → xem trước → xuất bản; lịch sử/phục hồi |
| D | UX06 | Tài khoản/danh mục thống nhất, báo cáo thử UX và README cập nhật |
| E | UI01 | Giao diện Metronic đã tinh chỉnh theo cẩm nang VACOM |
| F | Kiểm tra cuối | Build, bằng chứng trình duyệt, giới hạn còn lại và hướng dẫn bàn giao |

UX02 phụ thuộc khung UX01; UX03 dùng ngữ cảnh tra cứu UX02. UX05 dựa trên điều hướng và trạng thái bài UX04. UI01 thực hiện sau mốc D; không dùng việc làm đẹp để bỏ qua lỗi hoàn thành tác vụ.

Mỗi mốc là một nhóm thay đổi nhỏ có thể review/hoàn tác riêng. Không tự commit, merge hay deploy trong phạm vi lập kế hoạch. Ước lượng thời gian chỉ chốt sau UX00 vì còn phụ thuộc dữ liệu thử, API và thay đổi đang có trong workspace.

## 6. Ma trận kiểm tra và định nghĩa hoàn thành

| Nhóm | Ca bắt buộc |
| --- | --- |
| Viewer | Có/không bài ghim; tìm triệu chứng có dấu/không dấu; mã lỗi; `#123` với bộ lọc; `123`; chỉ lọc; không kết quả; lỗi và thử lại; tải thêm |
| Đọc bài | Mở trực tiếp/reload; trở lại đúng query/bộ lọc; clipboard lỗi; ảnh/tệp lỗi; bài ngừng áp dụng; mã không tồn tại và nháp cùng thông báo chung |
| Biên tập | Nháp chỉ tiêu đề; thiếu nội dung; upload lỗi; chưa lưu; lỗi lưu; xung đột; preview; publish; bản public không đổi khi lưu nháp |
| Vòng đời | Ghim/bỏ ghim; archive bài ghim; lịch sử; phục hồi thành nháp; publish phục hồi không tự ghim |
| Quyền/phiên | Menu theo vai trò; Viewer mở route Admin; hết phiên tại route sâu; đổi mật khẩu và đăng xuất; giữ cơ chế bảo vệ hiện có |
| Trình bày | 1440/1280; màn hẹp theo spec; bàn phím; focus; nội dung dài; loading/rỗng/lỗi/thành công |

- Chạy `npm run build` trong `frontend/` sau mỗi mốc có thay đổi mã. Kiểm tra liên quan theo diff; không thêm test chỉ để sao chép cấu trúc component.
- Kịch bản dữ liệu và nhánh lỗi dùng fixture cục bộ hoặc môi trường thử. Ghi rõ mock/live; không coi fixture chứng minh phân quyền server hay giao dịch DB.
- Không thao tác ghi trên dữ liệu cloud thật để kiểm tra nếu chưa có phạm vi dữ liệu thử được xác định.
- Lưu ảnh và kết quả tại `evidence/ux-ui/`, tránh thông tin khách hàng và bí mật cấu hình.
- Hoàn thành khi các ca liên quan đi được trên trình duyệt, build đạt, README khớp và không còn lỗi làm người dùng mất nội dung/nhầm bản công khai. Ca không thể kiểm phải ghi rõ, không đánh dấu đạt.

## 7. Rủi ro và cách xử lý

| Rủi ro | Cách xử lý |
| --- | --- |
| README/kế hoạch demo cũ khác spec hoặc frontend đang chạy | Chú thích trạng thái cũ, cập nhật tài liệu demo trong gói UX06; không sửa docs nghiệp vụ |
| API thiếu metadata/VerifiedAt | Ghi phụ thuộc, dùng trường thực có; không bịa hoặc gọi N+1 để bù |
| Component Metronic kéo theo nhiều dependency/provider | Tách pattern và dựng trên component hiện có, rà imports trước tích hợp |
| Đổi layout làm mất state hoặc chắn cảnh báo editor | Kiểm route, query, dirty state, preview và before-unload tại mỗi mốc |
| Workspace có thay đổi đồng thời | Đọc diff trước khi sửa, tránh ghi đè cả file, kiểm lại integration trước bàn giao |
| Spec có yêu cầu màn hẹp trong khi prototype ưu tiên desktop | Desktop 1440/1280 là trọng tâm; kiểm hẹp theo spec và ghi phần chưa đạt, không tuyên bố đã hoàn thiện mobile |

## 8. Theo dõi tiến độ

- [ ] UX00 — Đã khảo sát code/API, baseline build và dựng fixture; chưa đo baseline tác vụ với người dùng thật.
- [x] UX01 — Tên gọi, điều hướng, khung trang; đã kiểm trình duyệt.
- [x] UX02 — Trang chủ, tra cứu, sự cố và gợi ý dựa trên search hiện có; đã kiểm fixture. Prefix riêng/live API vẫn là giới hạn, không tuyên bố autocomplete đầy đủ.
- [x] UX03 — Đọc bài và quay về query/bộ lọc/trang đã tải; dùng API đọc lại nội dung.
- [x] UX04 — Quản lý bài, URL điều kiện, thao tác phụ và ghim; đã kiểm fixture.
- [x] UX05 — Đã chỉnh thứ tự form, trạng thái, validation, preview và nhánh có nháp khi phục hồi; kiểm save/conflict/publish/history bằng fixture. Backend/upload giữ implementation hiện có.
- [ ] UX06 — Đã kiểm hồi quy tài khoản/danh mục và cập nhật README; còn thử với PO/Sales/triển khai để đo hiệu quả UX.
- [x] UI01 — Đã áp khung sáng chọn lọc theo Demo 1, breadcrumb, bảng/thẻ/badge và component chung; kiểm desktop và trang chủ màn hẹp, không coi là nghiệm thu toàn bộ mobile.
- [ ] Nghiệm thu đầy đủ — Build và ba bộ fixture trình duyệt đạt; còn xác nhận cloud, dữ liệu thật, trình duyệt/thiết bị ngoài phạm vi đã thử và đánh giá người dùng.

Các checkbox đã đánh dấu thể hiện hoàn thành phần chỉnh frontend trong đợt này theo giới hạn đã ghi, không thay thế nghiệm thu toàn bộ nghiệp vụ server hoặc production.
