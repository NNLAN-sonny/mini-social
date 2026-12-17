# Bộ đặc tả MVP — kho hướng dẫn xử lý sự cố

Cập nhật 17/12/2026. Repo có React demo. Các spec mô tả backend dự kiến và tiêu chí nghiệm thu.

## Cách đọc và mức độ chắc chắn

- CONFIRMED: người dùng đã nêu/chốt trong hội thoại.
- ASSUMPTION: phương án do người viết spec đề xuất để tiếp tục thiết kế, chưa được người dùng duyệt.
- BLOCKED: thiếu thông tin hoặc bằng chứng để chốt một quyết định. Mỗi blocker nêu giai đoạn bị chặn, giả thuyết làm việc và điều kiện mở khóa.
- OUT OF SCOPE: chưa thực hiện trong MVP.

Đánh dấu BLOCKED không có nghĩa dừng cả dự án. Có thể thực hiện phần độc lập và prototype bằng giả định đã ghi; không coi giả định là cấu hình production được duyệt.

## Các yêu cầu đã xác nhận

1. Dưới 50 người dùng, trung bình dưới 30 người đồng thời, dưới 50 bài năm đầu.
2. Tái dùng React demo; kết luận kỹ thuật cho backend tại [architecture.md](architecture.md).
3. Hai role Admin/Viewer; Admin tạo tài khoản với vai trò Viewer hoặc Admin được chọn rõ ràng. Mỗi phiên bản công khai ghi người xuất bản và thời điểm. Viewer đọc toàn bộ bài đã xuất bản.
4. Ba trường bài: tiêu đề, mô tả lỗi, phương án xử lý; hỗ trợ ảnh và tệp.
5. PA2: dãy mã số chung, cấp khi tạo nháp đầu tiên; tra trực tiếp bằng #123.
6. Tra #mã, từ khóa trên ba trường, fuzzy nhẹ và bộ lọc. Embedding local chỉ xem xét sau khi có dữ liệu thật.
7. Admin ghim bài để thông báo lỗi đang diễn ra; mở website có thể thấy ngay.
8. Website nội bộ dùng VPN; chuẩn bị tích hợp menu và SSO theo khả năng portal.
9. Chưa có form Viewer gửi yêu cầu hỗ trợ; thiết kế cho phép bổ sung về sau.
10. Ưu tiên chi phí hợp lý và lưu tệp lâu dài. Chưa biết hạ tầng/ngân sách.

Các hành vi chi tiết, giới hạn và ngưỡng chất lượng bên dưới là ASSUMPTION nếu chưa nằm trong danh sách này. Quyết định mở được quản lý tập trung ở [sổ quyết định](00-decisions.md).

## Danh mục đặc tả

| Tài liệu | Nội dung |
| --- | --- |
| [00-decisions.md](00-decisions.md) | Blocker, giả định, tác động, thông tin cần rà lại |
| [001-article-code.md](001-article-code.md) | Mã bài cố định và tra cứu chính xác |
| [002-identity-access.md](002-identity-access.md) | Đăng nhập, tài khoản, session, phân quyền |
| [003-article-authoring.md](003-article-authoring.md) | Soạn hai phần nội dung, nháp, revision, xuất bản, lưu trữ |
| [004-attachments.md](004-attachments.md) | Upload ảnh/tệp, gắn vào revision, tải riêng tư, dọn tệp tạm |
| [005-reader-experience.md](005-reader-experience.md) | Trang chủ, danh sách, chi tiết, loading/error/empty |
| [006-search.md](006-search.md) | Tra mã, từ khóa, fuzzy nhẹ và bộ lọc |
| [007-incident-notices.md](007-incident-notices.md) | Ghim và bỏ ghim bài trong mục Sự cố |
| [008-metadata.md](008-metadata.md) | Sản phẩm, phân hệ, nhãn, phiên bản, cách gọi khác |
| [009-insights-audit.md](009-insights-audit.md) | Sau MVP · thống kê truy vấn và nhật ký quản trị |
| [010-integration-operations.md](010-integration-operations.md) | Tích hợp website, triển khai, backup, chi phí |
| [architecture.md](architecture.md) | Kiến trúc, ranh giới module, bảo mật và tác vụ nền |
| [data-model.md](data-model.md) | Mô hình dữ liệu, quan hệ, invariant và index |
| [api-contract.md](api-contract.md) | API/DTO/lỗi/phân quyền/concurrency |
| [acceptance-plan.md](acceptance-plan.md) | Ma trận nghiệm thu, benchmark, điều kiện phát hành |
| [implementation-plan.md](implementation-plan.md) | Các lát triển khai, task, phụ thuộc và điểm cần quyết định |

## Nguồn chuẩn và thay đổi

- [Đặc tả tổng quan](../product-spec.md) giữ bối cảnh sản phẩm. Bộ spec này là nguồn chi tiết để triển khai; các điểm được tinh chỉnh phải cập nhật về tổng quan khi làm thay đổi hành vi.
- Thứ tự áp dụng: yêu cầu mới của người dùng → CONFIRMED → spec chức năng → giả định/kế hoạch. Nếu phát hiện xung đột, ghi vào sổ quyết định và sửa tài liệu; không tự chọn cách thuận tiện cho code.
- API và schema là thiết kế dự kiến. Có thể điều chỉnh implementation nếu vẫn giữ hành vi và nghiệm thu; thay đổi hành vi phải sửa spec/AC tương ứng trước.
- Mỗi chức năng có requirement ID và acceptance ID để liên kết code/test. Không đánh dấu hoàn thành task chỉ vì đã có tài liệu.
- Khi review: sửa quyết định D-xx thành CONFIRMED hoặc REJECTED, ghi lựa chọn thay thế, rồi rà các spec tham chiếu và contract/schema bị ảnh hưởng.

## Ngoài phạm vi MVP

Viewer tạo ticket/phản hồi/bình luận; chat; news feed xã hội; điểm/danh tiếng; chatbot sinh câu trả lời; OCR và lập chỉ mục nội dung PDF/Office; email/push/realtime; đa công ty; phân quyền theo khách hàng; quản lý SLA. Không dựng trước bảng/module hoàn chỉnh cho các khả năng này.
