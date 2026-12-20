# Kết quả triển khai UX và khung giao diện — 20/12/2026

## Sửa debounce và khoảng trắng — yêu cầu mới nhất

- Debounce **200 ms**, thay cho 220/350 ms ở các phiên trước.
- Effect gợi ý theo giá trị nhập thô `value`, đồng bộ với thao tác vô hiệu hóa request cũ. Vì vậy thêm khoảng trắng không còn làm mất lượt mới chỉ vì `trim()` cho cùng query.
- `frontend/tests/search-suggestions.cjs` đạt trên trình duyệt với request Supabase mô phỏng: chưa gọi ở 199 ms, gọi ở 200 ms; khoảng trắng trong debounce, sau kết quả cache, trong request đang chạy; kết quả rỗng kết thúc loading.
- Không sửa implementation backend, không gọi dữ liệu cloud trong kiểm tra này. Các phần dưới là lịch sử kiểm tra các đợt trước.

## Sửa trạng thái tìm kiếm khi gõ tiếng Việt

Cập nhật focus: viền focus bao quanh toàn bộ `.search-form`, input bên trong không vẽ viền thứ hai. Bấm biểu tượng/khoảng trống của thanh đưa focus vào input; các nút vẫn giữ thao tác riêng và focus bàn phím. Build và fixture UX đạt, gồm assertion focus toàn thanh. Kiểm tra với Supabase thật vẫn cần phiên đăng nhập thật, không dùng các assertion fixture này để kết luận live.

Ảnh người dùng cho thấy popup trống và nút Tra cứu bị disabled trong composition. Đã ẩn popup trong lúc ghép dấu, giữ nút submit hoạt động, chặn Enter chốt dấu khỏi submit, kết thúc composition khi blur và thêm thông báo chờ trước request debounce. Test UX hiện chạy tại localhost:5173, bổ sung kiểm IME không request/không submit bằng Enter, popup đóng, nút bật, bấm Tra cứu tìm đúng nội dung hiện tại; toàn bộ fixture và build đạt. Ảnh `search-ime-composing.png` là dữ liệu mô phỏng.

## Sửa lỗi địa chỉ đăng nhập sau bàn giao

- Link kiểm thử trước ở `127.0.0.1:5177` chưa thuộc CORS allowlist cloud. Kiểm tra OPTIONS thật: 5177 trả 403 không có allow-origin; `localhost:5173` trả 204. Trình duyệt đã xác nhận đọc được OPTIONS trên origin 5173.
- Đã mở frontend tại **http://localhost:5173/** và đặt Vite `port:5173, strictPort:true` để không âm thầm chuyển origin khi cổng bận.
- Thông báo phân biệt lỗi kết nối Auth, lỗi kết nối ứng dụng sau Auth và email/mật khẩu không hợp lệ. Khi bước hồ sơ thất bại, phiên vẫn bị xóa; không bỏ qua quyền/đăng nhập.
- 13 test transport đạt, gồm ba ca bổ sung về lỗi kết nối. Fixture trình duyệt `login-connection.cjs` đạt cả ba nhánh thông báo; không thử credential thật trên cloud. Build đạt.
- Chưa xác nhận tài khoản/mật khẩu thật hoặc dữ liệu nghiệp vụ cloud. Các kết quả fixture UX bên dưới không được hiểu là kiểm chứng đăng nhập cloud.

## Thay đổi đã thực hiện

- Tên ứng dụng, document title, nhóm Cẩm nang/Quản trị, điểm vào Sự cố và breadcrumb. Skip link dùng được với hash router.
- Một panel tìm kiếm cho trang chủ/kết quả; Sản phẩm/Phân hệ cơ bản, bộ lọc nâng cao thu gọn, chip xóa điều kiện, submit rõ ràng.
- Combobox gợi ý tối đa 5 bài, ưu tiên mã trực tiếp, loại trùng; debounce 350 ms, composition tiếng Việt, bàn phím, abort/generation guard, cache bộ nhớ 15 giây và budget gợi ý 10/60 giây với khoảng cách tối thiểu 3 giây. Cache/budget reset theo phiên; 429 dừng tự gọi và không chặn submit chủ động.
- Trang chủ vẫn có thể tra cứu khi danh sách bài lỗi. Vùng sự cố ẩn khi không có ghim; các phần đọc có nút thử lại.
- Thẻ bài có metadata API trả về; bài chi tiết có ngày xác minh, phiên bản chưa xác định, sao chép và mục lục khi dài. Tận dụng các chức năng đã có trước đợt này.
- Về kết quả giữ query/bộ lọc/số trang đã tải và cố gắng phục hồi vị trí cuộn. Chỉ giữ số trang/ngữ cảnh trong history state; nội dung được đọc mới từ API. Phục hồi tối đa 10 trang để giới hạn request; 409 có thể bắt đầu lại từ trang đầu.
- Quản lý bài lưu điều kiện trên URL; thao tác chính theo nháp, menu phụ cho lịch sử/ghim. Editor ưu tiên ba trường bắt buộc, metadata sau nội dung, trạng thái nháp/công khai rõ, thanh lưu/xem trước dễ tiếp cận, validation khi xem trước. Không thêm autosave.
- Preview chặn publish thiếu trường, reset xác minh khi sửa; lịch sử xử lý rõ trường hợp đã có nháp trước khi phục hồi.
- Khung sáng theo pattern Demo 1: sidebar, breadcrumb, bảng/toolbar/badge, thẻ bài và khoảng đọc. Dùng React/component hiện tại, giữ màu và logo; không thêm dependency/provider/Auth Metronic.

## Kiểm tra đã đạt

1. `npm run build` tại frontend: TypeScript và Vite đạt. Cảnh báo bundle lớn hơn 500 kB có từ baseline, không phải lỗi build.
2. `ux-search.cjs`: gợi ý, composition, phản hồi cũ, 429, Esc/mũi tên/Enter, query và bộ lọc chỉ áp dụng khi submit; mã bài; không kết quả; lỗi/thử lại; quay lại và khôi phục trang tải thêm bằng request mới.
3. Cùng fixture: nháp/công khai, preview, xác minh trước publish, gửi publish một lần, giữ nội dung khi rời trang/lưu lỗi/xung đột, tải lại nháp có xác nhận, nháp thiếu tiêu đề không publish, ghim/bỏ ghim, lịch sử, hủy lưu trữ không ghi và phục hồi gặp nháp hiện hữu.
4. `ui-restoration.cjs`: ảnh công khai/nháp/lưu trữ, ảnh lỗi và fallback, bảng quản trị, ghim/lọc, mở editor, logout dọn ảnh và request tải tệp có bearer. Chạy với origin đổi từ 5174 sang Vite kiểm thử 5177.
5. `ui-priorities.cjs`: tài khoản, mật khẩu tạm, clipboard thành công/fallback, đóng dialog xóa mật khẩu khỏi UI, tab nhãn mới, ngày xác minh/cần rà lại, trạng thái ghim, bản lịch sử. Chạy bản build riêng có base `/mini-social/`, origin đổi từ 5175 sang 5187.
6. Đã xem ảnh chụp trang chủ, gợi ý và quản trị; kiểm document không tràn ngang ở 1440/1280 và trang chủ 390. Không coi kiểm trang chủ 390 là nghiệm thu toàn bộ mobile.

Các fixture chặn lưu lượng Supabase và dùng tài khoản/dữ liệu giả; không chạy mutation cloud. Kiểm UI không thay thế kiểm phân quyền server, transaction hoặc rate limiter thật. Test hồi quy đã điều chỉnh selector theo tên Sự cố mới và menu phụ.

## Giới hạn còn lại

- API hiện tại chưa có autocomplete tiền tố riêng; dropdown chỉ gợi ý bài khớp search hiện có. Cần dữ liệu/thử người dùng để quyết định có cần backend prefix hay không.
- Chưa xác minh API/migration trên cloud và giới hạn thực tế giữa nhiều tab. Client budget không cam kết tránh mọi 429.
- Chưa đo thời gian tác vụ trước/sau với Sales/triển khai hoặc thử PO; không tuyên bố đạt một tỷ lệ cải thiện UX.
- Chưa nghiệm thu toàn bộ ma trận nghiệp vụ server/tệp, nhiều trình duyệt hoặc toàn bộ màn mobile. Tính năng upload/Auth/DB giữ implementation hiện có.
- Khung Metronic là tích hợp pattern chọn lọc, không chuyển cả ứng dụng sang template Metronic. Ngân sách, hạ tầng và cấu hình production ngoài phạm vi.

## Bằng chứng hình ảnh

- `ux-home-1440.png`, `ux-home-1280.png`, `ux-home-390.png`
- `ux-suggestions-1440.png`
- `ui-admin-1280.png`, `ux-editor-1440.png`, `ux-history-1440.png`

Ảnh hồi quy tài khoản/chi tiết và ảnh bảng nhiều dữ liệu nằm trong `.playwright-mcp/` theo các test cũ. Tất cả ảnh trong đợt kiểm này dùng fixture.
