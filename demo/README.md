# Demo kho hướng dẫn VACOM

## Chạy ứng dụng

Dùng Node.js 22.12+ trong dòng 22 LTS. Từ thư mục gốc repo, chạy:

```powershell
cd frontend
npm ci
npm run dev
```

Mở [Danh mục luồng](http://localhost:5173/demo). Để kiểm bản build, chạy `npm run build` rồi `npm run preview` trong `frontend/` và mở [bản preview](http://localhost:4173/demo).

## Luồng 1 · Viewer tra cứu và đọc hướng dẫn

1. Tại **Danh mục luồng**, chọn **Bắt đầu luồng tra cứu**. Chọn kịch bản **Có sự cố đang diễn ra** để thấy thông báo ghim trên trang kho.
2. Nhập **bấm lưu đơn cứ quay mãi**, rồi nhấn Enter hoặc **Tra cứu**. Mở bài **Không lưu được đơn hàng**, mã **123**.
3. Đối chiếu sản phẩm, phiên bản và **Mô tả lỗi**. Bấm ảnh mẫu để xem lớn. Đọc **Phương án xử lý**, tải **Mẫu ghi nhận sự cố.txt** và xem thông tin cần chuyển cho kỹ thuật ở cuối bài.
4. Bấm **Sao chép mã** hoặc **Sao chép liên kết**. Bấm **Về kết quả tra cứu** để trở lại câu tìm. Thử tải lại đường dẫn `/articles/123`.

| Nhánh | Cách bấm | Kết quả mong đợi |
| --- | --- | --- |
| Tra mã | Tìm `E101`, lọc **VACOM Hóa đơn**, sau đó nhập `#123`. Tiếp theo nhập `123` và xóa bộ lọc. | `#123` bỏ qua bộ lọc. `123` có cả lối mở bài 123 và bài mô tả mã lỗi 123. |
| Mã không truy cập được | Tìm `#124` và `#999`. Mở `/articles/125` trực tiếp. | Hai mã đầu cùng hiện thông báo thiếu bài. Bài 125 báo ngừng áp dụng và có liên kết đến bài thay thế. |
| Lỗi và thử lại | Chọn **Lỗi tìm kiếm, thử lại**, rồi tra triệu chứng. Bấm **Thử lại**. | Lỗi có mã tra soát DEMO-503. Thử lại giữ nguyên truy vấn và trả về bài 123. |
| Trạng thái rỗng và suy giảm | Tìm **bị lỗi** hoặc **hóa đơn ký rồi vẫn chờ gửi**. Đổi sang **Tìm kiếm suy giảm** và tìm `E101`. Tại trang kho, thử **Kho hướng dẫn trống** và **Không có sự cố ghim**. | Hiện gợi ý theo tình huống. Kịch bản suy giảm vẫn tra được mã lỗi. Trang kho ẩn vùng ghim khi phù hợp. |
| Công cụ demo | Đổi sang Admin, mở Quản trị, về danh mục. Bấm **Đặt lại dữ liệu**, thử **Hủy** rồi xác nhận **Đặt lại**. | Quản trị mở danh sách bài. Xác nhận đặt lại đưa về trang kho với Viewer, kịch bản và bài mẫu mặc định. |

Dữ liệu tìm khác từ, tình trạng gián đoạn và phiên Viewer/Admin được mô phỏng ngay trong trình duyệt. Ảnh minh họa và tệp tải xuống chỉ chứa dữ liệu mẫu. [Giả định của prototype](ASSUMPTIONS.md)

## Luồng 2 · Admin soạn nháp, đính kèm và xuất bản

1. Từ **Danh mục luồng**, chọn **Soạn và xuất bản hướng dẫn** → **Tạo bài**. Nhập tiêu đề rồi bấm **Lưu nháp để đính kèm** ngay dưới **Mô tả lỗi** hoặc **Phương án xử lý**. Các nút chọn ảnh và tệp sẽ bật khi bài có mã. Bài đầu tiên sau khi đặt lại có mã **128**.
2. Thử đổi sang Viewer và tra `#128`. Khi bài còn là nháp, Viewer thấy thông báo không tìm được bài có thể truy cập. Đổi lại sang Admin, vào **Quản trị** và mở nháp vừa tạo.
3. Điền **Mô tả lỗi** và **Phương án xử lý**. Mỗi dòng trong vùng bật **Danh sách bước** là một bước. Chọn **Thêm ảnh mẫu** trong phần mô tả và **Thêm tệp mẫu** trong phần phương án, rồi nhập chú thích khi tệp báo **Sẵn sàng**.
4. Bấm **Xem trước**, kiểm tra ảnh và tệp nằm đúng phần. Tích xác minh nội dung rồi bấm **Xuất bản**.
5. Đổi sang Viewer và tra lại đúng mã. Bài hiện trong kết quả, có ảnh và tệp tải xuống. Thử quay về kho để thấy bài trong danh sách gần đây.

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
2. Mở **Xem thông báo sự cố**. Trên thông báo bài 126, chọn **Sửa thông báo** và nhập phạm vi ảnh hưởng. Đổi sang Viewer rồi vào **Kho hướng dẫn** để thấy thông báo và mở đúng bài.
3. Đổi lại Admin, vào **Quản lý sự cố**, bấm **Bỏ ghim** rồi xác nhận. Bài 126 biến mất khỏi vùng ghim của Viewer. Admin vẫn thấy sự cố **Đang diễn ra**, và Viewer vẫn tra được `#126`.
4. Bấm **Ghim lại** để đưa sự cố lên trang kho. Sau đó bấm **Đã xử lý** và xác nhận. Dùng bộ lọc **Đã xử lý** để xem lần sự cố đã đóng.
5. Quay lại **Quản lý bài**, ghim lại bài 126. Trang quản lý sự cố sẽ có một lần **Đang diễn ra** mới và vẫn giữ lần **Đã xử lý** cũ.

Để kiểm tra danh sách dài, chọn **Nạp năm sự cố ghim mẫu** trên thanh công cụ, sau đó mở **Kho hướng dẫn**. Trang kho hiện ba thông báo. **Xem tất cả sự cố** mở đủ năm. Dùng **Đặt lại dữ liệu** để trở về tình huống mẫu ban đầu. Thực hiện trong cùng một tab để giữ các thay đổi vừa làm.

## Luồng 4 · Phiên bản, lưu trữ và phục hồi

1. Đặt lại dữ liệu để có bài **123** đang ghim. Từ **Danh mục luồng**, vào **Quản lý vòng đời bài**, tìm **123** rồi chọn **Soạn bản sửa**. Đổi một đoạn nội dung, thêm nhãn **Hiển thị** và bỏ tệp **Mẫu ghi nhận sự cố.txt**. Bấm **Lưu nháp**.
2. Đổi sang Viewer và tra `#123`. Viewer vẫn đọc bản cũ có tệp. Đổi lại Admin, mở nháp, **Xem trước**, xác minh nội dung rồi **Xuất bản**. Dùng cùng mã để kiểm tra nội dung, nhãn, tệp và thời điểm xác minh của bản mới.
3. Trong **Quản lý bài**, chọn **Lịch sử** của bài 123. Mở **Xem phiên bản 1** để đối chiếu tệp cũ với **phiên bản 2**. Quay về danh sách, chọn **Lưu trữ** và chọn bài **126** làm bài thay thế.
4. Đổi sang Viewer. Kiểm tra bài 123 đã rời trang kho và vùng ghim. Tra `#123`, chọn **Xem thông tin bài 123** rồi bấm **Mở bài thay thế #126**. Liên kết cũ của bài 123 hiện thông báo ngừng áp dụng cho đến khi bài được phục hồi.
5. Đổi lại Admin, vào **Lịch sử** của bài 123 → **Xem phiên bản 1** → **Khôi phục thành nháp**. Nếu có nháp, mở để xử lý hoặc chọn **Hủy bản nháp** và xác nhận trước. Bản phục hồi vẫn ở trạng thái nháp.
6. Chọn **Xem trước**, tích xác minh nội dung và xác nhận phục hồi bài đang lưu trữ, rồi bấm **Phục hồi và xuất bản**. Viewer mở lại được mã **123** với tệp của phiên bản 1. Lịch sử có thêm phiên bản 3, còn thông báo chỉ trở lại trang kho khi Admin chủ động ghim.

Thử trong cùng một tab để giữ các phiên bản và trạng thái bài vừa tạo.

## Luồng 5 · Cấp Viewer và đăng nhập mô phỏng

1. Mở [Danh mục luồng](http://localhost:5173/demo) → **Cấp quyền và đăng nhập** → **Cấp Viewer**. Nhập tên mẫu và email như `viewer01@example.test`, rồi bấm **Cấp tài khoản**.
2. Ghi lại hoặc sao chép mật khẩu tạm trước khi bấm **Thử đăng nhập từ bài #123**. Nhập email và mật khẩu tạm để đăng nhập.
3. Tại **Đổi mật khẩu lần đầu**, nhập lại mật khẩu tạm và chọn một mật khẩu mẫu mới dài 12–128 ký tự. Bấm **Đổi mật khẩu và tiếp tục**. Trang mở lại bài **123** trong cùng tab.
4. Đổi **Vai trò** sang **Admin**, vào **Quản lý Viewer**, bấm **Khóa** ở tài khoản vừa cấp và xác nhận. Đổi vai sang **Phiên Viewer đã đăng nhập** để trở lại phiên trước đó. Màn đăng nhập thông báo phiên hết hiệu lực và giữ đường dẫn bài 123.
5. Đổi lại **Admin**, mở khóa tài khoản. Khi trở lại **Phiên Viewer đã đăng nhập**, Viewer cần đăng nhập lại bằng mật khẩu mới.

| Nhánh | Cách thử | Kết quả mong đợi |
| --- | --- | --- |
| Email trùng | Cấp lại cùng email với chữ hoa/thường khác nhau. | Biểu mẫu báo email đã có tài khoản. |
| Đặt lại mật khẩu | Trong **Quản lý Viewer**, bấm **Đặt lại mật khẩu** rồi xác nhận. | Mật khẩu trước và phiên cũ mất hiệu lực. Mật khẩu tạm mới được hiển thị một lần. |
| Mất kết quả thao tác | Tích **Mô phỏng mất kết quả cấp hoặc đặt lại mật khẩu** và cấp một Viewer mới. | Tài khoản xuất hiện trong danh sách. Màn hình báo mất kết quả để Admin kiểm tra trước khi đặt lại. |
| Hết phiên hoặc nhập sai | Ở phiên Viewer, bấm **Mô phỏng hết phiên**. Tại màn đăng nhập, thử nhập sai năm lần với một email mẫu khác. | Màn đăng nhập giữ liên kết bài. Đến lần thứ năm, demo thông báo giới hạn thử. |

Các lựa chọn **Admin** và **Viewer** trên thanh công cụ là vai trò mẫu để đi nhanh qua các luồng trước. Khi kiểm tra khóa hoặc thu hồi phiên, dùng **Phiên Viewer đã đăng nhập**. Tài khoản và thông tin đăng nhập mẫu chỉ dùng trong tab hiện tại, nên hãy giữ cùng tab xuyên suốt kịch bản. [Giả định của prototype](ASSUMPTIONS.md)

## Luồng 6 · Danh mục, bộ lọc và cách gọi khác

1. Mở **Danh mục luồng** → **Danh mục và cách gọi khác** → tab **Cách gọi khác**. Bấm **Thêm cách gọi khác**, nhập **kẹt phiếu** ở ô cụm người dùng nhập, **không lưu được đơn hàng** ở ô cụm dùng để tìm và chọn phạm vi **VACOM Bán hàng**. Xem hướng ánh xạ rồi bấm **Lưu cách gọi**.
2. Đổi sang **Viewer**, mở **Kho hướng dẫn** và tra **kẹt phiếu** hoặc **ket phieu**. Lọc **VACOM Bán hàng** để thấy bài **123**. Lọc **VACOM Hóa đơn** để thấy cách gọi đang có phạm vi theo sản phẩm.
3. Đổi lại Admin và thêm ánh xạ thứ hai cho **kẹt phiếu** → **hóa đơn đã lập** trong phạm vi **VACOM Hóa đơn**. Tra lại cùng cụm từ ở cả hai bộ lọc để đối chiếu bài **123** và bài **126**. Thử thêm `#123` và `E101` để đối chiếu cách tra theo mã.
4. Tại tab **Nhãn**, đổi tên **Lưu dữ liệu** thành **Cần đối chiếu** rồi xác nhận **Ngừng sử dụng**. Viewer vẫn thấy tên mới ở bài 123 và có thể lọc bằng nhãn đó. Với vai Admin, form soạn bản sửa bài 123 vẫn hiện nhãn đang gắn kèm trạng thái ngừng sử dụng. Nhãn này không xuất hiện để chọn khi tạo bài mới.
5. Muốn kiểm tra luồng tạo mới, thêm một sản phẩm, phân hệ thuộc sản phẩm đó và một nhãn. Trong màn soạn, mở **Thông tin bổ sung** và gắn cả ba mục. Đổi sản phẩm để kiểm tra phân hệ cũ được bỏ chọn. Bài có thể xuất bản ngay cả khi bỏ trống phần thông tin bổ sung.

Giữ cùng tab khi đổi vai để giữ các danh mục, bài và cách gọi vừa tạo.
