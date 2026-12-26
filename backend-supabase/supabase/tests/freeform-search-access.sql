-- End-to-end SQL regression: published search, two editors, files and legacy compatibility.
BEGIN;
INSERT INTO auth.users(id,email) VALUES
 ('f6000000-0000-4000-8000-000000000001','admin1@search.invalid'),
 ('f6000000-0000-4000-8000-000000000002','admin2@search.invalid'),
 ('f6000000-0000-4000-8000-000000000003','viewer@search.invalid');
INSERT INTO auth.sessions(id,user_id,created_at,updated_at)
 SELECT ('f6000000-0000-4000-8000-00000000001'||n)::uuid,('f6000000-0000-4000-8000-00000000000'||n)::uuid,now(),now()
 FROM generate_series(1,3) n;
INSERT INTO mini_social.users(id,auth_user_id,login_name,normalized_login_name,display_name,password_hash)
 SELECT id,id,email,upper(email),email,'' FROM auth.users WHERE email LIKE '%@search.invalid';
INSERT INTO mini_social.user_roles SELECT id,CASE WHEN login_name='viewer@search.invalid'
 THEN '00000000-0000-4000-8000-000000000002'::uuid ELSE '00000000-0000-4000-8000-000000000001'::uuid END
 FROM mini_social.users WHERE login_name LIKE '%@search.invalid';
CREATE TEMP TABLE search_state(key text PRIMARY KEY,value jsonb);
GRANT ALL ON search_state TO authenticated;

CREATE FUNCTION pg_temp.document(description text,resolution text,extra text) RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object('type','doc','content',jsonb_build_array(
  '{"type":"heading","attrs":{"level":1,"sectionKind":"description"},"content":[{"type":"text","text":"Triệu chứng"}]}'::jsonb,
  jsonb_build_object('type','paragraph','content',jsonb_build_array(jsonb_build_object('type','text','text',description))),
  '{"type":"heading","attrs":{"level":1,"sectionKind":"resolution"},"content":[{"type":"text","text":"Xử lý"}]}'::jsonb,
  jsonb_build_object('type','codeBlock','content',jsonb_build_array(jsonb_build_object('type','text','text',resolution))),
  '{"type":"heading","attrs":{"level":1},"content":[{"type":"text","text":"Theo dõi"}]}'::jsonb,
  jsonb_build_object('type','paragraph','content',jsonb_build_array(jsonb_build_object('type','text','text',extra)))));
$$;
CREATE FUNCTION pg_temp.save_body(editor jsonb,document jsonb) RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object('draftId',editor->'draft'->'id','draftVersion',editor->'draft'->'draftVersion',
  'articleVersion',editor->'articleVersion','title','regressionneedle tự do','articleFormat','freeform','richTextVersion',2,
  'contentDoc',document,'contentText','FORGEDCLIENTTEXT',
  'metadata',jsonb_build_object('productId',(SELECT value->'id' FROM search_state WHERE key='product'),
    'moduleId',(SELECT value->'id' FROM search_state WHERE key='module'),
    'tagIds',jsonb_build_array((SELECT value->'id' FROM search_state WHERE key='tag')),
    'errorCodes','["FX900"]'::jsonb,'alternativePhrases','["cách gọi tự do"]'::jsonb),
  'attachmentRefs','[]'::jsonb);
$$;
CREATE FUNCTION pg_temp.publish_body(editor jsonb) RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object('draftId',editor->'draft'->'id','draftVersion',editor->'draft'->'draftVersion',
   'articleVersion',editor->'articleVersion','confirmVerified',true);
$$;
CREATE FUNCTION pg_temp.search_check(query jsonb,expected integer) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE result jsonb;
BEGIN
 result:=public.mini_social_api('GET','search',query)->'body';
 IF (result->>'totalCandidates')::integer IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Search % expected %, got %',query,expected,result; END IF;
 RETURN result;
END; $$;

SELECT set_config('request.jwt.claims','{"sub":"f6000000-0000-4000-8000-000000000001","session_id":"f6000000-0000-4000-8000-000000000011"}',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE a jsonb; legacy jsonb; secret jsonb; body jsonb; doc jsonb;
BEGIN
 INSERT INTO search_state VALUES('product',public.mini_social_api('POST','admin/catalog/products','{}','{"name":"Sản phẩm tra cứu"}')->'body');
 INSERT INTO search_state VALUES('module',public.mini_social_api('POST','admin/catalog/modules','{}',jsonb_build_object('name','Phân hệ thử','productId',(SELECT value->'id' FROM search_state WHERE key='product')))->'body');
 INSERT INTO search_state VALUES('tag',public.mini_social_api('POST','admin/catalog/tags','{}','{"name":"Nhãn tra cứu"}')->'body');
 PERFORM public.mini_social_api('POST','admin/search-aliases','{}','{"sourcePhrase":"ngoại mục","expansionPhrase":"ngoaimucalpha"}');
 a:=public.mini_social_api('POST','admin/articles','{}','{"articleFormat":"freeform"}','search-freeform')->'body';
 legacy:=public.mini_social_api('POST','admin/articles','{}','{"title":"regressionneedle bài cũ"}','search-legacy')->'body';
 secret:=public.mini_social_api('POST','admin/articles','{}','{"articleFormat":"freeform"}','search-secret')->'body';
 doc:=pg_temp.document('Không lưu đơn hàng','Kiểm tra kết nối','ngoaimucalpha hành tinh');
 a:=public.mini_social_api('PUT','admin/articles/'||(a->>'code')||'/draft','{}',pg_temp.save_body(a,doc))->'body';
 secret:=public.mini_social_api('PUT','admin/articles/'||(secret->>'code')||'/draft','{}',pg_temp.save_body(secret,pg_temp.document('Bí mật','Không công khai','secretdrafttoken')))->'body';
 PERFORM pg_temp.search_check('{"q":"ngoaimucalpha"}',0);
 body:=pg_temp.save_body(legacy,doc)-'articleFormat'-'contentDoc'-'contentText';
 body:=body||jsonb_build_object('title','regressionneedle bài cũ','richTextVersion',1,
  'descriptionDoc','{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"legacyonlytoken mô tả cũ"}]}]}'::jsonb,
  'resolutionDoc','{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Cách xử lý cũ"}]}]}'::jsonb);
 legacy:=public.mini_social_api('PUT','admin/articles/'||(legacy->>'code')||'/draft','{}',body)->'body';
 INSERT INTO search_state VALUES('freeform',a),('legacy',legacy),('secret',secret),('doc1',doc);
END; $$;
RESET ROLE;
-- Server-only file metadata operations stand in for blob upload; no cloud is contacted.
INSERT INTO search_state SELECT 'imageA',public.mini_social_file_action('f6000000-0000-4000-8000-000000000001','create',
 jsonb_build_object('code',(SELECT value->'code' FROM search_state WHERE key='freeform'),'name','a.png','mime','image/png','size',10,'sha256',repeat('00',32)));
UPDATE search_state SET value=public.mini_social_file_action('f6000000-0000-4000-8000-000000000001','uploaded',jsonb_build_object('id',value->'id','demoValidation',true)) WHERE key='imageA';
SET LOCAL ROLE authenticated;
DO $$ DECLARE a jsonb; legacy jsonb; doc jsonb; image jsonb; pub jsonb; result jsonb; next_page jsonb;
BEGIN
 SELECT value INTO a FROM search_state WHERE key='freeform'; SELECT value INTO doc FROM search_state WHERE key='doc1'; SELECT value INTO image FROM search_state WHERE key='imageA';
 doc:=jsonb_set(doc,'{content}',(doc->'content')||jsonb_build_array(jsonb_build_object('type','labImage','attrs',jsonb_build_object('attachmentId',image->'id','alt','Screenshot'))));
 a:=public.mini_social_api('PUT','admin/articles/'||(a->>'code')||'/draft','{}',pg_temp.save_body(a,doc)||jsonb_build_object('attachmentRefs',
  jsonb_build_array(jsonb_build_object('attachmentId',image->'id','section','description','position',0))))->'body';
 pub:=public.mini_social_api('POST','admin/articles/'||(a->>'code')||'/publish','{}',pg_temp.publish_body(a),'search-publish-v1')->'body';
 UPDATE search_state SET value=doc WHERE key='doc1'; INSERT INTO search_state VALUES('pub1',pub);
 UPDATE search_state SET value=public.mini_social_api('GET','admin/articles/'||(a->>'code'))->'body' WHERE key='freeform';
 SELECT value INTO legacy FROM search_state WHERE key='legacy';
 PERFORM public.mini_social_api('POST','admin/articles/'||(legacy->>'code')||'/publish','{}',pg_temp.publish_body(legacy),'search-publish-legacy');
 -- Includes accent folding, code blocks, outside-section text, cross-section terms, aliases and metadata.
 PERFORM pg_temp.search_check('{"q":"khong luu don hang"}',1);
 PERFORM pg_temp.search_check('{"q":"kiem tra ket noi"}',1);
 PERFORM pg_temp.search_check('{"q":"ngoaimucalpha"}',1);
 PERFORM pg_temp.search_check('{"q":"ngoaimucal"}',1);
 PERFORM pg_temp.search_check('{"q":"đơn kết"}',1);
 PERFORM pg_temp.search_check('{"q":"ngoại mục"}',1);
 PERFORM pg_temp.search_check('{"q":"cach goi tu do"}',2);
 PERFORM pg_temp.search_check('{"q":"FX900"}',2);
 PERFORM pg_temp.search_check('{"q":"legacyonlytoken"}',1);
 PERFORM pg_temp.search_check('{"q":"FORGEDCLIENTTEXT"}',0);
 PERFORM pg_temp.search_check(jsonb_build_object('q','regressionneedle','productId',(SELECT value->'id' FROM search_state WHERE key='product'),
  'moduleId',(SELECT value->'id' FROM search_state WHERE key='module'),'tagId',(SELECT value->'id' FROM search_state WHERE key='tag'),
  'publishedByUserId','f6000000-0000-4000-8000-000000000001'),2);
 PERFORM pg_temp.search_check('{"q":"regressionneedle","productId":"f6000000-0000-4000-8000-000000000099"}',0);
 result:=pg_temp.search_check('{"q":"regressionneedle","pageSize":1}',2);
 IF result->>'nextCursor' IS NULL THEN RAISE EXCEPTION 'mixed format cursor missing'; END IF;
 next_page:=pg_temp.search_check(jsonb_build_object('q','regressionneedle','pageSize',1,'cursor',result->'nextCursor'),2);
 IF result->'results'->0->>'code'=next_page->'results'->0->>'code' OR jsonb_array_length(next_page->'results')<>1 THEN RAISE EXCEPTION 'mixed format pagination duplicated'; END IF;
 result:=public.mini_social_api('GET','search',jsonb_build_object('q','#'||(a->>'code')))->'body';
 IF result->'directArticle'->>'articleFormat'<>'freeform' THEN RAISE EXCEPTION 'code lookup lost format'; END IF;
 a:=public.mini_social_api('POST','admin/articles/'||(a->>'code')||'/draft/from-current','{}',jsonb_build_object('articleVersion',pub->'articleVersion'))->'body';
 UPDATE search_state SET value=a WHERE key='freeform';
 INSERT INTO search_state VALUES('staleA',a);
END; $$;
RESET ROLE;

-- Second account opens the same revision before the first editor saves.
SELECT set_config('request.jwt.claims','{"sub":"f6000000-0000-4000-8000-000000000002","session_id":"f6000000-0000-4000-8000-000000000012"}',true);
SET LOCAL ROLE authenticated;
INSERT INTO search_state SELECT 'staleB',public.mini_social_api('GET','admin/articles/'||(SELECT value->>'code' FROM search_state WHERE key='freeform'))->'body';
RESET ROLE;
INSERT INTO search_state SELECT 'imageB',public.mini_social_file_action('f6000000-0000-4000-8000-000000000001','create',
 jsonb_build_object('code',(SELECT value->'code' FROM search_state WHERE key='freeform'),'name','b.png','mime','image/png','size',20,'sha256',repeat('00',32)));
UPDATE search_state SET value=public.mini_social_file_action('f6000000-0000-4000-8000-000000000001','uploaded',jsonb_build_object('id',value->'id','demoValidation',true)) WHERE key='imageB';

SELECT set_config('request.jwt.claims','{"sub":"f6000000-0000-4000-8000-000000000001","session_id":"f6000000-0000-4000-8000-000000000011"}',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE a jsonb; doc jsonb; image jsonb;
BEGIN
 SELECT value INTO a FROM search_state WHERE key='freeform'; SELECT value INTO image FROM search_state WHERE key='imageB';
 doc:=pg_temp.document('Không lưu đơn hàng','Kiểm tra kết nối','draftonlyomega');
 doc:=jsonb_set(doc,'{content}',(doc->'content')||jsonb_build_array(jsonb_build_object('type','labImage','attrs',jsonb_build_object('attachmentId',image->'id'))));
 a:=public.mini_social_api('PUT','admin/articles/'||(a->>'code')||'/draft','{}',pg_temp.save_body(a,doc)||jsonb_build_object('attachmentRefs',
  jsonb_build_array(jsonb_build_object('attachmentId',image->'id','section','resolution','position',0))))->'body';
 UPDATE search_state SET value=a WHERE key='freeform'; INSERT INTO search_state VALUES('doc2',doc),('afterA',a);
 PERFORM pg_temp.search_check('{"q":"draftonlyomega"}',0);
 PERFORM pg_temp.search_check('{"q":"ngoaimucalpha"}',1);
END; $$;
RESET ROLE;
SELECT set_config('request.jwt.claims','{"sub":"f6000000-0000-4000-8000-000000000002","session_id":"f6000000-0000-4000-8000-000000000012"}',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE stale jsonb; current jsonb; body jsonb; path text;
BEGIN
 SELECT value INTO stale FROM search_state WHERE key='staleB'; path:='admin/articles/'||(stale->>'code');
 body:=pg_temp.save_body(stale,pg_temp.document('Ghi đè sai','Ghi đè sai','staleoverwrite'));
 BEGIN PERFORM public.mini_social_api('PUT',path||'/draft','{}',body); RAISE EXCEPTION 'stale save accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.mini_social_api('POST',path||'/publish','{}',pg_temp.publish_body(stale),'stale-publish-b'); RAISE EXCEPTION 'stale publish accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.mini_social_api('DELETE',path||'/draft','{}',pg_temp.publish_body(stale)); RAISE EXCEPTION 'stale discard accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.mini_social_api('POST',path||'/archive','{}',jsonb_build_object('articleVersion',stale->'articleVersion')); RAISE EXCEPTION 'stale archive accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 current:=public.mini_social_api('GET',path)->'body';
 IF current->'draft'->'contentDoc'<>(SELECT value FROM search_state WHERE key='doc2') THEN RAISE EXCEPTION 'conflict overwrote content'; END IF;
 IF public.mini_social_api('GET','articles/'||(stale->>'code'))->'body'->'contentDoc'<>(SELECT value FROM search_state WHERE key='doc1') THEN RAISE EXCEPTION 'draft changed published snapshot'; END IF;
 -- Explicit reload gives B a fresh version and permits a deliberate save.
 current:=public.mini_social_api('PUT',path||'/draft','{}',pg_temp.save_body(current,current->'draft'->'contentDoc')||jsonb_build_object('attachmentRefs',current->'draft'->'attachmentRefs'))->'body';
 UPDATE search_state SET value=current WHERE key='freeform';
END; $$;
RESET ROLE;

SELECT set_config('request.jwt.claims','{"sub":"f6000000-0000-4000-8000-000000000003","session_id":"f6000000-0000-4000-8000-000000000013"}',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE a jsonb; path text; verb text; endpoint text;
BEGIN
 SELECT value INTO a FROM search_state WHERE key='freeform'; path:='admin/articles/'||(a->>'code');
 PERFORM pg_temp.search_check('{"q":"ngoaimucalpha"}',1); PERFORM pg_temp.search_check('{"q":"draftonlyomega"}',0); PERFORM pg_temp.search_check('{"q":"secretdrafttoken"}',0);
 IF public.mini_social_api('GET','search',jsonb_build_object('q','#'||(SELECT value->>'code' FROM search_state WHERE key='secret')))->'body'->>'codeLookupStatus'<>'not_found' THEN RAISE EXCEPTION 'unpublished code leaked'; END IF;
 FOR verb,endpoint IN VALUES ('GET',path),('GET',path||'/revisions'),('PUT',path||'/draft'),('DELETE',path||'/draft'),('POST',path||'/publish'),('POST',path||'/archive'),('POST',path||'/draft/from-current') LOOP
  BEGIN PERFORM public.mini_social_api(verb,endpoint,'{}',pg_temp.publish_body(a),'viewer-mutation'); RAISE EXCEPTION 'viewer reached % %',verb,endpoint;
  EXCEPTION WHEN SQLSTATE 'PT403' THEN NULL; END;
 END LOOP;
 BEGIN PERFORM public.mini_social_api('GET','articles/'||(SELECT value->>'code' FROM search_state WHERE key='secret')); RAISE EXCEPTION 'draft body leaked'; EXCEPTION WHEN SQLSTATE 'PT404' THEN NULL; END;
 BEGIN UPDATE mini_social.article_revisions SET title='bypass'; RAISE EXCEPTION 'direct table write accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END; $$;
RESET ROLE;
DO $$ BEGIN
 IF has_function_privilege('anon','public.mini_social_api(text,text,jsonb,jsonb,text)','EXECUTE')
   OR has_function_privilege('authenticated','mini_social.search_fields(mini_social.article_revisions)','EXECUTE')
   OR has_function_privilege('authenticated','public.mini_social_file_action(uuid,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'private functions exposed'; END IF;
 PERFORM public.mini_social_file_action('f6000000-0000-4000-8000-000000000003','download',jsonb_build_object('id',(SELECT value->'id' FROM search_state WHERE key='imageA')));
 BEGIN PERFORM public.mini_social_file_action('f6000000-0000-4000-8000-000000000003','download',jsonb_build_object('id',(SELECT value->'id' FROM search_state WHERE key='imageB'))); RAISE EXCEPTION 'draft image leaked'; EXCEPTION WHEN SQLSTATE 'PT404' THEN NULL; END;
END; $$;

SELECT set_config('request.jwt.claims','{"sub":"f6000000-0000-4000-8000-000000000001","session_id":"f6000000-0000-4000-8000-000000000011"}',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE a jsonb; stale jsonb;
BEGIN
 SELECT value INTO stale FROM search_state WHERE key='afterA';
 BEGIN PERFORM public.mini_social_api('POST','admin/articles/'||(stale->>'code')||'/publish','{}',pg_temp.publish_body(stale),'stale-publish-a'); RAISE EXCEPTION 'A published stale after B saved'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 a:=public.mini_social_api('GET','admin/articles/'||(stale->>'code'))->'body';
 PERFORM public.mini_social_api('POST','admin/articles/'||(a->>'code')||'/publish','{}',pg_temp.publish_body(a),'search-publish-v2');
 PERFORM pg_temp.search_check('{"q":"draftonlyomega"}',1); PERFORM pg_temp.search_check('{"q":"ngoaimucalpha"}',0); PERFORM pg_temp.search_check('{"q":"legacyonlytoken"}',1);
 UPDATE search_state SET value=public.mini_social_api('GET','admin/articles/'||(a->>'code'))->'body' WHERE key='freeform';
END; $$;
RESET ROLE;
DO $$ BEGIN
 BEGIN PERFORM public.mini_social_file_action('f6000000-0000-4000-8000-000000000003','download',jsonb_build_object('id',(SELECT value->'id' FROM search_state WHERE key='imageA'))); RAISE EXCEPTION 'history-only image leaked'; EXCEPTION WHEN SQLSTATE 'PT404' THEN NULL; END;
 PERFORM public.mini_social_file_action('f6000000-0000-4000-8000-000000000003','download',jsonb_build_object('id',(SELECT value->'id' FROM search_state WHERE key='imageB')));
 PERFORM public.mini_social_file_action('f6000000-0000-4000-8000-000000000001','download',jsonb_build_object('id',(SELECT value->'id' FROM search_state WHERE key='imageA')));
END; $$;
SET LOCAL ROLE authenticated;
DO $$ DECLARE a jsonb;
BEGIN
 SELECT value INTO a FROM search_state WHERE key='freeform';
 a:=public.mini_social_api('POST','admin/articles/'||(a->>'code')||'/archive','{}',jsonb_build_object('articleVersion',a->'articleVersion'))->'body';
 UPDATE search_state SET value=a WHERE key='freeform';
END; $$;
RESET ROLE;
SELECT set_config('request.jwt.claims','{"sub":"f6000000-0000-4000-8000-000000000003","session_id":"f6000000-0000-4000-8000-000000000013"}',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE code text; result jsonb;
BEGIN
 SELECT value->>'code' INTO code FROM search_state WHERE key='freeform';
 PERFORM pg_temp.search_check('{"q":"draftonlyomega"}',0);
 result:=public.mini_social_api('GET','search',jsonb_build_object('q','#'||code))->'body';
 IF result->>'codeLookupStatus'<>'archived' OR result->'directArticle'<>'null'::jsonb THEN RAISE EXCEPTION 'archive search visibility'; END IF;
 result:=public.mini_social_api('GET','articles/'||code);
 IF result->>'status'<>'410' OR result->'body' ? 'contentDoc' THEN RAISE EXCEPTION 'archived body leaked'; END IF;
END; $$;
RESET ROLE;
DO $$ BEGIN
 BEGIN PERFORM public.mini_social_file_action('f6000000-0000-4000-8000-000000000003','download',jsonb_build_object('id',(SELECT value->'id' FROM search_state WHERE key='imageB'))); RAISE EXCEPTION 'archived image leaked'; EXCEPTION WHEN SQLSTATE 'PT404' THEN NULL; END;
END; $$;
SELECT set_config('request.jwt.claims','{"sub":"f6000000-0000-4000-8000-000000000001","session_id":"f6000000-0000-4000-8000-000000000011"}',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE a jsonb; revision text;
BEGIN
 SELECT value INTO a FROM search_state WHERE key='freeform'; SELECT value->>'publishedRevisionId' INTO revision FROM search_state WHERE key='pub1';
 IF public.mini_social_api('GET','admin/articles/'||(a->>'code')||'/revisions/'||revision)->'body'->'contentDoc'<>(SELECT value FROM search_state WHERE key='doc1') THEN RAISE EXCEPTION 'historical snapshot mutated'; END IF;
 a:=public.mini_social_api('POST','admin/articles/'||(a->>'code')||'/draft/from-revision/'||revision,'{}',jsonb_build_object('articleVersion',a->'articleVersion'))->'body';
 BEGIN PERFORM public.mini_social_api('POST','admin/articles/'||(a->>'code')||'/publish','{}',pg_temp.publish_body(a),'restore-no-confirm'); RAISE EXCEPTION 'restore published without confirmation'; EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL; END;
 PERFORM public.mini_social_api('POST','admin/articles/'||(a->>'code')||'/publish','{}',pg_temp.publish_body(a)||'{"confirmRestore":true}'::jsonb,'restore-search');
 PERFORM pg_temp.search_check('{"q":"ngoaimucalpha"}',1); PERFORM pg_temp.search_check('{"q":"draftonlyomega"}',0); PERFORM pg_temp.search_check('{"q":"legacyonlytoken"}',1);
END; $$;
RESET ROLE;
-- Inactive/revoked sessions cannot use search even when public results were cached in the UI.
UPDATE mini_social.users SET is_active=false WHERE id='f6000000-0000-4000-8000-000000000003';
SELECT set_config('request.jwt.claims','{"sub":"f6000000-0000-4000-8000-000000000003","session_id":"f6000000-0000-4000-8000-000000000013"}',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.mini_social_api('GET','search','{"q":"regressionneedle"}'); RAISE EXCEPTION 'inactive viewer searched'; EXCEPTION WHEN SQLSTATE 'PT401' THEN NULL; END;
END; $$;
RESET ROLE;
UPDATE mini_social.users SET is_active=true WHERE id='f6000000-0000-4000-8000-000000000003';
UPDATE mini_social.supabase_sessions SET revoked_at=now() WHERE id='f6000000-0000-4000-8000-000000000013';
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.mini_social_api('GET','search','{"q":"regressionneedle"}'); RAISE EXCEPTION 'revoked session searched'; EXCEPTION WHEN SQLSTATE 'PT401' THEN NULL; END;
END; $$;
RESET ROLE;
ROLLBACK;
