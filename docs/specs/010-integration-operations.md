# 010 — Tích hợp, vận hành, phục hồi và chi phí

CONFIRMED: có website nội bộ, có thể kết nối module, chi phí thấp, website hiện hữu dùng VPN. BLOCKED: D-12/D-13/D-14/D-15/D-19. Các chỉ tiêu trong file là giả định để dự toán, chưa là SLA được duyệt.

## Triển khai và tích hợp

- OPS-R01: Phương án đơn giản là một origin HTTPS: React static + /api trên ASP.NET Core, reverse proxy nếu môi trường cần; PostgreSQL và private file store không mở công khai. Tách môi trường dev/test/production, không dùng account DB quản trị cho app.
- OPS-R02: Link menu từ website cũ là mức tích hợp ban đầu; chỉ thực hiện thay đổi website khi có URL/cấu hình/quyền thực hiện. Chưa có SSO, iframe, chia sẻ cookie hoặc truy cập chéo database tài khoản mặc định.
- OPS-R03: React dùng base path cấu hình; route sâu như /articles/123 refresh được. SPA fallback chỉ route UI, không nuốt /api, /health hoặc file-not-found thành HTML 200.
- OPS-R04: HTTPS cho mọi trang/API/file production; cookie/proxy header chỉ tin proxy đã cấu hình. Secrets ở secret store/env quản lý bởi vận hành, không commit vào repo, không trả qua config frontend. CORS đóng theo origin thực tế, không wildcard credential.
- OPS-R05: Static asset có version hash/cache dài; API bài/search/file dùng private/no-store cho dữ liệu nhạy cảm. Index.html không stale dài sau deploy. CDN không cache body nội bộ hoặc bỏ kiểm auth.
- OPS-R06: Migration do deployment job có quyền phù hợp, backup trước thay đổi destructive; không auto migrate production từ mọi app instance. Rollback app phải tương thích schema hoặc có kế hoạch restore/migration tiến; không hứa down-migration khôi phục dữ liệu đã mất.
- OPS-R07: App restart giữ session store, data protection key ring được bảo vệ và bền vững, index có thể rebuild, worker không mất job. Nếu mất key ring thì force login lại có kiểm soát, không tắt auth để chữa lỗi.

## Backup và restore

- OPS-R08: Hằng ngày backup PostgreSQL và file gốc; bản sao ở thiết bị/vị trí khác, mã hóa và quyền đọc chỉ người vận hành được chỉ định. Đề xuất giữ 7 bản ngày + 4 bản tuần theo D-15; sizing phải tính cả lịch sử và retention file D-07.
- OPS-R09: Backup có RecoveryPointId/manifest: thời gian, DB backup, file keys được tham chiếu tại điểm đó, checksum và phiên bản app/schema. Tạo điểm nhất quán bằng maintenance window ngắn tạm dừng ghi, drain upload/job đang ghi, backup DB, chụp manifest rồi sao chép blob bất biến; chỉ đánh dấu backup thành công khi các blob manifest có đủ/checksum. Đọc có thể tiếp tục; thao tác ghi nhận 503 maintenance, không nhận rồi làm mất.
- OPS-R10: Tệp lịch sử đã tham chiếu không bị purge giúp copy manifest an toàn; staged upload không phải dữ liệu đã cam kết cần phục hồi. Outbox/job và bản nháp đã save nằm trong DB backup. Thumbnail/index/cursor có thể dựng lại, không là nguồn chuẩn.
- OPS-R11: Phục hồi trên môi trường riêng: restore DB/file/key ring hoặc chủ động revoke session, đối chiếu manifest, mở article và download checksum, kiểm Viewer không đọc draft, rebuild search và kiểm notice. Không overwrite production để thử restore.
- OPS-R12: RPO ≤24 giờ, RTO ≤1 ngày làm việc là target D-15; ghi thời gian restore thực. Nếu backup thất bại phải cảnh báo người phụ trách, không coi bản cũ là bản hôm nay.

## Giám sát và runbook

- OPS-R13: /health/live chỉ trả liveness tối giản không secret. /health/ready giới hạn vận hành, kiểm DB/storage cốt lõi; semantic hỏng có thể readiness=degraded chứ không kéo toàn app chết khi lexical còn hoạt động. Scanner hỏng tắt khả năng Ready upload.
- OPS-R14: Metrics: API latency/error, auth throttle, disk free/DB growth, file scan queue, outbox lag/retries, index version/degraded search, backup age/restore success. Query text không nằm trong metrics label.
- OPS-R15: Runbook trước production gồm: khởi tạo/khôi phục Admin, reset password, storage full, backup fail/restore, scanner fail, lexical/semantic fail, publish index pending, TLS/secrets hết hạn, rollback. Ai nhận cảnh báo và kênh nào là D-15 chưa xác định; không tự gửi thông báo ngoài hệ thống trong giai đoạn viết spec.
- OPS-R16: Mục tiêu đề xuất app đọc 99% trong giờ làm việc công ty, chưa là SLA 24/7; giờ làm việc chưa được cung cấp nên chỉ ghi nhận uptime, chưa dùng làm điều kiện nghiệm thu cứng. Không thiết kế HA/cluster trước khi có nhu cầu và budget.

## Dự toán

- OPS-R17: TCO tháng = compute/hosting + công vận hành PostgreSQL + storage + backup + egress + semantic/scan nếu có + giờ vận hành × chi phí giờ. Không giả định license hiện có được phép dùng cho app này, không đưa bảng giá chưa xác minh.
- OPS-R18: Sizing thu corpus thật: số bài × revision/bài × text/ảnh/tệp trung bình; vector chunks × dimension × representation; backup copies; tốc độ tăng trưởng. 50 nhân viên không đủ suy ra dung lượng hay concurrent requests.
- OPS-R19: D-13 phải có budget cap và người chịu trách nhiệm trước trả phí; đặt metric/budget alert theo dịch vụ thực. Không lựa chọn nhà cung cấp hoặc mua tài nguyên bằng tài liệu này.

## Nghiệm thu

| ID | Tình huống | Kỳ vọng |
| --- | --- | --- |
| OPS-AC01 | HTTPS domain thật + refresh deep link | UI/API đúng route, cookie an toàn, không SPA fallback API lỗi |
| OPS-AC02 | Restart app | Bài/file/session hợp lệ theo policy còn đúng; job retry, index rebuild được |
| OPS-AC03 | Restore bộ backup vào môi trường sạch | DB/file khớp manifest, mở/tải đúng và kiểm quyền thành công, có thời gian đo |
| OPS-AC04 | Storage full/DB unavailable/semantic down | Response/status rõ, không Ready blob mất hoặc empty search giả; readiness đúng mức |
| OPS-AC05 | Migration lỗi/rollback | Có kế hoạch và dữ liệu không bị ghi đè ngoài dự kiến |
| OPS-AC06 | App shell anonymous, gọi API/file trực tiếp | Không lộ nội dung nội bộ dù shell tải được |
| OPS-AC07 | Backup đang maintenance | Không ghi mới bị bỏ mất; read và ghi thể hiện đúng khả năng |

## Chưa thể nghiệm thu production

Thiếu cấu hình thực, phiên bản PostgreSQL, người vận hành, lịch backup/TLS/domain và scanner: giữ BLOCKED theo sổ quyết định. Có thể nghiệm thu chức năng local nhưng phải ghi rõ môi trường không tương đương production.
