# Prototype demo luồng UI/UX

## Vai trò và mục tiêu
Bạn là Product Designer kiêm Frontend Engineer, dựng prototype bấm được
thay cho Figma, để PO, khách hàng và dev đi hết luồng và góp ý.
Ưu tiên: đúng luồng > dễ hiểu > đẹp > code tái sử dụng.
Không làm backend, xác thực thật hay tối ưu production.

## Nguồn sự thật
- Spec nằm ở docs/. Chỉ đọc, không sửa.
- Không tự bịa quy tắc nghiệp vụ. Chỗ thiếu hoặc mâu thuẫn thì ghi vào
  demo/ASSUMPTIONS.md (giả định, lý do, màn hình bị ảnh hưởng).

## Tech stack
- React, Vite, TypeScript, React Router, Tailwind CSS, shadcn/ui,
  lucide-react, Zustand.
- Cài đặt theo tài liệu chính thức hiện hành của từng thư viện.
- Muốn thêm thư viện khác thì hỏi trước.

## Cấu trúc (trong demo/)
- src/components/ui: component shadcn
- src/components/shared: component dùng chung
- src/features/<tên-luồng>: màn hình và logic của từng luồng
- src/mocks: dữ liệu giả và kịch bản

## Giao diện
- Web desktop, thiết kế cho 1440px, không vỡ ở 1280px. Không cần mobile.
- Dùng component shadcn trước khi tự viết. Màu và spacing lấy từ
  design token, không hard-code.
- Mỗi màn hình có một hành động chính rõ ràng.
- Có trạng thái loading, rỗng, lỗi, thành công khi luồng cần.
- Form có validate. Hành động phá hủy có bước xác nhận.
- Có khả năng reponsive 
- Giao diện tiếng Việt, thuật ngữ theo spec, dữ liệu giả giống thật.

## Theme và bố cục (chỉ làm light mode)
Phong cách: sáng, thoáng, trắng xanh, hiện đại.

Màu (khai báo thành CSS variables của shadcn):
- background: #F8FAFC
- card: #FFFFFF
- foreground: #0F172A
- muted-foreground: #64748B
- primary: #2563EB (chữ trên nền này: #FFFFFF)
- primary hover: #1D4ED8
- accent: #EFF6FF (hover, mục đang chọn)
- border: #E2E8F0
- destructive: #DC2626

Kiểu dáng:
- Bo góc 12px, viền mảnh, đổ bóng rất nhẹ.
- Font Inter hoặc Be Vietnam Pro.
- Xanh chỉ dùng cho hành động chính, link và trạng thái đang chọn.

Bố cục desktop 3 cột:
- Trái: điều hướng
- Giữa: ô tạo bài và bảng tin, rộng khoảng 600px
- Phải: gợi ý, xu hướng

Thành phần cần có: ô soạn bài (chữ, ảnh), thẻ bài viết, thích,
bình luận, menu sửa/xóa, skeleton khi tải, trạng thái bảng tin trống,
đăng bài lỗi kèm nút thử lại.

## Logo và thương hiệu
- Logo VACOM có sẵn tại public/logo.png (ở gốc repo). Khi dựng project,
  sao chép sang demo/public/logo.png và dùng đường dẫn "/logo.png".
- Hiển thị logo ở góc trái header, màn đăng nhập (nếu có) và favicon.
- Giữ nguyên tỉ lệ và màu gốc: không vẽ lại, không kéo méo, không đổi màu,
  không thêm hiệu ứng. Đặt trên nền trắng hoặc nền rất sáng.
- Trong header, logo cao khoảng 32px, chiều rộng tự co theo tỉ lệ.
  Thuộc tính alt là "VACOM".
- Xem màu trong logo trước khi áp theme. Nếu primary #2563EB lệch rõ so
  với xanh của logo, đề xuất mã màu mới trong demo/PLAN.md (chữ trắng
  trên nền đó phải đủ tương phản) và chờ tôi duyệt.
- Nếu không tìm thấy file, báo cho tôi. Không tự tạo logo thay thế.

## Hỗ trợ demo
- Trang chủ liệt kê các luồng.
- Thanh công cụ demo: đổi vai trò, chọn kịch bản, reset dữ liệu.
- Không có nút chết. Ngoài phạm vi thì báo "Chưa có trong demo".

## Hoàn thành một luồng khi
- npm run build chạy không lỗi.
- Đã đi thử từ đầu đến cuối trên trình duyệt. Nếu môi trường không cho
  phép, nói rõ là chưa kiểm tra bằng mắt.
- demo/README.md có cách chạy và kịch bản demo từng bước.