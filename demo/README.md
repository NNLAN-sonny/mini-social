# Cập nhật frontend sau nghiệm thu tài liệu

## Chuyển kết nối Supabase sang RPC/Edge theo chức năng

Đã thực hiện các bước adapter → đọc → ghi thuần database trong workspace. Xem [SUPABASE-TRANSPORT.md](../backend-supabase/SUPABASE-TRANSPORT.md) để biết route nào đi RPC, route nào giữ Edge, cách test và rollback. Mặc định frontend là `rpc`; có thể đặt `VITE_DATA_TRANSPORT=rpc-read` hoặc `edge`, rồi khởi động lại Vite. Không cần reseed hay mở quyền bảng. Kịch bản: đăng nhập, xem danh sách/tra cứu, soạn và xuất bản bài thử, mở lại rồi lưu trữ; kiểm Network để thấy `/rest/v1/rpc/mini_social_api`. File và quản trị Auth tiếp tục `/functions/v1/api/...`. Bài thử #1023/#1024 đã được lưu trữ sau kiểm tra thật. Chưa deploy lên GitHub Pages.

## Đo và cải thiện độ trễ

Tối ưu xác thực: login không kiểm tra lại ngay khi vào trang chủ; chuyển trang/quay lại tab tái dùng kết quả trong 30 giây. Reload vẫn xác minh một lần. Kịch bản thử: login → chuyển trang → quay lại tab; thử mất mạng rồi Thử lại; kiểm tra logout/401 không giữ dữ liệu tài khoản cũ. Kiểm tra phiên timeout sau 10 giây. Harness `backend-supabase/tests/ui-session-check.cjs` đã qua kiểm thử trình duyệt với fixture; đã thử frontend mới cục bộ kết nối Supabase thật, không ghi dữ liệu. Chưa deploy bản tối ưu lên website thật.

Xem [hướng dẫn đo hiệu năng](../backend-supabase/PERFORMANCE.md) để áp migration ảnh bìa, deploy header đo Auth/RPC và đọc mẫu trên trình duyệt. Không cần reseed. Kịch bản demo: mở danh sách có/không có ảnh, kiểm request không gọi chi tiết từng bài; xuất bản bài thử và xác nhận chuyển đến bản công khai mới mà không chờ refetch màn soạn cũ. Đã đi thử bằng Playwright với API giả lập có độ trễ; số đo production và chờ khóa phiên vẫn cần kiểm tra sau deploy/đăng nhập.

## Sự cố đang diễn ra — lọc loại Báo lỗi

Áp dụng migration `backend-supabase/supabase/migrations/20261228000100_public_article_type_filter.sql` trước khi dùng frontend mới. Chạy frontend theo `RUN-LOCAL.md`.

Kịch bản: dùng dữ liệu đã phân loại trên SQL Editor, ghim các bài đã xuất bản thuộc hai loại `news` và `issue`. Trang chủ chỉ hiện bài `issue` đang ghim; bấm **Xem tất cả sự cố đang diễn ra** để mở `/incidents`, nơi hiển thị tất cả bài đã xuất bản và đang ghim, không giới hạn loại. Bỏ ghim thì bài rời mục này nhưng vẫn có trong cẩm nang. Đổi loại ở nháp chưa xuất bản không làm thay đổi danh sách công khai. Kiểm tra phân trang khi có nhiều bài phù hợp. Không cần chạy lại reseed.

Kiểm thử SQL tại `backend-supabase/supabase/tests/incident-article-filter.sql`, được gọi trong harness `test-seed-demo.ps1`. Đã kiểm SQL và build cục bộ; chưa kiểm tra bằng mắt trên trình duyệt hoặc áp dụng lên Supabase thật.

## Bài viết tự do — bước 5

Từ **Tạo bài**, chọn **Bài viết tự do** hoặc **Hai phần riêng**. Luồng tự do giữ ensureDraft theo thao tác đầu tiên; sau khi lưu có thể xem trước, kiểm tra hai phần, xuất bản, soạn bản sửa, xem lịch sử và phục hồi bằng các thao tác chung. Bài thử cục bộ có nút chuyển chủ động thành nháp mới, giữ nguyên bản gốc.

Cách chạy vẫn theo [RUN-LOCAL.md](../RUN-LOCAL.md); các bước demo đầy đủ ở [README bài viết tự do](../frontend/src/features/article-lab/README.md). Cần áp các migration freeform đến `20261225000500` trước khi dùng cloud. Build/test logic và SQL đã chạy cục bộ; UI bước 5 chưa được kiểm tra bằng mắt vì giữ yêu cầu không tự khởi chạy ứng dụng.

Bước 6 bổ sung migration `20261225000600`: tra cứu cả nội dung tự do ngoài hai phần bắt buộc, làm mới gợi ý/cursor sau publish/archive. Các kịch bản kiểm quyền, hai phiên sửa nháp, bản công khai/lịch sử và bài cũ được ghi trong README trên; bằng chứng tự động ở `backend-supabase/TEST-RESULTS.md`. Chưa kiểm UI/cloud hoặc đo tải.

- Lưu nháp từ Xem trước giữ nguyên màn xem trước, kể cả lần lưu đầu cấp mã. Không cần quay lại Xem trước mới xuất bản được. Khi lưu đang chạy, xuất bản bị khóa.
- Bài công khai chưa có nháp không báo đang sửa nháp. Bài lưu trữ có nhãn trạng thái, lời giải thích và liên kết chọn phiên bản để phục hồi; lưu trữ thành công có popup xác nhận kết quả.
- Rời trang chưa lưu, hủy nháp, tải lại sau xung đột, lưu trữ và phục hồi dùng popup modal. Esc hủy/ở lại, Tab giữ trong popup, trả focus khi đóng; lỗi lưu/xuất bản và kết quả tài khoản cũng dùng popup. Validate tại trường và trạng thái tệp vẫn nằm cạnh dữ liệu liên quan.
- Cấp tài khoản kiểm tra email đã có trước khi gửi POST; lỗi `auth_account_update_failed` được diễn đạt dễ hiểu và không mặc định là trùng email. Đây chỉ là kiểm tra hỗ trợ UX; server vẫn chịu trách nhiệm tính duy nhất và xử lý đồng thời.

Kiểm tra local bằng dữ liệu mô phỏng: chạy Vite tại `http://localhost:5173`, truyền disposable Playwright page vào hàm export của `frontend/tests/acceptance-ux.cjs` và `frontend/tests/authoring-upload.cjs`. Các fixture chặn mọi request tới Supabase; không ghi cloud. Kịch bản gồm lưu–xem trước–xuất bản (thành công/thất bại), hàng chờ tệp và upload đến muộn, popup tại 1280px/1440px, ở lại/rời trang, hủy nháp, xung đột và tải lại, lưu trữ lỗi/thử lại, phục hồi và bảo vệ nháp đã có, cấp trùng email/lỗi API/cấp thành công. Fixture tự đóng page khi hoàn tất. Ảnh và kết quả tại `evidence/ux-ui/README.md`. Đã triển khai commit `0d1ace2` lên GitHub Pages và [kiểm tra các luồng chính trên web thật](../evidence/ux-ui/deployed-0d1ace2/README.md); bài thử 1017 đã được lưu trữ.

# Demo cẩm nang VACOM

## UX tra cứu và biên tập — cập nhật 20/12/2026

Đã triển khai UX tìm kiếm dùng chung và khung sáng tham khảo Metronic Demo 1. Chi tiết phạm vi và giới hạn: [báo cáo kiểm tra](../evidence/ux-ui/README.md); [kế hoạch](UX-UI-METRONIC-PLAN.md).

Kịch bản kiểm tra trên môi trường có dữ liệu thử và tài khoản được cấp:

1. Đăng nhập. Kiểm tra tên Cẩm nang xử lý sự cố, điều hướng theo vai trò và mục Sự cố đang diễn ra. Không có bài ghim thì trang chủ ẩn vùng này.
2. Gõ triệu chứng, đợi ngắn để thấy gợi ý; dùng ↑/↓ và Enter mở bài hoặc Esc đóng. Gõ không tự thay trang/kết quả chính. Gợi ý tái dùng search hiện có, chưa bảo đảm hoàn thành từ đang gõ dở.
3. Chọn Sản phẩm/Phân hệ hoặc mở Bộ lọc nâng cao. Bấm Tra cứu mới áp dụng. Thử bỏ từng điều kiện và Xóa tất cả bộ lọc; từ khóa vẫn giữ.
4. Tra `#mã bài` hợp lệ và số thuần, đối chiếu đúng bài. Không có gợi ý hoặc gợi ý tạm nghỉ vẫn có thể bấm Tra cứu. Mã lỗi không được tự đổi sang mã gần giống.
5. Mở bài từ kết quả, đối chiếu hai phần nội dung, thông tin áp dụng, sao chép mã/liên kết. Về kết quả tra cứu giữ query/bộ lọc và đọc lại các trang đã tải; bài dài có mục lục.
6. Với Admin, tìm bài và chọn Mở nháp/Soạn bản sửa. Trở về quản lý giữ điều kiện tìm/lọc. Thao tác khác có Lịch sử và Ghim/Bỏ ghim theo trạng thái bài.
7. Nhập tiêu đề, Mô tả lỗi, Phương án xử lý; Thông tin bổ sung nằm sau nội dung, mặc định thu gọn. Lưu nháp trước khi thêm ảnh/tệp cho bài mới. Nội dung không tự lưu.
8. Thử rời trang khi chưa lưu và chọn Ở lại. Xem trước, kiểm tra phần thiếu, quay lại sửa rồi lưu. Xác minh nội dung trước Xuất bản. Khi sửa bài public, Viewer tiếp tục đọc bản đã xuất bản.
9. Mở lịch sử và thử Phục hồi thành nháp. Nếu đã có nháp, mở nháp hiện tại để xử lý; phục hồi không được ghi đè âm thầm. Lưu trữ/hủy nháp cần xác nhận.

Các nhánh lỗi mạng, xung đột lưu, giới hạn gợi ý và clipboard đã kiểm tra bằng fixture trình duyệt, không gây lỗi trên cloud thật. Fixture `backend-supabase/tests/ux-search.cjs` export hàm `run(page)` cho Playwright page, Vite local tại `http://localhost:5173`. Hai fixture hồi quy cũ tiếp tục kiểm ảnh/tệp và tài khoản/danh mục; thông số server ghi ở đầu mỗi file.

Khi nhập tiếng Việt qua bộ gõ IME, gợi ý tạm ẩn trong lúc ghép dấu và có chú thích dưới ô nhập. Enter để chốt dấu không tự submit; nút Tra cứu vẫn bấm được để tìm theo nội dung hiện tại. Khi ngừng nhập, vùng gợi ý hiển thị trạng thái chờ hoặc kết quả, không có hộp trống chỉ chứa nút Xem kết quả tra cứu.

Theo yêu cầu mới nhất, debounce gợi ý là **200 ms**. Thêm/xóa khoảng trắng đầu hoặc cuối vẫn khởi động lại lượt gợi ý, dù từ khóa gửi API đã được trim. Test `frontend/tests/search-suggestions.cjs` nhận Playwright page, chặn toàn bộ request Supabase bằng dữ liệu mô phỏng và dùng đồng hồ kiểm thử để xác nhận mốc 199/200 ms, khoảng trắng khi chờ/khi tải, cache và kết quả rỗng. Không thay đổi backend.

Nếu upload báo `database_unavailable`, tệp chưa được gắn vào bài; đây là lỗi API, không phải xác nhận tệp sai định dạng. Frontend giữ nội dung, giải phóng trạng thái đang tải để vẫn lưu nháp được và cho Thử lại/Bỏ lượt tải. Đã kiểm bằng fixture `frontend/tests/authoring-upload.cjs` trên một tab dùng riêng: tạo bài → lưu nháp → upload lỗi → thử lại thành công → lưu → xem trước → xuất bản còn tệp. Không ghi cloud; kết quả này không xác nhận lỗi database của môi trường thật đã được sửa.

### Luồng tệp hiện tại

1. Lưu nháp lần đầu thành công để có mã bài và bật chọn tệp. Nếu tạo bài đã nhận mã nhưng lưu nội dung lỗi, giữ nội dung và thử lưu lại; chưa bật upload và không tạo bài trùng.
2. Chọn, kéo thả hoặc dán tệp vào Mô tả lỗi/Phương án xử lý. Mỗi tệp có tên và trạng thái riêng: **Đang tải**, **Đang xử lý**, **Tải thất bại**, **Đã tải, chưa lưu vào bản nháp**, **Đã lưu vào bản nháp**.
3. Lưu nháp vẫn lưu nội dung và các tệp đã sẵn sàng khi còn tệp lỗi/đang xử lý. Các tệp chưa hoàn tất không bị gửi như attachmentRefs hợp lệ; vẫn hiện khi quay lại soạn hoặc Xem trước.
4. Tệp lỗi có **Thử lại / Bỏ tệp**. Tệp đang xử lý có **Kiểm tra lại / Bỏ tệp**; kiểm tra qua API trạng thái hiện có, chỉ gắn vào bài sau khi nhận `ready`. Bỏ tệp đang tải hủy lượt tải và bỏ qua phản hồi muộn; không xóa blob hoặc revision trên server.
5. Xem trước liệt kê tệp chưa hoàn tất. **Xuất bản và xác nhận đã kiểm tra bị khóa khi còn bất kỳ tệp lỗi/đang tải/đang xử lý hoặc thay đổi chưa lưu**. Hoàn tất hoặc chủ động bỏ từng tệp, lưu nháp nếu có thay đổi rồi xác minh và xuất bản.
6. Lưu bài lỗi giữ tệp đã tải để thử lưu lại, không bắt upload lại. Tệp tải xong trong lúc lưu cũng được giữ với nhãn chưa lưu, cần lưu tiếp trước khi xuất bản.

Hàng đợi tệp chưa hoàn tất chỉ giữ trong phiên màn soạn, không lưu File vào localStorage. Rời trang/tải lại có cảnh báo khi còn tệp chưa hoàn tất; xác nhận rời có thể mất hàng đợi chưa lưu. Backend, scanner và việc dọn file tạm không thay đổi trong đợt này.

Kiểm tra thiếu trường ở Xem trước sử dụng chính nội dung đang soạn, không dùng bản đã lưu cũ. Nếu nội dung đã đủ nhưng còn thay đổi chưa lưu, bấm **Lưu nháp ngay trên màn hình xem trước**, rồi xem trước/xác minh để xuất bản. Lưu nháp vẫn cho phép nội dung chưa đầy đủ; chỉ Xuất bản yêu cầu đủ ba trường và tệp hoàn tất.

## Dữ liệu Supabase hiện tại

Frontend hiện dùng Supabase; dùng tài khoản Auth đã được cấp và liên kết profile. Các tài khoản mô phỏng trong phần hướng dẫn cũ bên dưới không dùng cho Supabase. Cách chạy hiện tại xem [RUN-LOCAL.md](../RUN-LOCAL.md).

Để nạp 12 bài demo, chạy toàn bộ [seed-demo.sql](../backend-supabase/scripts/seed-demo.sql) trong Supabase SQL Editor dưới role `postgres`; script tự dùng Admin hợp lệ có sẵn. Sau đó đăng nhập, xem bài ghim, tra `luu don`/E101, thử lịch sử, nháp và bài lưu trữ theo [kịch bản seed](../backend-supabase/scripts/SEED-DEMO.md). Script chạy lại không ghi đè bài đã sửa. Đã kiểm thử SQL local; chưa đi thử giao diện với bộ seed này.

## Chạy ứng dụng

### Kiểm tra ba cải tiến UI/UX trên Supabase

1. Quản lý tài khoản → Cấp tài khoản → nhập tên/email, chọn quyền và xác nhận. Hộp thoại giữ mật khẩu tạm cùng thời hạn; sao chép hoặc chọn ô và nhấn Ctrl+C nếu clipboard bị chặn. Đóng hộp thoại sẽ bỏ mật khẩu khỏi giao diện.
2. Mở màn soạn bài → Thông tin bổ sung → Gắn nhãn → Mở quản lý nhãn ở tab mới. Link giữ base path và hash routing của GitHub Pages, mở đúng tab Nhãn. Tab mới cần đăng nhập lại vì phiên Supabase hiện chỉ lưu trong bộ nhớ của mỗi tab.
3. Mở bài công khai → Sao chép mã / Sao chép liên kết. Link có dạng `/mini-social/#/articles/<mã>`; clipboard lỗi có ô chọn để sao chép thủ công. Trang hiển thị ngày xác minh hoặc trạng thái chưa có thông tin, nhắc rà soát từ 90 ngày và liên kết mục Sự cố khi bài đang ghim. Trang lịch sử có thông báo riêng và liên kết mở bài hiện hành.

Đã build với `VITE_BASE_PATH=/mini-social/`, chạy bằng Vite preview ở `http://127.0.0.1:5175/mini-social/` và kiểm bằng trình duyệt qua fixture `backend-supabase/tests/ui-priorities.cjs` (hàm export nhận Playwright page). Đã xem ảnh ở 1440px/1280px. Phản hồi Supabase được mô phỏng; không tạo tài khoản hay đổi dữ liệu cloud khi kiểm tra.

### Giao diện được khôi phục từ worktree demo

Quản lý bài viết hiển thị bảng Ảnh / Mã bài / Tiêu đề / Trạng thái / Thao tác. Thẻ bài trên cẩm nang, bài ghim và kết quả tra cứu có ảnh đại diện. Ảnh lấy từ ảnh đính kèm đầu tiên; nếu không có hoặc tải lỗi thì hiện biểu tượng tài liệu. Trên Supabase, ảnh được tải bằng bearer session qua gateway và hiển thị bằng blob URL; Admin xem ảnh bài lưu trữ qua API revision có sẵn.

Kịch bản kiểm tra: đăng nhập → cẩm nang/bài ghim → tra cứu → quản lý bài → lọc trạng thái → ghim/bỏ ghim → mở nháp → đăng xuất. Đã chạy trên trình duyệt và xem ảnh chụp ở 1440px/1280px bằng phản hồi Supabase mô phỏng trong `backend-supabase/tests/ui-restoration.cjs`, gồm ảnh công khai, nháp, lưu trữ và ảnh lỗi. Không ghi dữ liệu cloud. Để chạy lại fixture, mở Vite tại `http://127.0.0.1:5174` và truyền Playwright page vào hàm export của file kiểm tra.

Dùng Node.js 22.12+ trong dòng 22 LTS. Từ thư mục gốc repo, chạy:

```powershell
cd frontend
npm ci
npm run dev
```

Mở [VACOM](http://localhost:5173/). Để kiểm bản dựng, chạy `npm run build` rồi `npm run preview` trong `frontend/` và mở [bản xem trước](http://localhost:4173/).

## Hướng dẫn prototype mô phỏng cũ (lịch sử)

Các mục từ đây mô tả bản mẫu cũ, không phải các route/chế độ đang chạy trên Supabase. `/demo` hiện chuyển về trang chủ; không có công cụ đổi vai/kịch bản trong ứng dụng hiện tại. Sự cố hiện tại là bài được ghim, chưa có vòng đời từng lần phát sinh hoặc thao tác Đã xử lý. Dùng phần UX và hướng dẫn Supabase phía trên để thử phiên bản hiện tại.

### Hai chế độ và tài khoản ban đầu của prototype cũ

| Vai trò | Email | Mật khẩu |
| --- | --- | --- |
| Quản trị viên | `admin@vacom.demo` | `Admin@123` |
| Người xem | `viewer@vacom.demo` | `Viewer@123` |

Nút ở góc dưới trái chuyển giữa **Giao diện** (mặc định) và **Demo**. Việc chuyển chế độ giữ trang, phiên và dữ liệu trong tab, đồng thời đưa tình huống thử về **Có sự cố đang diễn ra**. Khi tải lại, trình duyệt giữ chế độ, tài khoản mô phỏng và phiên đăng nhập còn hạn. Bài viết, bản nháp, tệp và danh mục trở về dữ liệu ban đầu. **Đăng xuất** xóa phiên đã lưu. **Đặt lại dữ liệu** ở chế độ Demo khôi phục các bài và tài khoản ban đầu, rồi đưa về đăng nhập.

### Danh sách kiểm tra theo vai trò

- [ ] **Quản trị viên trong Giao diện.** Đăng nhập, mở **Quản trị** và **Quản lý Người xem**. Kiểm tra chỉ có một Người xem ban đầu trên danh sách ban đầu. Mở màn soạn bài và kiểm tra nút chọn tệp cùng nội dung nghiệp vụ.
- [ ] **Quản trị viên trong Demo.** Bật Demo, chọn kịch bản trên thanh công cụ, mở soạn bài để kiểm tra kịch bản thao tác và nút thêm tệp mẫu. Tắt Demo ngay trên màn soạn để kiểm tra phần đang nhập vẫn còn.
- [ ] **Người xem trong Giao diện.** Đăng xuất Quản trị viên rồi đăng nhập Người xem. Tìm `#123`. Thử mở đường dẫn quản trị để kiểm tra giới hạn quyền. Khi mở đường dẫn trực tiếp bằng tab mới, đăng nhập với Người xem để nhận thông báo thiếu quyền.
- [ ] **Người xem trong Demo.** Ghim thử bằng kịch bản **Nạp năm sự cố ghim mẫu** hoặc chọn **Cẩm nang chưa có bài**. Trở về Giao diện ngay tại trang đang xem để kiểm tra kịch bản đã về bình thường và phiên vẫn còn.

Các luồng dưới đây dùng **Demo** nếu bước thử yêu cầu kịch bản, dữ liệu đính kèm mẫu hoặc **Danh mục luồng**. Khi cần đổi vai trò, dùng **Đăng xuất** rồi đăng nhập với tài khoản tương ứng trong cùng tab.

## Luồng 1 · Người xem tra cứu và đọc hướng dẫn

1. Tại **Danh mục luồng**, chọn **Bắt đầu luồng tra cứu**. Chọn kịch bản **Có sự cố đang diễn ra** để thấy thông báo ghim trên trang kho.
2. Nhập **bấm lưu đơn cứ quay mãi**, rồi nhấn Enter hoặc **Tra cứu**. Mở bài **Không lưu được đơn hàng**, mã **123**.
3. Đối chiếu sản phẩm, phiên bản và **Mô tả lỗi**. Bấm ảnh mẫu để xem lớn. Đọc **Phương án xử lý**, tải **Mẫu ghi nhận sự cố.txt** và xem thông tin cần chuyển cho kỹ thuật ở cuối bài.
4. Bấm **Sao chép mã** hoặc **Sao chép liên kết**. Bấm **Về kết quả tra cứu** để trở lại câu tìm. Thử tải lại đường dẫn `/articles/123`.

| Nhánh | Cách bấm | Kết quả mong đợi |
| --- | --- | --- |
| Tra mã | Tìm `E101`, lọc **VACOM Hóa đơn**, sau đó nhập `#123`. Tiếp theo nhập `123` và xóa bộ lọc. | `#123` bỏ qua bộ lọc. `123` có cả lối mở bài 123 và bài mô tả mã lỗi 123. |
| Mã không truy cập được | Tìm `#124` và `#999`. Mở `/articles/125` trực tiếp. | Hai mã đầu cùng hiện thông báo thiếu bài. Bài 125 báo ngừng áp dụng và có liên kết đến bài thay thế. |
| Lỗi và thử lại | Chọn **Lỗi tìm kiếm, thử lại**, rồi tra triệu chứng. Bấm **Thử lại**. | Lỗi có mã tra soát DEMO-503. Thử lại giữ nguyên truy vấn và trả về bài 123. |
| Trạng thái rỗng và suy giảm | Tìm **bị lỗi** hoặc **hóa đơn ký rồi vẫn chờ gửi**. Đổi sang **Tìm kiếm suy giảm** và tìm `E101`. Tại trang kho, thử **Cẩm nang chưa có bài** và **Không có sự cố ghim**. | Hiện gợi ý theo tình huống. Kịch bản suy giảm vẫn tra được mã lỗi. Trang kho ẩn vùng ghim khi phù hợp. |
| Công cụ demo | Đổi sang Quản trị viên, mở Quản trị, về danh mục. Bấm **Đặt lại dữ liệu**, thử **Hủy** rồi xác nhận **Đặt lại**. | Quản trị mở danh sách bài. Xác nhận đặt lại đưa về màn đăng nhập và khôi phục kịch bản, tài khoản ban đầu, bài mẫu. |

Dữ liệu tìm khác từ, tình trạng gián đoạn và phiên Người xem/Quản trị viên được mô phỏng ngay trong trình duyệt. Ảnh minh họa và tệp tải xuống chỉ chứa dữ liệu mẫu. [Giả định của bản mẫu](ASSUMPTIONS.md)

## Luồng 2 · Quản trị viên soạn nháp, đính kèm và xuất bản

1. Từ **Danh mục luồng**, chọn **Soạn và xuất bản hướng dẫn** → **Tạo bài**. Nhập tiêu đề rồi bấm **Lưu nháp để đính kèm** ngay dưới **Mô tả lỗi** hoặc **Phương án xử lý**. Các nút chọn ảnh và tệp sẽ bật khi bài có mã. Bài đầu tiên sau khi đặt lại có mã **128**.
2. Thử đổi sang Người xem và tra `#128`. Khi bài còn là nháp, Người xem thấy thông báo không tìm được bài có thể truy cập. Đổi lại sang Quản trị viên, vào **Quản trị** và mở nháp vừa tạo.
3. Điền **Mô tả lỗi** và **Phương án xử lý**. Mỗi dòng trong vùng bật **Danh sách bước** là một bước. Chọn **Thêm ảnh mẫu** trong phần mô tả và **Thêm tệp mẫu** trong phần phương án, rồi nhập chú thích khi tệp báo **Sẵn sàng**.
4. Bấm **Xem trước**, kiểm tra ảnh và tệp nằm đúng phần. Tích xác minh nội dung rồi bấm **Xuất bản**.
5. Đổi sang Người xem và tra lại đúng mã. Bài hiện trong kết quả, có ảnh và tệp tải xuống. Thử quay về kho để thấy bài trong danh sách gần đây.

| Nhánh | Cách bấm | Kết quả mong đợi |
| --- | --- | --- |
| Thiếu nội dung | Lưu nháp chỉ có tiêu đề, xem trước, tích xác minh và xuất bản. | Chỉ rõ hai phần còn thiếu nội dung. |
| Tệp đang chờ | Chọn **Tệp đang chờ kiểm tra** trong **Kịch bản thao tác**, thêm tệp mẫu, rồi thử xuất bản. Quay lại soạn và bấm **Hoàn tất kiểm tra mẫu**. | Tệp chưa sẵn sàng chặn xuất bản. Sau khi hoàn tất, tệp sẵn sàng để xuất bản. |
| Lỗi tải tệp | Chọn **Lỗi tải tệp một lần** rồi thêm tệp. Bấm **Thử tải lại** trên dòng tệp. | Cùng một dòng chuyển sang sẵn sàng sau khi thử lại. |
| Lỗi lưu hoặc xuất bản | Chọn kịch bản lỗi một lần tương ứng. Thử lại bằng **Lưu nháp** hoặc **Thử xuất bản lại**. | Nội dung đang soạn vẫn còn. Xuất bản thành công với đúng mã cũ. |
| Xung đột lưu | Mở một nháp đã có mã, sửa tiêu đề, chọn **Xung đột khi lưu nháp** rồi lưu. | Phần đang soạn vẫn còn. Mở **Xem bản đã lưu** để so sánh trước khi xác nhận tải lại. |
| Rời trang khi chưa lưu | Sửa nháp rồi bấm **Về quản lý bài**. Thử **Ở lại** và **Rời trang**. | Ở lại giữ phần vừa sửa. Rời trang chỉ giữ bản đã lưu. |
| Chỉ mục đang cập nhật | Chọn **Chỉ mục đang cập nhật** trước khi xuất bản. | Màn thành công báo đang cập nhật. Mở được bài ngay bằng mã. |

Thực hiện toàn bộ kịch bản trong cùng một tab. Tải lại trang hoặc đóng tab sẽ xóa nháp, tệp và bài phát sinh trong phiên demo.

## Luồng 3 · Ghim, bỏ ghim và đóng sự cố

1. Từ **Danh mục luồng**, chọn **Quản lý sự cố đang diễn ra**. Chọn **Đến quản lý bài**, tìm mã **126** và bấm **Ghim sự cố**. Tiêu đề và tóm tắt mặc định lấy từ bài đã xuất bản.
2. Mở **Xem thông báo sự cố**. Trên thông báo bài 126, chọn **Sửa thông báo** và nhập phạm vi ảnh hưởng. Đổi sang Người xem rồi vào **Cẩm nang xử lý sự cố** để thấy thông báo và mở đúng bài.
3. Đổi lại Quản trị viên, vào **Quản lý sự cố**, bấm **Bỏ ghim** rồi xác nhận. Bài 126 biến mất khỏi vùng ghim của Người xem. Quản trị viên vẫn thấy sự cố **Đang diễn ra**, và Người xem vẫn tra được `#126`.
4. Bấm **Ghim lại** để đưa sự cố lên trang kho. Sau đó bấm **Đã xử lý** và xác nhận. Dùng bộ lọc **Đã xử lý** để xem lần sự cố đã đóng.
5. Quay lại **Quản lý bài**, ghim lại bài 126. Trang quản lý sự cố sẽ có một lần **Đang diễn ra** mới và vẫn giữ lần **Đã xử lý** cũ.

Để kiểm tra danh sách dài, chọn **Nạp năm sự cố ghim mẫu** trên thanh công cụ, sau đó mở **Cẩm nang xử lý sự cố**. Trang kho hiện ba thông báo. **Xem tất cả sự cố** mở đủ năm. Dùng **Đặt lại dữ liệu** để trở về tình huống mẫu ban đầu. Thực hiện trong cùng một tab để giữ các thay đổi vừa làm.

## Luồng 4 · Phiên bản, lưu trữ và phục hồi

1. Đặt lại dữ liệu để có bài **123** đang ghim. Từ **Danh mục luồng**, vào **Quản lý vòng đời bài**, tìm **123** rồi chọn **Soạn bản sửa**. Đổi một đoạn nội dung, thêm nhãn **Hiển thị** và bỏ tệp **Mẫu ghi nhận sự cố.txt**. Bấm **Lưu nháp**.
2. Đổi sang Người xem và tra `#123`. Người xem vẫn đọc bản cũ có tệp. Đổi lại Quản trị viên, mở nháp, **Xem trước**, xác minh nội dung rồi **Xuất bản**. Dùng cùng mã để kiểm tra nội dung, nhãn, tệp và thời điểm xác minh của bản mới.
3. Trong **Quản lý bài**, chọn **Lịch sử** của bài 123. Mở **Xem phiên bản 1** để đối chiếu tệp cũ với **phiên bản 2**. Quay về danh sách, chọn **Lưu trữ** và chọn bài **126** làm bài thay thế.
4. Đổi sang Người xem. Kiểm tra bài 123 đã rời trang kho và vùng ghim. Tra `#123`, chọn **Xem thông tin bài 123** rồi bấm **Mở bài thay thế #126**. Liên kết cũ của bài 123 hiện thông báo ngừng áp dụng cho đến khi bài được phục hồi.
5. Đổi lại Quản trị viên, vào **Lịch sử** của bài 123 → **Xem phiên bản 1** → **Khôi phục thành nháp**. Nếu có nháp, mở để xử lý hoặc chọn **Hủy bản nháp** và xác nhận trước. Bản phục hồi vẫn ở trạng thái nháp.
6. Chọn **Xem trước**, tích xác minh nội dung và xác nhận phục hồi bài đang lưu trữ, rồi bấm **Phục hồi và xuất bản**. Người xem mở lại được mã **123** với tệp của phiên bản 1. Lịch sử có thêm phiên bản 3, còn thông báo chỉ trở lại trang kho khi Quản trị viên chủ động ghim.

Thử trong cùng một tab để giữ các phiên bản và trạng thái bài vừa tạo.

## Luồng 5 · Cấp Người xem và đăng nhập mô phỏng

1. Đăng nhập với Quản trị viên, vào **Quản lý Người xem** → **Cấp Người xem**. Nhập tên và email mới, chẳng hạn `viewer01@example.test`.
2. Sao chép mật khẩu tạm rồi đóng hộp thoại. Bật Demo, mở bài 123 với Quản trị viên và bấm **Mô phỏng hết phiên**. Tại màn đăng nhập, dùng email và mật khẩu tạm của Người xem mới.
3. Tại **Đổi mật khẩu lần đầu**, nhập lại mật khẩu tạm, nhập và xác nhận mật khẩu mới dài 12–128 ký tự. Bấm **Đổi mật khẩu và tiếp tục** để mở bài 123.
4. Thử email trùng khi cấp tài khoản. Trong Demo, thử **Mô phỏng mất kết quả cấp tài khoản** và kiểm tra danh sách. Tại đăng nhập, thử sai năm lần bằng một email mẫu khác để thấy thông báo giới hạn đăng nhập.

Khóa, mở khóa và đặt lại mật khẩu bởi Quản trị viên đã được đưa vào mục **Tính năng nâng cao** trong [kế hoạch](PLAN.md).

## Luồng 6 · Danh mục, bộ lọc và cách gọi khác

1. Mở **Danh mục luồng** → **Danh mục và cách gọi khác** → tab **Cách gọi khác**. Bấm **Thêm cách gọi khác**, nhập **kẹt phiếu** ở ô cụm người dùng nhập, **không lưu được đơn hàng** ở ô cụm dùng để tìm và chọn phạm vi **VACOM Bán hàng**. Xem hướng ánh xạ rồi bấm **Lưu cách gọi**.
2. Đổi sang **Người xem**, mở **Cẩm nang xử lý sự cố** và tra **kẹt phiếu** hoặc **ket phieu**. Lọc **VACOM Bán hàng** để thấy bài **123**. Lọc **VACOM Hóa đơn** để thấy cách gọi đang có phạm vi theo sản phẩm.
3. Đổi lại Quản trị viên và thêm ánh xạ thứ hai cho **kẹt phiếu** → **hóa đơn đã lập** trong phạm vi **VACOM Hóa đơn**. Tra lại cùng cụm từ ở cả hai bộ lọc để đối chiếu bài **123** và bài **126**. Thử thêm `#123` và `E101` để đối chiếu cách tra theo mã.
4. Tại tab **Nhãn**, đổi tên **Lưu dữ liệu** thành **Cần đối chiếu** rồi xác nhận **Ngừng sử dụng**. Người xem vẫn thấy tên mới ở bài 123 và có thể lọc bằng nhãn đó. Với vai Quản trị viên, biểu mẫu soạn bản sửa bài 123 vẫn hiện nhãn đang gắn kèm trạng thái ngừng sử dụng. Nhãn này không xuất hiện để chọn khi tạo bài mới.
5. Muốn kiểm tra luồng tạo mới, thêm một sản phẩm, phân hệ thuộc sản phẩm đó và một nhãn. Trong màn soạn, mở **Thông tin bổ sung** và gắn cả ba mục. Đổi sản phẩm để kiểm tra phân hệ cũ được bỏ chọn. Bài có thể xuất bản ngay cả khi bỏ trống phần thông tin bổ sung.

Giữ cùng tab khi đổi vai để giữ các danh mục, bài và cách gọi vừa tạo.

## Kiểm tra định dạng văn bản

1. Đăng nhập Quản trị viên, vào **Quản trị** → **Tạo bài**.
2. Nhập tiêu đề và nội dung ở hai phần. Bôi chọn chữ để thử in đậm, in nghiêng, gạch chân và kích cỡ chữ. Thử tiêu đề, danh sách, liên kết và hoàn tác.
3. **Lưu nháp**, mở lại và chọn **Xem trước**. Xác minh rồi xuất bản. Mở bài và đối chiếu định dạng.
4. Trong **Lịch sử**, xem phiên bản và thử **Khôi phục thành nháp**. Kiểm tra định dạng vẫn còn.

Chi tiết cấu trúc dữ liệu và lưu ý cho hệ thống thật nằm trong [Lưu trữ định dạng bài viết](RICH-TEXT-STORAGE.md).

### Phân loại bài viết

1. Mở Quản lý bài viết → Tạo bài, nhập tiêu đề và nội dung.
2. Chọn Loại bài viết: Tin tức, Báo lỗi hoặc Đào tạo (HDSD), rồi Lưu nháp. Có thể lưu nháp chưa phân loại.
3. Xem trước, xác minh nội dung và xuất bản. Nếu chưa chọn loại, quay lại soạn và chọn loại trước khi xuất bản.
4. Lọc Loại bài viết ở quản lý bài và tra cứu (có thể chỉ lọc loại, không nhập từ khóa).
5. Soạn bản sửa, đổi loại và lưu nháp: bài công khai vẫn giữ loại cũ. Xuất bản mới cập nhật loại.
6. Phục hồi lịch sử: nháp nhận loại của phiên bản nguồn. Bài cũ hiển thị Chưa phân loại cho đến khi bản sửa được phân loại và xuất bản.

### Danh mục và khám phá theo loại bài

- Danh mục → Loại bài viết: bấm Thêm loại bài viết, nhập tên và lưu; dùng Sửa để đổi tên. Ngừng sử dụng có bước xác nhận, sau đó có thể Dùng lại. Tên tối đa 100 ký tự và không được trùng trong danh mục.
- Khám phá → Loại bài viết: mở nhóm rồi chọn Tin tức, Báo lỗi hoặc Đào tạo (HDSD) để tra cứu bài đã xuất bản. Mục đang chọn được đánh dấu; có thể kết hợp các bộ lọc trên trang tra cứu.

### Kiểm tra vòng đời loại bài viết

1. Mở `/#/admin/catalog?tab=articleTypes`, thêm loại mới rồi kiểm tra ở dropdown khi soạn bài, bộ lọc và Khám phá.
2. Đổi tên loại: các nơi hiển thị dùng tên mới, liên kết bài giữ nguyên.
3. Tạo/lưu bài với loại đó, sau đó ngừng sử dụng loại trong Danh mục và xác nhận.
4. Bài cũ vẫn giữ loại; khi soạn bài mới dropdown chỉ cho chọn loại đang sử dụng. Bản sửa của bài đang gắn loại đã ngừng dùng vẫn giữ lựa chọn cũ.
5. Bộ lọc cho tìm lại bài theo loại ngừng dùng; dùng Dùng lại trong Danh mục để chọn loại đó cho bài mới.

### Giao diện sáng/tối

- Bấm icon mặt trăng trên header để chuyển sang Tối; bấm icon mặt trời để quay về Sáng. Không dùng dropdown hay chế độ theo hệ thống.
- Mặc định Sáng; lựa chọn được giữ khi tải lại và đồng bộ giữa các tab. Lựa chọn Theo hệ thống của bản trước được coi là Sáng.
- Dark mode dùng màu nhấn xanh lam dịu cho nút, link và mục đang chọn. Màu logo và màu nội dung do tác giả chọn được giữ.
- Kiểm tra tra cứu, Danh mục, màn soạn, dropdown, menu `/` và xem trước ở cả hai theme.
- Kiểm thử logic: `node --experimental-strip-types --test frontend/src/theme/theme.test.mjs`. Chưa kiểm tra trực quan Chrome do lỗi truy cập Computer Use trong phiên hiện tại.

Thanh tiến trình chuyển trang: mở local, chuyển giữa Cẩm nang, Sự cố và Quản lý bài viết. Thanh 2px ở mép dưới header chạy khi đổi trang, chờ kiểm tra phiên và lần tải đầu của dữ liệu đang hiển thị, rồi ẩn; ảnh bìa và tải nền không giữ thanh. Có hỗ trợ giảm chuyển động theo cài đặt hệ điều hành.


## Profile bản đầu — #34–#42

Chạy frontend theo [RUN-LOCAL.md](../RUN-LOCAL.md). Trước khi dùng với backend thật cần áp ba migration `20261231000100_profile.sql`, `20261231000200_my_questions.sql`, `20261231000300_my_articles.sql` theo thứ tự và deploy Edge Function có mapping HTTP 405. Đợt này chỉ triển khai, kiểm thử cục bộ; chưa deploy cloud hoặc GitHub Pages.

1. Đăng nhập Viewer, nhấn tên ở header, chọn **Hồ sơ cá nhân**. Email/vai trò chỉ đọc. Sửa tên rồi lưu; kiểm tra tên trên header và câu hỏi cũ. Tên rỗng hoặc trên 100 ký tự bị từ chối.
2. Mở hồ sơ trong hai tab. Lưu tab thứ nhất rồi lưu tab thứ hai. Chọn **So sánh**, thử **Dùng bản hệ thống** và **Giữ tên vừa nhập**; lựa chọn thứ hai cần bấm lưu lại. Sửa dở rồi bấm Hủy/chuyển trang/đổi mật khẩu để thử xác nhận bỏ thay đổi.
3. Chọn **Câu hỏi của tôi**, tìm kiếm/lọc trạng thái, đổi dạng lưới/danh sách và phân trang. Mở câu hỏi → từng bài phản hồi → về câu hỏi → về danh sách; đối chiếu bộ lọc, trang và vị trí. Xóa bộ lọc vẫn giữ phạm vi cá nhân.
4. Tạo câu hỏi từ danh sách đã lọc. Đăng thành công mở câu mới; lối quay lại về trang đầu Câu hỏi của tôi và bỏ điều kiện cũ. Hủy tạo giữ danh sách ban đầu.
5. Với Admin, chọn **Bài do tôi tạo**; kiểm tra bộ lọc, Mở nháp/Chỉnh sửa/Mở bài theo trạng thái, Xem bản đã đăng và Lịch sử. Quay lại giữ điều kiện. Ghim/bỏ ghim cần xác nhận ảnh hưởng Sự cố toàn công ty; màn quản lý chỉ có một nút Tạo bài.
6. Đăng xuất và đổi tài khoản để kiểm tra danh sách riêng. Khi bắt buộc đổi mật khẩu hoặc hết phiên, menu/hồ sơ bị chặn theo luồng đăng nhập hiện có.

Build, SQL, kiểm thử logic/transport và Chromium đã chạy. Kết quả và cách chạy lại tại [TEST-PROFILE.md](../backend-supabase/TEST-PROFILE.md). Đã xem ảnh 1280/1440 px. Chức năng Đã lưu thuộc đợt 2, chưa hiển thị.


### Profile — đồng bộ giao diện với trang quản lý

Hồ sơ dùng khung trang chung, tiêu đề/lề/chiều rộng giống Quản lý bài viết. Menu và Quản lý tài khoản dùng cùng component tên/email/avatar. Hồ sơ dùng FormField/Input; Email và Vai trò có nền xám và bị vô hiệu hóa. Tất cả/Của tôi dùng tab chung; Tạo câu hỏi đặt cạnh tiêu đề, nút lưới/danh sách đặt cạnh bộ lọc. Không còn stylesheet riêng cho Profile.

Thử lại các bước Profile ở trên, thêm kiểm tra tên dài và menu bằng bàn phím ở 1280/1440 px. Ảnh hiện tại tại [evidence/profile-v1](../evidence/profile-v1/). Đây là thay đổi frontend, không thêm migration Supabase.
