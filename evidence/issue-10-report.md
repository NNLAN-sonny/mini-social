# Kiểm thử issue #10

Ngày 18/12/2026 · Nhánh `agent` · PostgreSQL của môi trường Development.

| Kịch bản | Kết quả |
| --- | --- |
| Admin tạo sản phẩm, phân hệ, nhãn và cách gọi theo sản phẩm | API lưu dữ liệu. Danh sách alias theo sản phẩm trả về bản ghi vừa tạo. |
| Viewer ghi danh mục | API trả 403. |
| Gắn phân hệ thuộc sản phẩm khác | API trả 422. Cùng bản nháp và token phiên bản đó vẫn lưu được khi sửa đúng sản phẩm. |
| Đổi tên và ngừng dùng nhãn đang gắn | Trang đọc qua API trả tên mới. Nháp kế thừa giữ được nhãn. Sau khi bỏ, gắn lại trả 422. Ghi bằng rowVersion cũ trả 409. |
| Hai sản phẩm dùng mã lỗi E42 | Hai bài riêng lưu được cùng mã lỗi. |
| Đổi sản phẩm trên nháp của bài đã xuất bản | Viewer vẫn nhận sản phẩm của phiên bản đã xuất bản. Bộ hồi quy xuất bản cũng kiểm tra bài có metadata rỗng. |
| Kiểm tra Chrome | Tạo sản phẩm ở /admin/catalog, chọn khi soạn bài, nhập hai mã lỗi và hai cách gọi trên các dòng riêng, lưu nháp và tải lại. Các giá trị khớp sau khi tải lại. |

Backend Release và frontend TypeScript/Vite đều build thành công. Vite báo bundle JavaScript lớn hơn 500 kB. Năm bộ test Node gồm catalog, article-drafts, article-publication, admin-users và auth-flow đều đã chạy đạt. Bộ auth-flow chạy riêng để các lượt đăng nhập liên tiếp của bộ khác không dùng chung hạn mức theo phút.

Test dùng tài khoản và bản ghi tạm riêng, có dọn dữ liệu sau mỗi lượt. Có thể xem lại bằng tài khoản Admin ở `/admin/catalog` và `/admin/articles/new`. Phần mở rộng truy vấn tìm kiếm từ alias thuộc issue #13.
