-- psql-only integration test. Disposable local database + local-platform.sql ONLY.
-- This file creates fake Auth fixtures; never paste it into cloud SQL Editor.
INSERT INTO auth.users(id,email) VALUES
 ('c0000000-0000-4000-8000-000000000001','seed-admin@local.invalid'),
 ('c0000000-0000-4000-8000-000000000002','seed-viewer@local.invalid');
INSERT INTO auth.sessions(id,user_id,created_at,updated_at) VALUES
 ('c0000000-0000-4000-8000-000000000011','c0000000-0000-4000-8000-000000000001',now(),now()),
 ('c0000000-0000-4000-8000-000000000012','c0000000-0000-4000-8000-000000000002',now(),now());
INSERT INTO mini_social.users(id,auth_user_id,login_name,normalized_login_name,display_name,password_hash)
 SELECT id,id,email,upper(email),email,'' FROM auth.users;
INSERT INTO mini_social.user_roles(user_id,role_id) VALUES
 ('c0000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001'),
 ('c0000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002');

-- Existing user-created catalog entries must be reused rather than replaced.
INSERT INTO mini_social.products(id,name,normalized_name) VALUES
 ('c0000000-0000-4000-8000-000000000021','VACOM Bán hàng',mini_social.normalized('VACOM Bán hàng'));
INSERT INTO mini_social.modules(id,product_id,name,normalized_name) VALUES
 ('c0000000-0000-4000-8000-000000000022','c0000000-0000-4000-8000-000000000021','Đơn hàng',mini_social.normalized('Đơn hàng'));

\ir ../../scripts/seed-demo.sql
\ir reseed-article-types.sql

DO $$
BEGIN
 IF (SELECT count(*) FROM mini_social.articles) <> 12
 OR (SELECT count(*) FROM mini_social.articles WHERE state='published') <> 9
 OR (SELECT count(*) FROM mini_social.articles WHERE state='draft') <> 2
 OR (SELECT count(*) FROM mini_social.articles WHERE state='archived') <> 1
 OR (SELECT count(*) FROM mini_social.articles WHERE pinned_at IS NOT NULL) <> 4 THEN
  RAISE EXCEPTION 'Seed scenario counts incorrect';
 END IF;
 IF EXISTS(SELECT 1 FROM mini_social.article_revisions WHERE description_text IS DISTINCT FROM mini_social.doc_text(description_doc)
  OR resolution_text IS DISTINCT FROM mini_social.doc_text(resolution_doc)) THEN
  RAISE EXCEPTION 'Rich documents and search text disagree';
 END IF;
 IF (SELECT product_id FROM mini_social.article_revisions WHERE id='5eed6000-0000-4000-8000-000000000001')
  <> 'c0000000-0000-4000-8000-000000000021'::uuid THEN RAISE EXCEPTION 'Existing product not reused'; END IF;
 IF EXISTS(SELECT 1 FROM mini_social.attachments) OR EXISTS(SELECT 1 FROM mini_social.background_jobs)
  OR EXISTS(SELECT 1 FROM mini_social.operation_receipts) OR EXISTS(SELECT 1 FROM mini_social.supabase_sessions) THEN
  RAISE EXCEPTION 'Seed invented runtime state';
 END IF;
END; $$;

SELECT set_config('request.jwt.claims','{"sub":"c0000000-0000-4000-8000-000000000001","session_id":"c0000000-0000-4000-8000-000000000011"}',false);
SET ROLE authenticated;
DO $$
DECLARE result jsonb; code integer; replacement integer; draft jsonb;
BEGIN
 result := public.mini_social_api('GET','admin/articles');
 IF (result#>>'{body,total}')::int <> 12 THEN RAISE EXCEPTION 'Admin list'; END IF;
 -- Lookup IDs through the list response; no direct table access for authenticated role.
 SELECT (item->>'code')::int INTO code FROM jsonb_array_elements(result#>'{body,items}') item
 WHERE item->>'title'='[DEMO] Không lưu được đơn hàng';
 result := public.mini_social_api('GET','admin/articles/'||code||'/revisions');
 IF (result#>>'{body,total}')::int <> 2 THEN RAISE EXCEPTION 'History missing'; END IF;
 result := public.mini_social_api('GET','search','{"q":"E101"}');
 IF (result#>>'{body,totalCandidates}')::int <> 2 THEN RAISE EXCEPTION 'E101 exact search'; END IF;
 result := public.mini_social_api('GET','search','{"q":"E110"}');
 IF (result#>>'{body,totalCandidates}')::int <> 1 THEN RAISE EXCEPTION 'E110 exact search'; END IF;
 result := public.mini_social_api('GET','search','{"q":"E102"}');
 IF (result#>>'{body,totalCandidates}')::int <> 0 THEN RAISE EXCEPTION 'Error code fuzzy leak'; END IF;
 result := public.mini_social_api('GET','search','{"q":"thann toan"}');
 IF (result#>>'{body,totalCandidates}')::int < 1 THEN RAISE EXCEPTION 'Fuzzy Vietnamese search'; END IF;
 result := public.mini_social_api('GET','search','{"q":"ghi don"}');
 IF (result#>>'{body,totalCandidates}')::int < 1 THEN RAISE EXCEPTION 'Scoped alias search'; END IF;

 -- Simulate real demo edits: archive a pinned article and save an incomplete draft.
 result := public.mini_social_api('GET','admin/articles');
 SELECT item INTO draft FROM jsonb_array_elements(result#>'{body,items}') item
 WHERE item->>'title'='[DEMO] Danh sách đơn hàng tải chậm';
 PERFORM public.mini_social_api('POST','admin/articles/'||(draft->>'code')||'/archive','{}',
  jsonb_build_object('articleVersion',draft->'articleVersion'));
 SELECT item INTO draft FROM jsonb_array_elements(result#>'{body,items}') item
 WHERE item->>'title'='[DEMO] Nháp mới chưa có phương án xử lý';
 draft := public.mini_social_api('GET','admin/articles/'||(draft->>'code'))->'body';
 PERFORM public.mini_social_api('PUT','admin/articles/'||(draft->>'code')||'/draft','{}',
  jsonb_build_object('articleVersion',draft->'articleVersion','draftId',draft#>'{draft,id}',
   'draftVersion',draft#>'{draft,draftVersion}','title','Nháp đã sửa trong demo','richTextVersion',1,
   'descriptionDoc',draft#>'{draft,descriptionDoc}','resolutionDoc',draft#>'{draft,resolutionDoc}',
   'metadata',draft#>'{draft,metadata}','attachmentRefs','[]'::jsonb));
END; $$;
RESET ROLE;

-- Capture every seeded table + counters after user edits, then rerun the seed twice.
CREATE TEMP TABLE seed_snapshot(table_name text PRIMARY KEY, content jsonb);
DO $$ DECLARE t text; content jsonb; BEGIN
 FOREACH t IN ARRAY ARRAY['users','roles','user_roles','products','modules','tags','search_aliases','articles','article_revisions','revision_tags'] LOOP
  EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text),''[]''::jsonb) FROM mini_social.%I x',t) INTO content;
  INSERT INTO seed_snapshot VALUES(t,content);
 END LOOP;
 INSERT INTO seed_snapshot SELECT 'sequence',jsonb_build_object('last_value',last_value,'is_called',is_called) FROM mini_social.article_code_seq;
END; $$;
\ir ../../scripts/seed-demo.sql
\ir ../../scripts/seed-demo.sql
DO $$ DECLARE t record; actual jsonb; BEGIN
 FOR t IN SELECT * FROM seed_snapshot LOOP
  IF t.table_name='sequence' THEN
   SELECT jsonb_build_object('last_value',last_value,'is_called',is_called) INTO actual FROM mini_social.article_code_seq;
  ELSE
   EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text),''[]''::jsonb) FROM mini_social.%I x',t.table_name) INTO actual;
  END IF;
  IF actual IS DISTINCT FROM t.content THEN RAISE EXCEPTION 'Rerun changed %',t.table_name; END IF;
 END LOOP;
END; $$;

SELECT set_config('request.jwt.claims','{"sub":"c0000000-0000-4000-8000-000000000002","session_id":"c0000000-0000-4000-8000-000000000012"}',false);
SET ROLE authenticated;
DO $$ DECLARE result jsonb; code text; BEGIN
 result := public.mini_social_api('GET','articles');
 IF (result#>>'{body,total}')::int <> 8 THEN RAISE EXCEPTION 'Viewer list includes draft/archived'; END IF;
 result := public.mini_social_api('GET','search','{"q":"Quy trình lưu đơn cũ"}');
 IF (result#>>'{body,totalCandidates}')::int <> 0 THEN RAISE EXCEPTION 'Archived content leaked into search'; END IF;
 result := public.mini_social_api('GET','search','{"q":"123"}');
 IF (result#>>'{body,totalCandidates}')::int <> 1 THEN RAISE EXCEPTION 'Unclassified article not searchable'; END IF;
 BEGIN
  PERFORM public.mini_social_api('GET','admin/articles');
  RAISE EXCEPTION 'Viewer reached administration';
 EXCEPTION WHEN SQLSTATE 'PT403' THEN NULL; END;
END; $$;
RESET ROLE;
-- Owner-level checks for code lookup and revision isolation.
DO $$ DECLARE a mini_social.articles; result jsonb; BEGIN
 SELECT * INTO a FROM mini_social.articles WHERE id='5eed5000-0000-4000-8000-000000000010';
 result := public.mini_social_api('GET','articles/'||a.article_code);
 IF result->>'status'<>'410' OR result#>>'{body,replacement,code}' IS NULL THEN RAISE EXCEPTION 'Archived replacement missing'; END IF;
 SELECT * INTO a FROM mini_social.articles WHERE id='5eed5000-0000-4000-8000-000000000002';
 result := public.mini_social_api('GET','articles/'||a.article_code);
 IF result#>>'{body,title}' LIKE '%Đang rà soát%' THEN RAISE EXCEPTION 'Working draft replaced public revision'; END IF;
 SELECT * INTO a FROM mini_social.articles WHERE id='5eed5000-0000-4000-8000-000000000009';
 BEGIN
  PERFORM public.mini_social_api('GET','articles/'||a.article_code);
  RAISE EXCEPTION 'Draft accessible by code';
 EXCEPTION WHEN SQLSTATE 'PT404' THEN NULL; END;
END; $$;
SELECT 'PASS: seed, catalog reuse, rerun preservation, sequence, search, roles, history and public revision isolation' AS result;
