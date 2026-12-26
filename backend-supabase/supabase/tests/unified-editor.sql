BEGIN;
INSERT INTO auth.users(id,email) VALUES('f7000000-0000-4000-8000-000000000001','unified@test.invalid');
INSERT INTO auth.sessions(id,user_id,created_at,updated_at) VALUES('f7000000-0000-4000-8000-000000000011','f7000000-0000-4000-8000-000000000001',now(),now());
INSERT INTO mini_social.users(id,auth_user_id,login_name,normalized_login_name,display_name,password_hash) VALUES('f7000000-0000-4000-8000-000000000001','f7000000-0000-4000-8000-000000000001','unified@test.invalid','UNIFIED@TEST.INVALID','Test','');
INSERT INTO mini_social.user_roles VALUES('f7000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001');
SELECT set_config('request.jwt.claims','{"sub":"f7000000-0000-4000-8000-000000000001","session_id":"f7000000-0000-4000-8000-000000000011"}',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE a jsonb; old jsonb; converted jsonb; pub jsonb; clone jsonb; body jsonb; path text; snapshot jsonb;
BEGIN
 a:=public.mini_social_api('POST','admin/articles','{}','{"title":"Legacy"}','unified-create')->'body';path:='admin/articles/'||(a->>'code');
 body:=jsonb_build_object('title','Legacy','richTextVersion',1,'draftId',a->'draft'->'id','draftVersion',a->'draft'->'draftVersion','articleVersion',a->'articleVersion',
 'descriptionDoc','{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Mô tả cũ","marks":[{"type":"textSize","attrs":{"size":"large"}}]}]}]}'::jsonb,
 'resolutionDoc','{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Xử lý cũ"}]}]}'::jsonb,
 'metadata','{"tagIds":[],"errorCodes":[],"alternativePhrases":[]}'::jsonb,'attachmentRefs','[]'::jsonb);
 old:=public.mini_social_api('PUT',path||'/draft','{}',body)->'body';
 body:=jsonb_build_object('draftId',old->'draft'->'id','draftVersion',old->'draft'->'draftVersion','articleVersion',old->'articleVersion');
 converted:=public.mini_social_api('POST',path||'/draft/convert','{}',body)->'body';
 IF converted->'draft'->>'articleFormat'<>'freeform' OR converted->'draft'->>'contentText' NOT LIKE '%Mô tả cũ%' OR converted->'draft'->>'contentText' NOT LIKE '%Xử lý cũ%' OR (converted->'draft'->'contentDoc')::text LIKE '%textSize%' THEN RAISE EXCEPTION 'conversion lost content'; END IF;
 BEGIN PERFORM public.mini_social_api('POST',path||'/draft/convert','{}',body);RAISE EXCEPTION 'stale conversion accepted';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
 pub:=public.mini_social_api('POST',path||'/publish','{}',jsonb_build_object('draftId',converted->'draft'->'id','draftVersion',converted->'draft'->'draftVersion','articleVersion',converted->'articleVersion','confirmVerified',true),'unified-publish')->'body';
 snapshot:=public.mini_social_api('GET','articles/'||(a->>'code'))->'body'->'contentDoc';
 clone:=public.mini_social_api('POST',path||'/draft/from-current','{}',jsonb_build_object('articleVersion',pub->'articleVersion'))->'body';
 IF clone->'draft'->'contentDoc'<>snapshot THEN RAISE EXCEPTION 'clone changed';END IF;
 IF public.mini_social_api('GET','articles/'||(a->>'code'))->'body'->'contentDoc'<>snapshot THEN RAISE EXCEPTION 'public changed';END IF;
 -- A genuinely legacy published revision is converted only in its new working copy.
 a:=public.mini_social_api('POST','admin/articles','{}','{"title":"Old public"}','unified-old-public')->'body';path:='admin/articles/'||(a->>'code');
 body:=jsonb_build_object('title','Old public','richTextVersion',1,'draftId',a->'draft'->'id','draftVersion',a->'draft'->'draftVersion','articleVersion',a->'articleVersion',
 'descriptionDoc',old->'draft'->'descriptionDoc','resolutionDoc',old->'draft'->'resolutionDoc','metadata',old->'draft'->'metadata','attachmentRefs','[]'::jsonb);
 a:=public.mini_social_api('PUT',path||'/draft','{}',body)->'body';
 pub:=public.mini_social_api('POST',path||'/publish','{}',jsonb_build_object('draftId',a->'draft'->'id','draftVersion',a->'draft'->'draftVersion','articleVersion',a->'articleVersion','confirmVerified',true),'old-public-publish')->'body';
 snapshot:=public.mini_social_api('GET','articles/'||(a->>'code'))->'body';
 clone:=public.mini_social_api('POST',path||'/draft/from-current','{}',jsonb_build_object('articleVersion',pub->'articleVersion'))->'body';
 IF clone->'draft'->>'articleFormat'<>'freeform' OR public.mini_social_api('GET','articles/'||(a->>'code'))->'body'<>snapshot THEN RAISE EXCEPTION 'legacy clone modified public';END IF;
 PERFORM public.mini_social_api('DELETE',path||'/draft','{}',jsonb_build_object('draftId',clone->'draft'->'id','draftVersion',clone->'draft'->'draftVersion','articleVersion',clone->'articleVersion'));
 a:=public.mini_social_api('GET',path)->'body';
 clone:=public.mini_social_api('POST',path||'/draft/from-revision/'||(pub->>'publishedRevisionId'),'{}',jsonb_build_object('articleVersion',a->'articleVersion'))->'body';
 IF clone->'draft'->>'articleFormat'<>'freeform' OR clone->'draft'->>'contentText' NOT LIKE '%Xử lý cũ%' THEN RAISE EXCEPTION 'legacy restore not converted';END IF;
END; $$;
RESET ROLE;
ROLLBACK;
