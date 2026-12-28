-- Chỉ dùng với database kiểm thử local, sau khi tạo dữ liệu seed-demo.
CREATE TEMP TABLE before_reseed AS
SELECT id, to_jsonb(r) - 'article_type' - 'row_version' AS content
FROM mini_social.article_revisions r;

\ir ../../scripts/reseed-article-types.sql

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM mini_social.article_revisions
             WHERE article_type IS NULL OR article_type NOT IN ('news', 'issue')) THEN
    RAISE EXCEPTION 'Có phiên bản chưa được phân loại đúng';
  END IF;
  IF EXISTS (SELECT article_id FROM mini_social.article_revisions
             GROUP BY article_id HAVING count(DISTINCT article_type) <> 1) THEN
    RAISE EXCEPTION 'Các phiên bản cùng bài có loại khác nhau';
  END IF;
  IF EXISTS (SELECT 1 FROM before_reseed b
             FULL JOIN mini_social.article_revisions r ON r.id = b.id
             WHERE b.content IS DISTINCT FROM (to_jsonb(r) - 'article_type' - 'row_version')) THEN
    RAISE EXCEPTION 'Nội dung bài bị thay đổi khi phân loại';
  END IF;
END;
$$;
