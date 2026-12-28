-- Run after seed-demo.sql in a disposable local database. Tests RPC without Edge.
BEGIN;
SELECT set_config('request.jwt.claims','{"sub":"c0000000-0000-4000-8000-000000000002","session_id":"c0000000-0000-4000-8000-000000000012"}',true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 PERFORM public.mini_social_api('GET','articles');
 BEGIN
  PERFORM public.mini_social_api('GET','admin/users');
  RAISE EXCEPTION 'Viewer read admin accounts';
 EXCEPTION WHEN SQLSTATE 'PT403' THEN NULL; END;
 BEGIN
  PERFORM public.mini_social_api('POST','admin/articles','{}','{"title":"forbidden"}');
  RAISE EXCEPTION 'Viewer created draft';
 EXCEPTION WHEN SQLSTATE 'PT403' THEN NULL; END;
 IF has_function_privilege(current_user,'public.mini_social_file_action(uuid,text,jsonb)','EXECUTE')
 OR has_function_privilege(current_user,'public.mini_social_auth_commit(uuid,text,jsonb)','EXECUTE') THEN
  RAISE EXCEPTION 'Privileged Edge-only RPC exposed to authenticated';
 END IF;
END; $$;
RESET ROLE;

UPDATE mini_social.users SET is_active=false WHERE id='c0000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN
  PERFORM public.mini_social_api('GET','articles');
  RAISE EXCEPTION 'Disabled account read articles';
 EXCEPTION WHEN SQLSTATE 'PT401' THEN NULL; END;
END; $$;
RESET ROLE;
UPDATE mini_social.users SET is_active=true WHERE id='c0000000-0000-4000-8000-000000000002';
UPDATE mini_social.supabase_sessions SET revoked_at=now() WHERE id='c0000000-0000-4000-8000-000000000012';
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN
  PERFORM public.mini_social_api('GET','auth/me');
  RAISE EXCEPTION 'Revoked session accepted';
 EXCEPTION WHEN SQLSTATE 'PT401' THEN NULL; END;
END; $$;
RESET ROLE;
UPDATE mini_social.supabase_sessions SET revoked_at=null,last_seen_at=now()-interval '31 minutes' WHERE id='c0000000-0000-4000-8000-000000000012';
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN
  PERFORM public.mini_social_api('GET','articles');
  RAISE EXCEPTION 'Idle session accepted';
 EXCEPTION WHEN SQLSTATE 'PT401' THEN NULL; END;
END; $$;
RESET ROLE;
UPDATE mini_social.supabase_sessions SET last_seen_at=now() WHERE id='c0000000-0000-4000-8000-000000000012';
UPDATE auth.sessions SET created_at=now()-interval '9 hours' WHERE id='c0000000-0000-4000-8000-000000000012';
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN
  PERFORM public.mini_social_api('GET','articles');
  RAISE EXCEPTION 'Absolute-expired session accepted';
 EXCEPTION WHEN SQLSTATE 'PT401' THEN NULL; END;
END; $$;
ROLLBACK;
