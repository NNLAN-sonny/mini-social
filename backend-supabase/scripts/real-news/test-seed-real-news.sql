-- Local disposable DB ONLY, after local-platform.sql and all project migrations.
-- Never execute this fixture on a connected Supabase project.
CREATE TEMP TABLE corpus_expected(article_count integer,infra_count integer,issue_count integer,tag_count integer);
INSERT INTO corpus_expected VALUES(:expected_count,:expected_infra,:expected_issue,:expected_tags);
INSERT INTO auth.users(id,email) VALUES
 ('c0000000-0000-4000-8000-000000000001','real-news-admin@local.invalid');
INSERT INTO mini_social.users(id,auth_user_id,login_name,normalized_login_name,display_name,password_hash)
 VALUES('c0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001',
 'real-news-admin@local.invalid','REAL-NEWS-ADMIN@LOCAL.INVALID','Local fixture Admin','');
INSERT INTO mini_social.user_roles(user_id,role_id)
 SELECT 'c0000000-0000-4000-8000-000000000001',id FROM mini_social.roles WHERE name='Admin';
INSERT INTO mini_social.tags(id,name,normalized_name)
 VALUES('c0000000-0000-4000-8000-000000000099','Hạ tầng IT doanh nghiệp',mini_social.normalized('Hạ tầng IT doanh nghiệp'));
INSERT INTO mini_social.articles(id,state,created_by_user_id)
 VALUES('c0000000-0000-4000-8000-000000000088','draft','c0000000-0000-4000-8000-000000000001');
\ir ../seed-demo.sql
\ir test-misa-retirement-fixtures.sql
\ir seed-real-news.sql

CREATE TEMP TABLE imported AS SELECT a.id,a.published_revision_id FROM mini_social.articles a
 JOIN mini_social.article_revisions r ON r.id=a.published_revision_id
 WHERE r.article_format='freeform' AND a.state='published'
 AND NOT EXISTS(SELECT 1 FROM misa_retired_fixtures f WHERE f.id=a.id);
DO $$
DECLARE total integer; bad integer;
BEGIN
 SELECT count(*) INTO total FROM imported;
 IF total<>(SELECT article_count FROM corpus_expected) THEN RAISE EXCEPTION 'Wrong imported article count: %',total; END IF;
 IF (SELECT count(*) FROM misa_retired_fixtures f JOIN mini_social.articles a ON a.id=f.id
   WHERE (f.scenario=1 AND a.state='archived') OR (f.scenario IN (2,3,4) AND a.state='published'))<>4
 THEN RAISE EXCEPTION 'MISA retirement must archive unchanged seed only and preserve renamed/new-revision/draft cases'; END IF;
 IF EXISTS(SELECT 1 FROM misa_retired_fixtures f WHERE NOT EXISTS(SELECT 1 FROM mini_social.article_revisions r WHERE r.id=f.revision_id))
 THEN RAISE EXCEPTION 'Retirement deleted revision history'; END IF;
 SELECT count(*) INTO total FROM mini_social.revision_tags WHERE tag_id='c0000000-0000-4000-8000-000000000099';
 IF total<>(SELECT infra_count FROM corpus_expected) THEN RAISE EXCEPTION 'Must reuse existing tag: %',total; END IF;
 IF EXISTS(SELECT 1 FROM mini_social.articles a JOIN mini_social.article_revisions r ON r.id=a.published_revision_id
   WHERE a.state='published' AND r.title LIKE '[DEMO] %') THEN RAISE EXCEPTION 'Published demo fixture not retired'; END IF;
 IF NOT EXISTS(SELECT 1 FROM mini_social.articles WHERE id='c0000000-0000-4000-8000-000000000088' AND state='draft' AND row_version=1)
 THEN RAISE EXCEPTION 'Unrelated article changed'; END IF;
 IF (SELECT count(*) FROM mini_social.articles WHERE id IN ('5eed5000-0000-4000-8000-000000000009','5eed5000-0000-4000-8000-000000000012') AND state='draft')<>2
 THEN RAISE EXCEPTION 'Existing drafts changed'; END IF;
 SELECT count(*) INTO bad FROM imported i JOIN mini_social.article_revisions r ON r.id=i.published_revision_id
 WHERE r.state<>'published' OR r.revision_number<>1 OR r.rich_text_version<>2 OR r.verified_at IS NOT NULL
 OR r.content_text<>mini_social.freeform_text(r.content_doc)
 OR r.description_text<>mini_social.freeform_sections(r.content_doc)->>'description'
 OR r.resolution_text<>mini_social.freeform_sections(r.content_doc)->>'resolution'
 OR r.resolution_text NOT LIKE '%https://%';
 IF bad<>0 THEN RAISE EXCEPTION 'Invalid Rich Text/index/provenance fields'; END IF;
 IF (SELECT count(*) FROM imported i JOIN mini_social.article_revisions r ON r.id=i.published_revision_id WHERE r.article_type='issue')<>(SELECT issue_count FROM corpus_expected)
 THEN RAISE EXCEPTION 'Wrong article type mapping'; END IF;
 IF EXISTS(SELECT 1 FROM imported i JOIN mini_social.articles a ON a.id=i.id WHERE mini_social.public_card(a)->>'title' IS NULL)
 THEN RAISE EXCEPTION 'Public serializer rejected seeded article'; END IF;
 IF (SELECT count(*) FROM mini_social.revision_tags rt JOIN imported i ON i.published_revision_id=rt.revision_id)<>(SELECT tag_count FROM corpus_expected)
 THEN RAISE EXCEPTION 'Missing/extra category tags'; END IF;
END; $$;

-- Re-import must retain edits and publication metadata instead of creating duplicates.
UPDATE mini_social.article_revisions SET title='Biên tập viên đã chỉnh sửa'
 WHERE id=(SELECT published_revision_id FROM imported ORDER BY id LIMIT 1);
CREATE TEMP TABLE before_retry AS SELECT a.* FROM mini_social.articles a;
CREATE TEMP TABLE revisions_before_retry AS SELECT r.* FROM mini_social.article_revisions r;
\ir seed-real-news.sql
DO $$ BEGIN
 IF EXISTS((SELECT * FROM mini_social.articles EXCEPT SELECT * FROM before_retry)
   UNION ALL (SELECT * FROM before_retry EXCEPT SELECT * FROM mini_social.articles))
 THEN RAISE EXCEPTION 'Retry changed article state or duplicated IDs'; END IF;
 IF EXISTS((SELECT * FROM mini_social.article_revisions EXCEPT SELECT * FROM revisions_before_retry)
   UNION ALL (SELECT * FROM revisions_before_retry EXCEPT SELECT * FROM mini_social.article_revisions))
 THEN RAISE EXCEPTION 'Retry overwrote editor changes'; END IF;
END; $$;
SELECT 'PASS: full corpus, Rich Text, MISA retirement preserves edits/revisions/drafts/history, idempotent re-import';
