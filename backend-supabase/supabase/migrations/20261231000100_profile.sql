BEGIN;
ALTER FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) RENAME TO mini_social_api_before_profile;
REVOKE ALL ON FUNCTION public.mini_social_api_before_profile(text,text,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.mini_social_api(p_method text,p_path text,p_query jsonb DEFAULT '{}',p_body jsonb DEFAULT NULL,p_key text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor mini_social.users; name text; result jsonb;
BEGIN
 IF p_path<>'me/profile' THEN RETURN public.mini_social_api_before_profile(p_method,p_path,p_query,p_body,p_key); END IF;
 actor:=mini_social.caller();
 IF actor.must_change_password THEN RAISE SQLSTATE 'PT403' USING MESSAGE='password_change_required'; END IF;
 IF p_method='PATCH' THEN
  IF jsonb_typeof(p_body) IS DISTINCT FROM 'object' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_profile'; END IF;
  IF (p_body - ARRAY['displayName','rowVersion'])<>'{}'::jsonb
   OR jsonb_typeof(p_body->'displayName') IS DISTINCT FROM 'string'
   OR jsonb_typeof(p_body->'rowVersion') IS DISTINCT FROM 'string'
   OR coalesce(p_body->>'rowVersion','')='' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_profile'; END IF;
  -- Match JavaScript String.trim(), including non-breaking and Unicode spaces.
  name:=btrim(p_body->>'displayName',U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');
  IF length(name) NOT BETWEEN 1 AND 100 THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_profile'; END IF;
  SELECT * INTO actor FROM mini_social.users WHERE id=actor.id FOR UPDATE;
  IF actor.id IS NULL OR NOT actor.is_active THEN RAISE SQLSTATE 'PT401' USING MESSAGE='session_invalid'; END IF;
  IF actor.must_change_password THEN RAISE SQLSTATE 'PT403' USING MESSAGE='password_change_required'; END IF;
  PERFORM mini_social.expect_version(actor.row_version,p_body->>'rowVersion');
  UPDATE mini_social.users SET display_name=name,row_version=row_version+1 WHERE id=actor.id RETURNING * INTO actor;
 ELSIF p_method<>'GET' THEN RAISE SQLSTATE 'PT405' USING MESSAGE='method_not_allowed'; END IF;
 result:=mini_social.account_json(actor);
 RETURN jsonb_build_object('status',200,'body',jsonb_build_object('id',result->'id','loginName',result->'loginName',
  'displayName',result->'displayName','role',result->'role','mustChangePassword',result->'mustChangePassword','rowVersion',result->'rowVersion'));
END; $$;
REVOKE ALL ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) TO authenticated;
COMMIT;
