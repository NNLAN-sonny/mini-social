# Kiểm tra sau triển khai frontend 0d1ace2

- **URL:** [Cẩm nang VACOM trên GitHub Pages](https://nnlan-sonny.github.io/mini-social/#/).
- **Ngày kiểm tra:** 20/12/2026.
- **Commit frontend:** `0d1ace25ed3b7fe31313afb73d82668712264f80`.
- **Triển khai:** [GitHub Actions 50644920801](https://github.com/NNLAN-sonny/mini-social/actions/runs/50644920801) — build và deploy đều thành công.
- **Xác nhận bản mới:** trang được tải lại sau deploy, bundle đổi từ `index-CIifinkS.js` sang `index-BGuVhhF9.js`; đồng thời quan sát được các trạng thái và popup mới.
- **Môi trường:** trình duyệt, phiên Admin/Viewer tách biệt, desktop 1440 × 1000 và popup rời trang tại 1280 × 900.
- **Dữ liệu:** dịch vụ thật trên URL public; không chặn/thay phản hồi API bằng fixture. Không thay backend, cấu hình hay quyền tài khoản.

## Kết quả

| Mục | Thao tác thực tế | Kết quả |
| --- | --- | --- |
| **UX-01: lưu lần đầu** | Tạo bài, nhập ba phần nội dung, Xem trước → Lưu nháp | Nhận mã **1017**, vẫn ở Xem trước, không phải mở lại |
| **UX-01: lưu cùng tệp** | Quay lại soạn, tải TXT, Xem trước → Lưu nháp | Vẫn ở Xem trước; tệp chuyển thành Đã lưu vào bản nháp |
| **Xuất bản** | Xác minh nội dung rồi Xuất bản; soạn bản sửa và xuất bản tiếp | Thành công, giữ mã 1017; lịch sử có các phiên bản |
| **Popup rời trang** | Sửa nội dung chưa lưu, cuộn cuối bài, bấm Danh mục ở 1280px | Popup xuất hiện trong khung nhìn, focus ở trong popup; Esc đóng và giữ nguyên nội dung |
| **NT-01: email trùng** | Cấp tài khoản với email `viewer@gmail.com` đã có | Thông báo tiếng Việt rõ ràng; theo dõi request xác nhận **0 POST tạo tài khoản** |
| **NT-02: chưa có nháp** | Mở màn quản trị bài vừa xuất bản | Có trạng thái Đã xuất bản; không hiện câu đang sửa bản nháp khi chưa có nháp |
| **Hủy nháp** | Tạo nháp của bài thử, mở popup Hủy nháp, nhấn Esc | Đóng popup, giữ nháp. Không xác nhận hủy thật |
| **Lưu trữ: hủy** | Mở popup Lưu trữ rồi Hủy | Bài vẫn Đã xuất bản |
| **NT-03: lưu trữ thành công** | Xác nhận lưu trữ bài thử | Popup Đã lưu trữ bài 1017; sau đóng vẫn có nhãn Đã lưu trữ, giải thích và liên kết phục hồi |
| **Phục hồi: hủy** | Chọn phiên bản 1, mở popup phục hồi rồi Hủy | Không phục hồi nháp |
| **Phục hồi và xuất bản** | Xác nhận phục hồi, Xem trước, tích xác minh và xác nhận phục hồi, Xuất bản | Thành công. Khi chưa tích xác nhận phục hồi, nút Xuất bản vẫn bị khóa |
| **Viewer tìm kiếm** | Gõ `khong luu `, chọn gợi ý bài 1001, quay về kết quả, tra `#1017` | Gợi ý có kết quả dù không dấu và có khoảng trắng cuối; chọn đúng bài; tra mã bài thử thành công |
| **Viewer tải tệp** | Mở bài 1017, tải `mau-ghi-nhan-nghiem-thu.txt` | Trình duyệt hoàn tất tải, không báo lỗi tải |
| **Viewer đọc sau phục hồi/lưu trữ** | Tải lại bài sau phục hồi, rồi sau lần lưu trữ cuối | Sau phục hồi đọc được bài và thấy tệp; sau lưu trữ thấy Bài viết đã ngừng áp dụng |
| **Đăng xuất** | Đăng xuất cả hai phiên kiểm tra | Trở lại màn đăng nhập |

## Ảnh chụp web thật sau deploy

1. [Bài đã lưu trữ có trạng thái và liên kết phục hồi](01-trang-thai-luu-tru.png).
2. [Lưu lần đầu vẫn giữ Xem trước](02-luu-lan-dau-giu-xem-truoc.png).
3. [Popup rời trang tại 1280px, sau khi cuộn cuối bài](03-popup-roi-trang.png).
4. [Bài công khai chưa có nháp không còn thông báo gây nhầm](04-bai-cong-khai-chua-co-nhap.png).
5. [Thông báo email đã tồn tại](05-email-da-ton-tai.png).
6. [Viewer tra mã bài 1017](06-viewer-tra-ma.png).
7. [Popup lưu trữ thành công](07-popup-luu-tru-thanh-cong.png).
8. [Trạng thái bài sau khi đóng popup lưu trữ](08-trang-thai-sau-luu-tru.png).
9. [Popup xác nhận phục hồi phiên bản](09-popup-phuc-hoi.png).
10. [Viewer mở bài đã ngừng áp dụng](10-viewer-bai-ngung-ap-dung.png).

Một dòng tài khoản ngoài phạm vi được che khi chụp. Ảnh không chứa mật khẩu tạm hoặc thông tin đăng nhập.

## Trạng thái kết thúc và giới hạn

- Chỉ tạo bài **1017 — [NGHIỆM THU DEPLOY 0d1ace2] Lưu và kiểm tra hướng dẫn**, dùng tệp TXT minh họa có sẵn trong tài liệu. Kết thúc ở **Đã lưu trữ**, không ghim, không chỉ định bài thay thế.
- Không sửa nội dung các bài có sẵn; không tạo tài khoản mới và không đổi mật khẩu các tài khoản được cung cấp.
- Không phát hiện lỗi mới trong các bước thực hiện ở bảng trên. Đây là kiểm tra các luồng đã sửa, không phải nghiệm thu mọi chức năng hay kiểm thử bảo mật đầy đủ.
- Các nhánh lỗi mạng/5xx, xung đột nhiều Admin, upload pending/response muộn, kết quả cấp tài khoản không xác định vẫn dựa vào bộ kiểm tra mô phỏng `frontend/tests/acceptance-ux.cjs` và `frontend/tests/authoring-upload.cjs`; không gây gián đoạn dịch vụ thật để tái hiện.
- Kiểm tra trùng email ở frontend giúp phản hồi sớm; vẫn cần backend bảo đảm duy nhất và xử lý đồng thời. Không suy diễn mã lỗi API chung là email trùng khi chưa xác nhận.
