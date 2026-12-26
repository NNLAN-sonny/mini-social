BEGIN;
INSERT INTO auth.users(id,email) VALUES
 ('f3000000-0000-4000-8000-000000000001','admin@freeform.invalid'),
 ('f3000000-0000-4000-8000-000000000002','viewer@freeform.invalid');
INSERT INTO auth.sessions(id,user_id,created_at,updated_at) VALUES
 ('f3000000-0000-4000-8000-000000000011','f3000000-0000-4000-8000-000000000001',now(),now()),
 ('f3000000-0000-4000-8000-000000000012','f3000000-0000-4000-8000-000000000002',now(),now());
INSERT INTO mini_social.users(id,auth_user_id,login_name,normalized_login_name,display_name,password_hash)
 SELECT id,id,email,upper(email),email,'' FROM auth.users WHERE email LIKE '%@freeform.invalid';
INSERT INTO mini_social.user_roles SELECT id,CASE WHEN login_name='admin@freeform.invalid'
 THEN '00000000-0000-4000-8000-000000000001'::uuid ELSE '00000000-0000-4000-8000-000000000002'::uuid END
 FROM mini_social.users WHERE login_name LIKE '%@freeform.invalid';
CREATE TEMP TABLE freeform_context(code text, revision text, snapshot jsonb);
GRANT ALL ON freeform_context TO authenticated;
SELECT set_config('request.jwt.claims','{"sub":"f3000000-0000-4000-8000-000000000001","session_id":"f3000000-0000-4000-8000-000000000011"}',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE created jsonb; saved jsonb; response jsonb; published jsonb; clone jsonb; body jsonb; document jsonb;
 code text; path text; invalid jsonb;
BEGIN
 created:=public.mini_social_api('POST','admin/articles','{}','{"title":"Lỗi tự do","articleFormat":"freeform"}','freeform-create')->'body';
 IF created->'draft'->>'articleFormat'<>'freeform' OR created->'draft'->>'richTextVersion'<>'2' THEN RAISE EXCEPTION 'create format/version'; END IF;
 IF public.mini_social_api('POST','admin/articles','{}','{"title":"Lỗi tự do","articleFormat":"freeform"}','freeform-create')->'body'<>created THEN RAISE EXCEPTION 'create replay'; END IF;
 BEGIN PERFORM public.mini_social_api('POST','admin/articles','{}','{"articleFormat":"unknown"}','bad-format'); RAISE EXCEPTION 'unknown format accepted'; EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL; END;
 code:=created->>'code'; path:='admin/articles/'||code;
 body:=jsonb_build_object('draftId',created->'draft'->'id','draftVersion',created->'draft'->'draftVersion','articleVersion',created->'articleVersion',
 'articleFormat','freeform','richTextVersion',2,'title','Lỗi tự do','contentDoc','{"type":"doc","content":[]}'::jsonb,
 'metadata','{"tagIds":[],"errorCodes":[],"alternativePhrases":[]}'::jsonb,'attachmentRefs','[]'::jsonb);
 saved:=public.mini_social_api('PUT',path||'/draft','{}',body)->'body';
 BEGIN PERFORM public.mini_social_api('PUT',path||'/draft','{}',body); RAISE EXCEPTION 'stale save accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.mini_social_api('POST',path||'/publish','{}',jsonb_build_object('draftId',saved->'draft'->'id','draftVersion',saved->'draft'->'draftVersion','articleVersion',saved->'articleVersion','confirmVerified',true),'empty-publish');
  RAISE EXCEPTION 'empty publish accepted';
 EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL; END;
 body:=body||jsonb_build_object('draftVersion',saved->'draft'->'draftVersion','articleVersion',saved->'articleVersion');
 FOR invalid IN SELECT value FROM jsonb_array_elements('[
  null, {}, {"type":"doc","content":[{"type":"script"}]},
  {"type":"doc","content":[{"type":"paragraph","attrs":{"style":"color:red"}}]},
  {"type":"doc","content":[{"type":"heading","attrs":{"level":4}}]},
  {"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"x","marks":[{"type":"labStyle","attrs":{"size":"huge"}}]}]}]},
  {"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"x","marks":[{"type":"link","attrs":{"href":"javascript:alert(1)"}}]}]}]},
  {"type":"doc","content":[{"type":"labImage","attrs":{"src":"data:image/png;base64,x"}}]}
 ]'::jsonb) LOOP
  BEGIN PERFORM public.mini_social_api('PUT',path||'/draft','{}',body||jsonb_build_object('contentDoc',invalid)); RAISE EXCEPTION 'invalid document accepted: %',invalid;
  EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL; END;
 END LOOP;
 document:='{"type":"doc","content":[
 {"type":"heading","attrs":{"level":1,"sectionKind":"description","textAlign":"left"},"content":[{"type":"text","text":"Triệu chứng đã đổi tên"}]},
 {"type":"paragraph","attrs":{"textAlign":"right"},"content":[{"type":"text","text":"Không lưu được đơn hàng","marks":[{"type":"labStyle","attrs":{"size":"extra-large","color":"red","family":"sans"}},{"type":"underline"}]}]},
 {"type":"heading","attrs":{"level":1,"sectionKind":"resolution"},"content":[{"type":"text","text":"Phương án xử lý"}]},
 {"type":"taskList","content":[{"type":"taskItem","attrs":{"checked":false},"content":[{"type":"paragraph","content":[{"type":"text","text":"Kiểm tra kết nối"}]}]}]},
 {"type":"blockquote","content":[{"type":"paragraph","content":[{"type":"text","text":"Ghi chú"}]}]},
 {"type":"codeBlock","attrs":{"language":null},"content":[{"type":"text","text":"retry()"}]}]}'::jsonb;
 saved:=public.mini_social_api('PUT',path||'/draft','{}',body||jsonb_build_object('contentDoc',document,'contentText','forged text'))->'body';
 IF saved->'draft'->'contentDoc'<>document OR saved->'draft'->>'contentText' LIKE '%forged%' THEN RAISE EXCEPTION 'roundtrip or server plain text'; END IF;
 IF saved->'draft'->>'contentText' NOT LIKE '%Kiểm tra kết nối%' THEN RAISE EXCEPTION 'plain text missing'; END IF;
 response:=public.mini_social_api('GET',path)->'body';
 IF response->'draft'->'contentDoc'<>document THEN RAISE EXCEPTION 'read draft'; END IF;
 body:=body||jsonb_build_object('draftVersion',saved->'draft'->'draftVersion','articleVersion',saved->'articleVersion');
 -- Duplicate sections can be saved but never published.
 saved:=public.mini_social_api('PUT',path||'/draft','{}',body||jsonb_build_object('contentDoc',jsonb_set(document,'{content}',(document->'content')||jsonb_build_array(document->'content'->0))))->'body';
 -- Repeated headings are optional layout; publication is covered below with a text-only document.
 body:=body||jsonb_build_object('draftVersion',saved->'draft'->'draftVersion','articleVersion',saved->'articleVersion');
 saved:=public.mini_social_api('PUT',path||'/draft','{}',body||jsonb_build_object('contentDoc',document))->'body';
 body:=jsonb_build_object('draftId',saved->'draft'->'id','draftVersion',saved->'draft'->'draftVersion','articleVersion',saved->'articleVersion','confirmVerified',true);
 published:=public.mini_social_api('POST',path||'/publish','{}',body,'freeform-publish')->'body';
 IF public.mini_social_api('POST',path||'/publish','{}',body,'freeform-publish')->'body'<>published THEN RAISE EXCEPTION 'publish replay'; END IF;
 response:=public.mini_social_api('GET','articles/'||code)->'body';
 IF response->'contentDoc'<>document OR response->>'articleFormat'<>'freeform' THEN RAISE EXCEPTION 'public content'; END IF;
 IF public.mini_social_api('GET',path)->'body'->'currentPublicSummary'->>'articleFormat'<>'freeform' THEN RAISE EXCEPTION 'published editor selection'; END IF;
 response:=public.mini_social_api('GET',path||'/revisions')->'body'->'items'->0;
 IF response->'contentDoc'<>document THEN RAISE EXCEPTION 'history list'; END IF;
 clone:=public.mini_social_api('POST',path||'/draft/from-current','{}',jsonb_build_object('articleVersion',published->'articleVersion'))->'body';
 IF clone->'draft'->'contentDoc'<>document OR clone->'draft'->>'richTextVersion'<>'2' THEN RAISE EXCEPTION 'clone lost format'; END IF;
 -- Editing a clone must not change the public revision.
 body:=jsonb_build_object('draftId',clone->'draft'->'id','draftVersion',clone->'draft'->'draftVersion','articleVersion',clone->'articleVersion',
 'articleFormat','freeform','richTextVersion',2,'title','Bản sửa chưa công khai','contentDoc','{"type":"doc","content":[]}'::jsonb,
 'metadata','{"tagIds":[],"errorCodes":[],"alternativePhrases":[]}'::jsonb,'attachmentRefs','[]'::jsonb);
 clone:=public.mini_social_api('PUT',path||'/draft','{}',body)->'body';
 IF public.mini_social_api('GET','articles/'||code)->'body'->'contentDoc'<>document THEN RAISE EXCEPTION 'public revision mutated'; END IF;
 PERFORM public.mini_social_api('DELETE',path||'/draft','{}',jsonb_build_object('draftId',clone->'draft'->'id','draftVersion',clone->'draft'->'draftVersion','articleVersion',clone->'articleVersion'));
 response:=public.mini_social_api('GET',path)->'body';
 clone:=public.mini_social_api('POST',path||'/draft/from-revision/'||(published->>'publishedRevisionId'),'{}',jsonb_build_object('articleVersion',response->'articleVersion'))->'body';
 IF clone->'draft'->'contentDoc'<>document OR clone->'draft'->>'articleFormat'<>'freeform' THEN RAISE EXCEPTION 'restore lost format'; END IF;
 INSERT INTO freeform_context VALUES(code,published->>'publishedRevisionId',document);
END; $$;
RESET ROLE;
-- Ready image, non-image, pending image and image belonging to another article.
INSERT INTO mini_social.articles(id,article_code,state,created_by_user_id)
VALUES ('f3000000-0000-4000-8000-000000000099',990099,'draft','f3000000-0000-4000-8000-000000000001');
INSERT INTO mini_social.attachments(id,article_id,storage_key,original_name,detected_mime,byte_size,sha256,status,created_by_user_id)
SELECT ('f3000000-0000-4000-8000-00000000010'||n)::uuid,
 CASE WHEN n=4 THEN 'f3000000-0000-4000-8000-000000000099'::uuid ELSE a.id END,
 'freeform-test/'||n,'image.png',CASE WHEN n=2 THEN 'text/plain' ELSE 'image/png' END,100,decode(repeat('00',32),'hex'),
 CASE WHEN n=3 THEN 'pending' ELSE 'ready' END,'f3000000-0000-4000-8000-000000000001'::uuid
FROM mini_social.articles a CROSS JOIN generate_series(1,4) n WHERE a.article_code=(SELECT code::integer FROM freeform_context);
SET LOCAL ROLE authenticated;
DO $$
DECLARE ctx record; current jsonb; body jsonb; image jsonb; document jsonb; saved jsonb; n integer;
BEGIN
 SELECT * INTO ctx FROM freeform_context;
 current:=public.mini_social_api('GET','admin/articles/'||ctx.code)->'body';
 body:=jsonb_build_object('articleFormat','freeform','richTextVersion',2,'draftId',current->'draft'->'id',
  'draftVersion',current->'draft'->'draftVersion','articleVersion',current->'articleVersion','title','Image test',
  'metadata','{"tagIds":[],"errorCodes":[],"alternativePhrases":[]}'::jsonb,'attachmentRefs','[]'::jsonb);
 image:='{"type":"labImage","attrs":{"attachmentId":"f3000000-0000-4000-8000-000000000101","alt":"Screenshot"}}';
 document:=jsonb_set(ctx.snapshot,'{content}',(ctx.snapshot->'content')||jsonb_build_array(image));
 BEGIN
  PERFORM public.mini_social_api('PUT','admin/articles/'||ctx.code||'/draft','{}',body||jsonb_build_object('contentDoc',document));
  RAISE EXCEPTION 'unreferenced inline image accepted';
 EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL; END;
 FOR n IN 2..4 LOOP
  image:=jsonb_set(image,'{attrs,attachmentId}',to_jsonb('f3000000-0000-4000-8000-00000000010'||n));
  document:=jsonb_set(ctx.snapshot,'{content}',(ctx.snapshot->'content')||jsonb_build_array(image));
  BEGIN
   PERFORM public.mini_social_api('PUT','admin/articles/'||ctx.code||'/draft','{}',body||jsonb_build_object('contentDoc',document,'attachmentRefs',
    jsonb_build_array(jsonb_build_object('attachmentId','f3000000-0000-4000-8000-00000000010'||n,'section','resolution','position',0))));
   RAISE EXCEPTION 'invalid inline image accepted: %', n;
  EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL; END;
 END LOOP;
 image:=jsonb_set(image,'{attrs,attachmentId}','"f3000000-0000-4000-8000-000000000101"');
 document:=jsonb_set(ctx.snapshot,'{content}',(ctx.snapshot->'content')||jsonb_build_array(image));
 saved:=public.mini_social_api('PUT','admin/articles/'||ctx.code||'/draft','{}',body||jsonb_build_object('contentDoc',document,'attachmentRefs',
  '[{"attachmentId":"f3000000-0000-4000-8000-000000000101","section":"resolution","position":0}]'::jsonb))->'body';
 IF saved->'draft'->'contentDoc'<>document THEN RAISE EXCEPTION 'valid image roundtrip'; END IF;
 IF saved->'draft'->'attachmentRefs'->0->>'byteSize'<>'100' THEN RAISE EXCEPTION 'attachment size missing'; END IF;
END; $$;
RESET ROLE;
SELECT set_config('request.jwt.claims','{"sub":"f3000000-0000-4000-8000-000000000002","session_id":"f3000000-0000-4000-8000-000000000012"}',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE ctx record; BEGIN
 SELECT * INTO ctx FROM freeform_context;
 IF public.mini_social_api('GET','articles/'||ctx.code)->'body'->'contentDoc'<>ctx.snapshot THEN RAISE EXCEPTION 'viewer public read'; END IF;
 BEGIN PERFORM public.mini_social_api('GET','admin/articles/'||ctx.code); RAISE EXCEPTION 'viewer read draft'; EXCEPTION WHEN SQLSTATE 'PT403' THEN NULL; END;
 BEGIN PERFORM public.mini_social_api('POST','admin/articles','{}','{"articleFormat":"freeform"}','viewer-freeform'); RAISE EXCEPTION 'viewer created'; EXCEPTION WHEN SQLSTATE 'PT403' THEN NULL; END;
END; $$;
RESET ROLE;
ROLLBACK;
