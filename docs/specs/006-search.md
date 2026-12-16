# 006 — Tìm kiếm cho non-tech

Ưu tiên cao nhất về giá trị sản phẩm. CONFIRMED: tìm nhanh bằng keyword, kể cả người dùng diễn đạt khác từ trong bài; hỗ trợ mã ngắn. ASSUMPTION: pipeline hybrid và ngưỡng D-09/D-22. BLOCKED: D-10 model/provider, D-11 dữ liệu nghiệm thu, D-12/D-21 instance full-text. Không coi baseline chạy được là đã đạt chất lượng nghiệp vụ.

## Mục tiêu và giới hạn

- Viewer mô tả hiện tượng quan sát được và tìm được bài liên quan trong top đầu để đối chiếu.
- Tìm bài đã có, không sinh cách xử lý mới. Không suy luận chắc chắn nguyên nhân từ triệu chứng mơ hồ.
- Tìm trong title, ErrorDescription, Resolution, metadata và tên/chú thích file. Không OCR, không đọc nội dung PDF/Office, không gửi file nhị phân cho model.

## Phân loại truy vấn

| Dạng | Ví dụ | Hành vi |
| --- | --- | --- |
| Mã bài rõ ràng | #123 | Lookup chính xác, bỏ qua bộ lọc nội dung, không gọi embedding |
| Số thuần | 123 | Lối mở bài 123 nếu được đọc, đồng thời tìm như từ khóa/mã lỗi; không tự chuyển trang |
| Mã lỗi | E101, HTTP 502 | Nhánh exact; không fuzzy đổi thành mã khác; vẫn cần sản phẩm nếu mã trùng |
| Triệu chứng | bấm lưu đơn cứ quay mãi | Chạy lexical và semantic độc lập rồi hợp nhất |
| Có lỗi gõ/không dấu | khong dang nhap duoc | Chuẩn hóa, aliases, nhánh fuzzy có kiểm soát |
| Quá mơ hồ | bị lỗi, không chạy | Gợi ý bổ sung sản phẩm/thao tác/thông báo; không giả vờ biết nguyên nhân |

## Quy tắc đầu vào và trả kết quả

- SEARCH-R01: Query trim 1–300 ký tự Unicode; khoảng trắng thuần không gọi search, UI hướng dẫn nhập. Backend dùng tham số; không đưa chuỗi người dùng thành raw SQL hoặc raw full-text expression.
- SEARCH-R02: Giữ chuỗi gốc trong request để hiển thị; tạo bản chuẩn hóa Unicode NFC, lower-case, whitespace, bỏ dấu và map đ/Đ. Model embedding dùng câu gốc theo cấu hình model, không bắt buộc bỏ dấu trước embedding. Bộ parser query/index cùng phiên bản normalization.
- SEARCH-R03: Nhận #<số> theo CODE, bỏ qua semantic/aliases/filter. Dạng #abc là cú pháp không hợp lệ, không lén fuzzy sang mã khác. Số vượt miền ArticleCode trả lỗi nhập hợp lệ, không overflow.
- SEARCH-R04: ProductId/ModuleId/TagId là bộ lọc tùy chọn và hiển thị rõ. Filter product mặc định loại bài chưa phân loại nhưng UI cho bật includeUnclassified; khi bật, thêm bài ProductId=null, không coi chúng chắc chắn phù hợp. Module phải thuộc product nếu cùng chọn.
- SEARCH-R05: AppliedVersions chỉ text hiển thị và searchable; chưa có bộ lọc khoảng version hoặc tự hiểu tương thích. Không tự đổi product filter từ câu query; có thể gợi ý người dùng chọn.
- SEARCH-R06: Danh sách top kết quả gồm mã, title, mô tả ngắn/đoạn liên quan, metadata, VerifiedAt và URL; không trả body draft, raw vector score hay phần trăm “độ chính xác”. Highlight chỉ trên text đã escape, không cấy HTML query vào trang.
- SEARCH-R07: PageSize mặc định 20/max50, retrieval candidate window đề xuất tối đa 200 bài; UI hiển thị “kết quả phù hợp”, totalCandidates không được gọi là tổng số bài khớp toàn corpus. Dùng cursor ngắn hạn (5 phút) gắn query+filter+index/model version, không chứa dữ liệu nhạy cảm ở dạng rõ. Trang sau vẫn kiểm lại quyền/current revision; thiếu có thể trả ít mục. Cursor hết hạn/đổi index trả 409 search_restart_required để tìm lại, không âm thầm trộn ranking khác.
- SEARCH-R08: Trạng thái indexing pending/degraded không hiển thị như dữ liệu đã đầy đủ. Query thật không có result khác API bị lỗi. Chỉ thông báo suy giảm theo mức dễ hiểu, không lộ provider/stack trace.

## Lập chỉ mục

- SEARCH-R09: Nguồn chuẩn là revision đang published. Search document gắn ArticleId/PublishedRevisionId; dùng title, text hai phần, metadata tùy chọn và filename/caption của refs hiện hành. Với SQL full-text, thử cấu hình ngôn ngữ thực có trên instance; không hứa hỗ trợ mặc định đủ chất lượng.
- SEARCH-R10: Publish tạo/cập nhật projection và outbox trong cùng transaction; worker xử lý vector sau commit. Payload outbox chỉ revision key, không chứa credential. Worker có retry hữu hạn và trạng thái failed để Admin thấy; chạy lại cùng revision/model không tạo duplicate chunk.
- SEARCH-R11: Chia đoạn theo section/heading/paragraph, giữ title/product làm ngữ cảnh; mục tiêu khởi đầu 300–500 token, overlap ≤50, nhưng tuân token limit model thực. Không cắt mất cặp triệu chứng/điều kiện quan trọng chỉ theo số ký tự; benchmark quyết định chunking.
- SEARCH-R12: Lưu ModelKey, dimension, normalization/chunk version và RevisionId với vector. Query/document cùng model tương thích. Đổi model lập index mới và chuyển alias/config khi hoàn tất, không trộn vector khác model/dimension. Không yêu cầu nâng cấp SQL Server mới chỉ để lưu vector.
- SEARCH-R13: Index vector local in-memory .NET là phương án thử khi corpus nhỏ; SQL giữ dữ liệu có thể rebuild. Không coi cache RAM là bản duy nhất. Khi nhiều app instance, mọi instance phải nhận index version mới hoặc không nhận lưu lượng semantic cho đến khi sẵn sàng.
- SEARCH-R14: Archive/đổi revision phải kiểm lại SQL tại thời điểm hydrate kết quả trước trả metadata/snippet. Chỉ trả hit thuộc published revision hiện tại; hit cũ bị loại, không lấy đoạn index cũ rồi trả như nội dung mới. Không phụ thuộc job xóa index để bảo vệ quyền.

## Retrieval và ranking dự kiến — cần benchmark

1. Mã bài rõ ràng đi CODE lookup. Số thuần có thêm directArticle độc lập danh sách matches.
2. Lexical lấy ứng viên bằng mã lỗi exact, title/aliases/metadata và full-text. Mã lỗi giữ dấu phân cách có nghĩa; không tự sửa E101 → E110.
3. Alias expansion một bước, tối đa 5 biến thể liên quan, ưu tiên scope product, tránh đệ quy/vòng lặp. Fuzzy chỉ token thường có độ dài phù hợp, giới hạn ứng viên; thử khoảng cách chỉnh sửa ≤1 cho từ 5–8 ký tự/≤2 cho từ dài hơn, không áp dụng cho mã lỗi/mã bài. Đây là tham số ASSUMPTION, không là mặc định SQL.
4. Semantic tìm độc lập trên toàn bộ đoạn public đủ điều kiện; không chỉ rerank tập lexical. Query mang ngữ cảnh filter product nếu người dùng chọn. D-10 cần chọn model có chất lượng tiếng Việt qua thử nghiệm thực.
5. Gom chunk về ArticleId (ví dụ max score trong nhánh semantic), trộn thứ hạng hai nhánh bằng RRF đề xuất k=60; thử top 100 mỗi nhánh/cửa sổ 200 bài. Không cộng trực tiếp rank full-text với cosine có thang khác nhau.
6. Bài khớp mã lỗi exact và product đã chọn đứng trước bài chỉ khớp fuzzy/semantic. Nếu không chọn product và mã trùng, hiển thị nhiều sản phẩm rõ ràng; không ưu tiên một sản phẩm ngầm.
7. Reranker là thử nghiệm tùy chọn sau hợp nhất, tối đa top20 và có budget; không thể cứu bài chưa được retrieve. Ghim không tự nâng điểm search của bài không liên quan. Không dùng lượt xem làm trọng số chính.
8. Kiểm lại trạng thái/revision, dựng snippet từ nội dung public hiện hành; stable tie-break ArticleCode. Không tự xác nhận kết quả đầu tiên là nguyên nhân đúng.

## Tốc độ và chế độ lỗi

- SEARCH-R15: Target theo D-22: lexical p95 ≤500ms; hybrid p95 ≤1.500ms, UI nhận kết quả ≤2.500ms trên mạng test xác định. Tải 20 request đồng thời/corpus 10.000 bài là target chưa đo, không cam kết theo số người dùng 50.
- SEARCH-R16: Timeout semantic 1 giây theo giả định, không retry model trong cùng request; lexical vẫn trả được với degraded=true và lời nhắc kết quả có thể chưa đầy đủ. Nếu cả nhánh lexical lỗi và không đủ semantic hoạt động an toàn, trả 503; không trả empty success giả.
- SEARCH-R17: Reranker timeout thì dùng hybrid rank trước rerank. Index semantic chưa sẵn sàng dùng lexical, nhưng không được tuyên bố đã đạt requirement khác từ chỉ vì có fallback.
- SEARCH-R18: Cache query embedding có khóa model/version/query/filter context; không cache lỗi dài hạn. Search result cache phải invalidate theo publish/archive/version và hydrate lại quyền; không dùng cache để bỏ kiểm SQL. Không đưa query nội bộ ra analytics/provider chưa được duyệt D-10/D-16.
- SEARCH-R19: Rate limit search theo session/user, đề xuất 30 request/phút/người; trả 429 với Retry-After; submit mỗi lần thay vì embedding từng phím. Thuộc D-22, cần rà trên hành vi thật.
- SEARCH-R20: Với truy vấn mơ hồ, có thể hiển thị các kết quả liên quan và gợi ý nhập sản phẩm/thao tác; không đặt ngưỡng score chung cho mọi model. Xác định threshold qua held-out negatives; không gắn “không có bài đúng” chỉ vì score thấp.

## Nghiệm thu chức năng

| ID | Tình huống | Kỳ vọng |
| --- | --- | --- |
| SEARCH-AC01 | Có dấu/không dấu, đ/d và hoa/thường | Các bài liên quan vẫn có cơ hội vào kết quả, không lỗi encoding |
| SEARCH-AC02 | Truy vấn đủ dấu hiệu, từ khác bài | Nhánh semantic độc lập có thể retrieve bài; kiểm bằng bộ real-world đã gán nhãn |
| SEARCH-AC03 | E101/E110 cùng tồn tại | Exact E101 đứng trước gần giống; không fuzzy đổi mã |
| SEARCH-AC04 | Hai sản phẩm cùng mã lỗi | Filter đúng tác dụng, không trộn như cùng một tình huống |
| SEARCH-AC05 | Bài có đủ 3 trường nhưng không metadata | Tìm mặc định được; includeUnclassified giải thích rõ khi lọc |
| SEARCH-AC06 | Index còn draft/archived/revision cũ do delay | Không trả title/snippet/file từ phiên bản không công khai |
| SEARCH-AC07 | Semantic chết/reranker chậm | Fallback đúng, có trạng thái suy giảm, đạt budget đã đo |
| SEARCH-AC08 | Query chứa SQL/HTML/full-text operator lạ | Không injection/XSS; xử lý như dữ liệu hoặc 422 hợp lệ |
| SEARCH-AC09 | Đổi model hoặc query/filter khi dùng cursor cũ | Yêu cầu tìm lại, không trộn hai tập rank |
| SEARCH-AC10 | Không bài phù hợp và API khỏe | Empty state hướng dẫn, không tự sinh phương án xử lý |
| SEARCH-AC11 | #123 so với số 123 | Đúng khác biệt CODE; không ép số thuần thành navigation |
| SEARCH-AC12 | Rebuild index sau restart | Không mất nguồn vector; quyền/revision vẫn đúng trong thời gian rebuild |

## Nghiệm thu chất lượng — BLOCKED D-10/D-11

Theo acceptance-plan: đo riêng Hit@5/MRR cho truy vấn thông thường, không trùng keyword, sai chính tả, mã lỗi, mơ hồ và negative. Target Hit@5 ≥90% trên câu trả lời được bằng corpus; riêng nhóm khác từ cũng ≥90% theo giả định để không che thất bại của non-tech bằng nhóm mã dễ. Nếu không đạt, điều chỉnh content/model/pipeline rồi đo trên holdout mới; không đổi nhãn để làm đẹp kết quả.

Nguồn kiến trúc tham khảo: [hybrid retrieval](https://learn.microsoft.com/en-us/azure/search/search-relevance-overview), [RRF](https://learn.microsoft.com/en-us/azure/search/hybrid-search-ranking), [SQL full-text setup](https://learn.microsoft.com/en-us/sql/relational-databases/search/get-started-with-full-text-search), [full-text population](https://learn.microsoft.com/en-us/sql/relational-databases/search/populate-full-text-indexes). Không bắt buộc mua Azure AI Search.
