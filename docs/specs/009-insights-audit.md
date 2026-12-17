# 009 — Khoảng trống tìm kiếm và nhật ký quản trị

**Sau MVP.** Toàn bộ OBS-R và OBS-AC dưới đây là backlog, gồm thu sự kiện, báo cáo và nhật ký. MVP chỉ giữ metadata nghiệp vụ trên bản ghi, log lỗi/health và chỉ số vận hành không chứa truy vấn. Xác nhận chính sách retention trước khi mở lại tính năng.

## Search insights

- OBS-R01: Ghi SearchEvent sau xử lý search, không làm chậm/block response nếu analytics write lỗi. Không tính refresh trang kết quả/cursor tiếp theo thành một search mới. Lookup #code có event loại code, không trộn với nhu cầu semantic.
- OBS-R02: Event gồm QueryNormalized (tối đa 300), QueryKind, filter đã chọn, tổng candidate window, số kết quả thực trả sau hydrate, mode/degraded, latency, Outcome (success/no_results/degraded/error), UTC time và RequestId. Không lưu UserId/IP/cookie/password hay body bài/file; query vẫn có thể chứa thông tin khách hàng, phải được rà D-16.
- OBS-R03: Không ghi credential vào log application. UI nhắc không nhập mật khẩu/thông tin nhạy cảm vào search. Nếu phát hiện chuỗi dạng secret theo rule thì bỏ query text, chỉ giữ event loại redacted; đây không phải lời hứa loại hết PII.
- OBS-R04: Admin xem thống kê theo 7/30/90 ngày, nhóm QueryNormalized+filter, số lần, lần gần nhất; tab no_results, degraded, errors tách biệt. Mặc định ưu tiên truy vấn chưa có kết quả, không có export bulk trong MVP.
- OBS-R05: Không gọi search event “chưa xử lý được sự cố” và không coi click/view là thành công; MVP chưa thu phản hồi Viewer. Admin có thể dựa thống kê để tự tạo/sửa bài ở module bài; không tự động tạo nội dung từ query.
- OBS-R06: Raw event giữ tối đa 90 ngày theo D-16 rồi xóa bằng job. Không lưu lại query text quá hạn trong aggregate. Job lỗi có metric/cảnh báo và phải được khắc phục, không âm thầm bỏ qua thời hạn.

## Audit

- OBS-R07: Audit quyền Admin cho tạo/khóa/reset tài khoản, save/publish/archive/restore draft, pin/unpin/resolve, taxonomy/alias và cấu hình quản trị qua runbook. Ghi ActorUserId, action, entity/ref, UTC time, traceId và diff metadata đã allowlist; không password/hash/token/HTML body/file bytes.
- OBS-R08: Thay đổi nghiệp vụ trong SQL cần AuditEvent cùng transaction; nếu audit insert lỗi thì transaction ghi quan trọng thất bại. Đăng nhập sai/khóa tạm là security log riêng có giới hạn quyền và redaction, không ghi password.
- OBS-R09: Admin xem/filter theo ngày/action/actor/entity, phân trang. Không có API sửa/xóa audit tùy ý. Job retention 365 ngày theo D-16 là thao tác vận hành có kiểm soát; đây không phải cam kết kho audit chống can thiệp cấp database.
- OBS-R10: Insights/audit chỉ Admin. Metrics vận hành chỉ số tổng không kèm query hay nội dung bài. TraceId giúp điều tra nhưng không thay thông tin xác minh quyền.

## Nghiệm thu

| ID | Tình huống | Kỳ vọng |
| --- | --- | --- |
| OBS-AC01 | No results, semantic timeout và API lỗi | Ba loại khác nhau; không gom hết thành thiếu bài |
| OBS-AC02 | Ghi analytics lỗi | Search vẫn trả được, có metric failure |
| OBS-AC03 | Publish/reset password | Có audit đúng actor/entity, không chứa credential/body |
| OBS-AC04 | Viewer gọi insights/audit | 403 |
| OBS-AC05 | Event quá retention và chạy cleanup | Query không còn trong raw/aggregate, job có kết quả ghi nhận |
| OBS-AC06 | Trang 2 cùng cursor | Không tăng số search mới |
