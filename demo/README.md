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
| Công cụ demo | Đổi sang Admin, mở Quản trị, về danh mục. Bấm **Đặt lại dữ liệu**, thử **Hủy** rồi xác nhận **Đặt lại**. | Khu quản trị báo chưa có trong demo. Xác nhận đặt lại đưa về trang kho với Viewer và kịch bản mặc định. |

Dữ liệu tìm khác từ, tình trạng gián đoạn và phiên Viewer/Admin được mô phỏng ngay trong trình duyệt. Ảnh minh họa và tệp tải xuống chỉ chứa dữ liệu mẫu. [Giả định của prototype](ASSUMPTIONS.md)
