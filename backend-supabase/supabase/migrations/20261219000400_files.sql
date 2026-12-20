CREATE FUNCTION mini_social.attachments_json(revision uuid) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',f.id,'name',f.original_name,'mime',f.detected_mime,'byteSize',f.byte_size,'section',ref.section,'caption',ref.caption,
 'contentUrl','/api/v1/files/'||f.id||'/content','thumbnailUrl',CASE WHEN f.thumbnail_key IS NOT NULL THEN '/api/v1/files/'||f.id||'/thumbnail' END) ORDER BY ref.section,ref.position),'[]')
 FROM mini_social.revision_attachment_refs ref JOIN mini_social.attachments f ON f.id=ref.attachment_id AND f.status='ready' WHERE ref.revision_id=revision;
$$;
-- Storage keys are server-only. The gateway checks the application session before calling this RPC.
CREATE FUNCTION public.mini_social_file_action(p_actor uuid,p_action text,p_body jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor mini_social.users; admin boolean; f mini_social.attachments; aid uuid; descriptor jsonb;
BEGIN
 SELECT * INTO actor FROM mini_social.users WHERE auth_user_id=p_actor AND is_active AND NOT must_change_password;
 IF actor.id IS NULL THEN RAISE SQLSTATE 'PT401' USING MESSAGE='session_invalid'; END IF;
 SELECT EXISTS(SELECT 1 FROM mini_social.user_roles ur JOIN mini_social.roles r ON r.id=ur.role_id WHERE ur.user_id=actor.id AND r.name='Admin') INTO admin;
 IF p_action='create' THEN
  IF NOT admin THEN RAISE SQLSTATE 'PT403' USING MESSAGE='access_denied'; END IF;
  SELECT id INTO aid FROM mini_social.articles WHERE article_code=(p_body->>'code')::integer FOR UPDATE;
  IF aid IS NULL THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
  IF (SELECT count(*) FROM mini_social.attachments WHERE article_id=aid AND status IN ('uploading','pending','ready') AND created_at>now()-interval '24 hours')>=100 THEN RAISE SQLSTATE 'PT422' USING MESSAGE='upload_quota'; END IF;
  INSERT INTO mini_social.attachments(id,article_id,storage_key,original_name,detected_mime,byte_size,sha256,status,created_by_user_id)
   VALUES(gen_random_uuid(),aid,aid::text||'/'||gen_random_uuid()::text,p_body->>'name',p_body->>'mime',(p_body->>'size')::bigint,decode(p_body->>'sha256','hex'),'uploading',actor.id) RETURNING * INTO f;
 ELSE
  SELECT * INTO f FROM mini_social.attachments WHERE id=(p_body->>'id')::uuid FOR UPDATE;
  IF f.id IS NULL OR f.status='deleted' OR (f.status='deleting' AND p_action<>'deleted') THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
  IF p_body ? 'code' AND NOT EXISTS(SELECT 1 FROM mini_social.articles WHERE id=f.article_id AND article_code=(p_body->>'code')::integer) THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
  IF NOT admin AND (p_action<>'download' OR NOT EXISTS(SELECT 1 FROM mini_social.articles a JOIN mini_social.revision_attachment_refs ref ON ref.revision_id=a.published_revision_id WHERE ref.attachment_id=f.id AND a.state='published')) THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
  IF p_action='uploaded' THEN
   IF NOT admin OR f.status<>'uploading' THEN RAISE SQLSTATE 'PT409' USING MESSAGE='invalid_file_state'; END IF;
   UPDATE mini_social.attachments SET status=CASE WHEN coalesce((p_body->>'demoValidation')::boolean,false) THEN 'ready' ELSE 'pending' END,
    ready_at=CASE WHEN coalesce((p_body->>'demoValidation')::boolean,false) THEN now() END,
    scan_result_code=CASE WHEN coalesce((p_body->>'demoValidation')::boolean,false) THEN 'demo_validation_only' ELSE 'scanner_not_configured' END,row_version=row_version+1 WHERE id=f.id RETURNING * INTO f;
   IF f.status='pending' THEN INSERT INTO mini_social.background_jobs(id,kind,entity_id,version_key,status,next_attempt_at) VALUES(gen_random_uuid(),'attachment:scan',f.id,'1','pending',now()); END IF;
  ELSIF p_action='failed' THEN
   IF NOT admin OR f.status<>'uploading' THEN RAISE SQLSTATE 'PT409' USING MESSAGE='invalid_file_state'; END IF;
   UPDATE mini_social.attachments SET status='failed',scan_result_code='storage_unavailable',row_version=row_version+1 WHERE id=f.id RETURNING * INTO f;
  ELSIF p_action='delete' THEN
   IF NOT admin THEN RAISE SQLSTATE 'PT403' USING MESSAGE='access_denied'; END IF;
   PERFORM mini_social.expect_version(f.row_version,p_body->>'rowVersion');
   IF EXISTS(SELECT 1 FROM mini_social.revision_attachment_refs WHERE attachment_id=f.id) THEN RAISE SQLSTATE 'PT409' USING MESSAGE='file_referenced'; END IF;
   UPDATE mini_social.attachments SET status='deleting',row_version=row_version+1 WHERE id=f.id RETURNING * INTO f;
  ELSIF p_action='deleted' THEN
   IF NOT admin OR f.status<>'deleting' THEN RAISE SQLSTATE 'PT409' USING MESSAGE='invalid_file_state'; END IF;
   UPDATE mini_social.attachments SET status='deleted',row_version=row_version+1 WHERE id=f.id RETURNING * INTO f;
  ELSIF p_action='download' THEN
   IF f.status<>'ready' THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
   IF coalesce((p_body->>'thumbnail')::boolean,false) AND f.thumbnail_key IS NULL THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
  ELSIF p_action<>'status' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_action'; END IF;
 END IF;
 RETURN jsonb_build_object('id',f.id,'status',f.status,'originalName',f.original_name,'mime',f.detected_mime,'byteSize',f.byte_size,'safeReasonCode',f.scan_result_code,'rowVersion',mini_social.version(f.row_version),'storageKey',CASE WHEN coalesce((p_body->>'thumbnail')::boolean,false) THEN f.thumbnail_key ELSE f.storage_key END);
END; $$;
REVOKE ALL ON FUNCTION public.mini_social_file_action(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.mini_social_file_action(uuid,text,jsonb) TO service_role;

ALTER FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) RENAME TO mini_social_api_accounts_v4;
REVOKE ALL ON FUNCTION public.mini_social_api_accounts_v4(text,text,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.mini_social_api(p_method text,p_path text,p_query jsonb DEFAULT '{}',p_body jsonb DEFAULT NULL,p_key text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor mini_social.users; a mini_social.articles; r mini_social.article_revisions; result jsonb;
BEGIN
 IF (p_query ? 'page' AND (p_query->>'page')::integer<1) OR (p_query ? 'pageSize' AND (p_query->>'pageSize')::integer NOT BETWEEN 1 AND 100) THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_pagination'; END IF;
 IF p_method='GET' AND (p_path ~ '^articles/(by-code/)?[1-9][0-9]*$' OR p_path ~ '^admin/articles/[1-9][0-9]*/revisions/[0-9a-f-]+$') THEN
  actor:=mini_social.caller();
  IF actor.must_change_password THEN RAISE SQLSTATE 'PT403' USING MESSAGE='password_change_required'; END IF;
  IF p_path LIKE 'admin/%' THEN
   IF NOT EXISTS(SELECT 1 FROM mini_social.user_roles ur JOIN mini_social.roles role ON role.id=ur.role_id WHERE ur.user_id=actor.id AND role.name='Admin') THEN RAISE SQLSTATE 'PT403' USING MESSAGE='access_denied'; END IF;
   SELECT * INTO a FROM mini_social.articles WHERE article_code=split_part(p_path,'/',3)::integer;
   SELECT * INTO r FROM mini_social.article_revisions WHERE article_id=a.id AND id=split_part(p_path,'/',5)::uuid AND state='published';
  ELSE
   SELECT * INTO a FROM mini_social.articles WHERE article_code=substring(p_path FROM '[0-9]+$')::integer AND state='published';
   SELECT * INTO r FROM mini_social.article_revisions WHERE id=a.published_revision_id;
   IF a.id IS NULL THEN RETURN public.mini_social_api_accounts_v4(p_method,p_path,p_query,p_body,p_key); END IF;
  END IF;
  IF r.id IS NULL THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
  -- Construct the snapshot card from this revision, not the current public revision.
  a.published_revision_id:=r.id;
  result:=mini_social.public_card(a)||mini_social.revision_json(r)||jsonb_build_object('attachments',mini_social.attachments_json(r.id),'errorCodes',r.error_codes,'alternativePhrases',r.alternative_phrases);
  RETURN jsonb_build_object('status',200,'body',result);
 END IF;
 RETURN public.mini_social_api_accounts_v4(p_method,p_path,p_query,p_body,p_key);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_request'; END; $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA mini_social FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) TO authenticated;
