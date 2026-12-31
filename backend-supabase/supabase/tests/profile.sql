BEGIN;
INSERT INTO auth.users(id,email) VALUES('f7000000-0000-4000-8000-000000000001','types@test.invalid');
INSERT INTO auth.sessions(id,user_id,created_at,updated_at) VALUES('f7000000-0000-4000-8000-000000000011','f7000000-0000-4000-8000-000000000001',now(),now());
INSERT INTO mini_social.users(id,auth_user_id,login_name,normalized_login_name,display_name,password_hash) VALUES('f7000000-0000-4000-8000-000000000001','f7000000-0000-4000-8000-000000000001','types@test.invalid','UNIFIED@TEST.INVALID','Test','');
INSERT INTO mini_social.user_roles VALUES('f7000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001');
INSERT INTO auth.users(id,email) VALUES('f8000000-0000-4000-8000-000000000001','viewer@test.invalid');
INSERT INTO auth.sessions(id,user_id,created_at,updated_at) VALUES('f8000000-0000-4000-8000-000000000011','f8000000-0000-4000-8000-000000000001',now(),now());
INSERT INTO mini_social.users(id,auth_user_id,login_name,normalized_login_name,display_name,password_hash) VALUES('f8000000-0000-4000-8000-000000000001','f8000000-0000-4000-8000-000000000001','viewer@test.invalid','VIEWER@TEST.INVALID','Viewer A','');
INSERT INTO mini_social.user_roles SELECT 'f8000000-0000-4000-8000-000000000001',id FROM mini_social.roles WHERE name='Viewer';
INSERT INTO auth.users(id,email) VALUES('f9000000-0000-4000-8000-000000000001','viewerB@test.invalid');
INSERT INTO auth.sessions(id,user_id,created_at,updated_at) VALUES('f9000000-0000-4000-8000-000000000011','f9000000-0000-4000-8000-000000000001',now(),now());
INSERT INTO mini_social.users(id,auth_user_id,login_name,normalized_login_name,display_name,password_hash) VALUES('f9000000-0000-4000-8000-000000000001','f9000000-0000-4000-8000-000000000001','viewerB@test.invalid','VIEWERB@TEST.INVALID','Viewer A','');
INSERT INTO mini_social.user_roles SELECT 'f9000000-0000-4000-8000-000000000001',id FROM mini_social.roles WHERE name='Viewer';


-- More than one page per owner, including identical display names.
INSERT INTO mini_social.questions(author_id,request_id,title,content_doc,content_text)
 SELECT 'f8000000-0000-4000-8000-000000000001',gen_random_uuid(),'Hóa đơn '||n,
 '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Công nợ hóa đơn"}]}]}','Công nợ hóa đơn' FROM generate_series(1,25) n;
INSERT INTO mini_social.questions(author_id,request_id,title,content_doc,content_text)
 SELECT 'f9000000-0000-4000-8000-000000000001',gen_random_uuid(),'Khác '||n,
 '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Công nợ hóa đơn"}]}]}','Công nợ hóa đơn' FROM generate_series(1,3) n;
SELECT set_config('request.jwt.claims','{"sub":"f8000000-0000-4000-8000-000000000001","session_id":"f8000000-0000-4000-8000-000000000011"}',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE p jsonb; updated jsonb; payload jsonb; field text; path text;
BEGIN
 p:=public.mini_social_api('GET','me/profile')->'body';
 ASSERT p->>'displayName'='Viewer A' AND p->>'role'='Viewer' AND p->>'rowVersion' IS NOT NULL;
 ASSERT NOT (p ? 'password_hash') AND NOT (p ? 'securityVersion');
 updated:=public.mini_social_api('PATCH','me/profile','{}',jsonb_build_object('displayName','  Nguyễn An  ','rowVersion',p->'rowVersion'))->'body';
 ASSERT updated->>'displayName'='Nguyễn An' AND updated->>'rowVersion'<>p->>'rowVersion';
 -- Unicode length is counted as characters rather than UTF-16 code units.
 updated:=public.mini_social_api('PATCH','me/profile','{}',jsonb_build_object('displayName',repeat('😀',100),'rowVersion',updated->'rowVersion'))->'body';
 ASSERT length(updated->>'displayName')=100;
 updated:=public.mini_social_api('PATCH','me/profile','{}',jsonb_build_object('displayName','A','rowVersion',updated->'rowVersion'))->'body';
 ASSERT updated->>'displayName'='A';
 updated:=public.mini_social_api('PATCH','me/profile','{}',jsonb_build_object('displayName','Nguyễn An','rowVersion',updated->'rowVersion'))->'body';
 BEGIN PERFORM public.mini_social_api('PATCH','me/profile','{}',jsonb_build_object('displayName','Stale','rowVersion',p->'rowVersion')); RAISE EXCEPTION 'stale update allowed';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 FOREACH field IN ARRAY ARRAY['id','email','loginName','role','extra'] LOOP
  BEGIN PERFORM public.mini_social_api('PATCH','me/profile','{}',jsonb_build_object('displayName','bad','rowVersion',updated->'rowVersion',field,'Admin')); RAISE EXCEPTION 'extra field allowed %',field;
  EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL; END;
 END LOOP;
 FOREACH payload IN ARRAY ARRAY['{}'::jsonb,'[]','null','{"displayName":17}','{"displayName":null}',jsonb_build_object('displayName','','rowVersion',updated->'rowVersion'),jsonb_build_object('displayName',E'\t\n ','rowVersion',updated->'rowVersion'),jsonb_build_object('displayName',chr(160)||chr(65279),'rowVersion',updated->'rowVersion'),jsonb_build_object('displayName',repeat('a',101),'rowVersion',updated->'rowVersion'),jsonb_build_object('displayName','Name','rowVersion',42)] LOOP
  BEGIN PERFORM public.mini_social_api('PATCH','me/profile','{}',payload); RAISE EXCEPTION 'bad profile accepted %',payload;
  EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL; END;
 END LOOP;
 BEGIN PERFORM public.mini_social_api('DELETE','me/profile');RAISE EXCEPTION 'delete allowed';EXCEPTION WHEN SQLSTATE 'PT405' THEN NULL;END;
 ASSERT public.mini_social_api('GET','questions','{"scope":"mine"}')#>>'{body,total}'='25';
 ASSERT public.mini_social_api('GET','questions','{"scope":"all"}')#>>'{body,total}'='28';
 ASSERT public.mini_social_api('GET','questions')#>>'{body,total}'='28';
 p:=public.mini_social_api('GET','questions','{"scope":"mine","page":2,"pageSize":20,"keyword":"hoa don","status":"unanswered"}')->'body';
 ASSERT p->>'total'='25' AND jsonb_array_length(p->'items')=5;
 ASSERT p#>>'{items,0,authorDisplayName}'='Nguyễn An';
 ASSERT public.mini_social_api('GET','questions','{"scope":"mine","status":"answered"}')#>>'{body,total}'='0';
 ASSERT public.mini_social_api('GET','questions','{"scope":"mine","keyword":"not found"}')#>>'{body,total}'='0';
 ASSERT public.mini_social_api('GET','questions','{"scope":"mine","page":9}')#>'{body,items}'='[]'::jsonb;
 FOREACH payload IN ARRAY ARRAY['{"scope":"someone"}'::jsonb,'{"scope":""}','{"page":0}','{"pageSize":101}','{"status":"invalid"}'] LOOP
  BEGIN PERFORM public.mini_social_api('GET','questions',payload);RAISE EXCEPTION 'bad filter accepted';EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL;END;
 END LOOP;
 BEGIN PERFORM public.mini_social_api('GET','admin/articles','{"scope":"mine"}');RAISE EXCEPTION 'viewer read admin';EXCEPTION WHEN SQLSTATE 'PT403' THEN NULL;END;
END; $$;
RESET ROLE;
SELECT set_config('request.jwt.claims','{"sub":"f9000000-0000-4000-8000-000000000001","session_id":"f9000000-0000-4000-8000-000000000011"}',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 ASSERT public.mini_social_api('GET','me/profile')#>>'{body,displayName}'='Viewer A';
 ASSERT public.mini_social_api('GET','questions','{"scope":"mine"}')#>>'{body,total}'='3';
END; $$;
RESET ROLE;
-- Admin owns fourteen drafts. Changing the last editor never changes ownership.
SELECT set_config('request.jwt.claims','{"sub":"f7000000-0000-4000-8000-000000000001","session_id":"f7000000-0000-4000-8000-000000000011"}',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE a jsonb; p text; saved jsonb; doc jsonb; i integer; links jsonb;
BEGIN
 FOR i IN 1..14 LOOP
  a:=public.mini_social_api('POST','admin/articles','{}','{"articleFormat":"freeform"}',gen_random_uuid()::text)->'body';
  IF i<>1 THEN CONTINUE; END IF;
  p:='admin/articles/'||(a->>'code');
  doc:='{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Bản công khai"}]}]}'::jsonb;
  saved:=public.mini_social_api('PUT',p||'/draft','{}',jsonb_build_object('draftId',a#>'{draft,id}','draftVersion',a#>'{draft,draftVersion}','articleVersion',a->'articleVersion','title','Bài phản hồi','richTextVersion',2,'articleFormat','freeform','contentDoc',doc,'metadata','{"articleType":"issue","tagIds":[],"errorCodes":[],"alternativePhrases":[]}'::jsonb,'attachmentRefs','[]'::jsonb))->'body';
  links:=public.mini_social_api('GET',p||'/questions')->'body';
  -- Store for superuser-only fixture linking below.
  PERFORM set_config('test.profile.article',a->>'code',true);
  PERFORM public.mini_social_api('POST',p||'/publish','{}',jsonb_build_object('draftId',saved#>'{draft,id}','draftVersion',saved#>'{draft,draftVersion}','articleVersion',saved->'articleVersion','confirmVerified',true),gen_random_uuid()::text);
 END LOOP;
 ASSERT public.mini_social_api('GET','admin/articles','{"scope":"mine"}')#>>'{body,total}'='14';
 a:=public.mini_social_api('GET','admin/articles','{"scope":"mine","page":2,"pageSize":12}')->'body';
 ASSERT a->>'total'='14' AND jsonb_array_length(a->'items')=2;
 ASSERT public.mini_social_api('GET','admin/articles','{"scope":"mine","state":"draft"}')#>>'{body,total}'='13';
 ASSERT public.mini_social_api('GET','admin/articles','{"scope":"mine","state":"published","articleType":"issue","unpinnedOnly":true,"q":"phản hồi"}')#>>'{body,total}'='1';
 FOREACH a IN ARRAY ARRAY['{"scope":"bad"}'::jsonb,'{"page":0}','{"pinnedOnly":true,"unpinnedOnly":true}','{"articleType":"bad"}','{"state":"bad"}'] LOOP
  BEGIN PERFORM public.mini_social_api('GET','admin/articles',a);RAISE EXCEPTION 'invalid admin filter';EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL;END;
 END LOOP;
END; $$;
RESET ROLE;
INSERT INTO mini_social.article_questions(article_id,question_id,linked_by)
 SELECT a.id,q.id,a.created_by_user_id FROM mini_social.articles a CROSS JOIN mini_social.questions q
 WHERE a.article_code=current_setting('test.profile.article')::integer AND q.author_id='f8000000-0000-4000-8000-000000000001';
-- Published response state, draft isolation, pinning, archive, last link removal.
SET LOCAL ROLE authenticated;
DO $$ DECLARE p text:='admin/articles/'||current_setting('test.profile.article'); a jsonb; original jsonb; q jsonb;
BEGIN
 ASSERT public.mini_social_api('GET','questions','{"scope":"mine"}')#>>'{body,total}'='0';
 ASSERT public.mini_social_api('GET','questions','{"status":"answered"}')#>>'{body,total}'='25';
 a:=public.mini_social_api('GET',p)->'body';
 original:=public.mini_social_api('GET','articles/'||current_setting('test.profile.article'))->'body';
 a:=public.mini_social_api('POST',p||'/draft/from-current','{}',jsonb_build_object('articleVersion',a->'articleVersion'))->'body';
 ASSERT public.mini_social_api('GET','articles/'||current_setting('test.profile.article'))->'body'=original;
 ASSERT public.mini_social_api('GET','admin/articles','{"scope":"mine","state":"published"}')#>>'{body,total}'='1';
 q:=public.mini_social_api('POST',p||'/pin','{}',jsonb_build_object('articleVersion',a->'articleVersion'),'profile-pin')->'body';
 ASSERT public.mini_social_api('GET','admin/articles','{"scope":"mine","pinnedOnly":true}')#>>'{body,total}'='1';
 ASSERT public.mini_social_api('POST',p||'/pin','{}',jsonb_build_object('articleVersion',a->'articleVersion'),'profile-pin')->'body'=q;
 BEGIN PERFORM public.mini_social_api('POST',p||'/unpin','{}',jsonb_build_object('articleVersion',a->'articleVersion'));RAISE EXCEPTION 'stale pin accepted';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
 PERFORM public.mini_social_api('POST',p||'/unpin','{}',jsonb_build_object('articleVersion',q->'articleVersion'));
END; $$;
RESET ROLE;
UPDATE mini_social.articles SET state='archived',archived_at=now() WHERE article_code=current_setting('test.profile.article')::integer;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 ASSERT public.mini_social_api('GET','questions','{"status":"answered"}')#>>'{body,total}'='0';
 ASSERT public.mini_social_api('GET','articles/'||current_setting('test.profile.article'))->>'status'='410';
END; $$;
RESET ROLE;
UPDATE mini_social.articles SET state='published',archived_at=NULL WHERE article_code=current_setting('test.profile.article')::integer;
DELETE FROM mini_social.article_questions;
SET LOCAL ROLE authenticated;
DO $$ BEGIN ASSERT public.mini_social_api('GET','questions','{"status":"answered"}')#>>'{body,total}'='0';END; $$;
RESET ROLE;
-- Another Admin sees all articles but none under mine; can still edit the existing article.
UPDATE mini_social.user_roles SET role_id='00000000-0000-4000-8000-000000000001' WHERE user_id='f9000000-0000-4000-8000-000000000001';
SELECT set_config('request.jwt.claims','{"sub":"f9000000-0000-4000-8000-000000000001","session_id":"f9000000-0000-4000-8000-000000000011"}',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE a jsonb; p text:='admin/articles/'||current_setting('test.profile.article'); BEGIN
 ASSERT public.mini_social_api('GET','admin/articles','{"scope":"mine"}')#>>'{body,total}'='0';
 ASSERT public.mini_social_api('GET','admin/articles','{"scope":"all"}')#>>'{body,total}'='14';
 a:=public.mini_social_api('GET',p)->'body';
 a:=public.mini_social_api('PUT',p||'/draft','{}',jsonb_build_object('draftId',a#>'{draft,id}','draftVersion',a#>'{draft,draftVersion}','articleVersion',a->'articleVersion','title','Admin khác sửa','richTextVersion',2,'articleFormat','freeform','contentDoc',a#>'{draft,contentDoc}','metadata',a#>'{draft,metadata}','attachmentRefs',a#>'{draft,attachmentRefs}'))->'body';
 ASSERT a#>>'{draft,title}'='Admin khác sửa';
 ASSERT public.mini_social_api('GET','admin/articles','{"scope":"mine"}')#>>'{body,total}'='0';
END; $$;
RESET ROLE;
UPDATE mini_social.users SET must_change_password=true WHERE id='f9000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
DO $$ DECLARE p text; BEGIN
 FOREACH p IN ARRAY ARRAY['me/profile','questions','admin/articles'] LOOP
  BEGIN PERFORM public.mini_social_api('GET',p,'{"scope":"mine"}');RAISE EXCEPTION 'forced password bypass';EXCEPTION WHEN SQLSTATE 'PT403' THEN NULL;END;
 END LOOP;
END; $$;
RESET ROLE;
UPDATE mini_social.users SET must_change_password=false,is_active=false WHERE id='f9000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.mini_social_api('GET','me/profile');RAISE EXCEPTION 'disabled account';EXCEPTION WHEN SQLSTATE 'PT401' THEN NULL;END;
END; $$;
RESET ROLE;
SELECT set_config('request.jwt.claims','{}',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.mini_social_api('GET','me/profile');RAISE EXCEPTION 'anonymous profile';EXCEPTION WHEN SQLSTATE 'PT401' THEN NULL;END;
END; $$;
RESET ROLE;
ROLLBACK;
