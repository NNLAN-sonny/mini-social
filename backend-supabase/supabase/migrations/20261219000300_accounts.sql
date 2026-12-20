CREATE FUNCTION mini_social.account_json(u mini_social.users) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('id',u.id,'loginName',u.login_name,'displayName',u.display_name,'role',(SELECT r.name FROM mini_social.roles r JOIN mini_social.user_roles ur ON ur.role_id=r.id WHERE ur.user_id=u.id),
 'mustChangePassword',u.must_change_password,'isActive',u.is_active,'temporaryPasswordExpiresAt',u.temp_password_expires_at,'lockoutUntil',u.lockout_until,'createdAt',u.created_at,'rowVersion',mini_social.version(u.row_version));
$$;
-- Only the Edge Function's service credential may synchronize a completed Auth operation.
CREATE FUNCTION public.mini_social_auth_commit(p_actor uuid,p_action text,p_body jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor mini_social.users; target mini_social.users; rid uuid;
BEGIN
 SELECT * INTO actor FROM mini_social.users WHERE auth_user_id=p_actor AND is_active FOR UPDATE;
 IF actor.id IS NULL THEN RAISE SQLSTATE 'PT401' USING MESSAGE='session_invalid'; END IF;
 IF p_action='password-changed' THEN
  UPDATE mini_social.users SET must_change_password=false,temp_password_expires_at=NULL,security_version=security_version+1,row_version=row_version+1 WHERE id=actor.id RETURNING * INTO target;
  UPDATE mini_social.supabase_sessions SET revoked_at=now() WHERE user_id=actor.id;
  RETURN mini_social.account_json(target);
 END IF;
 IF actor.must_change_password OR NOT EXISTS(SELECT 1 FROM mini_social.user_roles ur JOIN mini_social.roles r ON r.id=ur.role_id WHERE ur.user_id=actor.id AND r.name='Admin') THEN RAISE SQLSTATE 'PT403' USING MESSAGE='access_denied'; END IF;
 IF p_action='create' THEN
  IF p_body->>'role' NOT IN ('Admin','Viewer') OR p_body->>'role' IS NULL OR length(trim(coalesce(p_body->>'displayName',''))) NOT BETWEEN 1 AND 100
    OR length(trim(coalesce(p_body->>'loginName',''))) NOT BETWEEN 3 AND 254 THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_account'; END IF;
  INSERT INTO mini_social.users(id,auth_user_id,login_name,normalized_login_name,display_name,password_hash,must_change_password,temp_password_expires_at,created_by_user_id)
  VALUES((p_body->>'authId')::uuid,(p_body->>'authId')::uuid,trim(p_body->>'loginName'),upper(trim(p_body->>'loginName')),trim(p_body->>'displayName'),'',true,now()+interval '24 hours',actor.id) RETURNING * INTO target;
  SELECT id INTO rid FROM mini_social.roles WHERE name=p_body->>'role';
  INSERT INTO mini_social.user_roles VALUES(target.id,rid);
 ELSIF p_action='reset' THEN
  SELECT * INTO target FROM mini_social.users WHERE id=(p_body->>'id')::uuid FOR UPDATE;
  IF target.id IS NULL THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
  PERFORM mini_social.expect_version(target.row_version,p_body->>'rowVersion');
  UPDATE mini_social.users SET must_change_password=true,temp_password_expires_at=now()+interval '24 hours',security_version=security_version+1,row_version=row_version+1 WHERE id=target.id RETURNING * INTO target;
  UPDATE mini_social.supabase_sessions SET revoked_at=now() WHERE user_id=target.id;
 ELSE RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_action'; END IF;
 RETURN mini_social.account_json(target);
EXCEPTION WHEN unique_violation THEN RAISE SQLSTATE 'PT409' USING MESSAGE='login_name_exists'; END; $$;
REVOKE ALL ON FUNCTION public.mini_social_auth_commit(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.mini_social_auth_commit(uuid,text,jsonb) TO service_role;

ALTER FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) RENAME TO mini_social_api_search_v3;
REVOKE ALL ON FUNCTION public.mini_social_api_search_v3(text,text,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.mini_social_api(p_method text,p_path text,p_query jsonb DEFAULT '{}',p_body jsonb DEFAULT NULL,p_key text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor mini_social.users; target mini_social.users; account_id uuid; action text; items jsonb; total bigint; page integer:=coalesce((p_query->>'page')::integer,1); size integer:=coalesce((p_query->>'pageSize')::integer,20); admins integer;
BEGIN
 actor:=mini_social.caller();
 IF actor.must_change_password AND actor.temp_password_expires_at<=now() THEN RAISE SQLSTATE 'PT401' USING MESSAGE='temporary_password_expired'; END IF;
 IF p_path ~ '^admin/users(/[0-9a-f-]+(/(enable|disable|reset-password-check))?)?$' THEN
  IF actor.must_change_password OR NOT EXISTS(SELECT 1 FROM mini_social.user_roles ur JOIN mini_social.roles r ON r.id=ur.role_id WHERE ur.user_id=actor.id AND r.name='Admin') THEN RAISE SQLSTATE 'PT403' USING MESSAGE='access_denied'; END IF;
  IF p_path='admin/users' AND p_method='GET' THEN
   IF page<1 OR size NOT BETWEEN 1 AND 100 OR coalesce(p_query->>'state','') NOT IN ('','active','disabled','temporarily_locked') OR length(coalesce(p_query->>'q',''))>254 THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_filters'; END IF;
   WITH filtered AS (SELECT u.* FROM mini_social.users u WHERE (coalesce(p_query->>'q','')='' OR strpos(lower(u.login_name||' '||u.display_name),lower(p_query->>'q'))>0)
    AND CASE coalesce(p_query->>'state','') WHEN 'active' THEN u.is_active AND coalesce(u.lockout_until<=now(),true) WHEN 'disabled' THEN NOT u.is_active WHEN 'temporarily_locked' THEN u.is_active AND u.lockout_until>now() ELSE true END),
   paged AS (SELECT * FROM filtered ORDER BY created_at DESC,id LIMIT size OFFSET (page::bigint-1)*size)
   SELECT (SELECT count(*) FROM filtered),coalesce(jsonb_agg(mini_social.account_json(paged::mini_social.users) ORDER BY created_at DESC,id),'[]') INTO total,items FROM paged;
   RETURN jsonb_build_object('status',200,'body',jsonb_build_object('items',items,'total',total,'page',page,'pageSize',size));
  END IF;
  account_id:=nullif(split_part(p_path,'/',3),'')::uuid;
  -- Serialize all account writes so concurrent disables cannot remove the last Admin.
  PERFORM pg_advisory_xact_lock(912190003);
  SELECT * INTO target FROM mini_social.users WHERE id=account_id FOR UPDATE;
  IF target.id IS NULL THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
  PERFORM mini_social.expect_version(target.row_version,p_body->>'rowVersion');
  action:=split_part(p_path,'/',4);
  IF p_method='POST' AND action='reset-password-check' THEN
   RETURN jsonb_build_object('status',200,'body',jsonb_build_object('authId',target.auth_user_id,'account',mini_social.account_json(target)));
  ELSIF p_method='PATCH' AND action='' THEN
   IF p_body ? 'role' OR length(trim(coalesce(p_body->>'displayName',''))) NOT BETWEEN 1 AND 100 THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_account'; END IF;
   UPDATE mini_social.users SET display_name=trim(p_body->>'displayName'),row_version=row_version+1 WHERE id=target.id RETURNING * INTO target;
  ELSIF p_method='POST' AND action IN ('enable','disable') THEN
   IF action='disable' AND target.is_active AND EXISTS(SELECT 1 FROM mini_social.user_roles ur JOIN mini_social.roles r ON r.id=ur.role_id WHERE ur.user_id=target.id AND r.name='Admin') THEN
    SELECT count(*) INTO admins FROM mini_social.users u JOIN mini_social.user_roles ur ON ur.user_id=u.id JOIN mini_social.roles r ON r.id=ur.role_id WHERE u.is_active AND r.name='Admin';
    IF admins<=1 THEN RAISE SQLSTATE 'PT409' USING MESSAGE='last_active_admin'; END IF;
   END IF;
   UPDATE mini_social.users SET is_active=(action='enable'),security_version=security_version+1,row_version=row_version+1 WHERE id=target.id RETURNING * INTO target;
   UPDATE mini_social.supabase_sessions SET revoked_at=now() WHERE user_id=target.id;
  ELSE RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
  RETURN jsonb_build_object('status',200,'body',mini_social.account_json(target));
 END IF;
 RETURN public.mini_social_api_search_v3(p_method,p_path,p_query,p_body,p_key);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_request'; END; $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA mini_social FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) TO authenticated;
