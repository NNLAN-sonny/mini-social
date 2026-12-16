# Kho hướng dẫn xử lý sự cố nội bộ — đặc tả nháp v0.9

Ngày: 15/12/2026. Trạng thái: đã xác nhận nhu cầu nền tảng và phạm vi đơn giản; các đề xuất kỹ thuật/ngưỡng nghiệm thu còn cần kiểm chứng.

Bộ spec chi tiết MVP được tập hợp tại [docs/specs/README.md](specs/README.md), gồm từng chức năng, contract API, mô hình dữ liệu, kế hoạch triển khai và nghiệm thu. Các điểm chưa rõ có ID, giả thuyết và giai đoạn bị chặn tại [sổ quyết định](specs/00-decisions.md). Tài liệu này giữ vai trò tổng quan; chi tiết triển khai theo bộ spec và các quyết định sau review, không coi mọi đề xuất bên dưới là yêu cầu đã được người dùng xác nhận.

## 1. Bài toán và kết quả mong muốn

Sales và nhân sự triển khai cần tự tìm được hướng dẫn phù hợp với lỗi khách hàng gặp, thực hiện các bước được phép và chuyển cho lập trình viên kèm đủ thông tin khi cần. Giảm thời gian giải thích lặp lại của nhóm lập trình.

Đơn vị tri thức là một tình huống lỗi có hướng dẫn đã kiểm chứng. Một bài có thể được dùng cho nhiều lần phát sinh lỗi. Bài tri thức không thay thế ticket theo dõi từng sự cố khách hàng.

Đo thời gian hỗ trợ lặp lại trước khi chạy thử; sau pilot so sánh trên nhóm tình huống tương đương. Lượt xem và lượt click chỉ là tín hiệu sử dụng, không chứng minh xử lý thành công.

## 2. Quyết định đã xác nhận và điểm còn mở

- Có hai role Admin và Viewer; Viewer được xem mọi bài đã xuất bản. Chưa cần phân quyền theo dự án/khách hàng.
- Admin là người biên soạn/xuất bản trong MVP.
- Quy mô công ty khoảng 50 người; chưa biết tải đồng thời, số bài và dung lượng tệp.
- Stack đã chốt: React + Vite + TypeScript cho frontend dạng SPA, ASP.NET Core cho backend và Microsoft SQL Server cho dữ liệu. Quyết định này thay hướng Next.js trước đó; không dùng PostgreSQL được đề xuất ở v0.1.
- Thiết kế hỗ trợ truy cập từ Internet sau đăng nhập; công ty đã có website nội bộ và chấp nhận phương án kết nối thành module. Cách tích hợp và đăng nhập chung chưa xác định.
- Chưa rõ hạ tầng, ngân sách, phiên bản/edition SQL Server, khả năng Full-Text Search, cách triển khai và đăng nhập của website hiện có. Đây là các việc khảo sát kỹ thuật trước triển khai production, không cản trở chốt luồng MVP.
- Nội dung tiếng Việt là chính, có thuật ngữ và mã lỗi tiếng Anh.
- Viewer chưa gửi yêu cầu hỗ trợ trong MVP. Phản hồi hữu ích có cấu trúc là đề xuất chưa được xác nhận, tạm để ngoài MVP nhằm giữ phạm vi đơn giản.
- Khi chưa giải quyết được, tiếp tục dùng kênh liên hệ hiện tại của công ty. Cần dễ bổ sung module yêu cầu hỗ trợ về sau.

## 3. Phạm vi MVP đề xuất

Admin:

- Cấp, khóa tài khoản và đặt lại quyền truy cập; không có đăng ký công khai. Tái sử dụng hệ thống danh tính công ty nếu phù hợp.
- Tạo, sửa, xem trước, xuất bản, lưu trữ bài; lưu lịch sử nội dung và người thay đổi.
- Quản lý sản phẩm, phân hệ, nhãn và các cách gọi tương đương.
- Đính kèm hình/tệp; nhập chú thích giúp tìm kiếm và hiểu nội dung.
- Ghim/bỏ ghim bài đã xuất bản để thông báo sự cố đang xảy ra; quản lý thông báo hiện hành theo mục 5.1.
- Xem các truy vấn không có kết quả để cải thiện bài.

Viewer:

- Đăng nhập, tìm bằng triệu chứng/từ khóa/mã lỗi; lọc sản phẩm, phân hệ, nhãn khi có dữ liệu; xem mô tả phiên bản áp dụng, chưa có lọc khoảng phiên bản tự động.
- Xem tóm tắt, điều kiện áp dụng, hướng dẫn, hình và tải tệp được phép.
- Tra nhanh bài bằng mã số ngắn, cố định; ví dụ Admin nói “Em tra mã 123”.
- Thấy khu vực sự cố hiện tại ngay khi mở trang chủ sau đăng nhập, không cần tìm kiếm; mở bài hướng dẫn liên quan từ thông báo.
- MVP chỉ đọc/tìm/tải tệp; chưa có gửi yêu cầu hỗ trợ hoặc bình luận.

Chưa đưa vào MVP: gửi yêu cầu hỗ trợ, phản hồi hữu ích, news feed, chat, hệ thống điểm/danh tiếng, bình luận tự do, chatbot AI, tìm kiếm nội dung ảnh bằng OCR và tích hợp ticket tự động. Cân nhắc sau khi có bằng chứng cần thiết.

## 4. Cấu trúc một bài

Đã xác nhận theo phản hồi: màn soạn bài có ba trường bắt buộc gồm tiêu đề, mô tả lỗi và phương án xử lý. Hai phần nội dung được tách rõ để dễ viết, đọc và tìm kiếm; không quay lại form nhiều trường ở v0.5.

| Thành phần trên màn soạn bài | Cách sử dụng |
| --- | --- |
| Tiêu đề | Bắt buộc; khuyến khích mô tả triệu chứng bằng ngôn ngữ người hỗ trợ sử dụng |
| Mô tả lỗi | Bắt buộc; rich-text editor mô tả hiện tượng, thông báo lỗi và hoàn cảnh xảy ra; hỗ trợ ảnh và tệp |
| Phương án xử lý | Bắt buộc; rich-text editor trình bày các bước xử lý, kết quả cần kiểm tra và hướng liên hệ nếu chưa được; hỗ trợ ảnh và tệp |
| Thông tin bổ sung | Mặc định thu gọn, không bắt buộc: sản phẩm, phân hệ, phiên bản, mã lỗi, cách gọi khác, nhãn |
| Mã bài, tác giả, thời gian | Hệ thống tự cấp/ghi nhận, không bắt Admin nhập |
| Lưu nháp / Xem trước / Xuất bản | Các thao tác rõ ràng ở cuối hoặc thanh công cụ |

Trong mỗi editor có gợi ý ngắn để Admin dễ viết; không bắt điền thêm mục con. Phần mô tả gợi ý “Người dùng gặp hiện tượng gì, khi thực hiện thao tác nào?”. Phần phương án gợi ý “Các bước xử lý, cách kiểm tra kết quả và khi nào cần liên hệ kỹ thuật”. Cần phân biệt đoạn gợi ý/placeholder với nội dung thực; khung mẫu trống không được tính là nội dung hợp lệ. Lưu nháp cho phép thiếu trường; xuất bản yêu cầu cả ba trường có nội dung thực. Giả định D-03 trong bộ spec chi tiết yêu cầu có chữ hiển thị ở cả hai phần (chú thích ảnh cũng được), ảnh/tệp bổ trợ; cần chủ dự án rà lại yêu cầu này.

Mã lỗi, điều kiện áp dụng và nguyên nhân có thể viết trực tiếp trong mô tả lỗi; kết quả mong đợi và điều kiện chuyển kỹ thuật viết trong phương án xử lý. Không yêu cầu nhập lại ở metadata. Các thao tác ảnh/tệp nằm trong từng editor; metadata kỹ thuật của file do hệ thống ghi nhận. Chú thích ảnh là tùy chọn được khuyến khích.

Thông tin bổ sung để trống nghĩa là chưa xác định/chưa gắn nhãn, không phải áp dụng mọi sản phẩm/phiên bản. Tìm kiếm mặc định vẫn bao gồm bài thiếu metadata; khi người dùng lọc cụ thể cần có tùy chọn xem thêm bài chưa phân loại. Không tự suy ra tương thích phiên bản từ văn bản rồi trình bày như thông tin đã xác minh.

Mỗi article revision lưu riêng ErrorDescription và Resolution, không ghép thành một ô nội dung duy nhất. Trang chi tiết hiển thị hai phần “Mô tả lỗi” và “Phương án xử lý”. Chỉ mục tìm kiếm bao gồm tiêu đề và cả hai phần dù không có metadata; baseline ưu tiên tiêu đề/mô tả lỗi hơn phương án xử lý, trọng số cần đo. Semantic search có thể chia từng phần theo heading/đoạn, giữ ngữ cảnh tiêu đề và loại phần. Nếu sau này thêm gợi ý trích xuất mã lỗi/nhãn bằng AI, đó là tính năng tùy chọn cần Admin duyệt, không là điều kiện xuất bản trong MVP.

Ngày cập nhật do hệ thống ghi nhận tự động; ngày xác minh chỉ đổi khi Admin thực hiện thao tác xác nhận nội dung, không đồng nhất với mọi lần lưu. Ghim sự cố là thao tác riêng trên bài đã xuất bản, không thêm một nhóm trường bắt buộc khi viết bài thường.

Nghiệm thu: Admin có thể lưu nháp chưa đầy đủ, nhưng chỉ xuất bản khi tiêu đề, mô tả lỗi và phương án xử lý đều có nội dung thực; ảnh/tệp là tùy chọn và có thể gắn trong từng phần; không buộc chọn sản phẩm hoặc nhập nhãn; bài không có metadata vẫn được tìm thấy; mã/tác giả/thời gian được tự ghi nhận; editor không xuất bản một mẫu trống như hướng dẫn đã hoàn chỉnh. Sửa một trong hai phần nội dung tạo revision nháp theo vòng đời bài hiện có.

Ví dụ tiêu đề: “Không đăng nhập được sau khi đổi mật khẩu”. Cách gọi khác: “không vào được”, “sai mật khẩu”, “login failed”. Ví dụ chỉ minh họa cách biên soạn; không khẳng định các triệu chứng có cùng nguyên nhân.

Một triệu chứng có nhiều nguyên nhân phải có điều kiện phân biệt. Thao tác sửa dữ liệu, chạy SQL hoặc thay cấu hình hệ thống phải được đánh dấu dành cho kỹ thuật; Viewer được hướng dẫn thu thập thông tin và chuyển tiếp.

### 4.1. Mã tra cứu bài ngắn và cố định

Nhu cầu đã xác nhận: mỗi bài có ID ngắn dễ đọc, dễ nhớ để Admin hướng dẫn “Em tra mã 123” thay vì đọc cả tiêu đề. Dùng số tăng dần; đây là mã định danh lâu dài, không phải số thứ tự vị trí trong danh sách.

- Hệ thống cấp ArticleCode duy nhất khi tạo bài; không cho sửa, đánh lại số hay tái sử dụng mã của bài đã xóa/lưu trữ. Có thể có khoảng trống giữa các số, không yêu cầu liên tục.
- Mã gắn với bài, giữ nguyên khi đổi tiêu đề, sửa nội dung, xuất bản revision mới hoặc ghim/bỏ ghim. Revision có ID riêng. Cấp số bằng cơ chế database an toàn khi tạo đồng thời (identity/sequence + unique constraint), không dùng MAX + 1.
- Hiển thị “Mã bài: 123” trên chi tiết, kết quả tìm kiếm, danh sách quản trị và thông báo ghim. Có thao tác sao chép mã/liên kết, đường dẫn đề xuất /articles/123.
- Ô tìm kiếm dùng chung có gợi ý “Nhập mã bài, triệu chứng hoặc mã lỗi”. Cú pháp #123 xác định rõ tìm mã bài; nhập số 123 cũng ưu tiên một lối mở nhanh nếu có bài mã 123 được phép đọc, đồng thời vẫn trả các kết quả từ khóa/mã lỗi phù hợp để tránh nhầm với lỗi có mã số. Nhập số không tự chuyển trang.
- Tra mã là phép so khớp chính xác có index, không fuzzy và không cần semantic/embedding. Khi tra mã rõ ràng, không để bộ lọc tìm kiếm cũ vô tình che bài; server vẫn kiểm tra quyền và trạng thái xuất bản.
- Viewer chỉ mở được bài đã xuất bản. Mã không tồn tại và mã thuộc draft đều trả thông báo chung “Không tìm thấy bài có thể truy cập”, không lộ tiêu đề hoặc sự tồn tại của draft.
- Bài đã lưu trữ hiển thị thông báo ngừng áp dụng theo chính sách liên kết cũ, có bài thay thế nếu được Admin thiết lập. Không hiện hướng dẫn cũ như còn hiệu lực.
- Mã dễ đoán là thiết kế có chủ đích trong phạm vi nội bộ; quyền vẫn phải được kiểm tra trên mọi API/file, không dựa vào việc giấu ID.

Nghiệm thu: tạo đồng thời không trùng mã; đổi tiêu đề/revision không đổi mã; #123 mở lối tới đúng bài được xuất bản; tìm 123 ưu tiên tra bài nhưng không loại kết quả mã lỗi số; Viewer không đọc được draft qua mã; mã đã dùng không được cấp cho bài khác.

## 5. Luồng và vòng đời nội dung

1. Admin chuyển một lỗi đã xử lý thành bản nháp theo mẫu.
2. Người hiểu sản phẩm xác minh điều kiện áp dụng và cách xử lý. MVP cho phép Admin tự xác minh, ghi rõ người và thời điểm.
3. Xuất bản để Viewer tìm thấy. Chỉ bài đã xuất bản xuất hiện trong tìm kiếm của Viewer.
4. Viewer đối chiếu triệu chứng, sản phẩm và phiên bản trước khi thực hiện hướng dẫn.
5. Nếu chưa xử lý được, Viewer thu thập thông tin theo hướng dẫn và liên hệ kỹ thuật qua kênh hiện tại; không có form tạo yêu cầu trong ứng dụng.
6. Admin dùng trao đổi hỗ trợ hiện tại và thống kê tìm kiếm để sửa bài hoặc bổ sung một tình huống mới.

Trạng thái bài: draft → published → archived. Sửa bài đã xuất bản bằng một revision nháp; Viewer tiếp tục xem revision đã xuất bản đến khi bản sửa được xuất bản. Lưu lịch sử và khả năng phục hồi revision. Bài archived bị loại khỏi tìm kiếm; liên kết cũ báo bài đã ngừng áp dụng và gợi ý bài thay thế nếu có.

Chu kỳ rà soát ban đầu đề xuất 90 ngày hoặc khi sản phẩm thay đổi. Ngày cập nhật gần nhất khác ngày xác minh gần nhất. Bài quá hạn rà soát hiển thị cảnh báo, không tự biến thành nội dung đã được xác minh.

### 5.1. Ghim bài để thông báo sự cố hiện tại

Nhu cầu đã xác nhận: Admin có thể ghim bài với ý nghĩa lỗi đang xảy ra, mọi người mở website là thấy. MVP có ghim/bỏ ghim; các chi tiết bên dưới là đề xuất thiết kế, chưa phải yêu cầu người dùng đã xác nhận.

- Trang chủ sau đăng nhập có vùng “Sự cố đang diễn ra” phía trên danh sách bài. Ô tìm kiếm vẫn dễ thấy. Có thể hiển thị dải thông báo gọn ở các trang khác để người đi thẳng vào liên kết bài cũng nhận biết sự cố.
- Thông báo gồm tiêu đề dễ hiểu, sản phẩm/phạm vi ảnh hưởng, tóm tắt hiện tượng, trạng thái, thời điểm cập nhật và liên kết tới bài hướng dẫn. Nếu chưa xác định phạm vi thì ghi rõ, không suy ra mọi khách hàng đều bị ảnh hưởng.
- Chỉ Admin tạo/sửa/đóng thông báo, chỉ tham chiếu bài đang xuất bản. Không được ghim draft hoặc làm lộ nội dung draft qua thông báo.
- Đề xuất trạng thái tối giản: active (đang xảy ra) và resolved (đã xử lý). Tóm tắt có thể ghi giải pháp tạm thời đã kiểm chứng. Không xây timeline, ticket hay luồng cộng tác trong MVP.
- Khi sự cố kết thúc, Admin đánh dấu đã xử lý và thông báo rời vùng đang diễn ra; bài hướng dẫn vẫn tồn tại và tìm kiếm bình thường. Bỏ ghim chỉ ẩn thông báo, không đồng nghĩa xác nhận sự cố đã được xử lý.
- Tách dữ liệu thông báo hiện tại khỏi bài tri thức: đề xuất bảng incident_notices gồm ArticleId, trạng thái, nội dung tóm tắt, phạm vi, IsPinned, PinnedAt, UpdatedAt, ResolvedAt, CreatedBy/UpdatedBy. Cùng một bài có thể được tái sử dụng cho sự cố xảy ra lần sau; bài không tự bị coi là đang có lỗi chỉ vì từng được ghim.
- Với bản đơn giản, mỗi bài có tối đa một thông báo đang active; nhiều bài có thể được ghim cùng lúc, sắp theo thời điểm ghim gần nhất. Hiển thị danh sách gọn và cho mở đầy đủ khi nhiều thông báo; chưa cần kéo thả thứ tự hoặc mức độ ưu tiên phức tạp.
- Luôn hiển thị thời điểm cập nhật. Không tự đánh dấu resolved khi hết thời gian; nếu sau này thêm hạn hiển thị phải phân biệt hết hạn thông báo với sự cố được xử lý. MVP Admin chủ động cập nhật/đóng, không xây lịch nhắc tự động.
- Thông báo cập nhật khi tải lại trang; chưa cần realtime hay push notification. Khi ghim/đóng thành công, lần tải tiếp theo phải hiển thị trạng thái mới.
- Khi bài bị lưu trữ, thông báo ghim liên quan phải được ẩn cùng giao dịch; API trả thông báo cũng kiểm tra bài còn xuất bản. Ghim không thay thế hay tự thay đổi điểm liên quan trong kết quả tìm kiếm.

Nghiệm thu: Viewer thấy thông báo đang ghim ngay khi mở trang chủ; mở được đúng bài đã xuất bản; không nhìn thấy draft; Admin bỏ ghim/đóng thì lần tải tiếp theo không còn trong vùng sự cố đang diễn ra; nội dung bài vẫn tìm được nếu còn xuất bản. Viewer không thể ghim qua API dù chỉnh request.

## 6. Tìm kiếm: phương án baseline để đo kiểm

Không hứa tìm đúng chỉ từ vài từ khóa. Chất lượng phụ thuộc cả độ bao phủ bài, cách mô tả và truy vấn thực tế.

- Giữ chuỗi truy vấn gốc; tạo bản chuẩn hóa Unicode, chữ thường, khoảng trắng và dấu tiếng Việt, bao gồm đ/Đ. Dùng cùng quy tắc khi lập chỉ mục và truy vấn.
- Mã lỗi và phiên bản có nhánh so khớp riêng, giữ cấu trúc có ý nghĩa. Không tự sửa gần đúng E101 thành E110.
- Mở rộng các từ/cụm đồng nghĩa do Admin quản lý, có phạm vi sản phẩm khi cần; giới hạn để tránh làm loãng kết quả.
- Lấy tập ứng viên từ mã lỗi chính xác, tiêu đề/cách gọi đã chuẩn hóa và SQL Server Full-Text Search nếu instance hỗ trợ. Fuzzy matching là nhánh bổ trợ có giới hạn cần thử nghiệm; không so độ tương đồng của truy vấn ngắn với toàn bộ bài dài.
- Xếp theo nhóm ưu tiên ban đầu: mã lỗi chính xác trong đúng sản phẩm; tiêu đề/triệu chứng/cách gọi; nội dung xử lý. Hiệu chỉnh trọng số bằng bộ truy vấn đã gán bài phù hợp.
- SQL Server Full-Text Search là baseline cần khảo sát trên phiên bản/edition thực tế và xác nhận thành phần đã cài. Kiểm tra sys.fulltext_languages: tài liệu Microsoft liệt kê Vietnamese (1066), nhưng phải thử bộ tách từ trên instance và dữ liệu thực tế, không suy ra chất lượng chỉ từ hỗ trợ ngôn ngữ. So sánh cấu hình tiếng Việt với neutral trên bản nội dung chuẩn hóa; chọn bằng bộ đánh giá, không hứa hiểu ngữ nghĩa.
- Tạo projection phục vụ tìm kiếm từ revision đã xuất bản, có các trường gốc và chuẩn hóa; so khớp mã lỗi theo cột/index riêng. Thử CONTAINSTABLE với các trường tiêu đề/triệu chứng/nội dung, kết hợp điểm và độ phủ từ khóa ở tầng ứng dụng. Không dùng rank full-text như xác suất đúng.
- Giai đoạn spike thử từ điển token chuẩn hóa trong SQL Server, lấy ứng viên theo độ dài và tiền tố rồi dùng khoảng cách chỉnh sửa trong .NET để gợi ý lỗi gõ. Đặt giới hạn ứng viên, không áp dụng với mã lỗi. Đo độ bao phủ cả trường hợp sai ký tự đầu; chỉ đưa vào bản chạy khi đạt chất lượng và thời gian đáp ứng. Không phụ thuộc tính năng fuzzy SQL mới khi chưa biết phiên bản.
- Truy vấn rất ngắn cần xử lý riêng, tránh quét toàn bộ nội dung bằng LIKE '%...%' làm đường tìm kiếm chính. Nếu instance thiếu Full-Text Search, thử baseline token/postings có index trên SQL Server hoặc bổ sung thành phần nếu phù hợp; quyết định qua spike, không mặc định tăng chi phí thêm search server.
- Bộ lọc sản phẩm là tùy chọn rõ ràng, không ngầm loại bài khác khi người dùng chưa chọn. Phiên bản chưa xác định không được hiển thị là chắc chắn tương thích.
- Kết quả hiển thị triệu chứng, sản phẩm, phạm vi phiên bản, đoạn khớp và ngày xác minh. Không dùng số lượt xem làm tiêu chí xếp hạng chính.
- Không có kết quả: gợi ý bỏ bớt từ/lọc, chọn sản phẩm, nhập mã lỗi và ghi nhận khoảng trống nội dung. Không tạo câu trả lời phỏng đoán.
- MVP tìm trong nội dung bài, tên và chú thích tệp. Không mặc định tìm trong nội dung PDF/Word/ảnh.

Projection tìm kiếm cập nhật cùng giao dịch xuất bản. Full-text index của SQL Server có thể cập nhật bất đồng bộ; không cam kết tìm được bài mới ngay sau commit. Mọi kết quả phải join lại trạng thái và published revision hiện tại trong SQL Server trước khi trả tiêu đề/đoạn trích: bài bị thu hồi không được lộ qua chỉ mục cũ. Khi revision đã đổi mà index chưa theo kịp, loại hit cũ nếu chưa kiểm tra được độ liên quan. Nếu thêm search engine riêng sau này phải có cơ chế đồng bộ, retry và thu hồi tương tự.

### 6.1. Ưu tiên truy vấn non-tech không trùng từ trong bài

Yêu cầu được làm rõ: phải đánh giá trường hợp bài đã tồn tại nhưng người tìm mô tả bằng từ/cụm khác hoàn toàn. Không coi full-text + fuzzy là đủ để đáp ứng yêu cầu này. Phương án hybrid sau đây là đề xuất cần spike và đo trước khi chốt implementation.

- Fuzzy chỉ hỗ trợ sai chính tả; synonyms hỗ trợ các cách gọi đã biết. Semantic retrieval dùng embedding hỗ trợ tìm các mô tả gần nghĩa mà không cần trùng keyword, nhưng không đảm bảo suy ra nguyên nhân kỹ thuật từ triệu chứng chung.
- Khi xuất bản, tạo các đoạn có ngữ cảnh gồm sản phẩm, tiêu đề, triệu chứng, điều kiện áp dụng và cách xử lý liên quan. Tạo embedding cho từng đoạn bằng model cần đánh giá khả năng tiếng Việt; lưu ModelId/version, RevisionId, ChunkId và trạng thái index. Cùng model/cấu hình phải được dùng cho query; đổi model cần lập lại chỉ mục.
- Có thể thêm cách diễn đạt đời thường vào nội dung hoặc phần “Thông tin bổ sung”; không bắt buộc thêm trường riêng. Có thể thử AI gợi ý khi soạn bài nhưng Admin phải duyệt; không thêm triệu chứng suy đoán chỉ để tăng số kết quả.
- Khi tìm, chạy nhánh lexical (mã lỗi/full-text/aliases) và semantic trên toàn bộ nội dung đã xuất bản đủ điều kiện một cách độc lập, sau đó hợp nhất theo thứ hạng (thử RRF), gom các đoạn về bài và chọn top kết quả. Không chỉ chạy semantic trên các bài full-text đã tìm được vì sẽ mất khả năng cứu các bài không trùng từ.
- Có thể thử reranker trên tập ứng viên hợp nhất nếu mức cải thiện đáng với độ trễ/chi phí. Reranker không cứu được bài chưa từng lọt vào tập ứng viên. Mã lỗi chính xác và điều kiện sản phẩm vẫn có quy tắc riêng.
- Hiển thị các bài gần nhất cùng triệu chứng và phạm vi áp dụng; không trình bày điểm cosine/rank như xác suất xử lý thành công. Với truy vấn quá mơ hồ, gợi ý người dùng bổ sung sản phẩm, thao tác hoặc thông báo quan sát được. Không tự xác nhận một nguyên nhân chỉ từ “không chạy được”.
- SQL Server tiếp tục là nguồn dữ liệu gốc. Chưa bắt buộc thêm vector database hay nâng cấp SQL Server: với corpus nhỏ có thể thử lưu vector trong SQL Server và dựng chỉ mục trong bộ nhớ backend .NET từ đó, đo RAM/CPU và độ trễ; có thể thay bằng hạ tầng vector chuyên dụng khi quy mô/chất lượng yêu cầu. Nếu dùng vector native SQL Server phải kiểm tra phiên bản và trạng thái hỗ trợ thực tế.
- Tạo embedding bài khi xuất bản/thay đổi, không làm lại toàn bộ corpus mỗi truy vấn. Query embedding vẫn có chi phí xử lý mỗi truy vấn; cân nhắc cache, model local hoặc API theo dữ liệu benchmark và ngân sách. Chưa chọn nhà cung cấp/model.
- Nếu gọi API embedding/reranking bên ngoài, phải xác nhận chính sách gửi dữ liệu nội bộ trước khi dùng nội dung thật. Phương án local cần tính công vận hành, phần cứng và độ trễ. Hết thời gian/chưa có embedding thì dùng nhánh lexical và ghi nhận trạng thái suy giảm.
- Nếu embedding xử lý bất đồng bộ, revision mới có thể tạm chưa có kết quả semantic. Luôn kiểm tra lại PublishedRevisionId/trạng thái bài trước khi trả cả metadata và snippet; worker retry có giới hạn và có khả năng xây lại index. Chỉ dùng vector của revision hiện đang xuất bản.

Thử nghiệm trên cùng một tập holdout: (A) lexical + aliases, (B) A + semantic, (C) B + reranker nếu cần. Bộ truy vấn phải có nhóm không trùng keyword nhưng còn đủ dấu hiệu nhận biết, nhóm triệu chứng mơ hồ nhiều nguyên nhân và nhóm không có bài phù hợp. Báo riêng Hit@5/MRR, các kết quả sai dễ gây nhầm, thời gian phản hồi và chi phí vận hành. Không dùng câu hỏi AI tạo từ chính bài làm toàn bộ bộ nghiệm thu; ưu tiên câu thực của sales/triển khai.

## 7. Dữ liệu và tệp

Các thực thể MVP dự kiến: users (hoặc ánh xạ danh tính công ty), products, modules, articles, article_revisions, tags, article_tags, aliases, attachments, incident_notices, article_search_documents, search_events, audit_events. Search token/postings chỉ thêm nếu spike chứng minh cần thiết. Không tạo bảng requests/comments/feedback trước khi có yêu cầu. Phiên bản áp dụng cần biểu diễn theo quy ước phát hành thực tế, không so chuỗi phiên bản theo thứ tự từ điển.

- Microsoft SQL Server lưu nội dung bài (Unicode), quan hệ, quyền và metadata tệp; đề xuất EF Core để truy cập dữ liệu trong backend .NET.
- File gốc lưu trên ổ đĩa/NAS riêng của ứng dụng hoặc private object storage. Database lưu object key, checksum, tên gốc, loại, dung lượng và revision sử dụng tệp; không lưu đường dẫn công khai tùy ý.
- Với máy chủ sẵn có: ổ đĩa riêng có backup là phương án đơn giản để đánh giá trước. Không cần dựng thêm cụm lưu trữ chỉ vì có tệp đính kèm.
- Với cloud: cân nhắc private object storage theo nhu cầu dung lượng, lượt tải, vị trí dữ liệu và công vận hành. Tạo lớp truy cập storage để có thể chuyển nơi lưu sau này.
- Mọi truy cập tệp kiểm tra đăng nhập và quyền ở server, sau đó stream hoặc cấp URL ngắn hạn. Không công khai thư mục upload.
- Tệp chưa gắn vào revision đã xuất bản không được Viewer tải. Tệp ở lịch sử revision phải được giữ theo chính sách lưu trữ để phục hồi được.
- Giới hạn dung lượng và danh sách loại tệp cần chốt. Kiểm tra nội dung/MIME, đổi tên lưu bằng ID, không cho thực thi; không render trực tiếp HTML/SVG người dùng tải lên. Làm sạch nội dung rich text và mã hóa nội dung khi hiển thị.
- Hình có thể có thumbnail nén để tải nhanh; giữ bản gốc khi cần đọc chi tiết lỗi. Xóa/thay thông tin nhạy cảm của khách hàng trước khi xuất bản.
- Upload có vùng tạm và dọn tệp mồ côi sau thời gian chờ; không xóa file còn được revision tham chiếu.

## 8. Kiến trúc đề xuất và chi phí còn mở

Ưu tiên kiểm kê website nội bộ, danh tính, server và storage công ty đang có. Không yêu cầu người dùng biết cấu hình hạ tầng ngay lúc làm rõ ý tưởng. Trước triển khai, người quản trị hạ tầng cần cung cấp công nghệ website, nơi chạy ứng dụng, SQL Server version/edition và quyền dùng production, nơi lưu tệp, cơ chế HTTPS/backup và đăng nhập hiện tại.

Hướng thiết kế: UI React + Vite + TypeScript dạng SPA, một ASP.NET Core backend tổ chức theo module nghiệp vụ, EF Core + Microsoft SQL Server, một nơi lưu tệp riêng tư. Chọn phiên bản framework còn được hỗ trợ và tương thích môi trường công ty khi bắt đầu code. Backend chịu trách nhiệm quyền, bài, file và search; React gọi API, không thay thế kiểm tra quyền tại server. Frontend build thành file tĩnh; cấu hình phục vụ SPA để tải lại các đường dẫn sâu như /articles/123 vẫn hoạt động, không áp dụng fallback SPA lên đường dẫn API hoặc file. Chọn thư viện routing và cách hosting cụ thể ở kế hoạch triển khai. Chưa cần microservices, Redis hay search engine độc lập.

Tích hợp website hiện có theo mức độ đơn giản:

1. Điểm vào từ menu website nội bộ tới ứng dụng tri thức; có thể triển khai bằng subdomain hoặc reverse proxy sau khi khảo sát. Không cần iframe.
2. Nếu website có cơ chế danh tính chuẩn phù hợp, dùng chung đăng nhập. Không mặc định chia sẻ cookie, database tài khoản hoặc tin thông tin user từ URL/header không được xác minh. Nếu chưa có tích hợp phù hợp, dùng tài khoản riêng do Admin cấp trong MVP.
3. Chỉ ghép trực tiếp route/UI vào mã nguồn website khi xác nhận công nghệ và quy trình triển khai tương thích; hiện chưa có mã nguồn website trong workspace nên chưa cam kết.

Khả năng mở rộng: tách logic bài, tìm kiếm, tệp và danh tính trong cùng backend bằng ranh giới module rõ ràng; lớp IFileStorage và dịch vụ tìm kiếm có thể thay implementation. Module SupportRequests tương lai tham chiếu UserId và ArticleId/RevisionId, có trạng thái/quyền riêng; chỉ xây khi được yêu cầu. Không triển khai generic workflow hoặc event bus trước nhu cầu thực tế.

Hai hướng để so sánh khi có thông tin:

| Hướng | Chi phí cần tính | Điều kiện lựa chọn |
| --- | --- | --- |
| Hạ tầng sẵn có | Dung lượng tăng thêm, backup, giám sát, điện và thời gian quản trị | Có máy phù hợp và người chịu trách nhiệm vận hành |
| Thuê hạ tầng/dịch vụ tương thích SQL Server | Nơi chạy .NET và phục vụ frontend tĩnh, SQL Server và quyền sử dụng phù hợp, storage, egress, backup, email/SSO nếu dùng | Không có hạ tầng hoặc không đủ khả năng vận hành sẵn có |

TCO tháng = hạ tầng + storage + truyền tải + backup + giờ vận hành × chi phí giờ. Chi phí xây dựng/nhập bài ban đầu tính riêng. Lợi ích dự kiến = giờ hỗ trợ lặp lại tiết kiệm × chi phí giờ; kiểm chứng bằng pilot.

Ví dụ sizing thuần minh họa: 1.000 bài × 5 tệp/bài × 2 MB ≈ 10 GB file gốc; chưa gồm thumbnail, revision, tăng trưởng và backup. Không dùng con số này làm dự báo khi chưa kiểm kê dữ liệu.

## 9. Quyền, vận hành và phục hồi

- Mọi API và đường tải file kiểm tra quyền ở server. Viewer không được đọc draft qua ID, tìm kiếm, tệp đính kèm hay lịch sử revision.
- Tài khoản bị khóa không thể tiếp tục dùng session đang có. Với tài khoản tự quản lý: dùng thư viện xác thực chuẩn, hash mật khẩu phù hợp, rate limit đăng nhập và cookie bảo mật. Truy cập Internet dùng HTTPS; cơ chế VPN/SSO cần theo hạ tầng thực tế.
- Audit cho thay đổi quyền, xuất bản/lưu trữ và thay đổi nội dung. Viewer không có chức năng tự nâng quyền.
- Backup cả SQL Server và file, có bản ở thiết bị/nơi khác; backup DB đơn lẻ không phục hồi được hình/tệp.
- Đề xuất MVP: backup hằng ngày, RPO ≤ 24 giờ và RTO ≤ 1 ngày làm việc; cần xác nhận với công ty. Lập quy trình snapshot/manifest nhất quán và kiểm tra phục hồi bài cùng tệp trên môi trường riêng.
- Log tìm kiếm có thể chứa thông tin khách hàng: tránh ghi token/mật khẩu, hạn chế quyền đọc, đề xuất lưu truy vấn thô 90 ngày rồi xóa/ẩn danh.

## 10. Điều kiện nghiệm thu đề xuất

Các ngưỡng dưới đây là mục tiêu thử nghiệm, chưa phải cam kết khi chưa biết hạ tầng và dữ liệu.

- Chuẩn bị ít nhất 100 truy vấn từ sales/triển khai, gán nhãn bài liên quan bởi người hiểu sản phẩm. Có nhóm có dấu/không dấu, viết tắt, lỗi gõ, mã lỗi, triệu chứng mơ hồ và không có bài phù hợp.
- Giữ một tập truy vấn độc lập, không dùng để chỉnh trọng số. Trên nhóm thực sự có bài phù hợp, ít nhất 90% truy vấn có một bài đúng trong top 5 (Hit@5); báo riêng theo từng nhóm truy vấn.
- Mã lỗi chính xác kèm đúng sản phẩm phải đứng trước các mã gần giống; không coi mã lỗi không tồn tại là mã khác một cách âm thầm.
- Truy vấn không có bài phù hợp không hiển thị thông điệp khẳng định đã có cách xử lý; người xem luôn kiểm tra điều kiện áp dụng.
- Mục tiêu đề xuất D-22 trên corpus tương đương 10.000 bài/20 request đồng thời: lexical API p95 ≤500 ms; hybrid p95 ≤1.500 ms và UI nhận kết quả hybrid ≤2.500 ms trên mạng test đã mô tả. Đây là ngưỡng chưa đo, cần rà lại cùng budget và model; không áp một ngưỡng lexical cho đường gọi semantic.
- Viewer không đọc được draft, revision chưa xuất bản hoặc tệp tương ứng dù đoán URL/ID; tài khoản khóa bị từ chối ở request kế tiếp.
- Bài mới/bản sửa xuất hiện trong full-text search với mục tiêu ≤ 60 giây trên môi trường thử nghiệm đã mô tả; đây là mục tiêu cần đo vì index cập nhật bất đồng bộ. Thu hồi bài có hiệu lực ở request sau commit nhờ kiểm tra trạng thái ở truy vấn trả kết quả, kể cả khi index còn cũ. Không hiển thị snippet của revision cũ.
- Phục hồi thử một bộ backup thành công: đăng nhập, mở bài, tải đúng tệp và đối chiếu checksum.
- Pilot với nhân sự sales/triển khai trên tình huống thực; đo thời gian tìm và tỉ lệ tự xử lý, so với baseline đã thu thập.

## 11. Trình tự thực hiện

1. Thu 20–30 tình huống lỗi lặp lại và cách người dùng mô tả. Khảo sát hạ tầng/website hiện tại trước production; các quyết định nghiệp vụ tại mục 2 đủ để tiếp tục đặc tả và prototype.
2. Chốt mẫu bài, quyền và đường truy cập. Dựng prototype luồng tìm kiếm → đối chiếu → xử lý → chuyển kỹ thuật; thử với người non-tech.
3. Viết schema, API contract và acceptance scenarios; spike tìm kiếm SQL Server và hybrid semantic với dữ liệu tiếng Việt, có dấu/không dấu, lỗi gõ, mã lỗi và các cách diễn đạt không trùng keyword. Chốt cấu hình triển khai bằng dữ liệu chất lượng/chi phí.
4. Xây đăng nhập/quyền, bài/revision, tệp riêng tư, tìm kiếm và màn quản trị; kiểm thử theo điều kiện nghiệm thu. Không có luồng Viewer gửi yêu cầu trong MVP.
5. Nhập bài thực tế, hiệu chỉnh tìm kiếm và chạy pilot. Quyết định đưa semantic vào MVP dựa trên thử nghiệm ở mục 6.1; mở rộng search engine và chatbot theo nhu cầu được chứng minh sau đó.

## 12. Nguồn kỹ thuật tham khảo

Đối chiếu ngày 15/12/2026. Các đề xuất PostgreSQL/Supabase ở v0.1 đã được thay bằng SQL Server theo stack công ty; chưa có ước tính tiền khi chưa khảo sát hạ tầng.

- Microsoft Full-Text Search setup (thành phần cài đặt tùy chọn): https://learn.microsoft.com/en-us/sql/relational-databases/search/get-started-with-full-text-search
- Microsoft danh sách ngôn ngữ full-text và kiểm tra trên instance: https://learn.microsoft.com/en-us/sql/relational-databases/system-catalog-views/sys-fulltext-languages-transact-sql
- Microsoft quá trình cập nhật full-text index: https://learn.microsoft.com/en-us/sql/relational-databases/search/populate-full-text-indexes
- Microsoft tổng quan kết hợp keyword/vector retrieval: https://learn.microsoft.com/en-us/azure/search/search-relevance-overview
- Microsoft hợp nhất kết quả hybrid bằng RRF: https://learn.microsoft.com/en-us/azure/search/hybrid-search-ranking
- Microsoft vector search SQL Server (phải kiểm tra hỗ trợ theo phiên bản): https://learn.microsoft.com/en-us/sql/relational-databases/vectors/vectors-sql-server
