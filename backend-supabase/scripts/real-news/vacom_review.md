# Kiểm tra nguồn VACOM

Nguồn bổ sung theo yêu cầu: website chính thức [vacom.com.vn](https://vacom.com.vn/), trang [tin tức](https://vacom.com.vn/tin-tuc) và [hỗ trợ](https://vacom.com.vn/ho-tro).

Bộ seed có **44 bài VACOM** đã được đọc trực tiếp, ưu tiên 2025–2026. Bảng dưới là 5 ví dụ; danh sách đầy đủ nằm trong editorial.json/articles.json và source_evidence.json. Không áp trần số lượng hoặc quota theo nhóm.

| Bài VACOM | Ngày ghi trên trang | Nhóm |
|---|---|---|
| [Xử lý hóa đơn máy tính tiền có sai sót](https://vacom.com.vn/hoa-don-dien-tu-khoi-tao-tu-may-tinh-tien-lap-sai-chi-duoc-lap-hoa-don-thay-the-tu-01-07-2026) | 10/07/2026 | Thuế – Kế toán |
| [Giới thiệu hướng dẫn thuế TNDN tại Thông tư 20/2026](https://vacom.com.vn/thong-tu-202026tt-btc-huong-dan-thue-tndn-tu-1232026-va-ky-tinh-thue-nam-2025) | 13/03/2026 | Thuế – Kế toán |
| [Không nhận được hóa đơn trên VACOM Online](https://vacom.com.vn/cap-nhat) | 05/02/2026 | Khắc phục lỗi phần mềm kế toán |
| [Thay đổi CAPTCHA và plugin khi nhận hóa đơn máy tính tiền](https://vacom.com.vn/thong-bao-cap-nhat-bo-sung-thao-tac-nhap-captcha-khi-tra-cuu-hoa-don-mtt) | 28/10/2026 | Khắc phục lỗi phần mềm kế toán |
| [Cảnh báo ASP.NET và IIS](https://vacom.com.vn/lo-hong-cve-2026-142748-tren-aspnet-canh-bao-bao-mat) | 16/12/2026 | Hạ tầng IT doanh nghiệp |

Đã thử endpoint RSS/Atom và WordPress API trước khi đọc HTML. Trạng thái HTTP đơn lẻ không được coi là một feed hợp lệ; script còn kiểm tra parse và số entry. Kết quả từng request nằm trong request_log.json/crawl_report.json. Website dùng cấu trúc liên kết riêng, bao gồm bài lỗi plugin tại `/cap-nhat`, nên crawler lấy liên kết từ danh sách bài thật, không dựng slug theo tiêu đề.

Các điểm được giữ khi biên tập:

- Bài plugin chỉ mô tả một nguyên nhân của lỗi không nhận hóa đơn; không quy kết mọi trường hợp thiếu hóa đơn là do plugin.
- VacomPlugin 1.1.8 là phiên bản được nhắc tại thông báo 28/10/2026, không được gắn nhãn phiên bản mới nhất. Một [hướng dẫn đồng bộ tự động đăng sau](https://vacom.com.vn/huong-dan-dong-bo-tu-dong-hoa-don-dien-tu-ve-phan-mem-ke-toan-online-vacom) yêu cầu từ 1.2.0 trở lên. Bài sau đã được đọc, đối chiếu và đưa vào seed mở rộng.
- Bài về Thông tư 20/2026 có cách ghi ngày ở mở đầu không nhất quán với tiêu đề/thân bài. Tóm tắt nêu rõ điểm này và không khẳng định ngày hiệu lực từ dòng mở đầu.
- Bài hóa đơn máy tính tiền có ngoại lệ đối với tài sản phải đăng ký khi trả lại hàng; tóm tắt giữ lại ngoại lệ, không biến tiêu đề thành quy tắc cho mọi hóa đơn.
- Cảnh báo bảo mật đề cập CVE-2026-142748 và CVE-2026-105519. Đã đối chiếu trực tiếp với [Microsoft KB5143580 cho Windows Server 2025](https://support.microsoft.com/en-gb/servicing/os/windows-server/2026/12/kb5143580-windows-server-2025-security-update) và [Microsoft KB5143582](https://support.microsoft.com/pt-pt/servicing/os/windows-10/2026/12/kb5143582-windows-10-1809-security-update). Microsoft phân biệt bản cập nhật IIS ngày 10/12 với bản cập nhật .NET Framework ngày 08/12/2026; tóm tắt không coi một bản vá đã giải quyết cả hai. Metadata HTTP và kiểm tra mã ở vacom_corroboration.json.

Các mã và đường dẫn đều lấy từ trang thật đã đọc. Bài bảo mật chỉ chứa tóm tắt và hướng dẫn phòng vệ của nhà cung cấp. Không tải phần mềm/plugin, tệp đính kèm hoặc video từ các trang nguồn.

Đã lấy thêm các thông báo HTKK và tài liệu nghiệp vụ 2025–2026. Một trang ghi HTKK 5.5.6 ở tiêu đề nhưng 5.7.6 ở thân bài; bản tóm tắt nêu rõ hai giá trị thay vì tự sửa. Các thông báo phiên bản được giữ theo thời điểm đăng, không gắn nhãn phiên bản mới nhất.
