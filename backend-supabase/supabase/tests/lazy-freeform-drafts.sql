BEGIN;
INSERT INTO auth.users(id,email) VALUES
 ('f4000000-0000-4000-8000-000000000001','one@lazy.invalid'),
 ('f4000000-0000-4000-8000-000000000002','two@lazy.invalid');
INSERT INTO auth.sessions(id,user_id,created_at,updated_at) VALUES
 ('f4000000-0000-4000-8000-000000000011','f4000000-0000-4000-8000-000000000001',now(),now()),
 ('f4000000-0000-4000-8000-000000000012','f4000000-0000-4000-8000-000000000002',now(),now());
INSERT INTO mini_social.users(id,auth_user_id,login_name,normalized_login_name,display_name,password_hash)
 SELECT id,id,email,upper(email),email,'' FROM auth.users WHERE email LIKE '%@lazy.invalid';
INSERT INTO mini_social.user_roles SELECT id,'00000000-0000-4000-8000-000000000001'::uuid FROM mini_social.users WHERE login_name LIKE '%@lazy.invalid';
SELECT set_config('request.jwt.claims','{"sub":"f4000000-0000-4000-8000-000000000001","session_id":"f4000000-0000-4000-8000-000000000011"}',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE response jsonb; second jsonb; invalid jsonb;
  body jsonb:='{"title":"","articleFormat":"freeform","clientDraftId":"f4000000-0000-4000-8000-000000000100"}';
BEGIN
 response:=public.mini_social_api('POST','admin/articles','{}',body,'lazy-create');
 IF response->'body'->>'articleId'<>body->>'clientDraftId' OR response->'body'->'draft'->>'articleFormat'<>'freeform' THEN RAISE EXCEPTION 'client UUID not used'; END IF;
 IF public.mini_social_api('POST','admin/articles','{}',body,'lazy-create')<>response THEN RAISE EXCEPTION 'same-key retry changed result'; END IF;
 second:=public.mini_social_api('POST','admin/articles','{}',body,'lazy-another-key');
 IF second->'body'->>'code'<>response->'body'->>'code' OR second->'body'->'draft'->>'id'<>response->'body'->'draft'->>'id' THEN RAISE EXCEPTION 'different-key retry created another draft'; END IF;
 FOR invalid IN SELECT value FROM jsonb_array_elements('[null,"not-a-uuid",123,"f4000000-0000-1000-8000-000000000100"]') LOOP
  BEGIN PERFORM public.mini_social_api('POST','admin/articles','{}',body||jsonb_build_object('clientDraftId',invalid),'invalid-client-id');
   RAISE EXCEPTION 'invalid UUID accepted';
  EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL; END;
 END LOOP;
 BEGIN PERFORM public.mini_social_api('POST','admin/articles','{}',body||'{"articleFormat":"structured"}'::jsonb,'structured-client-id');
  RAISE EXCEPTION 'client UUID accepted for legacy format';
 EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL; END;
END; $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT count(*) FROM mini_social.article_revisions WHERE article_id='f4000000-0000-4000-8000-000000000100')<>1 THEN RAISE EXCEPTION 'duplicate revision'; END IF;
 IF (SELECT created_by_user_id FROM mini_social.articles WHERE id='f4000000-0000-4000-8000-000000000100')<>'f4000000-0000-4000-8000-000000000001'::uuid THEN RAISE EXCEPTION 'owner not assigned from session'; END IF;
END; $$;
-- UUID protection outlives the normal 24h idempotency receipt.
UPDATE mini_social.operation_receipts SET created_at=now()-interval '2 days',expires_at=now()-interval '1 day'
 WHERE actor_id='f4000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF public.mini_social_api('POST','admin/articles','{}','{"title":"","articleFormat":"freeform","clientDraftId":"f4000000-0000-4000-8000-000000000100"}','lazy-create')->'body'->>'articleId'<>'f4000000-0000-4000-8000-000000000100'
 THEN RAISE EXCEPTION 'retry after expiry'; END IF;
END; $$;
RESET ROLE;
SELECT set_config('request.jwt.claims','{"sub":"f4000000-0000-4000-8000-000000000002","session_id":"f4000000-0000-4000-8000-000000000012"}',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.mini_social_api('POST','admin/articles','{}','{"title":"","articleFormat":"freeform","clientDraftId":"f4000000-0000-4000-8000-000000000100"}','other-owner');
  RAISE EXCEPTION 'another owner received the draft';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END; $$;
RESET ROLE;
ROLLBACK;
