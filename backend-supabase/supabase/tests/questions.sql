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

-- Service-only metadata calls mimic the gateway after Auth verification.
SET LOCAL ROLE service_role;
DO $$
DECLARE u uuid:='f8000000-0000-4000-8000-000000000001'; other uuid:='f9000000-0000-4000-8000-000000000001'; f jsonb;
BEGIN
 f:=public.mini_social_file_action(u,'question_create',jsonb_build_object('name','test.png','size',256,'mime','image/png','sha256',repeat('ab',32)));
 f:=public.mini_social_file_action(u,'uploaded',f||'{"question":true,"demoValidation":true}'::jsonb);
 PERFORM set_config('test.file',f->>'id',true);
 BEGIN PERFORM public.mini_social_file_action(other,'status',f||'{"question":true}'::jsonb); RAISE EXCEPTION 'other owner read metadata';
 EXCEPTION WHEN SQLSTATE 'PT404' THEN NULL; END;
 BEGIN PERFORM public.mini_social_file_action(other,'download',f); RAISE EXCEPTION 'unposted file leaked';
 EXCEPTION WHEN SQLSTATE 'PT404' THEN NULL; END;
END; $$;
RESET ROLE;
SELECT set_config('request.jwt.claims','{"sub":"f8000000-0000-4000-8000-000000000001","session_id":"f8000000-0000-4000-8000-000000000011"}',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE doc jsonb; body jsonb; q jsonb; other jsonb; f text:=current_setting('test.file');
BEGIN
 doc:=jsonb_build_object('type','doc','content',jsonb_build_array(
   '{"type":"paragraph","content":[{"type":"text","text":"lỗi hóa đơn"}]}'::jsonb,
   jsonb_build_object('type','labImage','attrs',jsonb_build_object('attachmentId',f))));
 body:=jsonb_build_object('title','Máy in','requestId',gen_random_uuid(),'contentDoc',doc,'attachmentIds',jsonb_build_array(f));
 BEGIN PERFORM public.mini_social_api('POST','questions','{}',body-'attachmentIds'); RAISE EXCEPTION 'undeclared image';
 EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL; END;
 q:=public.mini_social_api('POST','questions','{}',body)->'body';
 ASSERT q->>'status'='unanswered' AND q->>'tag'='[Hỏi đáp]' AND q#>>'{attachments,0,id}'=f;
 ASSERT public.mini_social_api('POST','questions','{}',body)->'body'=q;
 BEGIN PERFORM public.mini_social_api('POST','questions','{}',body||'{"title":"changed"}'); RAISE EXCEPTION 'key reused';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 other:=public.mini_social_api('POST','questions','{}',jsonb_build_object('title','Khác','requestId',gen_random_uuid(),
   'contentDoc',doc#-'{content,1}'))->'body';
 PERFORM set_config('test.ids',jsonb_build_array(q->'id',other->'id')::text,true);
 PERFORM set_config('test.path','questions/'||(q->>'code'),true);
 BEGIN PERFORM public.mini_social_api('PUT','admin/articles/1000/questions','{}','{"questionIds":[]}'); RAISE EXCEPTION 'viewer linked';
 EXCEPTION WHEN SQLSTATE 'PT403' THEN NULL; END;
END; $$;
RESET ROLE;
SELECT set_config('request.jwt.claims','{"sub":"f9000000-0000-4000-8000-000000000001","session_id":"f9000000-0000-4000-8000-000000000011"}',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN
   PERFORM public.mini_social_api('POST','questions','{}',jsonb_build_object('title','Other user','requestId',gen_random_uuid(),
     'contentDoc',public.mini_social_api('GET',current_setting('test.path'))#>'{body,contentDoc}',
     'attachmentIds',jsonb_build_array(current_setting('test.file'))));
   RAISE EXCEPTION 'claimed another user file';
 EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL; END;
 ASSERT public.mini_social_api('GET',current_setting('test.path'))#>>'{body,authorDisplayName}'='Viewer A';
 ASSERT public.mini_social_api('GET','questions','{"keyword":"hoa don","pageSize":1,"page":2}')#>>'{body,total}'='2';
 ASSERT public.mini_social_api('GET','questions','{"keyword":"may in"}')#>>'{body,total}'='1';
 ASSERT public.mini_social_api('GET','questions','{"status":"answered"}')#>>'{body,total}'='0';
END; $$;
RESET ROLE;
SET LOCAL ROLE service_role;
DO $$ BEGIN
 BEGIN
   PERFORM public.mini_social_file_action('f8000000-0000-4000-8000-000000000001','delete',jsonb_build_object('question',true,'id',current_setting('test.file')));
   RAISE EXCEPTION 'removed posted file';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 ASSERT public.mini_social_file_action('f9000000-0000-4000-8000-000000000001','download',jsonb_build_object('id',current_setting('test.file')))->>'status'='ready';
END; $$;
RESET ROLE;
SELECT set_config('request.jwt.claims','{"sub":"f7000000-0000-4000-8000-000000000001","session_id":"f7000000-0000-4000-8000-000000000011"}',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE a jsonb; saved jsonb; pub jsonb; path text; body jsonb; kind text; links jsonb; payload jsonb;
 ids jsonb:=current_setting('test.ids')::jsonb; qp text:=current_setting('test.path'); first_path text;
BEGIN
 FOREACH kind IN ARRAY ARRAY['news','issue','issue'] LOOP
 a:=public.mini_social_api('POST','admin/articles','{}','{"articleFormat":"freeform"}', gen_random_uuid()::text)->'body';
 path:='admin/articles/'||(a->>'code');
 body:=jsonb_build_object('draftId',a->'draft'->'id','draftVersion',a->'draft'->'draftVersion','articleVersion',a->'articleVersion','title','Type test '||kind,'richTextVersion',2,'articleFormat','freeform',
 'contentDoc','{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Nội dung tự do"}]}]}'::jsonb,
 'metadata',jsonb_build_object('articleType',kind,'tagIds','[]'::jsonb,'errorCodes','[]'::jsonb,'alternativePhrases','[]'::jsonb),'attachmentRefs','[]'::jsonb);
 saved:=public.mini_social_api('PUT',path||'/draft','{}',body)->'body';
 links:=public.mini_social_api('GET',path||'/questions')->'body';
 payload:=jsonb_build_object('questionIds',ids,'version',links->'version');
 IF kind='news' THEN
   BEGIN PERFORM public.mini_social_api('PUT',path||'/questions','{}',payload); RAISE EXCEPTION 'linked news';
   EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL; END;
   CONTINUE;
 END IF;
 links:=public.mini_social_api('PUT',path||'/questions','{}',payload)->'body';
 ASSERT jsonb_array_length(links->'items')=2;
 ASSERT public.mini_social_api('PUT',path||'/questions','{}',payload)->'body'=links;
 BEGIN PERFORM public.mini_social_api('PUT',path||'/questions','{}',payload||'{"questionIds":[]}'); RAISE EXCEPTION 'stale edit';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.mini_social_api('PUT',path||'/questions','{}',jsonb_build_object('version',links->'version','questionIds',jsonb_build_array(ids->0,gen_random_uuid()))); RAISE EXCEPTION 'partial save';
 EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL; END;
 ASSERT public.mini_social_api('GET',path||'/questions')->'body'=links;
 IF first_path IS NULL THEN
   ASSERT public.mini_social_api('GET',qp)#>>'{body,status}'='unanswered';
   ASSERT public.mini_social_api('GET',qp||'/articles')#>'{body,items}'='[]'::jsonb;
   first_path:=path;
 END IF;
 body:=jsonb_build_object('draftId',saved->'draft'->'id','draftVersion',saved->'draft'->'draftVersion','articleVersion',saved->'articleVersion','confirmVerified',true);
 pub:=public.mini_social_api('POST',path||'/publish','{}',body,gen_random_uuid()::text)->'body';
 ASSERT public.mini_social_api('GET',qp)#>>'{body,status}'='answered';
 ASSERT jsonb_array_length(public.mini_social_api('GET',substr(path,7)||'/questions')#>'{body,items}')=2;
 END LOOP;
 ASSERT jsonb_array_length(public.mini_social_api('GET',qp)#>'{body,articles}')=2;
 ASSERT public.mini_social_api('GET','questions','{"status":"answered","keyword":"hoa don"}')#>>'{body,total}'='2';
 PERFORM public.mini_social_api('PUT',first_path||'/questions','{}',jsonb_build_object('version',links->'version','questionIds','[]'::jsonb));
 ASSERT public.mini_social_api('GET',qp)#>>'{body,status}'='answered';
 PERFORM set_config('test.last',a->>'code',true);
END; $$;
RESET ROLE;
UPDATE mini_social.articles SET state='archived',archived_at=now() WHERE article_code=current_setting('test.last')::int;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 ASSERT public.mini_social_api('GET',current_setting('test.path'))#>>'{body,status}'='unanswered';
 ASSERT public.mini_social_api('GET',current_setting('test.path'))#>'{body,articles}'='[]'::jsonb;
END; $$;
ROLLBACK;
