# Backend local

Backend dùng ASP.NET Core trên .NET 10 LTS. Frontend React chạy riêng trong `frontend/` và Vite chuyển `/api` sang backend.

## Chạy từ thư mục gốc

Mở hai terminal:

```powershell
dotnet run --project backend/MiniSocial.Api.csproj
```

```powershell
npm --prefix frontend ci
npm --prefix frontend run dev
```

Backend mặc định chạy ở `http://127.0.0.1:5080`. Khi cần đổi đích proxy, đặt `MINI_SOCIAL_API_TARGET` trong môi trường của Vite.

- `GET /health/live` trả 200 khi tiến trình đang chạy.
- `GET /health/ready` chỉ được mở trong môi trường Development. Endpoint trả 200 khi PostgreSQL chạy được truy vấn đọc `SELECT 1`, hoặc 503 khi chưa có cấu hình hay DB không truy cập được.

## Cấu hình PostgreSQL

Với URL dạng `jdbc:postgresql://<host>:<port>/<database>`, lấy host, port và tên database từ URL. Dùng username, mật khẩu và cấu hình SSL do bên hỗ trợ cấp. Nếu có tham số JDBC, đối chiếu các tham số Npgsql tương ứng tại [tài liệu chuỗi kết nối](https://www.npgsql.org/doc/connection-string-parameters.html).

Khi chạy ở môi trường Development, backend đọc `url`, `username` và `password` từ `backend/.env` nếu chưa có cấu hình `ConnectionStrings:Postgres`. Có thể dùng .NET User Secrets làm cấu hình thay thế với mẫu sau.

```text
Host=<host>;Port=<port>;Database=<database>;Username=<username>;Password=<password>
```

Nếu `postgres` là username được cấp, điền `Username=postgres`. Tên database vẫn lấy từ phần sau dấu gạch chéo cuối trong URL. Dùng PowerShell 7 để nhập chuỗi kết nối mà không hiện lên màn hình và lưu vào .NET User Secrets:

```powershell
$connection = Read-Host 'Chuỗi kết nối Npgsql' -MaskInput
@{ 'ConnectionStrings:Postgres' = $connection } |
  ConvertTo-Json -Compress |
  dotnet user-secrets set --project backend/MiniSocial.Api.csproj
Remove-Variable connection
```

Sau khi lưu, chạy lại backend và kiểm tra `http://127.0.0.1:5080/health/ready`.

## Migration và dữ liệu mẫu

Dùng PostgreSQL dành cho phát triển. Trước lần seed đầu, đặt mật khẩu mẫu từ 12–128 ký tự qua .NET User Secrets. Các tài khoản mẫu được lưu dạng hash và có cờ yêu cầu đổi mật khẩu.

```powershell
$password = Read-Host 'Mật khẩu ban đầu cho các tài khoản mẫu' -MaskInput
@{ 'Seed:Password' = $password } |
  ConvertTo-Json -Compress |
  dotnet user-secrets set --project backend/MiniSocial.Api.csproj
Remove-Variable password

dotnet run --project backend/MiniSocial.Api.csproj -- --initialize-database
dotnet run --project backend/MiniSocial.Api.csproj -- --verify-database
```

Migration EF Core đọc các câu lệnh DDL từ `Database/Initial.sql` và ghi lịch sử trong `mini_social.__EFMigrationsHistory`. Mỗi thay đổi schema sau đó cần một migration mới. Lệnh khởi tạo áp dụng migration đang chờ và tạo bộ dữ liệu mẫu trong một giao dịch riêng. Chạy lại giữ nguyên dữ liệu và mật khẩu đã đổi. Backend thông thường chỉ phục vụ HTTP.

Trong pgAdmin, refresh database rồi mở **Schemas → mini_social → Tables**. Các bảng dễ xem đầu tiên là `articles`, `article_revisions`, `users` và `products`. Bài mẫu có mã 123–130. Sequence dành cho bài tạo mới bắt đầu từ 1000. Tệp mẫu nằm ở `backend/.local-storage`, ngoài webroot.

Lệnh kiểm thử dùng PostgreSQL thật. Các thay đổi thử vào bản ghi được rollback. Sequence vẫn tiêu thụ hai mã thử như khi một giao dịch tạo bài bị hủy.

## Xác thực qua cookie

Sau khi cập nhật backend, chạy lại lệnh `--initialize-database` để áp dụng migration cho cửa sổ đăng nhập sai. Luồng React ở chế độ **Giao diện** dùng `/api/v1/auth` qua proxy Vite. Chế độ **Demo** dùng tài khoản mô phỏng trong trình duyệt.

- Phiên được tra bằng bản băm của mã cookie và cập nhật thời điểm hoạt động trong cùng truy vấn PostgreSQL. Phiên hết hạn sau 30 phút không hoạt động hoặc 8 giờ kể từ khi cấp.
- Đăng xuất thu hồi phiên hiện tại. Đổi mật khẩu thu hồi các phiên cũ và cấp cookie mới. Yêu cầu ghi dùng `X-CSRF-TOKEN`.
- Cookie đăng nhập dùng `HttpOnly` và `SameSite=Lax`. HTTPS là cấu hình mặc định cho cookie đăng nhập. Development cho phép HTTP khi máy chủ và kết nối đều ở loopback.
- Tài khoản bị khóa tạm vẫn trả lỗi thông tin đăng nhập chung `401`. Giới hạn lượt thử theo địa chỉ IP trả `429`.

Trong Development, phản hồi có mã phiên hợp lệ kèm `Server-Timing: session-db;dur=…`. Chỉ số tính từ lúc gửi câu lệnh PostgreSQL đến lúc đọc kết quả, sau khi đã lấy kết nối từ pool. Kiểm thử tích hợp dùng `node backend/tests/auth-flow.mjs` với một bản sao Viewer dành riêng cho kiểm thử. Script đọc địa chỉ backend local, email và mật khẩu thử qua `AUTH_TEST_URL`, `AUTH_TEST_LOGIN` và `AUTH_TEST_PASSWORD`. Script đổi mật khẩu và thử khóa tài khoản, nên dùng tài khoản mẫu dùng một lần.

## Quản lý tài khoản

Đăng nhập bằng tài khoản Admin đã đổi mật khẩu rồi vào **Quản lý tài khoản** hoặc `/admin/users` trên frontend. Màn hình đọc từ PostgreSQL qua `/api/v1/admin/users`, hỗ trợ tìm theo tên hoặc email, lọc trạng thái và phân trang.

- Khi **cấp mới**, mật khẩu ban đầu của Admin là `admin@123` và của Viewer là `viewer@123`. Giao diện xác nhận đã cấp tài khoản. **Đặt lại mật khẩu** sinh mật khẩu tạm ngẫu nhiên.
- Mật khẩu ban đầu có hiệu lực 24 giờ. Tài khoản phải đổi mật khẩu trước khi truy cập chức năng nghiệp vụ. Màn hình chỉ hiện mật khẩu tạm sau thao tác đặt lại. Khi chưa nhận được kết quả, giao diện tải lại danh sách để Admin kiểm tra.
- Khóa hoặc đặt lại mật khẩu sẽ thu hồi phiên trong cùng giao dịch. Mở khóa cho phép đăng nhập lại. Các thao tác quản trị đồng thời được tuần tự hóa trong PostgreSQL khi kiểm tra Admin cuối. Dùng phiên bản bản ghi để phát hiện thay đổi đã xảy ra từ khi mở màn hình.

## Tệp đính kèm trong Development

Lưu nháp để có mã bài, sau đó chọn, kéo thả hoặc dán tệp vào vùng Mô tả hoặc Phương án. Mỗi lượt upload trả 202. Khi worker xác nhận Ready, lưu nháp để ghi ref vào revision. Tệp chưa có ref tự hết hạn sau 24 giờ. API đọc lại phiên và revision hiện hành mỗi lần tải nội dung hoặc thumbnail.

Worker dùng Python 3 có Pillow trên PATH để giải mã JPEG, PNG, WebP và tạo thumbnail PNG tối đa 384 × 384. Có thể kiểm tra môi trường bằng `python -c "from PIL import Image; print(Image.__version__)"`. Blob nằm trong `.local-storage` của backend. Sao lưu thư mục này cùng PostgreSQL khi đã tạm dừng ghi để giữ blob và revision refs nhất quán.

Chạy `node backend/tests/attachments.mjs` với `TEST_API` là URL gốc của API loopback, `TEST_ADMIN`, `TEST_VIEWER`, `TEST_PASSWORD` là tài khoản seed thử nghiệm và `TEST_PREFIX` dạng `draft-check-<32 ký tự hex>`. Test tạo bài và upload hơn 100 MiB nên dùng DB và storage tạm riêng. Trong môi trường kiểm thử riêng có thể đặt `Attachments:PauseScanner` hoặc `Attachments:ScannerUnavailable` để kiểm pending và retry. Test Chrome dùng `node backend/tests/attachment-browser.cjs`, `TEST_UI` trỏ tới Vite loopback có proxy vào API thử và `PLAYWRIGHT_PATH` trỏ tới Playwright đã cài.
