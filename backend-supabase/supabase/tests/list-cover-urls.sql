-- Disposable local database after seed-demo.sql. No real Storage objects are created.
BEGIN;
INSERT INTO mini_social.attachments(id,article_id,storage_key,original_name,detected_mime,byte_size,sha256,status,created_by_user_id,thumbnail_key)
VALUES
 ('c0fe0000-0000-4000-8000-000000000001','5eed5000-0000-4000-8000-000000000002','local/cover','cover.png','image/png',100,decode(repeat('00',32),'hex'),'ready','c0000000-0000-4000-8000-000000000001','local/thumb'),
 ('c0fe0000-0000-4000-8000-000000000002','5eed5000-0000-4000-8000-000000000002','local/draft-cover','draft.png','image/png',100,decode(repeat('00',32),'hex'),'ready','c0000000-0000-4000-8000-000000000001',null);
INSERT INTO mini_social.revision_attachment_refs(article_id,revision_id,attachment_id,section,position)
SELECT a.id,a.published_revision_id,'c0fe0000-0000-4000-8000-000000000001','description',0
FROM mini_social.articles a WHERE a.id='5eed5000-0000-4000-8000-000000000002';
INSERT INTO mini_social.revision_attachment_refs(article_id,revision_id,attachment_id,section,position)
SELECT a.id,a.working_draft_id,'c0fe0000-0000-4000-8000-000000000002','description',0
FROM mini_social.articles a WHERE a.id='5eed5000-0000-4000-8000-000000000002';
SELECT set_config('test.cover_code',(SELECT article_code::text FROM mini_social.articles WHERE id='5eed5000-0000-4000-8000-000000000002'),true);
SELECT set_config('request.jwt.claims','{"sub":"c0000000-0000-4000-8000-000000000001","session_id":"c0000000-0000-4000-8000-000000000011"}',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE result jsonb; card jsonb; BEGIN
 result := public.mini_social_api('GET','articles')->'body';
 SELECT value INTO card FROM jsonb_array_elements(result->'items') WHERE value->>'code'=current_setting('test.cover_code');
 IF card->>'coverUrl' IS DISTINCT FROM '/api/v1/files/c0fe0000-0000-4000-8000-000000000001/thumbnail' THEN
   RAISE EXCEPTION 'Public list must use only public thumbnail: %',card;
 END IF;
 result := public.mini_social_api('GET','admin/articles')->'body';
 SELECT value INTO card FROM jsonb_array_elements(result->'items') WHERE value->>'code'=current_setting('test.cover_code');
 IF card->>'coverUrl' IS DISTINCT FROM '/api/v1/files/c0fe0000-0000-4000-8000-000000000002/content' THEN
   RAISE EXCEPTION 'Admin list must use draft cover: %',card;
 END IF;
END; $$;
RESET ROLE;
UPDATE mini_social.attachments SET status='rejected' WHERE id='c0fe0000-0000-4000-8000-000000000001';
DO $$ BEGIN
 IF mini_social.revision_cover_url('5eed6000-0000-4000-8000-000000000002') IS NOT NULL THEN
  RAISE EXCEPTION 'Rejected attachment leaked into cover';
 END IF;
END; $$;
ROLLBACK;
