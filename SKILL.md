---
name: implement-ticket
description: Triển khai một ticket theo spec, viết test trước rồi mới viết code. Dùng khi người dùng yêu cầu làm, code, triển khai hoặc sửa một ticket (ví dụ "làm ABC-123").
---
 
# Triển khai một ticket
 
Đầu vào: mã hoặc đường dẫn của MỘT ticket. Nếu không có, hỏi lại.
 
## Bước 1: Hiểu yêu cầu (chưa sửa file nào)
 
- Đọc ticket, spec liên quan trong `specs/`, code và test hiện có.
- Trình bày: phạm vi, ngoài phạm vi, file dự kiến sửa, danh sách test case
  (luồng đúng, lỗi, biên, phân quyền), mỗi case gắn với một acceptance criteria.
- Nêu điểm mơ hồ hoặc mâu thuẫn giữa ticket, spec và code. Không tự đoán.
- Nếu ticket thiếu acceptance criteria, đề xuất và xin xác nhận.
 
**DỪNG, chờ người dùng duyệt.**
 
## Bước 2: Viết test
 
- Dùng framework test sẵn có. Nếu chưa có, đề xuất và chờ đồng ý.
- Chạy test, xác nhận fail vì chức năng chưa có, không phải do lỗi cấu hình.
- Báo case nào đã pass sẵn và lý do.
 
**DỪNG, chờ người dùng duyệt test.** Sau khi được duyệt, commit riêng phần test.
 
## Bước 3: Viết code
 
- Viết vừa đủ để test pass, theo quy ước sẵn có của dự án.
- Chạy toàn bộ test, lint, type check, build.
- Nếu sửa 3 lần vẫn fail, dừng lại và báo nguyên nhân.
 
## Bước 4: Bàn giao
 
- Cập nhật `specs/` nếu hành vi thay đổi.
- Tóm tắt: đã làm gì, file đã sửa, kết quả kiểm tra, việc chưa làm, rủi ro.
 
## Quy tắc bắt buộc
 
- Không sửa, xóa hay skip test đã duyệt. Nếu test sai, giải thích và hỏi.
- Không hardcode để qua test.
- Không làm ngoài phạm vi ticket.
- Hỏi trước khi đổi schema, thêm thư viện hoặc đổi API đang dùng.
- Không tự merge, deploy hay chạy lệnh trên dữ liệu thật.
 
## Ticket nhỏ
 
Với đổi chữ hoặc chỉnh giao diện không đụng nghiệp vụ, phân quyền, dữ liệu:
nêu kế hoạch ngắn, làm luôn, chạy kiểm tra rồi bàn giao.
 