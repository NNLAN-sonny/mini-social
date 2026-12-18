# Ticket #13 · Tra cứu và bộ lọc local

Phạm vi theo [ticket #13](https://github.com/NNLAN-sonny/mini-social/issues/13), [spec 006](../docs/specs/006-search.md), spec 001, spec 008 và API contract.

## Triển khai

- GET /catalog phục vụ phiên đã đăng nhập, trả danh mục khả dụng và người xuất bản revision công khai hiện hành. DTO người xuất bản giới hạn ở ID và tên hiển thị.
- GET /search tách tra mã trực tiếp khỏi kết quả lexical. Chuẩn hóa Unicode và tiếng Việt, giữ mã và số ở đường khớp chính xác, xếp tiêu đề trước mô tả rồi phương án trong cùng mức khớp. Alias mở rộng một bước theo sản phẩm của bài; fuzzy cho phép một lần thêm, xóa hoặc thay ký tự ở từ chữ đủ dài.
- SQL ghép bộ lọc theo AND trên revision công khai hiện hành. Cận ngày Việt Nam dùng đầu ngày UTC và đầu ngày kế tiếp loại trừ. Cursor được bảo vệ bằng ASP.NET Data Protection, gắn truy vấn, bộ lọc, cỡ trang và khóa sắp xếp. Mỗi request đọc lại dữ liệu công khai. Rate limit là 30 request/phút/tài khoản.
- React dùng URL cho điều kiện tra cứu, tải thêm theo cursor và có trạng thái tải, rỗng, lỗi và thử lại. Trang cẩm nang có form để vào luồng tra cứu thật. Chế độ Demo vẫn dùng dữ liệu mô phỏng.

## Kiểm tra

| Kiểm tra | Kết quả |
| --- | --- |
| article-search.mjs với PostgreSQL 18 seed cô lập | Pass SEARCH-AC01–06, gồm bốn thời điểm quanh hai biên ngày Việt Nam, tài khoản A/B/C, cursor và 503 khi dừng PostgreSQL. |
| search-browser.cjs trên Chrome headless qua Vite | Pass đăng nhập Viewer, lọc không có từ khóa, mở bài rồi quay lại còn bộ lọc, nhận lỗi 503 mô phỏng và thử lại để thấy thẻ #123. |
| Hồi quy | article-pins, pin-browser, article-drafts, article-publication và catalog pass. Lượt chạy chung đầu tiên dùng trùng tiền tố fixture giữa hai suite; chạy lại với tiền tố riêng đã pass. |
| Build | Backend Release thành công, 0 lỗi và cảnh báo. TypeScript/Vite build thành công; Vite cảnh báo bundle chính vượt 500 kB. |

Xếp hạng chạy trong ứng dụng trên tập revision đã lọc bằng SQL, phù hợp phạm vi seed local. Chưa đo hiệu năng với dữ liệu production.
