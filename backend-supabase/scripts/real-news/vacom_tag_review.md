# Rà soát phân loại bài VACOM theo hệ thống hiện tại

**Trạng thái: đã được duyệt và áp dụng vào file seed; chưa chạy trên database thật.**

Đã rà 44 bài có source VACOM trong bộ seed 292 bài hiện tại, theo tiêu đề, tóm tắt và URL nguồn đã lưu. Không thấy bài nguồn khác nhắc VACOM trong tiêu đề/tóm tắt. Đây là đối chiếu code/schema/seed của repo; chưa đọc danh mục đang chạy trên database thật.

## 1. Cơ chế phân loại đang có

| Thành phần | Hiện trạng được xác nhận trong repo |
|---|---|
| Loại bài | `article_type` tham chiếu catalog `article_types`: mặc định news/Tin tức, issue/Báo lỗi, training/Đào tạo (HDSD). Không phải tags. |
| Sản phẩm/phân hệ | `product_id`, `module_id` riêng; module phải thuộc product. Dữ liệu mặc định có VACOM Bán hàng/Đơn hàng và VACOM Hóa đơn/Phát hành. |
| Tags | Catalog `tags` quản lý được, không có enum tên nhãn; gắn nhiều–nhiều trên revision qua `revision_tags`. Không có cây cha–con trong schema. |
| Giới hạn | Tối đa 10 nhãn hợp lệ/bài theo UI và API; resolve UUID của nhãn đang hoạt động trước khi ghi. |
| Nhãn mock UI | Lưu dữ liệu, Hiển thị. |
| Nhãn SQL seed cũ | Lưu dữ liệu, Hiển thị, Đồng bộ; không chứng minh đã có trên database thật nếu seed chưa chạy. |
| Seed tin sau cập nhật | 44 bài VACOM dùng tag đã duyệt trong bảng dưới; các nguồn khác giữ tag nhóm thu thập. Seed resolve tag theo normalized_name trong catalog thật khi chạy. |

Nguồn code: [catalog.ts](../../../frontend/src/features/catalog/catalog.ts), [MetadataFields.tsx](../../../frontend/src/features/catalog/MetadataFields.tsx), [catalog-api.ts](../../../frontend/src/features/catalog/catalog-api.ts), [schema](../../supabase/migrations/20261218000100_private_baseline.sql), [catalog loại bài](../../supabase/migrations/20261226000600_manage_article_types.sql), [seed-demo.sql](../seed-demo.sql), [template seed tin](seed-real-news.template.sql).

## 2. Bài từ VACOM và bài về sản phẩm VACOM

| Phạm vi nội dung | Số bài | Cách xử lý product |
|---|---:|---|
| Thuế/kế toán áp dụng chung | 15 | Để NULL, không gắn sản phẩm VACOM chỉ dựa vào tên nguồn. |
| Sản phẩm VACOM | 6 | 5 bài VACOM Online, 1 bài VACOM vaShop; chỉ là tên sản phẩm đề xuất để đối chiếu catalog. |
| Cảnh báo hạ tầng dùng chung | 1 | Để NULL, không gắn sản phẩm VACOM chỉ dựa vào tên nguồn. |
| Chính sách dữ liệu VACOM | 1 | Để NULL, không gắn sản phẩm VACOM chỉ dựa vào tên nguồn. |
| HTKK (phần mềm bên ngoài VACOM) | 21 | Để NULL, không gắn sản phẩm VACOM chỉ dựa vào tên nguồn. |

VACOM Online và VACOM vaShop chưa có tên trùng chính xác trong catalog mặc định đã đọc. Không mặc định chúng đồng nghĩa với VACOM Bán hàng hoặc VACOM Hóa đơn. HTKK là phần mềm bên ngoài VACOM. Bản hướng dẫn vaShop bao phủ nhiều phân hệ nên chưa chọn một module duy nhất.

## 3. Nhãn đã đưa vào seed

Nhãn cũ **Đồng bộ** phù hợp trực tiếp với 3 bài về plugin/nhận hóa đơn. Chưa có cơ sở gắn **Lưu dữ liệu** hoặc **Hiển thị** chỉ vì bài có từ “xuất XML”, “báo cáo” hay “cập nhật”. Các nhãn rộng của seed tin có thể giữ nơi đúng chủ đề, nhưng cần nhãn chuyên môn để lọc chính xác hơn.

Đã đưa 21 tên nhãn chuyên môn vào seed. Dấu `*` nghĩa là chưa thấy trong danh mục mặc định của repo. Khi chạy SQL, tag trùng normalized_name đang hoạt động được tái sử dụng; chỉ tạo tên còn thiếu. Nếu trùng tag đã vô hiệu hóa, transaction dừng và rollback; không tự kích hoạt lại.

| Nhãn | Số bài trong seed | Nguồn danh mục |
|---|---:|---|
| Chính sách Thuế – Kế toán | 36 | Seed tin hiện tại |
| Cập nhật phần mềm | 23 | Seed tự resolve theo catalog thật |
| HTKK | 22 | Seed tự resolve theo catalog thật |
| Quản lý thuế | 9 | Seed tự resolve theo catalog thật |
| Hóa đơn điện tử | 7 | Seed tự resolve theo catalog thật |
| Thuế TNDN | 5 | Seed tự resolve theo catalog thật |
| Báo cáo tài chính | 5 | Seed tự resolve theo catalog thật |
| Thuế TNCN | 5 | Seed tự resolve theo catalog thật |
| Thuế GTGT | 4 | Seed tự resolve theo catalog thật |
| Hộ kinh doanh | 4 | Seed tự resolve theo catalog thật |
| Đồng bộ | 3 | Seed SQL cũ |
| VACOM Plugin | 3 | Seed tự resolve theo catalog thật |
| Bảo mật | 2 | Seed tự resolve theo catalog thật |
| Chế độ kế toán | 2 | Seed tự resolve theo catalog thật |
| Đăng ký thuế | 2 | Seed tự resolve theo catalog thật |
| Thuế bảo vệ môi trường | 2 | Seed tự resolve theo catalog thật |
| Khắc phục lỗi phần mềm kế toán | 1 | Seed tin hiện tại |
| Hạ tầng IT doanh nghiệp | 1 | Seed tin hiện tại |
| IIS | 1 | Seed tự resolve theo catalog thật |
| .NET Framework | 1 | Seed tự resolve theo catalog thật |
| Dữ liệu cá nhân | 1 | Seed tự resolve theo catalog thật |
| Tiền lương | 1 | Seed tự resolve theo catalog thật |
| Lao động – BHXH | 1 | Seed tự resolve theo catalog thật |
| Thuế nhà thầu | 1 | Seed tự resolve theo catalog thật |
| Phí – lệ phí | 1 | Seed tự resolve theo catalog thật |

Tên sản phẩm dùng product, không tạo tag VACOM Online/VACOM vaShop thay cho product. VACOM Plugin là thành phần plugin nên được đề xuất như nhãn kỹ thuật. Phiên bản HTKK/plugin nằm ở nội dung/ngữ cảnh phiên bản, không tạo tag cho mỗi số phiên bản. Mã CVE/KB giữ trong `error_codes` và nội dung như dữ liệu hiện có.

## 4. Bảng phân loại cho từng bài

Cột cũ ghi baseline trước cập nhật; cột đã áp dụng là tên tag trong editorial.json/articles.json. UUID được resolve khi chạy SQL, không lấy ID mock.

| # | Bài và link gốc | Loại cũ → đã áp dụng | Tag cũ | Tags đã áp dụng |
|---:|---|---|---|---|
| 1 | [VACOM giới thiệu cách xử lý hóa đơn máy tính tiền có sai sót](https://vacom.com.vn/hoa-don-dien-tu-khoi-tao-tu-may-tinh-tien-lap-sai-chi-duoc-lap-hoa-don-thay-the-tu-01-07-2026) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, Hóa đơn điện tử* |
| 2 | [VACOM tổng hợp phạm vi hướng dẫn thuế TNDN trong Thông tư 20/2026](https://vacom.com.vn/thong-tu-202026tt-btc-huong-dan-thue-tndn-tu-1232026-va-ky-tinh-thue-nam-2025) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, Thuế TNDN* |
| 3 | [VACOM Online: kiểm tra và cập nhật plugin khi không nhận được hóa đơn](https://vacom.com.vn/cap-nhat) | Báo lỗi → Báo lỗi | Khắc phục lỗi phần mềm kế toán | Khắc phục lỗi phần mềm kế toán, Đồng bộ, VACOM Plugin*, Hóa đơn điện tử* |
| 4 | [VACOM thông báo bổ sung CAPTCHA và cập nhật plugin cho hóa đơn máy tính tiền](https://vacom.com.vn/thong-bao-cap-nhat-bo-sung-thao-tac-nhap-captcha-khi-tra-cuu-hoa-don-mtt) | Báo lỗi → Tin tức | Khắc phục lỗi phần mềm kế toán | Đồng bộ, VACOM Plugin*, Hóa đơn điện tử*, Cập nhật phần mềm* |
| 5 | [VACOM cảnh báo riêng hai vấn đề bảo mật ASP.NET và IIS tháng 12/2026](https://vacom.com.vn/lo-hong-cve-2026-142748-tren-aspnet-canh-bao-bao-mat) | Tin tức → Tin tức | Hạ tầng IT doanh nghiệp | Hạ tầng IT doanh nghiệp, Bảo mật*, IIS*, .NET Framework* |
| 6 | [VACOM Online: thiết lập tự động đồng bộ hóa đơn với plugin từ 1.2.0](https://vacom.com.vn/huong-dan-dong-bo-tu-dong-hoa-don-dien-tu-ve-phan-mem-ke-toan-online-vacom) | Báo lỗi → Đào tạo (HDSD) | Khắc phục lỗi phần mềm kế toán | Đồng bộ, VACOM Plugin*, Hóa đơn điện tử* |
| 7 | [VACOM: tài liệu tham khảo Thông tư 89 về quản lý thuế năm 2026](https://vacom.com.vn/toan-van-thong-tu-892026tt-btc-quy-dinh-chi-tiet-luat-quan-ly-thue-va-nghi-dinh-2522026nd-cp) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, Quản lý thuế* |
| 8 | [VACOM: thông tin người mua trên hóa đơn khi khách không cung cấp dữ liệu](https://vacom.com.vn/chinh-thuc-ghi-ban-cho-nguoi-tieu-dung-tren-hoa-don-neu-nguoi-mua-khong-cung-cap-thong-tin) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, Hóa đơn điện tử* |
| 9 | [VACOM: giới thiệu Nghị định 254 về hóa đơn và chứng từ điện tử](https://vacom.com.vn/nghi-dinh-2542026nd-cp-huong-dan-luat-quan-ly-thue-ve-hoa-don-dien-tu-chung-tu-dien-tu) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, Hóa đơn điện tử*, Quản lý thuế* |
| 10 | [VACOM: các nội dung sửa đổi quản lý thuế được dẫn từ Thông tư 21](https://vacom.com.vn/tt-212026-sua-doi-tt-802021-huong-dan-luat-quan-ly-thue-2019-va-nd-1262020-1) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, Quản lý thuế* |
| 11 | [VACOM: phạm vi chính sách xử lý dữ liệu cá nhân của khách hàng](https://vacom.com.vn/chinh-sach-bao-ve-du-lieu-ca-nhan) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Dữ liệu cá nhân*, Bảo mật* |
| 12 | [VACOM: đọc hướng dẫn GTGT trong Thông tư 18/2026](https://vacom.com.vn/thong-tu-182026tt-btc-huong-dan-moi-ve-thue-gtgt-theo-luat-thue-gtgt-2024) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, Thuế GTGT* |
| 13 | [VACOM: chính sách cho hộ và cá nhân kinh doanh theo Nghị định 68](https://vacom.com.vn/nghi-dinh-682026nd-cp-huong-dan-chinh-sach-thue-moi-cho-ho-kinh-doanh-va-ca-nhan-kinh-doanh-tu-nam-2026) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, Hộ kinh doanh*, Quản lý thuế* |
| 14 | [VACOM Online: xuất XML báo cáo tài chính để nhập vào HTKK](https://vacom.com.vn/huong-dan-ket-xuat-bctc-vao-htkk-tren-vacom-online) | Báo lỗi → Đào tạo (HDSD) | Khắc phục lỗi phần mềm kế toán | Báo cáo tài chính*, HTKK* |
| 15 | [VACOM: cân nhắc thủ tục chuyển hộ kinh doanh sang doanh nghiệp](https://vacom.com.vn/loi-ich-va-thu-tuc-chuyen-ho-kinh-doanh-len-doanh-nghiep) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, Hộ kinh doanh* |
| 16 | [VACOM: chứng từ thanh toán lương trong nội dung Công văn 218](https://vacom.com.vn/toan-van-cong-van-218cst-tn-ap-dung-chung-tu-thanh-toan-khong-dung-tien-mat-khi-thanh-toan-luong) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, Thuế TNDN*, Tiền lương* |
| 17 | [VACOM Online: chuẩn bị dữ liệu kế toán theo Thông tư 99](https://vacom.com.vn/ke-toan) | Báo lỗi → Tin tức | Khắc phục lỗi phần mềm kế toán | Chế độ kế toán*, Báo cáo tài chính*, Cập nhật phần mềm* |
| 18 | [VACOM: đối chiếu hướng dẫn kê khai TNCN quý hai năm 2026](https://vacom.com.vn/cong-cv-4021ct-nvt-ngay-16062026-huong-dan-viec-ke-khai-thue-q22026-va-xu-ly-to-khai-thang-042026) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, Thuế TNCN* |
| 19 | [VACOM vaShop: bản hướng dẫn các phân hệ và quản lý số dư](https://vacom.com.vn/huong-dan-su-dung-phan-mem-ke-toan-ban-hang-ho-kinh-doanh-vacom-vashop) | Báo lỗi → Đào tạo (HDSD) | Khắc phục lỗi phần mềm kế toán | Hộ kinh doanh* |
| 20 | [VACOM: mẫu thông báo sai sót trong tình huống hóa đơn thay thế](https://vacom.com.vn/hoa-don-thay-the-co-can-gui-mau-04ss-khong) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, Hóa đơn điện tử* |
| 21 | [VACOM: rà soát thông tin căn cước trong hồ sơ bảo hiểm năm 2025](https://vacom.com.vn/cap-nhap-cccd-vao-bhxh-tu-ngay-01-04-2025) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, Lao động – BHXH* |
| 22 | [VACOM: chuẩn bị dữ liệu người lao động cho quy trình hoàn TNCN](https://vacom.com.vn/quy-trinh-hoan-thue-thu-nhap-ca-nhan-tncn) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, Thuế TNCN* |
| 23 | [VACOM: trao đổi lựa chọn phương pháp thuế hộ kinh doanh tại thời điểm 2025](https://vacom.com.vn/ca-nhan-kinh-doanh-nen-chon-thue-khoan-hay) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, Hộ kinh doanh* |
| 24 | [VACOM giới thiệu HTKK 5.8.9 hỗ trợ hồ sơ đăng ký thuế 20-ĐKT-TH](https://vacom.com.vn/htkk-589-phan-mem-ho-tro-ke-khai-moi-nhat) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Đăng ký thuế* |
| 25 | [VACOM giới thiệu thay đổi quyết toán TNCN trong HTKK 5.8.6](https://vacom.com.vn/htkk-586-phan-mem-ho-tro-ke-khai-moi-nhat) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Thuế TNCN* |
| 26 | [VACOM giới thiệu HTKK 5.8.4 và bộ mẫu theo Thông tư 89](https://vacom.com.vn/htkk-584-phan-mem-ho-tro-ke-khai-moi-nhat) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Thuế GTGT* |
| 27 | [VACOM: HTKK 5.8.3 sửa điều kiện nhập chỉ tiêu và kỳ kê khai nhà thầu](https://vacom.com.vn/htkk-583-phan-mem-ho-tro-ke-khai-moi-nhat) | Báo lỗi → Tin tức | Khắc phục lỗi phần mềm kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Thuế nhà thầu* |
| 28 | [VACOM: các nhóm quy định được HTKK 5.8.2 hỗ trợ](https://vacom.com.vn/htkk-582-phan-mem-ho-tro-ke-khai-moi-nhat) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Quản lý thuế* |
| 29 | [VACOM: HTKK 5.8.1 điều chỉnh mẫu 06/TNCN và dữ liệu hoàn thuế](https://vacom.com.vn/htkk-581-phan-mem-ho-tro-ke-khai-moi-nhat) | Báo lỗi → Tin tức | Khắc phục lỗi phần mềm kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Thuế TNCN* |
| 30 | [VACOM: HTKK 5.8.0 cập nhật lựa chọn cơ quan nhận hồ sơ](https://vacom.com.vn/htkk-580-phan-mem-ho-tro-ke-khai-moi-nhat) | Báo lỗi → Tin tức | Khắc phục lỗi phần mềm kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Quản lý thuế*, Thuế GTGT* |
| 31 | [VACOM: HTKK 5.7.9 bổ sung khả năng lập hồ sơ theo Thông tư 89](https://vacom.com.vn/htkk-579-phan-mem-ho-tro-ke-khai-moi-nhat) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Thuế TNDN* |
| 32 | [VACOM: HTKK 5.7.8 cập nhật danh mục địa bàn và báo cáo tài chính](https://vacom.com.vn/htkk-578-phan-mem-ho-tro-ke-khai-moi-nhat) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Báo cáo tài chính*, Quản lý thuế* |
| 33 | [VACOM: HTKK 5.7.7 thêm biểu dữ liệu vận chuyển và sửa báo cáo](https://vacom.com.vn/htkk-577-phan-mem-ho-tro-ke-khai-moi-nhat) | Báo lỗi → Tin tức | Khắc phục lỗi phần mềm kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Báo cáo tài chính* |
| 34 | [VACOM: thông báo HTKK có số phiên bản khác nhau giữa tiêu đề và nội dung](https://vacom.com.vn/htkk-556-phan-mem-ho-tro-ke-khai-moi-nhat-1) | Báo lỗi → Tin tức | Khắc phục lỗi phần mềm kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm* |
| 35 | [VACOM: HTKK 5.7.5 và các chế độ báo cáo được thông báo hỗ trợ](https://vacom.com.vn/htkk-575-phan-mem-ho-tro-ke-khai-moi-nhat) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Chế độ kế toán*, Báo cáo tài chính* |
| 36 | [VACOM: HTKK 5.7.4 sửa thông tin trên các mẫu khai theo TT89 và TT90](https://vacom.com.vn/htkk-574-phan-mem-ho-tro-ke-khai-moi-nhat) | Báo lỗi → Tin tức | Khắc phục lỗi phần mềm kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Đăng ký thuế* |
| 37 | [VACOM: HTKK 5.7.3 bổ sung mẫu liên quan tài sản mã hóa và gia hạn thuế](https://vacom.com.vn/htkk-573-phan-mem-ho-tro-ke-khai-moi-nhat) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Quản lý thuế* |
| 38 | [VACOM: HTKK 5.7.1 thay đổi kiểm tra phụ lục giảm thuế](https://vacom.com.vn/htkk-571-phan-mem-ho-tro-ke-khai-moi-nhat) | Báo lỗi → Tin tức | Khắc phục lỗi phần mềm kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Thuế GTGT* |
| 39 | [VACOM: HTKK 5.7.0 điều chỉnh kiểm tra mốc ngày trên mẫu TNDN](https://vacom.com.vn/htkk-570-phan-mem-ho-tro-ke-khai-moi-nhat) | Báo lỗi → Tin tức | Khắc phục lỗi phần mềm kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Thuế TNDN* |
| 40 | [VACOM: HTKK 5.6.9 cập nhật danh mục phí và các phụ lục liên quan](https://vacom.com.vn/htkk-557-phan-mem-ho-tro-ke-khai-moi-nhat-1) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Phí – lệ phí* |
| 41 | [VACOM: HTKK 5.6.8 cập nhật địa bàn và kỳ kê khai TNCN](https://vacom.com.vn/htkk-568-phan-mem-ho-tro-ke-khai-moi-nhat) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Quản lý thuế*, Thuế TNCN* |
| 42 | [VACOM: HTKK 5.6.7 thêm mã thuế bảo vệ môi trường theo thông báo](https://vacom.com.vn/thong-bao-nang-cap-ung-dung-ho-tro-ke-khai-htkk-phien-ban-567) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Thuế bảo vệ môi trường* |
| 43 | [VACOM: HTKK 5.6.5 bổ sung mẫu thuế TNDN theo Thông tư 21](https://vacom.com.vn/htkk-565-phan-mem-ho-tro-ke-khai-moi-nhat) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Thuế TNDN* |
| 44 | [VACOM: HTKK 5.7.2 và danh mục thuế của xăng dầu tại mốc thông báo](https://vacom.com.vn/htkk-572-phan-mem-ho-tro-ke-khai-moi-nhat) | Tin tức → Tin tức | Chính sách Thuế – Kế toán | Chính sách Thuế – Kế toán, HTKK*, Cập nhật phần mềm*, Thuế bảo vệ môi trường* |

## 5. Các thay đổi đã áp dụng và ghi chú nguồn

- Đã áp dụng 40 Tin tức, 1 Báo lỗi, 3 Đào tạo (HDSD); 13 bài đổi loại so với seed cũ.
- Bài #6 đồng bộ tự động, #14 xuất XML BCTC và #19 hướng dẫn vaShop là HDSD; cách gán toàn bộ nhóm support thành issue hiện tại chưa phân biệt được chúng.
- Các bài HTKK #24–44 đều là thông báo phiên bản/cập nhật; không gán Báo lỗi chỉ vì thông báo có mục sửa lỗi. Cả 21 bài dùng nhãn HTKK, không gán product VACOM.
- Bài #11 chính sách dữ liệu cá nhân đã bỏ tag Thuế – Kế toán, chuyển sang Dữ liệu cá nhân/Bảo mật.
- Bài #34 có mâu thuẫn số phiên bản 5.5.6/5.7.6: cần xác minh nguồn trước khi công khai; không tạo tag “lỗi phiên bản” rồi coi đây là lỗi phần mềm.
- Bài #2 có ngày trong nguồn không nhất quán. Các bài #20–23 có ngữ cảnh lịch sử; giữ nguyên mốc nguồn khi phân loại, không tự gắn nghĩa “mới nhất”.
- Tất cả bộ tag đều trong giới hạn 10 tags/bài; số nhiều nhất hiện là 5.

## 6. Đối chiếu danh mục thật trước khi gắn ID

Có thể đọc qua API hiện có `GET admin/catalog/tags?includeInactive=true&pageSize=100&page=1` (phân trang đến hết), hoặc chạy [vacom_catalog_snapshot.sql](vacom_catalog_snapshot.sql) bằng phiên có quyền đọc catalog. Truy vấn chỉ SELECT các nhãn, loại bài, sản phẩm và phân hệ; không đổi dữ liệu.
Khi đối chiếu: dùng `normalized_name` để tìm nhãn trùng, chỉ chọn nhãn đang hoạt động; kiểm tra danh mục loại bài còn hoạt động; resolve product/module đúng quan hệ. Không lấy ID mock saving/display làm UUID database.
Seed vẫn gồm 292 bài; 44 bài VACOM đã đổi metadata, nội dung nguồn và các cảnh báo trên giữ nguyên. Bản cũ còn nguyên được nâng cấp bằng revision 2, giữ nguyên revision 1 và tag lịch sử. Bài đã sửa, có nháp hoặc đã lưu trữ được giữ lại; NOTICE ghi số cần rà thủ công. Chạy lại không tạo thêm revision. Chưa chạy database thật. JSON chi tiết: [vacom_tag_review.json](vacom_tag_review.json).
