# Hướng dẫn sử dụng Cẩm nang xử lý sự cố VACOM

**Dành cho:** Admin và Viewer mới sử dụng web.  
**Bản nghiệm thu:** GitHub Pages, ngày 20/12/2026, trên trình duyệt desktop.  
**Phạm vi:** thao tác người dùng; không hướng dẫn triển khai hay sửa hệ thống.

**Cập nhật sau nghiệm thu:** đã sửa frontend cho UX-01 và NT-01/02/03, bổ sung popup xác nhận/thông báo; commit `0d1ace2` đã triển khai lên GitHub Pages và [kiểm tra các luồng chính trên web thật](../evidence/ux-ui/deployed-0d1ace2/README.md). Bộ ảnh nghiệm thu ban đầu, ảnh mô phỏng local và 10 ảnh web thật sau deploy được tách rõ. Các nhánh lỗi chưa tái hiện trên dịch vụ thật vẫn ghi giới hạn trong báo cáo.

## Thông tin truy cập và tài khoản test

- **Trang web:** [Cẩm nang xử lý sự cố VACOM](https://nnlan-sonny.github.io/mini-social/#/).
- **Đăng nhập:** [Mở màn đăng nhập](https://nnlan-sonny.github.io/mini-social/#/login).
- **URL được cung cấp khi nghiệm thu:** [Đăng nhập với thông báo hết phiên](https://nnlan-sonny.github.io/mini-social/#/login?next=%2F&expired=1).

| Vai trò | Email | Mật khẩu test |
| --- | --- | --- |
| Admin | `admin@example.com` | `vacom@123` |
| Viewer | `viewer@gmail.com` | `vacom@123456` |

Các tài khoản trên do chủ dự án cung cấp cho bản test. Không dùng chúng làm tài khoản cá nhân. Mật khẩu tạm sinh ra trong quá trình cấp tài khoản đã được che trong ảnh.

URL có `expired=1` sẽ hiển thị thông báo **“Phiên không còn hiệu lực. Hãy đăng nhập lại để tiếp tục.”** Thông báo đó tự nó không chứng minh mật khẩu sai. Khi truy cập thông thường, dùng liên kết trang web hoặc đăng nhập ở trên.

## Mục lục

1. [Tổng quan sản phẩm và luồng tính năng](#1-tổng-quan-sản-phẩm-và-luồng-tính-năng)
2. [Bắt đầu sử dụng](#2-bắt-đầu-sử-dụng)
3. [Admin: tạo và xuất bản bài viết](#3-admin-tạo-và-xuất-bản-bài-viết)
4. [Viewer: tìm kiếm và đọc bài viết](#4-viewer-tìm-kiếm-và-đọc-bài-viết)
5. [Admin: quản lý vòng đời bài viết](#5-admin-quản-lý-vòng-đời-bài-viết)
6. [Quản trị bổ trợ: tài khoản và danh mục](#6-quản-trị-bổ-trợ-tài-khoản-và-danh-mục)
7. [Trạng thái và lỗi thường gặp](#7-trạng-thái-và-lỗi-thường-gặp)
8. [Ghi nhận nghiệm thu và giới hạn kiểm tra](#8-ghi-nhận-nghiệm-thu-và-giới-hạn-kiểm-tra)

## 1. Tổng quan sản phẩm và luồng tính năng

### 1.1. Sản phẩm giải quyết việc gì?

Cẩm nang giúp nhân sự tra hướng dẫn xử lý theo **triệu chứng, mã lỗi hoặc mã bài**. Mỗi bài trình bày hai phần chính: **Mô tả lỗi** để nhận biết tình huống và **Phương án xử lý** để thực hiện, kiểm tra kết quả hoặc chuyển kỹ thuật.

Ưu tiên sử dụng:

1. **Admin đưa hướng dẫn đã kiểm tra vào kho:** tạo bài → lưu nháp → xem trước → xác minh → xuất bản.
2. **Viewer tìm đúng hướng dẫn:** tìm kiếm → đối chiếu điều kiện áp dụng → đọc và xử lý → liên hệ kỹ thuật nếu chưa giải quyết được.

Đây là kho tri thức dùng lại cho nhiều lần gặp lỗi. Một bài không phải phiếu theo dõi riêng cho từng khách hàng hay từng lần phát sinh.

### 1.2. Hai vai trò

| Công việc | Viewer | Admin |
| --- | --- | --- |
| Tìm và đọc bài đã xuất bản, xem mục Sự cố, tải tệp được phép | Có | Có |
| Soạn, lưu nháp, xem trước, xuất bản | Không | Có |
| Sửa bài, xem lịch sử, phục hồi phiên bản, lưu trữ | Không | Có |
| Ghim và bỏ ghim | Không | Có |
| Cấp/quản lý tài khoản, quản lý danh mục | Không | Có |

Viewer không thấy nhóm menu **Quản trị**. Nếu tự mở đường dẫn quản trị, web hiển thị **“Bạn không có quyền truy cập”**; dùng **Về cẩm nang** để quay lại. [Ảnh minh họa giới hạn quyền](images/huong-dan/17-viewer-khong-co-quyen.png).

### 1.3. Vòng đời nội dung

```text
Bài mới → Bản nháp → Xem trước và kiểm tra → Xuất bản → Viewer tra cứu
                           ↑                    │
                           └── Tạo bản sửa ──────┘

Bài đã xuất bản → Lưu trữ → Thông báo ngừng áp dụng, có thể dẫn đến bài thay thế
                         → Phục hồi phiên bản thành nháp → Kiểm tra → Xuất bản lại

Ghim / Bỏ ghim: thao tác riêng trên bài đã xuất bản, không thay thế vòng đời trên.
```

**Mã bài** do hệ thống cấp khi tạo nháp lần đầu. Mã giữ nguyên qua các lần sửa, xuất bản, ghim, lưu trữ và phục hồi. Không nhầm mã bài với mã lỗi của sản phẩm hoặc số phiên bản nội dung.

### 1.4. Hiện tại và khả năng nâng cao về sau

| Đang có trên bản web nghiệm thu | Có thể cân nhắc về sau, chưa phải chức năng hiện tại |
| --- | --- |
| Tạo bài, nháp, ảnh/tệp, xem trước, xác minh, xuất bản | Tự lưu nháp; “Lưu và xuất bản” để giảm thao tác |
| Tra cứu, gợi ý khi gõ, mã bài, bộ lọc, lịch sử tìm gần đây | Tìm theo ý nghĩa, gợi ý bằng AI sau khi đánh giá dữ liệu thật |
| Ghim/bỏ ghim bài trong mục Sự cố | Theo dõi từng lần phát sinh, người xử lý và kết quả xử lý |
| Lịch sử phiên bản, lưu trữ, bài thay thế, phục hồi | Nhắc rà soát nội dung; báo cáo sử dụng và chất lượng hướng dẫn |
| Tài khoản Admin/Viewer và danh mục | SSO; yêu cầu hỗ trợ, phản hồi hữu ích hoặc tích hợp ticket |

Chưa có luồng Viewer gửi yêu cầu hỗ trợ, bình luận hoặc chat trong cẩm nang. Khi chưa xử lý được, tiếp tục dùng kênh liên hệ hiện tại của công ty.

## 2. Bắt đầu sử dụng

### 2.1. Đăng nhập

1. Mở [trang đăng nhập](https://nnlan-sonny.github.io/mini-social/#/login).
2. Nhập **Email** và **Mật khẩu** của vai trò muốn kiểm tra.
3. Bấm **Đăng nhập** một lần. Nút chuyển thành **Đang đăng nhập…** trong khi chờ.
4. Đăng nhập thành công sẽ mở cẩm nang hoặc trở lại trang bạn đã định mở.
5. Nếu được chuyển đến **Đổi mật khẩu lần đầu**, thực hiện theo [mục 6.3](#63-người-được-cấp-đăng-nhập-lần-đầu).

![Màn đăng nhập với hai trường Email và Mật khẩu](images/huong-dan/01-dang-nhap.png)

### 2.2. Nhận biết bố cục

| Vị trí | Thành phần | Cách dùng |
| --- | --- | --- |
| Header | Logo VACOM và tên cẩm nang | Về trang chủ |
| Header, khi đã đăng nhập | **Đổi mật khẩu**, **Đăng xuất** | Quản lý phiên của chính bạn |
| Menu trái | **Cẩm nang xử lý sự cố** | Tìm bài, xem bài cập nhật gần đây |
| Menu trái | **Sự cố đang diễn ra** | Xem danh sách bài đang được ghim |
| Menu trái của Admin | **Quản lý bài viết** | Tạo, sửa và quản lý bài |
| Menu trái của Admin | **Quản lý tài khoản**, **Danh mục** | Cấp tài khoản và cấu hình dữ liệu phân loại |
| Phía trên nội dung | Đường dẫn trang; nút **Về…** hoặc **Quay lại** | Trở về đúng khu vực trước đó |

![Trang chủ của Viewer; menu không có nhóm Quản trị](images/huong-dan/11-trang-chu-viewer.png)

Admin có thêm nhóm menu Quản trị. [Xem ảnh trang chủ Admin](images/huong-dan/02-trang-chu-admin.png).

### 2.3. Đăng xuất, hết phiên và đổi vai khi test

- Bấm **Đăng xuất** ở header. Nếu đang soạn chưa lưu, đọc cảnh báo trước khi xác nhận; chọn **Ở lại** để lưu phần đang làm.
- Muốn test vai trò khác trong cùng cửa sổ: đăng xuất rồi đăng nhập lại bằng tài khoản tương ứng. Không có nút đổi vai trò demo trong bản web hiện tại.
- Khi phiên không còn hiệu lực, đăng nhập lại. Nếu mở liên kết bài từ trước, hệ thống có thể đưa bạn trở lại bài sau khi đăng nhập.
- **Đổi mật khẩu** mở form nhập mật khẩu hiện tại, mật khẩu mới và nhập lại mật khẩu mới. Quy tắc mật khẩu ở [mục 6.3](#63-người-được-cấp-đăng-nhập-lần-đầu).

[Ảnh thông báo hết phiên](images/huong-dan/43-het-phien.png). Trong nghiệm thu, ảnh này được chụp bằng URL có `expired=1`, không phải bằng cách chờ phiên tự hết hạn.

## 3. Admin: tạo và xuất bản bài viết

**Kết quả cần đạt:** Viewer tìm được bài đã xuất bản và mở được ảnh/tệp của bài.

Ví dụ trong ảnh dùng bài **1016**, có tiền tố **[NGHIỆM THU HDSD]**. Đây là dữ liệu minh họa thao tác, không phải hướng dẫn nghiệp vụ đã được công ty xác nhận. Sau nghiệm thu, bài đã được lưu trữ; khi tự thực hành, tạo bài riêng và dùng mã hệ thống cấp cho bạn.

### 3.1. Mở màn tạo bài

1. Đăng nhập Admin.
2. Chọn **Quản lý bài viết** ở menu trái.
3. Bấm **Tạo bài** ở góc phải tiêu đề.

![Danh sách quản lý bài với nút Tạo bài, tìm kiếm và bộ lọc](images/huong-dan/03-quan-ly-bai.png)

Danh sách có **Ảnh, Mã bài, Tiêu đề, Trạng thái, Thao tác**. Ô **Tìm mã hoặc tiêu đề** dùng để tìm bài trong quản trị; khác với ô tra cứu nội dung của Viewer. Bộ lọc **Trạng thái** gồm Bản nháp/Đã xuất bản/Đã lưu trữ; bộ lọc **Ghim** gồm Đã ghim/Chưa ghim. Chọn **Tất cả** để bỏ giới hạn của từng bộ lọc.

### 3.2. Nhập nội dung chính

| Trường | Nên nhập gì? | Yêu cầu khi xuất bản |
| --- | --- | --- |
| **Tiêu đề** | Triệu chứng rõ, giúp người khác nhận ra tình huống | Có nội dung |
| **Mô tả lỗi** | Hiện tượng, thao tác gây lỗi, thông báo/mã lỗi và điều kiện áp dụng | Có chữ thực, không chỉ có ảnh/tệp |
| **Phương án xử lý** | Các bước làm, cách kiểm tra kết quả và khi nào chuyển kỹ thuật | Có chữ thực, không chỉ có ảnh/tệp |

Không cần điền đủ cả ba trường mới được **Lưu nháp**. Các trường này phải đủ khi **Xuất bản**. Không chép nguyên câu gợi ý của form như nội dung đã hoàn chỉnh.

![Màn soạn bài với Tiêu đề, Mô tả lỗi và Phương án xử lý](images/huong-dan/04-tao-bai.png)

**Thanh định dạng** có riêng cho hai phần nội dung. Bấm trong đúng phần, bôi chọn chữ nếu cần, rồi dùng:

| Công cụ | Tác dụng |
| --- | --- |
| **In đậm / In nghiêng / Gạch chân** | Nhấn mạnh chữ đang chọn hoặc chữ nhập tiếp |
| **Kiểu đoạn** | Chọn Đoạn thường, Tiêu đề mục hoặc Tiêu đề phụ |
| **Kích cỡ chữ** | Nhỏ, Bình thường hoặc Lớn |
| **Danh sách dấu đầu dòng** | Liệt kê thông tin không cần thứ tự |
| **Danh sách bước** | Trình bày các bước theo thứ tự |
| **Chèn liên kết** | Nhập địa chỉ rồi bấm **Áp dụng**; **Gỡ liên kết** bỏ liên kết khỏi đoạn đang chọn; **Hủy** đóng vùng nhập |
| **Hoàn tác / Làm lại** | Lùi hoặc thực hiện lại thay đổi trong editor; nút mờ khi không có thao tác tương ứng |

Liên kết chấp nhận địa chỉ `http`, `https` hoặc `mailto`. Với phương án xử lý, nên dùng danh sách bước và viết rõ kết quả cần kiểm tra sau thao tác.

### 3.3. Thêm thông tin bổ sung nếu biết

Mở **Thông tin bổ sung**. Đây là phần tùy chọn, giúp phân loại và tra cứu; bỏ trống không ngăn xuất bản.

| Trường/nút | Cách dùng |
| --- | --- |
| **Sản phẩm** | Chọn sản phẩm liên quan; Chưa chọn nghĩa là chưa phân loại |
| **Phân hệ** | Chọn trong sản phẩm vừa chọn; đổi sản phẩm cần kiểm tra/chọn lại phân hệ |
| **Phiên bản áp dụng** | Ghi điều kiện phiên bản bằng văn bản; không phải bộ lọc tương thích tự động |
| **Mã lỗi** | Mỗi dòng một mã, ví dụ `E101`; không nhập mã bài vào đây |
| **Cách gọi của bài** | Mỗi dòng một cách diễn đạt người dùng hay tìm |
| **Gắn nhãn** | Mở bộ chọn, dùng Tìm nhãn và tích các nhãn; tối đa 10 nhãn theo form hiện tại |
| Nhãn đã gắn và dấu **×** | Bỏ nhãn khỏi bài đang soạn |
| **Mở quản lý nhãn ở tab mới** | Mở nơi thêm/sửa nhãn; quay lại màn soạn để tiếp tục |

![Thông tin bổ sung và bộ chọn nhãn](images/huong-dan/05-thong-tin-bo-sung.png)

### 3.4. Lưu nháp lần đầu để nhận mã

1. Bấm **Lưu nháp**, hoặc **Lưu nháp để thêm ảnh/tệp** dưới một phần nội dung.
2. Chờ thông báo **Đã lưu nháp** và tiêu đề **Soạn bài [mã]**.
3. Nút **Thêm ảnh hoặc tệp** được mở cho cả Mô tả lỗi và Phương án xử lý.

Trước lần lưu đầu tiên, bài chưa có mã nên chưa thêm ảnh/tệp được. Nháp chưa xuất bản không phải hướng dẫn công khai để Viewer tra cứu.

**Web không tự lưu nội dung.** Thông báo **Có thay đổi chưa lưu** nhắc bạn cần bấm Lưu nháp. Xem trước không thay thế việc lưu.

### 3.5. Thêm ảnh và tệp vào đúng phần

1. Sau khi bài có mã, bấm **Thêm ảnh hoặc tệp** dưới phần cần đính kèm.
2. Chọn một hoặc nhiều tệp từ máy.
3. Theo dõi trạng thái của từng tệp.
4. Khi tệp báo **Đã tải, chưa lưu vào bản nháp**, bấm **Lưu nháp** để lưu liên kết tệp vào bài.
5. Kiểm tra trạng thái chuyển thành **Đã lưu vào bản nháp**.

Form hiện tại hỗ trợ **PDF, DOCX, TXT, JPG/JPEG, PNG, WEBP**, tối đa **20 MiB/tệp**; không nhận tệp rỗng. Máy chủ còn kiểm tra tính hợp lệ của tệp. Không đổi đuôi tệp để lách loại được hỗ trợ.

Form cũng hỗ trợ kéo/thả hoặc dán tệp vào vùng soạn tương ứng. Nghiệm thu lần này kiểm tra bằng chọn tệp; chưa kiểm tra riêng kéo/thả và clipboard từ các ứng dụng khác.

| Trạng thái tệp | Ý nghĩa | Việc cần làm |
| --- | --- | --- |
| **Đang tải…** | Đang gửi tệp lên dịch vụ | Chờ; có thể Bỏ tệp nếu không muốn tiếp tục |
| **Đang xử lý** | Đã nhận tệp nhưng chưa sẵn sàng gắn vào nháp | Chờ rồi bấm **Kiểm tra lại**, hoặc Bỏ tệp |
| **Đang kiểm tra…** | Đang yêu cầu cập nhật trạng thái | Chờ kết quả |
| **Tải thất bại: …** | Tệp chưa được gắn vào bài | Đọc nguyên nhân, **Thử lại** hoặc **Bỏ tệp** |
| **Đã tải, chưa lưu vào bản nháp** | Tệp sẵn sàng nhưng liên kết mới chưa được lưu | Bấm **Lưu nháp** |
| **Đã lưu vào bản nháp** | Liên kết tệp đã lưu trong nháp | Kiểm tra ở Xem trước; vẫn cần xuất bản để Viewer sử dụng |

[Ảnh tệp đang tải](images/huong-dan/06-tep-dang-tai.png).

![Tệp đã tải thành công nhưng còn cần lưu nháp](images/huong-dan/07-tep-chua-luu.png)

**Thử lại** gửi lại tệp lỗi. **Kiểm tra lại** hỏi trạng thái tệp đã được máy chủ nhận; không tự chuyển sang sẵn sàng chỉ vì người dùng bấm nút. **Bỏ tệp** loại tệp khỏi phần đang soạn/hàng chờ; với tệp đã gắn, cần lưu nháp để lưu thay đổi. Thao tác này không có nghĩa là xóa tệp khỏi các phiên bản lịch sử.

Tệp lỗi hoặc đang xử lý **không chặn lưu nội dung nháp**, nhưng **chặn xuất bản**. Lưu nháp không biến các tệp này thành tệp đã lưu. Hàng chờ chưa hoàn tất chỉ được giữ trong phiên soạn hiện tại; trước khi tải lại/đóng trang, xử lý hoặc bỏ tệp và lưu phần nội dung cần giữ.

![Tệp sai loại, nút Thử lại/Bỏ tệp và thông báo chặn xuất bản](images/huong-dan/08-tep-loi-chan-xuat-ban.png)

Ảnh trên là lỗi kiểm tra loại tệp CSV tại frontend, không phải lỗi mất kết nối hay lỗi giả lập từ máy chủ.

### 3.6. Xem trước, kiểm tra và xuất bản

1. Bấm **Lưu nháp** sau khi hoàn tất nội dung và tệp.
2. Bấm **Xem trước**.
3. Đọc lại tiêu đề, điều kiện áp dụng, Mô tả lỗi, Phương án xử lý và vị trí ảnh/tệp.
4. Nếu cần sửa, bấm **Quay lại soạn**, sửa và lưu lại.
5. Nếu Xem trước báo nội dung/tệp mới chưa lưu, bấm **Lưu nháp** ngay tại đó. **Sau khi lưu thành công, vẫn ở Xem trước** để kiểm tra và xuất bản; không cần mở lại. Khi lưu đang chạy, nút Xuất bản bị khóa.
6. Ở **Kiểm tra trước khi xuất bản**, tích **Tôi đã kiểm tra nội dung.**
7. Bấm **Xuất bản**, chờ chuyển sang trang bài công khai.
8. Kiểm tra mã bài, người/thời điểm xuất bản, nội dung, ảnh và tệp. Có thể dùng **Sao chép liên kết** để gửi cho người cần tra cứu.

![Màn xem trước, xác minh nội dung và nút Xuất bản](images/huong-dan/09-xem-truoc-xuat-ban.png)

| Điều kiện | Nếu chưa đạt |
| --- | --- |
| Có Tiêu đề, chữ trong Mô tả lỗi và Phương án xử lý | Bổ sung đúng phần mà thông báo chỉ ra |
| Mọi thay đổi nội dung và tệp sẵn sàng đã lưu vào nháp | Bấm Lưu nháp rồi mở lại Xem trước |
| Không còn tệp lỗi, đang tải, xử lý hoặc kiểm tra | Hoàn tất hoặc chủ động Bỏ tệp |
| Đã tích xác minh nội dung | Đọc lại rồi tích **Tôi đã kiểm tra nội dung.** |
| Khi phục hồi bài lưu trữ: có xác nhận phục hồi | Tích thêm **Tôi xác nhận phục hồi bài.** |

Không cần chọn sản phẩm/nhãn mới được xuất bản. Đính kèm cũng không bắt buộc. [Ảnh thông báo thiếu Phương án xử lý](images/huong-dan/40-thieu-noi-dung.png).

![Trang bài sau khi xuất bản thành công](images/huong-dan/10-bai-da-xuat-ban.png)

### 3.7. Rời trang khi chưa lưu

Nếu bấm về danh sách hoặc chuyển màn khi có thay đổi, web hiện **Nội dung chưa lưu**:

- **Ở lại:** giữ màn soạn để tiếp tục hoặc lưu nháp.
- **Rời trang:** bỏ thay đổi kể từ lần lưu gần nhất; tệp chưa hoàn tất có thể cần chọn lại.

Nếu tải lại/đóng tab, trình duyệt có thể hiện cảnh báo riêng. Không coi cảnh báo là thao tác lưu tự động.

![Popup rời trang sau sửa, dữ liệu mô phỏng local](../evidence/ux-ui/acceptance-unsaved-modal.png)

Popup xuất hiện ngay trong khung nhìn, không phải thông báo ở đầu trang. Nhấn **Esc** tương đương **Ở lại**; Tab di chuyển trong popup. [Ảnh nghiệm thu trước sửa](images/huong-dan/21-canh-bao-chua-luu.png).

## 4. Viewer: tìm kiếm và đọc bài viết

Admin cũng có thể dùng toàn bộ luồng này. Khi thực hành bằng dữ liệu sẵn có, có thể tìm **không lưu**, **khong luu**, **E101** hoặc **#1001**.

### 4.1. Tìm bằng triệu chứng và chọn gợi ý

1. Vào **Cẩm nang xử lý sự cố**.
2. Bấm ô **Nhập mã bài, triệu chứng hoặc mã lỗi**; có thể nhấn `/` khi không đang nhập ở ô khác.
3. Gõ triệu chứng, ví dụ `không lưu`.
4. Khi ngừng gõ, danh sách gợi ý cập nhật theo từ khóa và bộ lọc. Frontend hiện chờ khoảng **200 ms** trước khi yêu cầu gợi ý; thời gian mạng/xử lý được cộng thêm.
5. Đọc tiêu đề, đoạn mô tả, mã bài và phân loại trong gợi ý.
6. **Bấm một gợi ý để mở thẳng bài**, hoặc bấm **Tra cứu / Xem kết quả tra cứu** để xem danh sách kết quả.

![Danh sách gợi ý khi gõ từ khóa tiếng Việt](images/huong-dan/12-goi-y-tim-kiem.png)

| Thao tác | Kết quả |
| --- | --- |
| Nhấn **↓ / ↑** khi có gợi ý | Chọn dòng gợi ý bằng bàn phím |
| Nhấn **Enter** khi một gợi ý đang được chọn | Mở gợi ý đó |
| Nhấn **Enter** khi chưa chọn gợi ý | Thực hiện tra cứu từ khóa |
| Nhấn **Esc** | Đóng danh sách gợi ý |
| Bấm **×** trong thanh tìm | Xóa từ khóa đang nhập; không có nghĩa xóa bài |
| Chọn **Tra cứu** | Gửi từ khóa để xem kết quả đầy đủ |

Tiếng Việt có dấu và không dấu đều dùng được trong trường hợp đã nghiệm thu: `không lưu` và `khong luu ` đều trả được bài 1001/1006. Nếu đang dùng bộ gõ tiếng Việt, hãy hoàn tất ký tự đang ghép trước khi chọn gợi ý.

Khi ô trống và đã có lịch sử, dropdown có thể hiện **từ khóa tìm gần đây**. Chọn một từ khóa để tra lại. **Xóa lịch sử** hoặc dấu xóa của từng từ khóa chỉ xóa lịch sử tìm trên trình duyệt của tài khoản đó, không xóa bài trong kho.

### 4.2. Từ khóa, mã lỗi và mã bài khác nhau thế nào?

| Cách nhập | Mục đích | Ví dụ |
| --- | --- | --- |
| Từ/cụm mô tả | Tìm hướng dẫn phù hợp với triệu chứng | `không lưu`, `khong luu` |
| Mã lỗi sản phẩm | Tìm tình huống có mã lỗi đó | `E101` |
| **# + mã bài** | Tra chính xác bài có mã được cung cấp | `#1001` |
| Số thuần | Có thể có lối mở mã bài cùng các kết quả từ khóa số | `1001` |

**#1001** không phải **E101**. Tra mã bài chính xác không tự mở trang: chọn thẻ/gợi ý trả về để mở. Chế độ `#mã` bỏ qua bộ lọc nội dung cho phép tra mã; quyền truy cập và trạng thái bài vẫn được kiểm tra.

Mã sau dấu `#` phải là số nguyên dương. Nhập `#abc` sẽ báo **“Nhập mã bài là số nguyên dương sau dấu #.”**

![Kết quả tra mã bài chính xác, có vùng Bài có mã](images/huong-dan/15-tra-ma-bai.png)

### 4.3. Dùng bộ lọc để thu hẹp kết quả

1. Chọn **Sản phẩm**, rồi **Phân hệ** nếu biết.
2. Mở **Bộ lọc nâng cao** khi cần lọc thêm **Nhãn, Người xuất bản, Từ ngày, Đến ngày**.
3. Tích **Gồm bài chưa phân loại** khi muốn bổ sung các bài chưa gắn sản phẩm vào điều kiện tương ứng. Các điều kiện còn lại vẫn có hiệu lực.
4. Ở trang chủ, bấm **Tra cứu** để áp dụng. Ở trang kết quả, **bộ lọc áp dụng ngay**; nếu sửa từ khóa, bấm Tra cứu để gửi từ khóa mới.
5. Bấm dấu **×** trên một chip để bỏ riêng điều kiện đó, hoặc **Xóa tất cả bộ lọc** để bỏ toàn bộ điều kiện lọc.

![Kết quả, bộ lọc nâng cao và các điều kiện đang chọn](images/huong-dan/14-ket-qua-va-bo-loc.png)

Các bộ lọc kết hợp để thu hẹp kết quả; chọn nhiều điều kiện có thể làm không còn bài phù hợp. Ngày/người xuất bản thuộc phiên bản công khai, không phải người đang sửa nháp. Ngày bắt đầu không được sau ngày kết thúc. Có thể tra chỉ bằng bộ lọc mà không nhập từ khóa; nếu không có cả từ khóa lẫn điều kiện, web yêu cầu bổ sung.

Nếu có nút **Tải thêm**, dùng để xem tiếp kết quả. Thẻ bài hiển thị mã, tiêu đề, mô tả và thông tin phân loại; bấm thẻ để đọc. Không chọn bài chỉ vì nó đứng đầu: vẫn phải đối chiếu điều kiện áp dụng.

### 4.4. Đọc bài, xem ảnh và tải tệp

1. Mở bài từ gợi ý, kết quả, trang chủ hoặc mục Sự cố.
2. Kiểm tra **Mã bài**, sản phẩm, phân hệ, **Phiên bản áp dụng**, mã lỗi và ngày xác minh.
3. Đọc **Mô tả lỗi** để xác nhận đúng tình huống.
4. Đọc **Phương án xử lý** và thực hiện các bước được phép. Thao tác dành cho kỹ thuật cần chuyển người phụ trách.
5. Ảnh được hiển thị trong đúng phần nội dung. Bấm **tên ảnh/tệp có biểu tượng tải** để tải bản đính kèm.
6. Dùng **Sao chép mã** khi muốn người khác tra bằng mã; dùng **Sao chép liên kết** để gửi đường dẫn trực tiếp.
7. Bấm **Về kết quả tra cứu** để tiếp tục tìm. Nếu mở trực tiếp từ liên kết, nút quay lại có thể là **Về cẩm nang**.

![Trang đọc bài và các nút sao chép, thông tin áp dụng](images/huong-dan/13-doc-huong-dan.png)

![Ảnh hiển thị trong nội dung và tên ảnh để tải xuống](images/huong-dan/41-xem-anh-va-tep.png)

Ảnh hiện tại hiển thị ngay trong bài; không hướng dẫn bấm ảnh để mở hộp phóng to vì bản nghiệm thu chưa có thao tác đó. Tên tệp có thể chuyển thành **Đang tải…** trong lúc tải. Nếu sao chép tự động không được, dùng vùng chọn thủ công theo thông báo trên web.

Nếu có cảnh báo quá **90 ngày kể từ lần xác minh**, cần kiểm tra lại điều kiện trước khi áp dụng; cảnh báo không có nghĩa bài đã tự được rà soát hoặc tự bị lưu trữ. Nếu chưa giải quyết được, ghi lại mã bài, triệu chứng, mã lỗi, thao tác đã làm và liên hệ kỹ thuật qua kênh công ty.

### 4.5. Xem sự cố đang diễn ra

1. Xem vùng **Sự cố đang diễn ra** ở trang chủ.
2. Chọn một bài để đọc hướng dẫn.
3. Chọn **Xem tất cả** hoặc menu **Sự cố đang diễn ra** để mở danh sách đầy đủ.

Trang chủ hiển thị tối đa ba bài ghim mới nhất; danh sách riêng hiển thị các bài ghim còn lại. Nội dung thẻ lấy từ phiên bản đã xuất bản. **Không có nút “Đã xử lý sự cố” cho Viewer**; danh sách này là các bài được Admin ghim, không phải hệ thống quản lý từng lần phát sinh.

### 4.6. Không tìm thấy bài hoặc bài đã ngừng áp dụng

- Thử dùng từ mô tả thao tác thay cho từ quá chung; nhập mã lỗi chính xác nếu có.
- Bỏ bớt bộ lọc, kiểm tra sản phẩm/phân hệ.
- Nếu được cung cấp mã bài, dùng `#mã`.
- Bài không tồn tại hoặc chưa được phép đọc không cung cấp nội dung nháp cho Viewer.
- Bài lưu trữ mở ra thông báo ngừng áp dụng; nếu có **Bài thay thế**, bấm liên kết đó và kiểm tra điều kiện của bài mới trước khi làm theo.

![Không tìm thấy bài phù hợp và hướng dẫn điều chỉnh tìm kiếm](images/huong-dan/16-khong-co-ket-qua.png)

## 5. Admin: quản lý vòng đời bài viết

### 5.1. Sửa bài đã xuất bản

1. Vào **Quản lý bài viết**, tìm mã hoặc tiêu đề.
2. Nếu bài chưa có nháp, bấm **Soạn bản sửa** trong danh sách.
3. Ở màn bài, bấm **Tạo bản nháp**. Đây là bước tạo phần nội dung để sửa.
4. Nếu bài đã có nháp, danh sách hiển thị **Mở nháp**; mở nháp hiện tại để tiếp tục.
5. Sửa, **Lưu nháp**, **Xem trước**, kiểm tra và **Xuất bản** như [luồng tạo bài](#3-admin-tạo-và-xuất-bản-bài-viết).

Trong lúc Admin sửa/lưu nháp, Viewer vẫn đọc bản đã xuất bản. Chỉ khi xuất bản bản sửa, nội dung công khai mới thay đổi. Mã bài giữ nguyên; lịch sử có thêm phiên bản.

[Ảnh màn trung gian với nút Tạo bản nháp](images/huong-dan/20-tao-ban-sua.png).

### 5.2. Hủy bản nháp

1. Mở nháp cần bỏ.
2. Bấm **Hủy nháp**.
3. Đọc **Hủy bản nháp?**; chọn **Quay lại** nếu muốn tiếp tục soạn.
4. Chỉ chọn **Xác nhận hủy nháp** khi chắc chắn không cần nháp đó.

Hủy nháp bỏ phần nháp, không phải lưu trữ bài công khai. Với bài đã xuất bản, không dùng Hủy nháp để gỡ bản công khai; dùng Lưu trữ bài nếu muốn ngừng áp dụng. Đừng kỳ vọng có thể phục hồi mọi thay đổi chưa từng xuất bản từ lịch sử phiên bản.

[Ảnh xác nhận hủy nháp](images/huong-dan/24-huy-ban-nhap.png). Nghiệm thu đã mở hộp xác nhận và chọn Quay lại; chưa bấm xác nhận hủy thật.

### 5.3. Ghim và bỏ ghim

**Ghim** đưa bài đã xuất bản vào mục **Sự cố đang diễn ra**. **Bỏ ghim** chỉ gỡ khỏi mục đó; bài vẫn đọc và tra cứu được.

1. Vào **Quản lý bài viết**, tìm bài đã xuất bản.
2. Bấm **Thao tác khác** ở đúng dòng bài.
3. Bấm **Ghim** hoặc **Bỏ ghim** theo trạng thái hiện tại.
4. Kiểm tra dòng bài có/không có **Đang ghim**; mở mục Sự cố để đối chiếu.

![Menu Thao tác khác với Lịch sử và Ghim](images/huong-dan/18-menu-ghim.png)

[Ảnh bài sau khi được ghim trong danh sách Sự cố](images/huong-dan/19-su-co-dang-ghim.png).

Ghim không xuất bản nháp và không làm bài tăng thứ hạng tìm kiếm. Sửa nháp chưa đổi nội dung thẻ ghim; xuất bản bản sửa mới cập nhật thẻ. Lưu trữ bài sẽ bỏ ghim; sau phục hồi cần chủ động ghim lại nếu muốn xuất hiện tại đây. Bản web hiện tại thực hiện ghim/bỏ ghim ngay khi bấm, không có bước xác nhận riêng.

### 5.4. Lịch sử và phục hồi nội dung cũ

1. Chọn **Thao tác khác → Lịch sử** trong danh sách, hoặc **Lịch sử phiên bản** ở màn bài.
2. Chọn **Phiên bản [số]** để mở nội dung tương ứng.
3. Đối chiếu nội dung, tệp và người/thời điểm xuất bản. Dòng **Đang xem phiên bản lịch sử** nhắc đây không phải bản hiện hành.
4. Dùng **Mở bài hiện hành** để xem bản đang công khai; **Tất cả phiên bản** để quay về danh sách; **Về màn soạn** để về bài quản trị.
5. Muốn dùng lại nội dung cũ, bấm **Phục hồi thành nháp → Xác nhận phục hồi thành nháp**.
6. Rà soát nháp vừa phục hồi và xuất bản nếu muốn thay bản hiện hành.

![Danh sách lịch sử với số phiên bản và người xuất bản](images/huong-dan/22-lich-su-phien-ban.png)

![Trang phiên bản lịch sử và nút Phục hồi thành nháp](images/huong-dan/23-khoi-phuc-thanh-nhap.png)

Phục hồi **không ghi đè trực tiếp bản công khai**, không đổi mã bài và không xóa các phiên bản đã có. Nếu đã có nháp, xử lý nháp hiện tại trước; dùng **Mở bản nháp hiện tại** khi được nhắc. Xuất bản nội dung phục hồi sẽ tạo một phiên bản mới.

### 5.5. Lưu trữ và chỉ định bài thay thế

Chọn **Lưu trữ bài** khi hướng dẫn đã ngừng áp dụng. Khác với Bỏ ghim, bài lưu trữ không còn là hướng dẫn đang hoạt động trong kết quả thông thường.

1. Mở bài quản trị và lưu các thay đổi cần giữ trước.
2. Bấm **Lưu trữ bài**.
3. Nếu có hướng dẫn thay thế phù hợp, nhập **Mã bài thay thế (tùy chọn)**. Nhập số mã, ví dụ `1004`, không nhập `#1004` hay URL.
4. Chọn **Hủy** để dừng, hoặc **Xác nhận lưu trữ** để thực hiện.
5. Khi thành công, popup **Đã lưu trữ bài [mã]** hiện ra; bấm **Đóng**. Màn bài giữ nhãn **Đã lưu trữ** và hướng dẫn phục hồi. Có thể về danh sách lọc Đã lưu trữ hoặc mở liên kết công khai cũ bằng Viewer để đối chiếu.

![Xác nhận lưu trữ và nhập mã bài thay thế](images/huong-dan/25-luu-tru-va-thay-the.png)

![Viewer mở liên kết cũ thấy thông báo ngừng áp dụng và Bài thay thế](images/huong-dan/26-viewer-bai-luu-tru.png)

Bài thay thế là đường dẫn hướng người đọc sang hướng dẫn còn hiệu lực; không phải đổi mã, gộp bài hay xóa lịch sử. Chỉ chọn bài đã xuất bản, còn áp dụng và đúng ngữ cảnh. Ví dụ 1016 → 1004 trong ảnh chỉ phục vụ kiểm tra thao tác.

### 5.6. Phục hồi bài đã lưu trữ

1. Tìm bài với bộ lọc **Đã lưu trữ**.
2. Mở **Lịch sử**, chọn phiên bản cần dùng.
3. Bấm **Phục hồi thành nháp → Xác nhận phục hồi thành nháp**.
4. Kiểm tra/sửa nội dung, lưu nếu có thay đổi rồi **Xem trước**.
5. Tích **Tôi đã kiểm tra nội dung.** và **Tôi xác nhận phục hồi bài.**
6. Bấm **Xuất bản**. Tên nút trên bản web này vẫn là Xuất bản.
7. Xác nhận Viewer mở được mã cũ. Bài không tự ghim lại.

![Xuất bản nháp của bài lưu trữ cần thêm xác nhận phục hồi](images/huong-dan/27-phuc-hoi-bai-luu-tru.png)

Trên bài lưu trữ, dùng liên kết **Chọn phiên bản để phục hồi** để vào lịch sử. Bản sửa đã thay nút Tạo bản nháp bị khóa bằng liên kết này.

## 6. Quản trị bổ trợ: tài khoản và danh mục

### 6.1. Admin mở quản lý tài khoản

Chọn **Quản lý tài khoản**. Dùng **Tìm email hoặc tên** và bộ lọc **Trạng thái** để tìm đúng người trước khi thao tác.

![Danh sách tài khoản, bộ lọc và các thao tác; một tài khoản ngoài phạm vi đã được che](images/huong-dan/28-quan-ly-tai-khoan.png)

| Trạng thái | Ý nghĩa |
| --- | --- |
| **Hoạt động** | Tài khoản được phép đăng nhập nếu thông tin hợp lệ |
| **Chờ đổi mật khẩu** | Cần đổi mật khẩu tạm trước khi dùng cẩm nang |
| **Đã khóa** | Admin đã khóa quyền sử dụng tài khoản |
| **Tạm khóa do đăng nhập sai** | Tạm bị giới hạn do các lần đăng nhập không hợp lệ |

Bộ lọc hiện có Tất cả trạng thái/Hoạt động/Đã khóa/Tạm khóa do đăng nhập sai. **Chờ đổi mật khẩu** là thông tin trên dòng tài khoản, không phải một lựa chọn riêng trong bộ lọc hiện tại.

### 6.2. Admin cấp tài khoản mới

1. Bấm **Cấp tài khoản**.
2. Nhập **Tên hiển thị**: tên người dùng xuất hiện trên giao diện, tối đa 100 ký tự theo form.
3. Nhập **Email**: địa chỉ dùng để đăng nhập; kiểm tra đúng người và không trùng tài khoản có sẵn.
4. Chọn rõ **Vai trò**:
   - **Viewer:** tra cứu, đọc, tải tệp; phù hợp người dùng cẩm nang.
   - **Admin:** có thêm quyền quản trị nội dung, tài khoản và danh mục.
5. Bấm **Tiếp tục**.
6. Kiểm tra lại tên, email và vai trò. Bấm **Quay lại** nếu cần sửa.
7. Bấm **Xác nhận cấp tài khoản** khi thông tin đã đúng.
8. Khi thành công, hộp **Mật khẩu tạm** hiển thị tài khoản, vai trò, thời hạn và mật khẩu tạm.
9. Bấm **Sao chép mật khẩu**; nút chuyển **Đã sao chép** nếu thành công. Bàn giao email, mật khẩu và URL qua kênh công ty phù hợp trước khi bấm **Đóng**.

![Form cấp tài khoản, nhập tên/email và chọn Viewer hoặc Admin](images/huong-dan/29-cap-tai-khoan.png)

![Bước xác nhận lại thông tin và vai trò trước khi cấp](images/huong-dan/30-xac-nhan-cap-tai-khoan.png)

![Cấp thành công và mật khẩu tạm; giá trị mật khẩu đã được che](images/huong-dan/31-ket-qua-cap-tai-khoan.png)

Mật khẩu tạm chỉ được hiển thị trong lần này. Dùng **thời điểm hết hạn ghi trên hộp thoại**, không suy ra một mật khẩu mặc định dùng cho mọi tài khoản. Nếu không sao chép tự động được, chọn mật khẩu và nhấn `Ctrl+C` theo hướng dẫn. Không ghi mật khẩu tạm thật vào tài liệu hay ảnh gửi rộng rãi.

Nếu email đã có, form báo **Email này đã có tài khoản. Kiểm tra danh sách hoặc dùng email khác.** và không gửi yêu cầu cấp mới. Nếu chưa nhận được kết quả cấp, popup nhắc kiểm tra danh sách trước khi cấp lại. Lỗi dịch vụ chung được diễn đạt dễ hiểu; không khẳng định mọi lỗi cấp tài khoản đều do email trùng. [NT-01](#82-lỗi-và-vướng-mắc-quan-sát-được) ghi lại lỗi trên bản nghiệm thu trước sửa.

### 6.3. Người được cấp đăng nhập lần đầu

1. Mở trang đăng nhập bằng email vừa được cấp và mật khẩu tạm còn hạn.
2. Web chuyển sang **Đổi mật khẩu lần đầu**.
3. Nhập **Mật khẩu tạm**, **Mật khẩu mới**, **Nhập lại mật khẩu mới**.
4. Mật khẩu mới theo form hiện tại phải dài **12–128 ký tự**, khác mật khẩu hiện tại; hai ô mật khẩu mới phải giống nhau.
5. Người dùng bấm **Đổi mật khẩu và tiếp tục** để hoàn tất và vào ứng dụng.

![Người dùng mới được yêu cầu đổi mật khẩu trước khi vào cẩm nang](images/huong-dan/32-dang-nhap-lan-dau.png)

Nghiệm thu đã xác nhận đăng nhập bằng mật khẩu tạm chuyển đúng màn này. Chưa nhập và gửi mật khẩu mới; bước đổi mật khẩu thực tế do người dùng hoàn tất.

### 6.4. Sửa tên, khóa, mở khóa và đặt lại mật khẩu

| Nút | Các bước | Ảnh hưởng |
| --- | --- | --- |
| **Sửa tên** | Nhập Tên hiển thị → **Lưu tên**; Hủy để dừng | Đổi tên hiển thị; không phải đổi email hay vai trò |
| **Khóa** | Đọc cảnh báo → **Xác nhận khóa tài khoản** | Thu hồi các phiên hiện tại; tài khoản không tiếp tục dùng bình thường |
| **Mở khóa** | **Xác nhận mở khóa tài khoản** | Cho phép đăng nhập lại; không có nghĩa cấp mật khẩu mới |
| **Đặt lại mật khẩu** | Đọc cảnh báo → **Xác nhận đặt lại mật khẩu** | Theo mô tả trên hộp thoại: mật khẩu cũ và phiên hiện tại mất hiệu lực; nhận mật khẩu tạm mới, người dùng phải đổi sau đăng nhập |

![Hộp xác nhận khóa tài khoản, nêu rõ ảnh hưởng đến phiên đăng nhập](images/huong-dan/33-khoa-tai-khoan.png)

[Ảnh xác nhận đặt lại mật khẩu](images/huong-dan/34-dat-lai-mat-khau.png). Nghiệm thu đã kiểm tra hộp này và chọn Hủy, chưa đặt lại mật khẩu thật.

Kiểm tra đúng email trước mọi thao tác. Bản web này không có nút đổi vai trò hoặc xóa tài khoản trong danh sách; không dùng **Sửa tên** như thao tác đổi quyền.

### 6.5. Quản lý sản phẩm, phân hệ và nhãn

1. Chọn **Danh mục** ở menu trái.
2. Chọn tab **Sản phẩm**, **Phân hệ** hoặc **Nhãn**.
3. Bấm **Thêm sản phẩm / Thêm phân hệ / Thêm nhãn**.
4. Nhập tên. Với phân hệ mới, chọn sản phẩm cha trước.
5. Bấm **Lưu danh mục**; **Hủy** để dừng. Nếu đã nhập mà muốn bỏ, đọc bước xác nhận bỏ thay đổi.
6. Muốn sửa tên, bấm **Sửa** ở đúng mục rồi lưu.

![Màn Danh mục với bốn tab quản trị](images/huong-dan/36-danh-muc.png)

[Ảnh thêm một nhãn](images/huong-dan/37-them-danh-muc.png).

| Thao tác | Ý nghĩa |
| --- | --- |
| **Ngừng sử dụng → Xác nhận ngừng sử dụng** | Ẩn mục khỏi lựa chọn gắn mới; bài đã gắn vẫn giữ liên kết |
| **Dùng lại → Xác nhận dùng lại** | Cho phép chọn mục trở lại khi soạn bài |
| **Sửa** | Chỉnh thông tin mục; không tự chuyển các bài sang sản phẩm/phân hệ khác |

[Ảnh xác nhận ngừng sử dụng và giải thích tác động](images/huong-dan/38-ngung-su-dung.png).

Không dùng Ngừng sử dụng nhãn/sản phẩm để thay cho Lưu trữ bài. Trạng thái phân loại và trạng thái áp dụng của hướng dẫn là hai việc riêng.

### 6.6. Quản lý cách gọi khác

**Cách gọi của bài** trong màn soạn là cách diễn đạt gắn riêng với bài. **Cách gọi khác** trong Danh mục là ánh xạ từ cụm người dùng hay nhập sang cụm dùng để tìm, trong phạm vi sản phẩm hoặc toàn kho.

1. Vào **Danh mục → Cách gọi khác → Thêm cách gọi khác**.
2. Nhập **Cụm người dùng nhập**, ví dụ `ghi đơn`.
3. Nhập **Cụm dùng để tìm**, ví dụ `lưu đơn`.
4. Chọn **Phạm vi**: Toàn kho hoặc sản phẩm phù hợp.
5. Đọc bản xem trước **A → B**, rồi bấm **Lưu cách gọi**.
6. Dùng tài khoản Viewer tra cụm A trong đúng phạm vi để kiểm tra.

![Thiết lập cách gọi khác, phạm vi và xem trước hướng ánh xạ](images/huong-dan/39-cach-goi-khac.png)

Ánh xạ hỗ trợ tìm kiếm, không sửa nội dung bài và không tự chứng minh hai triệu chứng cùng nguyên nhân. Không mặc định A → B đồng nghĩa với B → A. Bấm **Sửa** để điều chỉnh; **Ngừng sử dụng** ngừng áp dụng cho lượt tìm tiếp theo; **Dùng lại** bật lại. Phạm vi của ánh xạ đã tạo không sửa trực tiếp trong form hiện tại.

## 7. Trạng thái và lỗi thường gặp

### 7.1. Nhìn trạng thái để biết cần làm gì

| Trạng thái/thông báo | Ý nghĩa và bước tiếp theo |
| --- | --- |
| **Đang tải… / Đang tra cứu / Đang đăng nhập…** hoặc các khối skeleton | Hệ thống đang xử lý; chờ kết quả, không bấm liên tục |
| **Có thay đổi chưa lưu** | Nội dung/tệp sẵn sàng mới chỉ nằm trong phần đang soạn; Lưu nháp |
| **Đã lưu nội dung; còn tệp chưa hoàn tất** | Phần nội dung đã lưu nhưng vẫn còn hàng chờ tệp; xử lý hoặc bỏ từng tệp |
| **Đã lưu nháp** | Lưu nháp đã thành công; chưa phải xuất bản |
| **Đã xuất bản**, kèm **Có bản nháp** trong quản trị | Viewer đọc bản công khai; Admin có bản sửa chưa xuất bản |
| **Đang ghim** | Bài đang xuất hiện trong mục Sự cố |
| **Đã lưu trữ / Bài viết đã ngừng áp dụng** | Không dùng hướng dẫn cũ như còn hiệu lực; mở Bài thay thế nếu có |
| **Không có bài/tài khoản phù hợp** | Danh sách rỗng theo điều kiện hiện tại; kiểm tra từ khóa và bộ lọc |
| **Thử lại / Tải lại bộ lọc** | Gửi lại thao tác đọc bị lỗi; kiểm tra kết nối nếu lỗi lặp lại |

### 7.2. Tự xử lý những tình huống thường gặp

| Tình huống | Cách xử lý |
| --- | --- |
| Không đăng nhập được | Kiểm tra đúng email/mật khẩu của vai trò, thông báo ngay trên form và URL; nếu dịch vụ gián đoạn, thử lại sau |
| **Phiên không còn hiệu lực** | Đăng nhập lại; URL có `expired=1` cũng chủ động hiển thị thông báo này |
| Đã xác thực nhưng tài khoản chưa được phép truy cập ứng dụng | Nhờ Admin kiểm tra tài khoản ứng dụng/trạng thái; không tạo tài khoản trùng để thử |
| Tệp báo **Loại tệp không được hỗ trợ** | Chọn một loại trong danh sách hỗ trợ; bỏ dòng tệp lỗi. Đổi đuôi không đổi được cấu trúc tệp |
| Tệp rỗng hoặc quá **20 MiB** | Chọn tệp có nội dung hoặc giảm dung lượng rồi chọn lại |
| Tệp báo `database_unavailable` hoặc lỗi kho tệp | Lưu nội dung nháp, dùng Thử lại khi dịch vụ ổn định hoặc Bỏ tệp; gửi Admin mã lỗi, mã bài và thời điểm. Lỗi này không tái hiện trong phiên nghiệm thu tài liệu |
| Tệp đã tải mà chưa xuất bản được | Kiểm tra trạng thái đã lưu vào nháp, không còn dòng lỗi/xử lý và đã lưu mọi thay đổi |
| Có Phương án xử lý mà nút Xuất bản vẫn mờ | Kiểm tra chữ thực trong cả hai phần, trạng thái chưa lưu, hàng chờ tệp và ô xác minh; sửa đúng điều kiện đang thiếu |
| Lưu ở Xem trước | Bản sửa giữ nguyên Xem trước; chờ lưu hoàn tất rồi kiểm tra điều kiện xuất bản. Nếu vẫn bị đưa về màn soạn, có thể đang dùng bản web trước sửa |
| Lưu bị xung đột do người khác sửa | Giữ phần đang soạn để đối chiếu **Xem bản đã lưu**; chỉ tải lại khi chấp nhận bỏ thay đổi. Đừng liên tục lưu đè |
| Không tìm thấy bài | Bỏ bớt lọc, mô tả triệu chứng cụ thể hoặc dùng `#mã`; bài nháp không công khai cho Viewer |
| Gợi ý chưa hiện hoặc gặp giới hạn yêu cầu | Chờ mạng hoàn tất, có thể dùng Tra cứu; nếu báo quá nhiều yêu cầu, chờ theo thông báo rồi thử lại |
| Nhập ngày/mã bài sai | Sửa khoảng ngày hoặc số nguyên dương sau dấu `#` theo thông báo |
| Tải tệp/ảnh không được | Kiểm tra đăng nhập, mạng và bài còn áp dụng; báo Admin nếu tiếp diễn |
| Bỏ ghim mà bài vẫn tìm thấy | Đây là hành vi đúng; dùng Lưu trữ bài nếu hướng dẫn đã ngừng áp dụng |
| Cấp tài khoản báo email đã có | Kiểm tra đúng tài khoản trong danh sách hoặc dùng email khác; không tiếp tục cấp lặp. Bản trước sửa có thể hiện mã kỹ thuật như NT-01 bên dưới |

## 8. Ghi nhận nghiệm thu và giới hạn kiểm tra

### 8.1. Phương pháp và kết quả

Các bước được chạy **trực tiếp trên URL GitHub Pages với dữ liệu/dịch vụ thật**, bằng phiên Admin và Viewer tách biệt. Không thay phản hồi API bằng dữ liệu mô phỏng, không sửa code. Ảnh chụp giao diện thật ở 1440 × 1000; riêng trang kết quả còn kiểm tra bề rộng 1280, không có tràn ngang tại trạng thái đã thử. Đây không phải kiểm thử toàn bộ bảo mật hoặc mọi tổ hợp dữ liệu.

Ảnh giữ nguyên giao diện; mật khẩu tạm và một dòng tài khoản ngoài phạm vi được che khi chụp. Không tạo ảnh trạng thái thành công giả. Một số ảnh chụp ở các thời điểm khác nhau của cùng bài nên số phiên bản/thời gian có thể khác nhau.

| Luồng | Kết quả nghiệm thu |
| --- | --- |
| Đăng nhập Admin/Viewer bằng tài khoản cung cấp | Thành công |
| Tạo nháp, nhận mã, lưu nội dung và metadata | Thành công, mã 1016 |
| Upload TXT và PNG; lưu tham chiếu và xuất bản | Thành công |
| Viewer đọc ảnh và tải TXT | Thành công; tải TXT hoàn tất, không báo lỗi tải |
| Tệp CSV không hỗ trợ | Frontend báo lỗi và khóa xuất bản; bỏ tệp cho phép tiếp tục |
| Thiếu Phương án xử lý | Xem trước chỉ đúng trường thiếu và khóa xuất bản; bổ sung/lưu lại xuất bản được |
| Tiếng Việt có dấu/không dấu và khoảng trắng cuối | `không lưu`, `khong luu ` trả được bài 1001/1006; gợi ý không chờ mãi |
| Chọn gợi ý, tra mã #1016, lọc sản phẩm/phân hệ, kết quả rỗng | Hoạt động trong các trường hợp đã thử |
| Sao chép mã, sao chép liên kết, quay về kết quả | Hiển thị kết quả thành công và quay đúng khu vực |
| Viewer mở đường dẫn quản trị | Bị chặn với thông báo thiếu quyền |
| Sửa bài, lưu, xuất bản; lịch sử nhiều phiên bản | Thành công; giữ mã 1016 |
| Ghim/bỏ ghim | Thành công; kiểm tra bài xuất hiện trong mục Sự cố |
| Lưu trữ có bài thay thế | Viewer thấy thông báo ngừng áp dụng và mở được bài 1004 |
| Phục hồi phiên bản thành nháp, xuất bản lại bài lưu trữ | Thành công; Viewer đọc lại được bài 1016 |
| Cấp tài khoản Viewer, sao chép mật khẩu tạm | Thành công |
| Đăng nhập lần đầu bằng tài khoản mới | Chuyển đúng màn Đổi mật khẩu lần đầu; chưa gửi mật khẩu mới |
| Sửa tên, khóa, mở khóa tài khoản thử | Thành công; kết thúc ở trạng thái đã khóa |
| Thêm/sửa nhãn, ngừng sử dụng, dùng lại | Thành công; kết thúc ở trạng thái ngừng sử dụng |
| Tạo cách gọi khác và tra cứu trong phạm vi sản phẩm | Thành công, trả bài 1001/1006; sau đó ngừng sử dụng ánh xạ thử |
| Đăng xuất Viewer | Trở lại màn đăng nhập |

**Dữ liệu nghiệm thu còn lại trên web:**

| Dữ liệu | Trạng thái kết thúc |
| --- | --- |
| Bài **1016** — [NGHIỆM THU HDSD] Kiểm tra kết nối trước khi tải lại danh sách | **Đã lưu trữ**, không ghim; bài thay thế **1004** chỉ để minh họa nghiệm thu |
| `hdsd.viewer@example.test` — Người xem nghiệm thu tài liệu | **Đã khóa**, vai trò Viewer; không thay mật khẩu hai tài khoản test được cung cấp |
| Nhãn **[NGHIỆM THU HDSD] Nhãn đã kiểm tra** | **Đã ngừng sử dụng** |
| Ánh xạ **nghiệm thu hdsd mất kết nối → không lưu**, phạm vi VACOM Bán hàng | **Đã ngừng sử dụng** |

Không sửa nội dung các bài có sẵn. Không tự xóa lịch sử hoặc tài khoản nghiệm thu. Tệp TXT minh họa dùng trong nghiệm thu có tại [mẫu ghi nhận](images/huong-dan/mau-ghi-nhan-nghiem-thu.txt).

### 8.2. Lỗi và vướng mắc quan sát được

**Trạng thái hiện tại: cả 4 mục dưới đây đã được xử lý và kiểm tra lại trên web đã deploy, ngày 20/12/2026, commit frontend `0d1ace2`. Không còn mục nào đang chờ xử lý trong danh sách này.**

| ID | Trạng thái | Hiện tượng trước sửa — lưu để đối chiếu | Kết quả hiện tại, đã kiểm tra sau deploy | Ảnh đối chiếu |
| --- | --- | --- | --- | --- |
| **NT-01** | **Đã xử lý · Đã kiểm tra trên web** | Cấp trùng email hiện mã kỹ thuật `auth_account_update_failed` | Email đã có được báo rõ bằng tiếng Việt; thử với `viewer@gmail.com` không phát sinh POST tạo tài khoản. Lỗi dịch vụ chung không bị mặc định là email trùng | [Trước sửa](images/huong-dan/35-email-trung.png) · [Sau sửa](../evidence/ux-ui/deployed-0d1ace2/05-email-da-ton-tai.png) |
| **NT-02** | **Đã xử lý · Đã kiểm tra trên web** | Bài công khai chưa có nháp vẫn báo đang sửa bản nháp | Bài 1017 sau xuất bản hiển thị Đã xuất bản và Tạo bản nháp; không còn câu đang sửa nháp khi chưa có nháp | [Trước sửa](images/huong-dan/20-tao-ban-sua.png) · [Sau sửa](../evidence/ux-ui/deployed-0d1ace2/04-bai-cong-khai-chua-co-nhap.png) |
| **NT-03** | **Đã xử lý · Đã kiểm tra trên web** | Sau lưu trữ thiếu phản hồi thành công và trạng thái rõ ràng | Có popup Đã lưu trữ bài 1017; sau đóng vẫn có nhãn Đã lưu trữ, giải thích và liên kết Chọn phiên bản để phục hồi | [Trước sửa](images/huong-dan/42-sau-luu-tru.png) · [Sau sửa](../evidence/ux-ui/deployed-0d1ace2/07-popup-luu-tru-thanh-cong.png) |
| **UX-01** | **Đã xử lý · Đã kiểm tra trên web** | Lưu nháp ở Xem trước đưa người dùng về màn soạn | Giữ nguyên Xem trước sau lưu lần đầu nhận mã và sau lưu kèm tệp; xác minh rồi xuất bản ngay tại đó | [Trước sửa](images/huong-dan/09-xem-truoc-xuat-ban.png) · [Sau sửa](../evidence/ux-ui/deployed-0d1ace2/02-luu-lan-dau-giu-xem-truoc.png) |

Bảng giữ mô tả **trước sửa** để truy vết, không phải danh sách lỗi đang tồn tại. Chi tiết các bước thực hiện ở [báo cáo kiểm tra web sau deploy](../evidence/ux-ui/deployed-0d1ace2/README.md). Các nhánh lỗi mạng/xung đột chưa tái hiện trên dịch vụ thật được tách riêng trong [kết quả kiểm tra mô phỏng](../evidence/ux-ui/README.md) và giới hạn tại mục 8.3.

Lỗi loại tệp CSV, thiếu trường bắt buộc, kết quả rỗng, chặn quyền Viewer và thông báo do URL `expired=1` là **các trạng thái kiểm soát có chủ đích**, không được tính là lỗi sản phẩm.

### 8.3. Những bước chưa xác nhận đầu cuối trên web thật

Danh sách này thuộc lần nghiệm thu URL public ban đầu. Lượt kiểm tra frontend sau sửa đã bổ sung hủy nháp và các nhánh lỗi bằng dữ liệu mô phỏng, được ghi riêng trong báo cáo sau sửa; không coi đó là kiểm tra dữ liệu cloud.

- **Đổi mật khẩu:** đã đến màn yêu cầu đổi lần đầu; chưa nhập/gửi mật khẩu mới. Hướng dẫn về độ dài và đối chiếu mật khẩu được đọc từ frontend hiện tại.
- **Đặt lại mật khẩu bởi Admin và Hủy nháp:** đã mở, đọc và chụp bước xác nhận; chưa thực hiện hành động cuối.
- **Cấp tài khoản Admin:** đã thấy lựa chọn và bước xác nhận vai trò; chỉ tạo tài khoản Viewer mới để nghiệm thu.
- **Tệp chờ xử lý lâu, Kiểm tra lại, lỗi dịch vụ/timeout và thử lại upload:** chưa tái hiện với dịch vụ thật trong phiên này. Không dùng lỗi CSV để khẳng định các nhánh này đã chạy thành công.
- **PDF/DOCX/JPG/WEBP, giới hạn dung lượng, kéo/thả/dán, mọi công cụ định dạng:** đã đọc khả năng của form; chỉ upload trực tiếp TXT/PNG và kiểm tra CSV bị từ chối.
- **Bộ lọc nâng cao, phân trang/tải thêm, bàn phím gợi ý, lịch sử tìm gần đây:** có hướng dẫn theo giao diện/frontend; chưa nghiệm thu hết từng tổ hợp và phím tắt. Bộ lọc đã thực hiện là sản phẩm/phân hệ.
- **Ẩn bản sửa với Viewer trong suốt quá trình sửa, xung đột nhiều Admin, phiên tự hết hạn, đăng nhập sai nhiều lần:** chưa dựng kiểm thử đồng thời hoặc gây lỗi có chủ đích. Không suy rộng từ các luồng thành công ở bảng trên.

Nguồn đối chiếu nghiệp vụ: [Tổng quan sản phẩm](product-spec.md), [Soạn bài](specs/003-article-authoring.md), [Tệp đính kèm](specs/004-attachments.md), [Trải nghiệm đọc](specs/005-reader-experience.md), [Tìm kiếm](specs/006-search.md), [Ghim sự cố](specs/007-incident-notices.md), [Danh mục](specs/008-metadata.md), [Tài khoản](specs/002-identity-access.md). Những file nguồn này không bị thay đổi khi viết hướng dẫn.
