# Báo cáo thu thập

Lần cập nhật báo cáo (UTC): 2026-12-29T06:58:53.778850+00:00

Tổng: **292 bài**. Không áp trần số bài hoặc quota cố định theo nhóm; ưu tiên 2025–2026 theo yêu cầu cập nhật.
Có 268 bài có ngày nguồn trong 2025–2026. Tóm tắt 300–800 ký tự, chưa tính dòng nguồn.

| Nhóm | Số bài |
|---|---:|
| Chính sách Thuế – Kế toán | 90 |
| Khắc phục lỗi phần mềm kế toán | 40 |
| Hạ tầng IT doanh nghiệp | 126 |
| Thảo luận cộng đồng thực chiến | 36 |

| Nguồn | Được chọn | Đã lấy qua HTTP/RSS/API | Nguồn web đã đọc khi HTTP lỗi |
|---|---:|---:|---:|
| Cục Thuế | 0 | 0 | 0 |
| Thư Viện Pháp Luật | 0 | 0 | 0 |
| MISA AMIS | 4 | 4 | 0 |
| MISA meInvoice | 9 | 9 | 0 |
| FAST | 39 | 39 | 0 |
| MISA SME Help | 30 | 30 | 0 |
| MISA hỗ trợ | 0 | 0 | 0 |
| BRAVO Help | 0 | 0 | 0 |
| S.I.S | 0 | 0 | 0 |
| ITSystems | 121 | 121 | 0 |
| Microsoft MSRC | 0 | 0 | 0 |
| Microsoft Support | 9 | 9 | 0 |
| Phoenix Security | 0 | 0 | 0 |
| Kudelski Security Research | 0 | 0 | 0 |
| Long Vân | 0 | 0 | 0 |
| Webketoan diễn đàn | 3 | 3 | 0 |
| Webketoan trang tin | 28 | 28 | 0 |
| Cộng Đồng Kế Toán Việt Nam | 0 | 0 | 0 |
| Reddit r/sysadmin | 5 | 0 | 5 |
| VACOM chính thức | 44 | 44 | 0 |

## Phân loại VACOM đã áp dụng vào seed

44 bài: 40 Tin tức, 1 Báo lỗi, 3 Đào tạo; 13 bài đổi loại. Tag theo bảng vacom_tag_review.json; SQL tái sử dụng normalized_name, chỉ tạo nhãn còn thiếu và dừng nếu nhãn đã ngừng hoạt động. Bản seed cũ còn nguyên được nâng cấp bằng revision mới; giữ bài đã biên tập hoặc có nháp. Chưa chạy database thật.


## Phạm vi bài MISA

Rà 104 bài MISA: giữ 43 bài khắc phục lỗi kỹ thuật hoặc kiến thức kế toán áp dụng chung; loại 61 bài tính năng/thao tác riêng trên MISA. misa_review.md/json ghi quyết định từng URL.
Validator chặn bài MISA chưa được duyệt hoặc đã bị loại; thay đổi nội dung cũng cần rà lại. Seed có bước lưu trữ các bản đã nhập còn nguyên, giữ bản đã chỉnh sửa hoặc có nháp để kiểm tra thủ công.


## Rà soát ứng viên mở rộng

Đã ghi nhận 481 URL ứng viên ở các archive/API mở rộng; collection_inventory.json có URL, ngày nguồn và trạng thái từng mục. Đây không phải danh sách đầy đủ mọi bài trên các website.

| Trạng thái | Số URL |
|---|---:|
| INCLUDED | 255 |
| OUTSIDE_CORE_WINDOWS_SQL_ACCOUNTING_SCOPE_OR_EDITORIAL_CONFIDENCE | 43 |
| PROMOTIONAL_EVENT_OR_RECRUITMENT | 17 |
| SECURITY_CLAIMS_NOT_SEPARATELY_CORROBORATED_FOR_SEED | 17 |
| NO_CONFIRMED_DATE_OR_NAVIGATION_PAGE | 25 |
| OLDER_THAN_PREFERRED_WINDOW | 59 |
| EXCLUDED_MISA_PRODUCT_WORKFLOW_OR_FEATURE | 59 |
| DUPLICATE_TITLE_OR_EDITION | 6 |

Seed còn có bài đã xác minh ở đợt RSS/tìm kiếm ban đầu, ngoài tập ứng viên này. Không áp quota số bài; các mục ngoài trọng tâm, cũ, trùng hoặc chưa đủ đối chiếu không được dùng để tăng số lượng.


## Endpoint bị chặn hoặc thất bại

Lỗi dưới đây là của từng endpoint, không đồng nghĩa toàn bộ website không truy cập được. Một endpoint RSS lỗi vẫn có thể lấy bài qua HTML.

| Nguồn | Trạng thái | Endpoint | Lý do |
|---|---|---|---|
| tvpl | FAILED | https://thuvienphapluat.vn/rss | HTTP Error 404: Not Found |
| helpsme | FAILED | https://helpsme.misa.vn/2024/feed/ | HTTP Error 406: Not Acceptable |
| helpsme | FAILED | https://helpsme.misa.vn/2024/wp-json/wp/v2/kb?per_page=20&search=l%E1%BB%97i | HTTP Error 406: Not Acceptable |
| sis | FAILED | https://phanmemketoan.net/feed/ | HTTP Error 404: Not Found |
| sis | FAILED | https://phanmemketoan.net/wp-json/wp/v2/posts?per_page=20 | HTTP Error 404: Not Found |
| mssupport | FAILED | https://support.microsoft.com/en-us/feed | HTTP Error 404: Not Found |
| phoenix | FAILED | https://phoenix.security/feed/ | <urlopen error [WinError 10054] An existing connection was forcibly closed by the remote host> |
| longvan | FAILED | https://longvan.net/feed/ | HTTP Error 404: Page not found 1 |
| congdong | FAILED | https://congdongketoan.vn/feed/ | HTTP Error 404: Not Found |
| reddit | FAILED | https://www.reddit.com/r/sysadmin/search.json?q=IIS%20OR%20%22Windows%20Server%22%20OR%20%22Patch%20Tuesday%22&restrict_sr=on&limit=30&sort=top&t=year | <urlopen error [Errno 11003] getaddrinfo failed> |
| reddit | FAILED | https://www.reddit.com/r/sysadmin/.rss | <urlopen error [Errno 11003] getaddrinfo failed> |
| reddit | FAILED | https://www.reddit.com/r/sysadmin/comments/1o65i4e.json | <urlopen error [WinError 10061] No connection could be made because the target machine actively refused it> |
| reddit | FAILED | https://www.reddit.com/r/sysadmin/comments/1o65i4e/ | <urlopen error [WinError 10061] No connection could be made because the target machine actively refused it> |
| reddit | FAILED | https://www.reddit.com/r/sysadmin/comments/1o917ou.json | <urlopen error [WinError 10061] No connection could be made because the target machine actively refused it> |
| reddit | FAILED | https://www.reddit.com/r/sysadmin/comments/1o917ou/ | <urlopen error [WinError 10061] No connection could be made because the target machine actively refused it> |
| reddit | FAILED | https://www.reddit.com/r/sysadmin/comments/1o7e9a7.json | <urlopen error [WinError 10061] No connection could be made because the target machine actively refused it> |
| reddit | FAILED | https://www.reddit.com/r/sysadmin/comments/1o7e9a7/ | <urlopen error [WinError 10061] No connection could be made because the target machine actively refused it> |
| reddit | FAILED | https://www.reddit.com/r/sysadmin/comments/qpd42d.json | <urlopen error [WinError 10061] No connection could be made because the target machine actively refused it> |
| reddit | FAILED | https://www.reddit.com/r/sysadmin/comments/qpd42d/ | <urlopen error [WinError 10061] No connection could be made because the target machine actively refused it> |
| reddit | FAILED | https://www.reddit.com/r/sysadmin/comments/zkmdex.json | <urlopen error [WinError 10061] No connection could be made because the target machine actively refused it> |
| reddit | FAILED | https://www.reddit.com/r/sysadmin/comments/zkmdex/ | <urlopen error [WinError 10061] No connection could be made because the target machine actively refused it> |
| tvpl | FAILED | https://thuvienphapluat.vn/rss | HTTP Error 404: Not Found |
| sis | FAILED | https://phanmemketoan.net/feed/ | HTTP Error 404: Not Found |
| sis | FAILED | https://phanmemketoan.net/wp-json/wp/v2/posts?per_page=20 | HTTP Error 404: Not Found |
| mssupport | FAILED | https://support.microsoft.com/en-us/feed | HTTP Error 404: Not Found |
| longvan | FAILED | https://longvan.net/feed/ | HTTP Error 404: Page not found 1 |
| congdong | FAILED | https://congdongketoan.vn/feed/ | HTTP Error 404: Not Found |
| reddit | FAILED | https://www.reddit.com/r/sysadmin/search.json?q=IIS%20OR%20%22Windows%20Server%22%20OR%20%22Patch%20Tuesday%22&restrict_sr=on&limit=30&sort=top&t=year | <urlopen error [WinError 10061] No connection could be made because the target machine actively refused it> |
| reddit | FAILED | https://www.reddit.com/r/sysadmin/.rss | <urlopen error [WinError 10061] No connection could be made because the target machine actively refused it> |

## Phạm vi và giới hạn

- Ưu tiên RSS/API; HTML được dùng khi endpoint mở không có dữ liệu phù hợp.
- Reddit JSON được thử trước HTML. Nếu bị chặn, bản tóm tắt chỉ được giữ khi có mục đã đọc trong external_evidence.json; lỗi HTTP vẫn được báo cáo.
- external_evidence.json ghi những trang được đọc qua công cụ tìm kiếm web trong lần chuẩn bị dữ liệu, không giả lập thành phản hồi HTTP của crawler.
- RSS, WordPress REST và HTML đều là dữ liệu nguồn thực tế. Bằng chứng API ghi endpoint, checksum phản hồi và URL bài trong object; không cần tải lại HTML để giả lập một lần đọc khác.
- Discovery chỉ tạo ứng viên. Các bản tóm tắt tiếng Việt trong editorial.json đã được biên tập; refresh xác minh lại nguồn, không tự dịch hay tự cập nhật kết luận.
- Đợt dò ban đầu trong request_log.json không có timestamp từng request; các lần chạy script bàn giao đều ghi checkedAt.
- Không gán ngày xuất bản nguồn khi không tìm thấy. Thời gian xuất bản trong ứng dụng là thời gian import; ngày nguồn nếu có nằm trong nội dung.
- Đây là tập bài tham khảo, gồm cả tài liệu lịch sử. Bài cộng đồng ghi rõ tính chất trao đổi; không thay thế hướng dẫn nhà cung cấp hoặc văn bản gốc.
