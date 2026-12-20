-- SQL integration checks. Blob persistence itself is covered separately, not simulated here.
BEGIN;
INSERT INTO auth.users(id,email) VALUES ('d0000000-0000-4000-8000-000000000001','admin@file.invalid'),('d0000000-0000-4000-8000-000000000002','viewer@file.invalid'),('d0000000-0000-4000-8000-000000000003','new@file.invalid');
INSERT INTO auth.sessions(id,user_id,created_at,updated_at) VALUES ('d0000000-0000-4000-8000-000000000011','d0000000-0000-4000-8000-000000000001',now(),now());
INSERT INTO mini_social.users(id,auth_user_id,login_name,normalized_login_name,display_name,password_hash) SELECT id,id,email,upper(email),email,'' FROM auth.users WHERE email IN ('admin@file.invalid','viewer@file.invalid');
INSERT INTO mini_social.user_roles SELECT id,CASE WHEN login_name='admin@file.invalid' THEN '00000000-0000-4000-8000-000000000001'::uuid ELSE '00000000-0000-4000-8000-000000000002'::uuid END FROM mini_social.users WHERE login_name LIKE '%@file.invalid';
SELECT set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000001","session_id":"d0000000-0000-4000-8000-000000000011"}',true);
DO $$
DECLARE actor uuid:='d0000000-0000-4000-8000-000000000001'; viewer uuid:='d0000000-0000-4000-8000-000000000002'; editor jsonb; file jsonb; body jsonb; pub jsonb; account jsonb; version text; code text;
BEGIN
 IF has_function_privilege('authenticated','public.mini_social_file_action(uuid,text,jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.mini_social_auth_commit(uuid,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'server-only RPC leaked'; END IF;
 editor:=public.mini_social_api('POST','admin/articles','{}','{"title":"Bài có tệp"}','file-create')->'body';code:=editor->>'code';
 file:=public.mini_social_file_action(actor,'create',jsonb_build_object('code',code,'name','huong-dan.txt','mime','text/plain','size',10,'sha256',repeat('00',32)));
 file:=public.mini_social_file_action(actor,'uploaded',jsonb_build_object('id',file->'id','demoValidation',true));
 IF file->>'status'<>'ready' OR file->>'safeReasonCode'<>'demo_validation_only' THEN RAISE EXCEPTION 'demo readiness'; END IF;
 BEGIN PERFORM public.mini_social_file_action(viewer,'download',jsonb_build_object('id',file->'id')); RAISE EXCEPTION 'draft download leaked'; EXCEPTION WHEN SQLSTATE 'PT404' THEN NULL; END;
 body:=jsonb_build_object('draftId',editor->'draft'->'id','draftVersion',editor->'draft'->'draftVersion','articleVersion',editor->'articleVersion','title','Bài có tệp','richTextVersion',1,
 'descriptionDoc','{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Mô tả có tệp"}]}]}'::jsonb,
 'resolutionDoc','{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Cách xử lý"}]}]}'::jsonb,
 'metadata','{"productId":null,"moduleId":null,"tagIds":[],"errorCodes":[],"alternativePhrases":[]}'::jsonb,'attachmentRefs',jsonb_build_array(jsonb_build_object('attachmentId',file->'id','section','description','position',0,'caption','Hướng dẫn')));
 editor:=public.mini_social_api('PUT','admin/articles/'||code||'/draft','{}',body)->'body';
 BEGIN PERFORM public.mini_social_file_action(actor,'delete',jsonb_build_object('id',file->'id','rowVersion',file->'rowVersion')); RAISE EXCEPTION 'referenced delete accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 pub:=public.mini_social_api('POST','admin/articles/'||code||'/publish','{}',jsonb_build_object('draftId',editor->'draft'->'id','draftVersion',editor->'draft'->'draftVersion','articleVersion',editor->'articleVersion','confirmVerified',true),'file-publish')->'body';
 IF jsonb_array_length(public.mini_social_api('GET','articles/'||code)->'body'->'attachments')<>1 THEN RAISE EXCEPTION 'published attachment missing'; END IF;
 PERFORM public.mini_social_file_action(viewer,'download',jsonb_build_object('id',file->'id'));
 PERFORM public.mini_social_api('POST','admin/articles/'||code||'/archive','{}',jsonb_build_object('articleVersion',pub->'articleVersion'));
 BEGIN PERFORM public.mini_social_file_action(viewer,'download',jsonb_build_object('id',file->'id')); RAISE EXCEPTION 'archived download leaked'; EXCEPTION WHEN SQLSTATE 'PT404' THEN NULL; END;
 PERFORM public.mini_social_file_action(actor,'download',jsonb_build_object('id',file->'id'));
 account:=public.mini_social_auth_commit(actor,'create','{"authId":"d0000000-0000-4000-8000-000000000003","loginName":"new@file.invalid","displayName":"Người mới","role":"Viewer"}');
 IF account->>'role'<>'Viewer' OR account->>'mustChangePassword'<>'true' THEN RAISE EXCEPTION 'new account policy'; END IF;
 account:=public.mini_social_auth_commit('d0000000-0000-4000-8000-000000000003','password-changed','{}');
 IF account->>'mustChangePassword'<>'false' OR account->>'temporaryPasswordExpiresAt' IS NOT NULL THEN RAISE EXCEPTION 'password rotation'; END IF;
END; $$;
ROLLBACK;
