-- Chạy toàn bộ file trong Supabase SQL Editor với role postgres.
-- Phân loại lại TẤT CẢ bài hiện có: news (bài báo) hoặc issue (báo cáo sự cố).
-- Mỗi lần chạy chọn lại ngẫu nhiên, xác suất 50/50 cho từng bài.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '60s';
SELECT pg_advisory_xact_lock(20261220, 1);

DO $$
BEGIN
  IF (SELECT count(*) FROM mini_social.article_types
      WHERE id IN ('news', 'issue') AND is_active) <> 2 THEN
    RAISE EXCEPTION 'Cần hai loại bài đang hoạt động với mã news và issue. Kiểm tra danh mục loại bài trước khi seed.';
  END IF;
END;
$$;

-- Khóa trong transaction để không bỏ sót phiên bản đang được tạo/sửa đồng thời.
LOCK TABLE mini_social.articles, mini_social.article_revisions IN SHARE ROW EXCLUSIVE MODE;
-- MATERIALIZED giữ một kết quả random duy nhất cho mỗi bài trong câu SQL này.
-- Không tạo bảng nên không phụ thuộc bảng tạm hoặc search_path của SQL Editor.
WITH article_type_assignments AS MATERIALIZED (
SELECT id AS article_id,
       CASE WHEN random() < 0.5 THEN 'news' ELSE 'issue' END AS article_type
FROM mini_social.articles
), updated_revisions AS (

-- Dùng cùng một kết quả cho nháp, bản công khai và lịch sử của mỗi bài.
UPDATE mini_social.article_revisions r
SET article_type = assignment.article_type,
    row_version = r.row_version + 1
FROM article_type_assignments assignment
WHERE r.article_id = assignment.article_id
  AND r.article_type IS DISTINCT FROM assignment.article_type
RETURNING r.id
), updated_articles AS (

-- Đổi version để editor đang mở phát hiện dữ liệu đã thay đổi.
UPDATE mini_social.articles a
SET row_version = a.row_version + 1
FROM article_type_assignments assignment
WHERE a.id = assignment.article_id
RETURNING a.id
)

SELECT t.id AS "Mã loại", t.name AS "Loại bài", count(assignment.article_id) AS "Số bài"
FROM mini_social.article_types t
LEFT JOIN article_type_assignments assignment ON assignment.article_type = t.id
WHERE t.id IN ('news', 'issue')
GROUP BY t.id, t.name
ORDER BY t.id;
COMMIT;
