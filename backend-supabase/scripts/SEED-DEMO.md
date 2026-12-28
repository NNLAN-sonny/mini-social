# Seed dữ liệu demo trên Supabase

## Phân loại ngẫu nhiên các bài viết cũ

Sau khi áp dụng toàn bộ migrations hiện có, chạy toàn bộ [reseed-article-types.sql](reseed-article-types.sql) trong SQL Editor với role `postgres`. Script cập nhật tất cả bài hiện có, bao gồm nháp và bài lưu trữ, chọn ngẫu nhiên `news` (bài báo) hoặc `issue` (báo cáo sự cố) với xác suất 50/50 cho mỗi bài. Danh mục mặc định đang gọi hai mã này là “Tin tức” và “Báo lỗi”; script giữ tên danh mục đang dùng.

Các phiên bản của cùng một bài nhận cùng loại. Nội dung, tác giả, ngày xuất bản, ghim và tệp được giữ nguyên. Mỗi lần chạy sẽ chọn lại ngẫu nhiên; số lượng hai loại không nhất thiết bằng nhau. Script hiển thị số bài mỗi loại sau khi chạy. Tải lại bảng tin/quản trị để xem kết quả và thử bộ lọc loại bài. Nếu vừa seed thêm bài bằng `seed-demo.sql`, chạy script phân loại sau đó.

File để dán vào SQL Editor: **[seed-demo.sql](seed-demo.sql)**. Đây là script dữ liệu chạy chủ động, không phải migration schema và không tự chạy khi deploy.

## Cách chạy

1. Chọn đúng Supabase project đang được frontend sử dụng. Database cần đủ 6 migration trong `supabase/migrations/`.
2. Dùng tài khoản Admin đã đăng nhập được. Script giữ nguyên Auth, mật khẩu, vai trò và trạng thái tài khoản.
3. Script tự chọn Admin hợp lệ được tạo sớm nhất (theo `created_at`, rồi `id`): đang hoạt động, đã liên kết Auth, không bị khóa và không cần đổi mật khẩu. Không cần nhập email. Nếu không có Admin phù hợp, script dừng trước khi thêm dữ liệu.
4. Supabase Dashboard → **SQL Editor → New query**. Chọn role **postgres**, dán **toàn bộ file** từ `BEGIN` đến `COMMIT`, rồi Run. Không dùng cú pháp `\i`/`\ir` trong SQL Editor.
5. Kết quả cuối liệt kê 12 bài cùng mã thực tế. Quay lại website, tải lại trang và đăng nhập nếu phiên đã mất.

Không dán các file trong `supabase/tests/` lên cloud: chúng chứa fixture Auth chỉ dành cho kiểm thử local.

## Dữ liệu được thêm

Tên sản phẩm và bài lấy theo dữ liệu mẫu của frontend, bổ sung một số bài để thử tra cứu. Tất cả tiêu đề mới có tiền tố `[DEMO]`; nội dung là tình huống giả để trình diễn.

| Nhóm | Dữ liệu lần chạy đầu |
| --- | --- |
| Sản phẩm | VACOM Bán hàng, VACOM Hóa đơn |
| Phân hệ | Đơn hàng thuộc Bán hàng; Phát hành thuộc Hóa đơn |
| Nhãn | Lưu dữ liệu, Hiển thị, Đồng bộ |
| Alias | `ghi đơn` → `lưu đơn` trong Bán hàng; `không thấy hóa đơn` → `hóa đơn` toàn kho |
| Bài công khai | 9 bài, trong đó 4 bài ghim |
| Nháp | 2 bài chưa công khai; một bài còn thiếu phương án xử lý |
| Lưu trữ | 1 bài, trỏ tới bài thay thế đang công khai |
| Lịch sử | Bài “Không lưu được đơn hàng” có 2 revision công khai, revision 2 hiện hành |
| Nháp sửa | Bài “Hóa đơn đã lập chưa hiển thị trên danh sách” có nháp sửa riêng, bản công khai giữ nguyên |
| Chưa phân loại | Bài “Thông báo lỗi 123 khi đồng bộ danh mục” không có sản phẩm/phân hệ |
| Cùng mã lỗi | E101 trên hai sản phẩm khác nhau; E110 trên một bài khác để kiểm exact search |

Số lượng trên là bộ seed, không phải tổng dữ liệu trong database. Cùng tên chuẩn hóa thì tái sử dụng ID danh mục đang có, kể cả trạng thái vô hiệu hóa; không tự bật lại. Nếu bạn đã đổi tên danh mục do seed tạo, ID seed vẫn được giữ. Nếu một danh mục tự tạo được tái sử dụng rồi sau đó bị đổi tên, lần chạy lại có thể thêm lại tên mẫu còn thiếu.

Tất cả người tạo/xuất bản đều là Admin đã chọn. Các mốc thời gian là thời điểm chạy trừ 8–19 ngày, không phải lịch sử thao tác thật. Seed không mô phỏng nhiều người xuất bản.

## Cách xử lý quan hệ database

| Phần database đã đọc | Cách script sử dụng |
| --- | --- |
| `users`, `roles`, `user_roles`, `auth.users` | Chỉ đọc để xác định Admin; không cấp quyền hoặc tạo đăng nhập |
| `products`, `modules`, `tags`, `search_aliases` | Thêm mục còn thiếu; normalized name dùng hàm hiện có |
| `articles`, `article_revisions`, `revision_tags` | Tạo bài draft trước, thêm revision rồi cập nhật con trỏ cùng article trong một giao dịch |
| `article_code_seq` | Dùng default `nextval`, không gán mã cứng, không reset sequence |
| `description_doc`, `resolution_doc` | JSON Tiptap version 1; văn bản tìm kiếm được trích bằng `mini_social.doc_text` |
| `attachments`, `revision_attachment_refs`, Storage | Để nguyên; muốn thử tệp hãy upload thật qua màn soạn bài |
| `user_sessions`, `supabase_sessions`, `search_cursors`, `request_windows` | Để hệ thống tạo khi đăng nhập/tra cứu thật |
| `background_jobs`, `operation_receipts` | Không thêm job hay receipt giả |
| RPC và RLS | Không sửa function, policy, grants hoặc tắt RLS; SQL Editor chạy dưới quyền quản trị database |

Seed ghi dữ liệu trực tiếp để đặt sẵn trạng thái demo và ngày tương đối; không tạo JWT/session để giả lập đăng nhập. Xuất bản seed không phải bằng chứng nội dung đã được người phụ trách xác minh thực tế.

## Chạy lại và dữ liệu đang có

- Nhận diện 12 bài bằng UUID cố định thuộc `5eed5000-...`; revision và danh mục có namespace `5eed1000`–`5eed8000`. Giữ namespace này cho bộ seed.
- Bài đã tồn tại được bỏ qua toàn bộ, nên chạy lại không đè nội dung, lịch sử, ghim, trạng thái lưu trữ hay nháp đã sửa.
- Hai lần chạy seed đồng thời được tuần tự hóa bằng advisory lock. Không xóa/truncate dữ liệu, không sửa migration cũ, không dùng `MAX + 1` để cấp mã bài.
- Nếu có lỗi, toàn bộ thay đổi bảng của lần chạy đó rollback. Sequence PostgreSQL có thể vẫn tăng khi giao dịch lỗi; khoảng trống mã là hợp lệ theo spec.
- Đây không phải script reset. Muốn khôi phục demo ban đầu sau khi đã sửa dữ liệu, dùng database thử nghiệm mới hoặc thiết kế thao tác reset riêng để tránh xóa nhầm dữ liệu đang dùng.

## Kịch bản đi thử

1. Trang chủ: có 4 bài ghim, thử danh sách đầy đủ nếu giao diện ban đầu chỉ hiện 3 thẻ.
2. Tra `luu don`, `ghi don`, `thann toan`; lọc VACOM Bán hàng + Đơn hàng + Lưu dữ liệu. Tra E101 với từng sản phẩm, rồi E110 và E102 (mã không tồn tại trong seed).
3. Tra `123` để thấy bài chưa phân loại; dùng `#<mã thật từ kết quả seed>` để mở đúng bài. Không mặc định bài lỗi 123 có mã bài #123.
4. Mở bài lưu trữ theo mã: thấy ngừng áp dụng và liên kết bài thay thế; không thấy hướng dẫn cũ như còn hiệu lực.
5. Admin mở “Không lưu được đơn hàng” → lịch sử: so sánh revision 1 và 2.
6. Admin mở “Hóa đơn đã lập chưa hiển thị trên danh sách”: thấy nháp tiêu đề “Đang rà soát”; Viewer vẫn thấy bản công khai.
7. Mở nháp thiếu phương án xử lý để thử validate xuất bản. Thử thêm ảnh/TXT qua upload thật rồi lưu nháp.
8. Chạy lại seed: không nhân đôi 12 bài và không khôi phục đè lên các thay đổi vừa thực hiện.

## Kiểm thử local

Chạy từ gốc repo khi PostgreSQL local đã lắng nghe trên loopback:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File backend-supabase/scripts/test-seed-demo.ps1 -Port 55439
```

Runner luôn tạo database mới tên `mini_social_seed_check_<guid>` trên `127.0.0.1`, áp fixture nền tảng local và đủ migrations rồi chạy seed ba lần. Suite kiểm tra tái sử dụng danh mục đã có, JSON/plain text, giữ nguyên dữ liệu sau thao tác sửa nháp/lưu trữ, sequence không tăng khi chạy lại, tìm kiếm, lịch sử và quyền Viewer. Database test được giữ lại để có thể kiểm tra kết quả.

Đã chạy đạt trên PostgreSQL 18 local với fixture Supabase Auth/Storage, port 55441. Chưa chạy script trên cloud PostgreSQL 17 và chưa kiểm tra bằng mắt trên website với bộ seed này.
