# Chuyển sang Supabase — bản dùng thử

## Đã có code

- [x] Auth REST, phiên ứng dụng, đổi mật khẩu và đăng nhập lại.
- [x] Cấp/reset tài khoản qua Auth Admin API; profile và role trong PostgreSQL; khóa/mở khóa, bảo vệ Admin cuối cùng.
- [x] Tạo/save/discard draft; từ bản hiện hành/lịch sử; publish/archive/restore/history với rowVersion và receipt.
- [x] CRUD danh mục và alias, kiểm scope/phiên bản/trạng thái.
- [x] Tìm không dấu, xếp hạng exact/fuzzy, alias một bước, bộ lọc và cursor server-side.
- [x] Upload/xem/tải tệp qua Edge Function + Storage private; frontend không dùng cookie .NET cho file.
- [x] Phạm vi tệp dùng thử: PDF, DOCX, TXT, JPG/JPEG, PNG, WebP; không đưa cảnh báo antivirus vào UI theo yêu cầu.
- [x] Build, unit tests, SQL integration cục bộ và smoke UI có upload/xem ảnh/download với phản hồi giả lập.

## Cần khi đưa bản mới lên cloud

- [x] Cloud đã có đủ 14 migration đến `20261225000600`; xác nhận migration list và dry-run 26/12/2026.
- [ ] Đẩy secrets và deploy lại `api`; kiểm Auth Admin và Storage thật với tài khoản thử.
- [ ] Đi lại các kịch bản README trên cloud, kiểm Viewer/Admin và lỗi đồng thời.
- [ ] Build frontend với base path thật để đưa `frontend/dist` lên GitHub Pages.

## Ngoài phần dùng thử hiện tại

Chưa nhập dữ liệu .NET. Không giả lập antivirus thành quét thật; kiểm định dạng là chế độ demo được người dùng chọn. Chưa có thumbnail/scanner/cleanup worker hoặc policy lockout tương đương .NET. Token trong bộ nhớ và các giao dịch Auth/SQL độc lập được ghi ở ASSUMPTIONS.md. Không tuyên bố chuyển đổi production hoàn tất.
