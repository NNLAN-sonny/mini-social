-- Integration assertions for a disposable Supabase database after both migrations.
-- Run with psql -v ON_ERROR_STOP=1 -f supabase/tests/api.sql.
-- No HTTP server or Auth login is used: JWT claims and sessions are transaction fixtures.
BEGIN;
INSERT INTO auth.users(id,email) VALUES
 ('f0000000-0000-4000-8000-000000000001','admin@migration-test.invalid'),
 ('f0000000-0000-4000-8000-000000000002','viewer@migration-test.invalid');
INSERT INTO auth.sessions(id,user_id,created_at,updated_at) VALUES
 ('f0000000-0000-4000-8000-000000000011','f0000000-0000-4000-8000-000000000001',now(),now()),
 ('f0000000-0000-4000-8000-000000000012','f0000000-0000-4000-8000-000000000002',now(),now());
INSERT INTO mini_social.users(id,auth_user_id,login_name,normalized_login_name,display_name,password_hash) VALUES
 ('f0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000001','admin@migration-test.invalid','ADMIN@MIGRATION-TEST.INVALID','Test Admin',''),
 ('f0000000-0000-4000-8000-000000000002','f0000000-0000-4000-8000-000000000002','viewer@migration-test.invalid','VIEWER@MIGRATION-TEST.INVALID','Test Viewer','');
INSERT INTO mini_social.user_roles(user_id,role_id) VALUES
 ('f0000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001'),
 ('f0000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002');
INSERT INTO mini_social.articles(id,article_code,state,created_by_user_id) VALUES
 ('f0000000-0000-4000-8000-000000000021',2147483601,'draft','f0000000-0000-4000-8000-000000000001'),
 ('f0000000-0000-4000-8000-000000000022',2147483602,'draft','f0000000-0000-4000-8000-000000000001'),
 ('f0000000-0000-4000-8000-000000000023',2147483603,'draft','f0000000-0000-4000-8000-000000000001');
INSERT INTO mini_social.article_revisions(id,article_id,revision_number,state,title,description_doc,resolution_doc,published_at,published_by_user_id) VALUES
 ('f0000000-0000-4000-8000-000000000031','f0000000-0000-4000-8000-000000000021',1,'published','migration-fixture pinned','{"type":"doc","content":[]}','{"type":"doc","content":[]}',now(),'f0000000-0000-4000-8000-000000000001'),
 ('f0000000-0000-4000-8000-000000000032','f0000000-0000-4000-8000-000000000022',1,'published','migration-fixture unpinned','{"type":"doc","content":[]}','{"type":"doc","content":[]}',now(),'f0000000-0000-4000-8000-000000000001');
UPDATE mini_social.articles SET state='published',has_ever_published=true,last_published_at=now(),
 published_revision_id=CASE article_code WHEN 2147483601 THEN 'f0000000-0000-4000-8000-000000000031'::uuid ELSE 'f0000000-0000-4000-8000-000000000032'::uuid END,
 pinned_at=CASE WHEN article_code=2147483601 THEN now() END
 WHERE article_code IN (2147483601,2147483602);

SELECT set_config('request.jwt.claims','{"sub":"f0000000-0000-4000-8000-000000000001","session_id":"f0000000-0000-4000-8000-000000000011","role":"authenticated"}',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE pinned jsonb; unpinned jsonb; first_pin jsonb; retry_pin jsonb; result jsonb;
BEGIN
  IF has_function_privilege('anon','public.mini_social_api(text,text,jsonb,jsonb,text)','EXECUTE') THEN
    RAISE EXCEPTION 'anonymous RPC access';
  END IF;
  pinned := public.mini_social_api('GET','admin/articles','{"q":"214748360","pinnedOnly":"true"}');
  unpinned := public.mini_social_api('GET','admin/articles','{"q":"214748360","unpinnedOnly":"true","state":"published"}');
  IF (pinned#>>'{body,total}')::int<>1 OR (unpinned#>>'{body,total}')::int<>1
    OR pinned#>>'{body,items,0,code}'=unpinned#>>'{body,items,0,code}' THEN
    RAISE EXCEPTION 'pin filters must return disjoint fixture sets';
  END IF;
  BEGIN
    PERFORM public.mini_social_api('POST','admin/articles/2147483602/pin','{}','{"articleVersion":"stale"}','stale-test');
    RAISE EXCEPTION 'stale write allowed';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  first_pin := public.mini_social_api('POST','admin/articles/2147483602/pin','{}','{"articleVersion":"AAAAAAAAAAE="}','same-operation');
  retry_pin := public.mini_social_api('POST','admin/articles/2147483602/pin','{}','{"articleVersion":"AAAAAAAAAAE="}','same-operation');
  IF first_pin<>retry_pin THEN RAISE EXCEPTION 'idempotency response changed'; END IF;
  BEGIN
    PERFORM public.mini_social_api('GET','articles/2147483603');
    RAISE EXCEPTION 'draft leaked through public route';
  EXCEPTION WHEN SQLSTATE 'PT404' THEN NULL; END;
  result := public.mini_social_api('GET','articles','{"pageSize":"1"}');
  IF jsonb_array_length(result#>'{body,items}')>1 THEN RAISE EXCEPTION 'pagination size ignored'; END IF;
END;
$$;
RESET ROLE;
SELECT set_config('request.jwt.claims','{"sub":"f0000000-0000-4000-8000-000000000002","session_id":"f0000000-0000-4000-8000-000000000012","role":"authenticated"}',true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  PERFORM public.mini_social_api('GET','auth/me');
  BEGIN
    PERFORM public.mini_social_api('GET','admin/articles');
    RAISE EXCEPTION 'Viewer received Admin data';
  EXCEPTION WHEN SQLSTATE 'PT403' THEN NULL; END;
  PERFORM public.mini_social_api('POST','auth/logout');
  BEGIN
    PERFORM public.mini_social_api('GET','auth/me');
    RAISE EXCEPTION 'logout did not revoke application session';
  EXCEPTION WHEN SQLSTATE 'PT401' THEN NULL; END;
END;
$$;
RESET ROLE;
ROLLBACK;
