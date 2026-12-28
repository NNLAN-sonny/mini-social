# Đo độ trễ danh sách và xuất bản

**Trạng thái mới nhất:** đã chuyển frontend mặc định sang RPC cho đọc/ghi thuần database, sau các bước adapter và `rpc-read`. Auth admin/file vẫn Edge. Các phần baseline bên dưới mô tả thời điểm đo trước khi chuyển. Xem [SUPABASE-TRANSPORT.md](SUPABASE-TRANSPORT.md) để biết cấu hình, kiểm thử và giới hạn hiện tại; chưa commit/deploy.

## Phạm vi bản sửa

- Edge trả `Server-Timing: auth;dur=..., rpc;dur=..., edge;dur=...` cho API JSON. Auth/RPC tính từ lúc gọi upstream đến khi đọc hết body; RPC bao gồm PostgREST, SQL và chờ khóa, không phải chỉ thời gian thực thi SQL. `edge` tính đến lúc tạo response, không gồm đường mạng từ trình duyệt đến Edge, preflight hay cold start trước khi handler chạy.
- Frontend lưu tối đa 200 mẫu trong bộ nhớ. Console: `console.table(window.vacomPerformance.samples())`; xóa mẫu bằng `window.vacomPerformance.clear()`. Không ghi token, query tìm kiếm, tiêu đề hoặc nội dung bài. Không gửi telemetry đi đâu.
- Mẫu `api` đo đến khi body JSON tải xong, gồm chờ token, mạng và preflight nếu có. Các trường Auth/RPC để trống nếu Edge cũ chưa trả header; không coi trường trống là 0.
- Mẫu `ui`: `catalog-list`, `incidents-list`, `admin-list` đo từ lúc component danh sách bắt đầu effect đến sau khi dữ liệu hoặc lỗi được render qua hai requestAnimationFrame; không bao gồm đăng nhập, tải JS ban đầu hay chờ tất cả ảnh. `publish-to-article` đo từ bấm xuất bản đến render dữ liệu bài đích. Đây là thời gian UI gần đúng, không phải Web Vitals.
- Danh sách trả `coverUrl` hoặc null, ưu tiên thumbnail sẵn có. Frontend tải file khi ảnh gần vùng nhìn, dùng chung cache theo URL và hủy fetch khi không còn observer. Không gọi chi tiết từng bài chỉ để tìm ảnh. Quyền tải file giữ nguyên tại API.
- Xuất bản: sau POST thành công, xóa cache chi tiết công khai cũ, đánh dấu các cache liên quan cần làm mới và chuyển trang ngay; không chờ các refetch của màn hình cũ. Lỗi xuất bản vẫn giữ người dùng ở màn soạn.

## Áp dụng và đo thật

1. Áp migration `supabase/migrations/20261228000200_list_cover_urls.sql`, deploy Edge Function `api` và frontend mới lên môi trường cần đo. Không chạy lại reseed. Nếu frontend mới chạy trước migration, thẻ dùng ảnh minh họa/icon thay vì gọi chi tiết để tìm ảnh.
2. Đăng nhập bằng tài khoản thử nghiệm được phép xuất bản. Mở DevTools Console, xóa mẫu rồi mở danh sách; thử trang chủ, `/incidents` và `/admin/articles`. Xem số request và mẫu API/UI.
3. Thử xuất bản một bài thử đã được đồng ý; ghi mẫu POST `/publish` và `publish-to-article`. Đo riêng lần đầu và các lần sau; khoảng 10 lần mỗi tình huống rồi so sánh median/p95. Xuất bản làm thay đổi dữ liệu nên không tự dùng bài thật để benchmark.
4. Trong lúc thao tác, chạy `scripts/observe-api-locks.sql` bằng role quản trị. Lấy nhiều mẫu đồng thời với request chậm; kết quả chỉ chứng minh đang chờ khóa PostgreSQL, cần đối chiếu thêm blocker và đối tượng khóa trước khi quy cho bảng phiên. Không có dòng ở một lần lấy mẫu chưa đủ loại trừ khóa ngắn.
5. Chưa thay đổi khóa phiên, `auth/me`, region hoặc cache preflight. Chỉ tối ưu khóa phiên khi số đo thực tế chứng minh nút thắt; không bỏ kiểm tra quyền/thu hồi phiên.

## Bằng chứng cục bộ

- Toàn bộ migrations, seed và kiểm thử `list-cover-urls.sql` đạt trên PostgreSQL 18 trong database kiểm thử mới. Kiểm tra public không lấy ảnh nháp, admin lấy ảnh nháp và ảnh rejected không được chọn.
- Browser harness: `tests/ui-performance.cjs` chạy bằng Playwright `browser_run_code_unsafe` với `filename`, dùng server localhost:5173 hiện có và browser context riêng. Mọi request Supabase được chặn bằng fixture; không ghi cloud.
- Lần chạy kiểm thử: danh sách không gọi detail để tìm cover; hai thẻ cùng ảnh chỉ tải file một lần. Cố ý trì hoãn refetch editor 3.000 ms; chuyển trang và hiện bài đích trong khoảng 319 ms, trước khi refetch hoàn tất. Mẫu UI xuất bản khoảng 268 ms. Các số này là fixture có độ trễ điều khiển, **không đại diện tốc độ website thật**; Auth/RPC 20/30 ms trong harness là header giả để kiểm việc đọc số đo.
- Website đích người dùng cung cấp: `https://nnlan-sonny.github.io/mini-social/`. Đã đăng nhập và đo bản hiện đang deploy bằng tài khoản được người dùng cho phép trong `ACCOUNT.md`; không lưu thông tin đăng nhập vào báo cáo. Chưa deploy instrumentation mới nên chưa có thời gian từng bước nội bộ Edge hoặc số đo chờ khóa database.

## Baseline website thật — 2026-12-28

Đo bằng Playwright tại GitHub Pages, gọi Supabase thật, không chặn request bằng fixture. Đây là bản website trước khi áp dụng các sửa hiệu năng trong workspace. Thời gian phụ thuộc mạng và vị trí browser kiểm thử, không đại diện mọi người dùng. Không công bố p95 từ mẫu nhỏ.

| Thao tác UI/API | Số đo |
| --- | --- |
| Bấm đăng nhập đến thấy thẻ danh sách | 5.382 ms |
| Auth cấp token đăng nhập | 1.688 ms |
| `auth/me` ngay sau nhận token | 2.298 ms |
| Hai request danh sách trang chủ | 914 ms và 1.743 ms |
| Chuyển sang `/incidents` đến thấy thẻ | 1.411 ms |
| API danh sách `/incidents` | 882 ms |
| Bấm xuất bản đến URL bài đích | 2.664 ms |
| Bấm xuất bản đến thấy tiêu đề bài đích | 4.574 ms |
| POST xuất bản | 1.680 ms |
| Refetch editor sau POST, trước redirect | 910 ms |
| GET bài đích sau redirect | 1.636 ms |

Sau đăng nhập, trang chủ phát sinh thêm 7 request chi tiết để tìm ảnh bìa (khoảng 915–2.597 ms/request) và 7 request file (khoảng 2.189–3.957 ms/request). Có thêm một `auth/me` sau chuyển vào trang chủ, khoảng 2.588 ms. Các request có thể chạy đồng thời; không cộng tất cả thành thời gian tải trang.

Đo thêm 5 lượt tuần tự mỗi loại, với phiên đăng nhập hợp lệ:

| Điểm gọi từ browser | Các lần đo (ms) | Median (ms) |
| --- | --- | --- |
| Auth trực tiếp `/auth/v1/user` | 561, 347, 273, 266, 267 | 273 |
| RPC trực tiếp `mini_social_api`, GET articles | 370, 273, 271, 291, 273 | 273 |
| API danh sách qua Edge | 1.132, 749, 761, 742, 848 | 761 |

Auth/RPC trực tiếp ở bảng trên bao gồm đường mạng browser → Supabase và preflight nếu có. **Không dùng chúng thay cho `auth`/`rpc` trong Server-Timing của Edge hoặc lấy chênh lệch để kết luận chi phí SQL.** Toàn bộ response đang deploy chưa trả header `Server-Timing`.

Xuất bản dùng bài thử riêng `#1021`, tiêu đề bắt đầu `[KIỂM THỬ HIỆU NĂNG 2026-12-28]`. Bài không ghim, đã lưu trữ sau đo; không sửa bài có sẵn và không chạy reseed. Một lần xuất bản chỉ đủ xác nhận đường chờ refetch trước redirect, chưa đủ thống kê phân phối độ trễ xuất bản.

Kết luận từ baseline: xác nhận request ảnh bìa theo từng bài và khoảng chờ refetch trước redirect xuất hiện trên website thật. Chưa có bằng chứng request chờ khóa database, nên giữ nguyên khóa phiên. Cần deploy bản đo và đo lại cùng tình huống để có so sánh trước/sau.

## Kiểm tra riêng phiên đăng nhập — 2026-12-28

Tiếp tục dùng tài khoản được cho phép, không xuất bản hoặc sửa thêm bài trong lượt kiểm tra này.

- Đăng nhập lại: cấp token khoảng 1.650 ms, `auth/me` ngay sau token khoảng 1.947 ms. Sau khi vào trang chủ, ứng dụng gọi thêm `auth/me` khoảng 999 ms, song song với request danh sách.
- Tải lại trang khi token còn hiệu lực: `auth/me` khoảng 1.732 ms; từ reload đến hiện khung cẩm nang khoảng 3.016 ms, đến thấy thẻ danh sách khoảng 3.871 ms. Tổng reload còn bao gồm tải/khởi động frontend và render, không phải toàn bộ là xác thực.
- 5 lần GET `auth/me` qua Edge với phiên hợp lệ: 868, 729, 723, 743, 914 ms; median 743 ms. Có biến động theo mạng/thời điểm, mẫu nhỏ chưa đủ kết luận p95.
- Khi chuyển sang `/incidents`, lại phát sinh một `auth/me` khoảng 875 ms. Lần này chạy nền, không phải route guard chờ riêng trước khi render trang đã đăng nhập.

Đối chiếu code:

1. `supabase-transport.ts` login đã gọi `auth/me` để lấy profile/quyền trước khi báo đăng nhập thành công. `App.tsx` lại gọi `syncSession()` theo `locationPath` khi chuyển vào trang chủ, tạo lượt xác minh ngay sau đó.
2. `locationPath` gồm cả query; thay trang/bộ lọc cũng kích hoạt kiểm tra phiên. Quay lại tab gọi kiểm tra qua `visibilitychange`. `syncSession` dùng số thứ tự để bỏ kết quả cũ nhưng không gộp các request đang chạy, nên trigger gần nhau vẫn có thể tạo nhiều request mạng.
3. Khi khởi động, trạng thái `loading` chặn Routes; danh sách chỉ bắt đầu tải sau khi xác minh phiên thành công. Khi đang `ready`, kiểm tra theo URL thông thường chạy nền.
4. Theo chuỗi migrations trong repo, đường RPC `auth/me` đi qua wrapper accounts, wrapper authoring và read_v1; cả ba gọi `mini_social.caller()`. Hàm này đọc trạng thái Auth/tài khoản/phiên, khóa cùng hàng phiên và cập nhật last_seen_at. Đây là kiểm tra lặp trong cùng transaction, không đồng nghĩa tự chặn nhau hoặc đã chứng minh chờ khóa giữa request.
5. GET `auth/me` chưa có timeout mặc định ở transport. Nếu kiểm tra gặp lỗi mạng, `syncSession` chuyển sang offline; `main.tsx` xóa QueryClient khi trạng thái phiên đổi, có thể khiến lần phục hồi phải tải lại nhiều dữ liệu.

Ưu tiên tiếp theo nếu thực hiện tối ưu xác thực: tái sử dụng kết quả profile vừa nhận từ login, gộp các kiểm tra phiên đồng thời, đặt thời hạn tái kiểm tra phù hợp cho trigger URL/focus và timeout cho kiểm tra phiên. API vẫn phải kiểm quyền và thu hồi phiên ở server; không suy quyền từ localStorage để mở dữ liệu được bảo vệ. Chưa thay đổi các hành vi này trong lượt kiểm tra; chưa bỏ khóa phiên hoặc kiểm tra server.

## Đã thực hiện tối ưu xác thực trong workspace — 2026-12-28

- `session-check.ts` giữ thời điểm xác minh trong bộ nhớ 30 giây. Login/đổi mật khẩu thành công ghi nhận kết quả vừa xác minh; URL/focus dùng lại trong khoảng này. Không lưu profile làm chứng cứ đăng nhập vào localStorage.
- Các kiểm tra phiên đồng thời dùng chung một request. `syncSession()` từ xử lý 401 và `syncSession(true)` từ nút Thử lại vẫn bỏ qua TTL; nếu đã có request đang chạy thì cùng chờ request đó.
- Logout, login mới, đổi chế độ và hết phiên vô hiệu hóa kiểm tra cũ. Giữ revision guard và AbortController để kết quả cũ không khôi phục người dùng. Chặn cả tác vụ bị hủy trước khi microtask bắt đầu.
- Kiểm tra phiên có timeout 10 giây cho toàn bộ quá trình, kể cả chờ token refresh và body. Bước lấy profile sau login cũng có timeout 10 giây. Timeout/lỗi mạng chuyển sang offline, không kết luận sai mật khẩu hoặc tự coi là logout.
- Giữ cache theo tài khoản trong loading/offline/retry. Xóa cache khi đổi tài khoản, chế độ, vai trò, yêu cầu đổi mật khẩu hoặc signed-out. Khi offline, Routes vẫn bị chặn; khi reload vẫn cần xác minh server trước khi tải danh sách. Không bỏ kiểm tra quyền/phiên ở API.
- Chưa đổi SQL caller/khóa phiên, region hoặc preflight. Không có số đo lock-wait để biện minh cho thay cơ chế khóa.

Kiểm thử:

- 5 unit tests `frontend/src/features/identity/session-check.test.mjs`: TTL, force, gộp request, hủy request và cache theo quyền/tài khoản.
- Harness `tests/ui-session-check.cjs` chạy bằng Playwright filename, context riêng và chặn toàn bộ Supabase bằng fixture: login một lần auth/me; URL/focus không gọi thừa; trigger đồng thời một request; offline giữ cache và retry; timeout thực đo 10.018 ms; thay vai trò/yêu cầu đổi mật khẩu; response cũ sau logout; 401; reload kiểm tra đúng một lần. Tất cả đạt.
- Kiểm tra đọc thật từ frontend mới `http://localhost:5173` với Supabase đang deploy, dùng tài khoản được phép: Auth token 1.205 ms, auth/me sau login 962 ms; chuyển sang `/incidents` không tăng số auth/me; reload gọi đúng một auth/me, lần đo 2.242 ms. Từ bấm login đến thấy danh sách khoảng 4.300 ms. Đã logout sau thử; không tạo/sửa/xuất bản bài trong lượt này.
- Các số đo trên chỉ một lượt và origin khác baseline GitHub Pages, chưa đủ so sánh phần trăm tăng tốc. Chứng minh giảm số request, không chứng minh từng request Supabase nhanh hơn. Cần deploy và đo lặp lại cùng môi trường để có so sánh trước/sau.

Bản sửa chưa commit hoặc deploy lên GitHub Pages/Supabase. Chạy kiểm thử unit bằng `node --experimental-strip-types --test frontend/src/features/identity/session-check.test.mjs`, build bằng `npm.cmd --prefix frontend run build`.

## Kiểm tra riêng API danh sách khoảng 750 ms — 2026-12-28

Từ browser ở localhost, dùng cùng phiên hợp lệ và cùng tham số `GET articles`, `pageSize=6`, `page=1`. Gọi 5 cặp, luân phiên thứ tự Edge/RPC để giảm thiên lệch thứ tự. Chỉ đọc danh sách, đã logout sau thử.

| Đường gọi | Các lần đo (ms) | Median (ms) |
| --- | --- | --- |
| Browser → Edge API → Auth → RPC | 1.030, 728, 735, 753, 728 | 735 |
| Browser → PostgREST RPC `mini_social_api` | 367, 281, 300, 283, 278 | 283 |

Cả 10 request trả HTTP 200; RPC trả business status 200. Kết quả cùng total=12 và cùng mã/thứ tự của 6 bài trong trang. Đo gồm tải và parse JSON, không phải thời gian SQL thuần. Header Server-Timing ở Edge đang deploy vẫn chưa có; chưa tách được phần Auth/RPC nội bộ. Mẫu nhỏ chỉ chứng minh đường RPC trực tiếp có tiềm năng giảm độ trễ trong điều kiện thử, chưa đủ kết luận mức cải thiện ổn định cho mọi người dùng.

Phương án ưu tiên để triển khai tiếp: chỉ route GET danh sách bài qua RPC đã có, dùng publishable key và access token người dùng, giữ nguyên hàm SQL kiểm phiên/quyền. Không gọi trực tiếp bảng riêng, không đưa service-role key vào browser. Giữ request file/Auth admin/Storage trên đường hiện tại. Cần test thêm token hết hạn, session bị thu hồi, tài khoản bị khóa, Viewer không vào admin, bộ lọc và phân trang, error envelope và hủy request trước khi đổi transport. Lượt này chưa thay transport.

Trang chủ hiện lấy bài gần đây và bài ghim bằng hai query độc lập chạy song song, không phải cùng một request bị lặp. Nếu vẫn chậm sau đổi đường đọc, có thể cân nhắc RPC trang chủ trả hai nhóm trong một lần xác minh; không tự lọc từ 6 bài gần đây vì có thể bỏ sót bài ghim. Các index duyệt/ghim đã có; chưa có EXPLAIN trên database thật để biện minh thêm index.
