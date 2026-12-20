BEGIN;
INSERT INTO auth.users(id,email) VALUES ('e0000000-0000-4000-8000-000000000001','admin@flow.invalid'),('e0000000-0000-4000-8000-000000000002','viewer@flow.invalid');
INSERT INTO auth.sessions(id,user_id,created_at,updated_at) SELECT 'e0000000-0000-4000-8000-000000000011',id,now(),now() FROM auth.users WHERE email='admin@flow.invalid';
INSERT INTO auth.sessions(id,user_id,created_at,updated_at) SELECT 'e0000000-0000-4000-8000-000000000012',id,now(),now() FROM auth.users WHERE email='viewer@flow.invalid';
INSERT INTO mini_social.users(id,auth_user_id,login_name,normalized_login_name,display_name,password_hash) SELECT id,id,email,upper(email),email,'' FROM auth.users WHERE email LIKE '%@flow.invalid';
INSERT INTO mini_social.user_roles SELECT id,CASE WHEN login_name='admin@flow.invalid' THEN '00000000-0000-4000-8000-000000000001'::uuid ELSE '00000000-0000-4000-8000-000000000002'::uuid END FROM mini_social.users WHERE login_name LIKE '%@flow.invalid';
SELECT set_config('request.jwt.claims','{"sub":"e0000000-0000-4000-8000-000000000001","session_id":"e0000000-0000-4000-8000-000000000011"}',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE created jsonb; saved jsonb; published jsonb; result jsonb; product jsonb; module jsonb; alias jsonb; body jsonb; code text; id text; version text;
BEGIN
 product:=public.mini_social_api('POST','admin/catalog/products','{}','{"name":"Sản phẩm thử"}')->'body';
 module:=public.mini_social_api('POST','admin/catalog/modules','{}',jsonb_build_object('name','Phân hệ thử','productId',product->'id'))->'body';
 result:=public.mini_social_api('GET','admin/catalog/products','{"includeInactive":"true"}');
 IF (result->'body'->>'total')::integer<>1 THEN RAISE EXCEPTION 'catalog list'; END IF;
 alias:=public.mini_social_api('POST','admin/search-aliases','{}','{"sourcePhrase":"ghi đơn","expansionPhrase":"lưu đơn"}')->'body';
 created:=public.mini_social_api('POST','admin/articles','{}','{"title":"Không lưu đơn"}','flow-create')->'body';
 IF public.mini_social_api('POST','admin/articles','{}','{"title":"Không lưu đơn"}','flow-create')->'body'<>created THEN RAISE EXCEPTION 'create replay'; END IF;
 code:=created->>'code';
 body:=jsonb_build_object('draftId',created->'draft'->'id','draftVersion',created->'draft'->'draftVersion','articleVersion',created->'articleVersion','title','Không lưu đơn','richTextVersion',1,
 'descriptionDoc','{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Thanh toán bị lỗi E101"}]}]}'::jsonb,
 'resolutionDoc','{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Kiểm tra dữ liệu"}]}]}'::jsonb,
 'metadata',jsonb_build_object('productId',product->'id','moduleId',module->'id','tagIds','[]'::jsonb,'errorCodes','["E101"]'::jsonb,'alternativePhrases','[]'::jsonb),'attachmentRefs','[]'::jsonb);
 saved:=public.mini_social_api('PUT','admin/articles/'||code||'/draft','{}',body)->'body';
 BEGIN PERFORM public.mini_social_api('PUT','admin/articles/'||code||'/draft','{}',body); RAISE EXCEPTION 'stale save accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 body:=jsonb_build_object('draftId',saved->'draft'->'id','draftVersion',saved->'draft'->'draftVersion','articleVersion',saved->'articleVersion','confirmVerified',true);
 published:=public.mini_social_api('POST','admin/articles/'||code||'/publish','{}',body,'flow-publish');
 IF public.mini_social_api('POST','admin/articles/'||code||'/publish','{}',body,'flow-publish')<>published THEN RAISE EXCEPTION 'publish replay'; END IF;
 result:=public.mini_social_api('GET','search','{"q":"luu don"}');
 IF (result->'body'->>'totalCandidates')::integer<>1 THEN RAISE EXCEPTION 'Vietnamese exact search: %',result; END IF;
 result:=public.mini_social_api('GET','search','{"q":"thann toan"}');
 IF (result->'body'->>'totalCandidates')::integer<>1 THEN RAISE EXCEPTION 'fuzzy search'; END IF;
 result:=public.mini_social_api('GET','search','{"q":"E110"}');
 IF (result->'body'->>'totalCandidates')::integer<>0 THEN RAISE EXCEPTION 'error code fuzzy'; END IF;
 result:=public.mini_social_api('GET','search','{"q":"ghi don"}');
 IF (result->'body'->>'totalCandidates')::integer<>1 THEN RAISE EXCEPTION 'alias search'; END IF;
 result:=public.mini_social_api('GET','admin/articles/'||code||'/revisions');
 IF (result->'body'->>'total')::integer<>1 THEN RAISE EXCEPTION 'revision list'; END IF;
 result:=public.mini_social_api('GET','admin/articles/'||code||'/revisions/'||(published->'body'->>'publishedRevisionId'));
 IF result->'body'->>'title'<>'Không lưu đơn' THEN RAISE EXCEPTION 'revision snapshot'; END IF;
 result:=public.mini_social_api('POST','admin/articles/'||code||'/draft/from-current','{}',jsonb_build_object('articleVersion',published->'body'->'articleVersion'));
 result:=public.mini_social_api('POST','admin/articles/'||code||'/archive','{}',jsonb_build_object('articleVersion',result->'body'->'articleVersion'));
 IF public.mini_social_api('GET','articles/'||code)->>'status'<>'410' THEN RAISE EXCEPTION 'archive'; END IF;
 result:=public.mini_social_api('GET','admin/users');
 IF (result->'body'->>'total')::integer<>2 THEN RAISE EXCEPTION 'accounts'; END IF;
 BEGIN PERFORM public.mini_social_api('POST','admin/users/e0000000-0000-4000-8000-000000000001/disable','{}',jsonb_build_object('rowVersion','AAAAAAAAAAE=')); RAISE EXCEPTION 'last admin disabled'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END; $$;
RESET ROLE;
SELECT set_config('request.jwt.claims','{"sub":"e0000000-0000-4000-8000-000000000002","session_id":"e0000000-0000-4000-8000-000000000012"}',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.mini_social_api('POST','admin/articles','{}','{}','viewer-create'); RAISE EXCEPTION 'viewer create accepted'; EXCEPTION WHEN SQLSTATE 'PT403' THEN NULL; END;
 BEGIN PERFORM public.mini_social_api('GET','admin/users'); RAISE EXCEPTION 'viewer accounts accepted'; EXCEPTION WHEN SQLSTATE 'PT403' THEN NULL; END;
END; $$;
RESET ROLE;
ROLLBACK;
