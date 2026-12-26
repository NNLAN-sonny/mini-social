BEGIN;
INSERT INTO auth.users(id,email) VALUES('f7000000-0000-4000-8000-000000000001','types@test.invalid');
INSERT INTO auth.sessions(id,user_id,created_at,updated_at) VALUES('f7000000-0000-4000-8000-000000000011','f7000000-0000-4000-8000-000000000001',now(),now());
INSERT INTO mini_social.users(id,auth_user_id,login_name,normalized_login_name,display_name,password_hash) VALUES('f7000000-0000-4000-8000-000000000001','f7000000-0000-4000-8000-000000000001','types@test.invalid','UNIFIED@TEST.INVALID','Test','');
INSERT INTO mini_social.user_roles VALUES('f7000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001');
SELECT set_config('request.jwt.claims','{"sub":"f7000000-0000-4000-8000-000000000001","session_id":"f7000000-0000-4000-8000-000000000011"}',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE a jsonb; saved jsonb; pub jsonb; clone jsonb; result jsonb; path text; body jsonb; kind text; old_id text;
BEGIN
 FOREACH kind IN ARRAY ARRAY['news','issue','training'] LOOP
 a:=public.mini_social_api('POST','admin/articles','{}','{"articleFormat":"freeform"}', 'type-'||kind)->'body';
 path:='admin/articles/'||(a->>'code');
 IF a->'draft'->'metadata'->>'articleType' IS NOT NULL THEN RAISE EXCEPTION 'unexpected default'; END IF;
 body:=jsonb_build_object('draftId',a->'draft'->'id','draftVersion',a->'draft'->'draftVersion','articleVersion',a->'articleVersion','title','Type test '||kind,'richTextVersion',2,'articleFormat','freeform',
 'contentDoc','{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Nội dung tự do"}]}]}'::jsonb,
 'metadata',jsonb_build_object('articleType',kind,'tagIds','[]'::jsonb,'errorCodes','[]'::jsonb,'alternativePhrases','[]'::jsonb),'attachmentRefs','[]'::jsonb);
 BEGIN PERFORM public.mini_social_api('PUT',path||'/draft','{}',jsonb_set(body,'{metadata,articleType}','"invalid"'));RAISE EXCEPTION 'invalid type accepted';EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL;END;
 saved:=public.mini_social_api('PUT',path||'/draft','{}',body)->'body';
 IF saved->'draft'->'metadata'->>'articleType'<>kind THEN RAISE EXCEPTION 'type not saved';END IF;
 BEGIN PERFORM public.mini_social_api('PUT',path||'/draft','{}',body);RAISE EXCEPTION 'stale save accepted';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
 body:=jsonb_build_object('draftId',saved->'draft'->'id','draftVersion',saved->'draft'->'draftVersion','articleVersion',saved->'articleVersion','confirmVerified',true);
 pub:=public.mini_social_api('POST',path||'/publish','{}',body,'pub-'||kind)->'body';
 IF public.mini_social_api('GET','articles/'||(a->>'code'))->'body'->>'articleType'<>kind THEN RAISE EXCEPTION 'public type wrong';END IF;
 result:=public.mini_social_api('GET','search',jsonb_build_object('articleType',kind))->'body';
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result->'results') x WHERE x->>'code'=a->>'code' AND x->>'articleType'=kind) THEN RAISE EXCEPTION 'search type missing: %',result;END IF;
 result:=public.mini_social_api('GET','admin/articles',jsonb_build_object('articleType',kind))->'body';
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result->'items') x WHERE x->>'code'=a->>'code' AND x->>'articleType'=kind) THEN RAISE EXCEPTION 'admin type missing';END IF;
 clone:=public.mini_social_api('POST',path||'/draft/from-current','{}',jsonb_build_object('articleVersion',pub->'articleVersion'))->'body';
 IF clone->'draft'->'metadata'->>'articleType'<>kind THEN RAISE EXCEPTION 'clone lost type';END IF;
 result:=public.mini_social_api('GET',path||'/revisions/'||(pub->>'publishedRevisionId'))->'body';
 IF result->>'articleType'<>kind THEN RAISE EXCEPTION 'history lost type';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(public.mini_social_api('GET','search',jsonb_build_object('articleType',kind))->'body'->'results') x WHERE x->>'articleType' IS DISTINCT FROM kind) THEN RAISE EXCEPTION 'search includes other type';END IF;
 body:=jsonb_build_object('draftId',clone->'draft'->'id','draftVersion',clone->'draft'->'draftVersion','articleVersion',clone->'articleVersion','title','New draft','richTextVersion',2,'articleFormat','freeform','contentDoc',clone->'draft'->'contentDoc','metadata',clone->'draft'->'metadata'||'{"articleType":null}'::jsonb,'attachmentRefs','[]'::jsonb);
 clone:=public.mini_social_api('PUT',path||'/draft','{}',body)->'body';
 IF public.mini_social_api('GET','articles/'||(a->>'code'))->'body'->>'articleType'<>kind THEN RAISE EXCEPTION 'draft leaked to public';END IF;
 BEGIN PERFORM public.mini_social_api('POST',path||'/publish','{}',jsonb_build_object('draftId',clone->'draft'->'id','draftVersion',clone->'draft'->'draftVersion','articleVersion',clone->'articleVersion','confirmVerified',true),'missing-'||kind);RAISE EXCEPTION 'unclassified publish accepted';EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL;END;
 PERFORM public.mini_social_api('DELETE',path||'/draft','{}',jsonb_build_object('draftId',clone->'draft'->'id','draftVersion',clone->'draft'->'draftVersion','articleVersion',clone->'articleVersion'));
 a:=public.mini_social_api('GET',path)->'body';
 clone:=public.mini_social_api('POST',path||'/draft/from-revision/'||(pub->>'publishedRevisionId'),'{}',jsonb_build_object('articleVersion',a->'articleVersion'))->'body';
 IF clone->'draft'->'metadata'->>'articleType'<>kind THEN RAISE EXCEPTION 'restore lost type';END IF;
 END LOOP;
END; $$;
RESET ROLE;
DELETE FROM mini_social.user_roles WHERE user_id='f7000000-0000-4000-8000-000000000001';
INSERT INTO mini_social.user_roles SELECT 'f7000000-0000-4000-8000-000000000001',id FROM mini_social.roles WHERE name='Viewer';
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.mini_social_api('POST','admin/articles','{}','{"articleFormat":"freeform"}','viewer-type');RAISE EXCEPTION 'viewer can write';EXCEPTION WHEN SQLSTATE 'PT403' THEN NULL;END;
 BEGIN PERFORM mini_social.revision_json(NULL);RAISE EXCEPTION 'private function exposed';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END; $$;
RESET ROLE;
ROLLBACK;
