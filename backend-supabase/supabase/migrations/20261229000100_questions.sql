BEGIN;

CREATE TABLE mini_social.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  author_id uuid NOT NULL REFERENCES mini_social.users,
  request_id uuid NOT NULL,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 300),
  content_doc jsonb NOT NULL,
  content_text text NOT NULL,
  search_text text GENERATED ALWAYS AS (mini_social.search_text(title || ' ' || content_text)) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(author_id,request_id)
);
CREATE INDEX questions_recent ON mini_social.questions(created_at DESC,code DESC);
CREATE INDEX questions_search ON mini_social.questions USING gin(to_tsvector('simple',search_text));

-- NULL article_id denotes an upload scoped to its author until the question is posted.
ALTER TABLE mini_social.attachments ALTER COLUMN article_id DROP NOT NULL,
  ADD CONSTRAINT question_upload_path CHECK (article_id IS NOT NULL OR storage_key LIKE 'questions/%');
CREATE INDEX question_uploads_by_author ON mini_social.attachments(created_by_user_id,created_at)
  WHERE article_id IS NULL;
CREATE TABLE mini_social.question_attachments (
  question_id uuid NOT NULL REFERENCES mini_social.questions,
  attachment_id uuid UNIQUE NOT NULL REFERENCES mini_social.attachments,
  position integer NOT NULL CHECK (position > 0),
  PRIMARY KEY(question_id,position)
);
CREATE TABLE mini_social.article_questions (
  article_id uuid NOT NULL REFERENCES mini_social.articles ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES mini_social.questions,
  linked_by uuid NOT NULL REFERENCES mini_social.users,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(article_id,question_id)
);
CREATE INDEX question_articles ON mini_social.article_questions(question_id,article_id);
ALTER TABLE mini_social.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_social.article_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_social.question_attachments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mini_social.questions,mini_social.article_questions,mini_social.question_attachments FROM PUBLIC,anon,authenticated;

CREATE VIEW mini_social.question_responses AS
  SELECT l.question_id,a.id AS article_id,a.article_code,r.title,a.last_published_at
  FROM mini_social.article_questions l
  JOIN mini_social.articles a ON a.id=l.article_id AND a.state='published'
  JOIN mini_social.article_revisions r ON r.id=a.published_revision_id AND r.article_type='issue';

CREATE VIEW mini_social.question_cards AS
  SELECT q.id,q.code,q.title,q.created_at,q.search_text,u.display_name,
    left(q.content_text,220) AS summary,
    (SELECT count(*) FROM mini_social.question_attachments f WHERE f.question_id=q.id) AS file_count,
    CASE WHEN EXISTS(SELECT FROM mini_social.question_responses x WHERE x.question_id=q.id)
      THEN 'answered' ELSE 'unanswered' END AS status
  FROM mini_social.questions q JOIN mini_social.users u ON u.id=q.author_id;
REVOKE ALL ON mini_social.question_responses,mini_social.question_cards FROM PUBLIC,anon,authenticated;

CREATE FUNCTION mini_social.question_card(c mini_social.question_cards) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT jsonb_build_object('id',c.id,'code',c.code,'title',c.title,'summary',c.summary,
    'authorDisplayName',c.display_name,'createdAt',c.created_at,'attachmentCount',c.file_count,
    'tag','[Hỏi đáp]','status',c.status);
$$;

-- Discarding an unpublished draft leaves an empty article shell in the existing editor.
CREATE FUNCTION mini_social.guard_question_links() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF TG_TABLE_NAME='articles' THEN
    IF NEW.working_draft_id IS NULL AND NEW.published_revision_id IS NULL THEN
      DELETE FROM mini_social.article_questions WHERE article_id=NEW.id;
    END IF;
  ELSIF NEW.article_type IS DISTINCT FROM 'issue' AND NEW.state IN ('working','published')
    AND EXISTS(SELECT FROM mini_social.article_questions WHERE article_id=NEW.article_id) THEN
    RAISE SQLSTATE 'PT409' USING MESSAGE='unlink_questions_first';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER discard_question_links AFTER UPDATE OF working_draft_id ON mini_social.articles
  FOR EACH ROW EXECUTE FUNCTION mini_social.guard_question_links();
CREATE TRIGGER require_issue_type BEFORE UPDATE OF article_type,state ON mini_social.article_revisions
  FOR EACH ROW EXECUTE FUNCTION mini_social.guard_question_links();

CREATE FUNCTION mini_social.create_question(actor_id uuid, body jsonb) RETURNS uuid
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
  request uuid := (body->>'requestId')::uuid;
  heading text := btrim(body->>'title');
  doc jsonb := body->'contentDoc';
  files jsonb := coalesce(body->'attachmentIds','[]');
  plain text; locked_count integer; ids uuid[]; existing mini_social.questions; qid uuid; node jsonb;
BEGIN
  IF request IS NULL OR jsonb_typeof(body->'title') IS DISTINCT FROM 'string'
     OR length(heading) NOT BETWEEN 1 AND 300 OR heading !~ '[^[:space:]]'
     OR jsonb_typeof(files) IS DISTINCT FROM 'array' THEN
    RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_question';
  END IF;
  plain := mini_social.freeform_text(doc);
  IF coalesce(plain,'') !~ '[^[:space:]]' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='content_required'; END IF;
  ids := ARRAY(SELECT value::uuid FROM jsonb_array_elements_text(files));
  IF cardinality(ids)>20 OR cardinality(ids)<>(SELECT count(DISTINCT x) FROM unnest(ids) x) THEN
    RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_attachment_refs';
  END IF;

  -- Serialize retries and attachment claims per author, including when the first response was lost.
  PERFORM 1 FROM mini_social.users WHERE id=actor_id FOR UPDATE;
  SELECT * INTO existing FROM mini_social.questions WHERE author_id=actor_id AND request_id=request;
  IF FOUND THEN
    IF existing.title<>heading OR existing.content_doc<>doc OR ids IS DISTINCT FROM
      ARRAY(SELECT attachment_id FROM mini_social.question_attachments WHERE question_id=existing.id ORDER BY position)
    THEN RAISE SQLSTATE 'PT409' USING MESSAGE='request_conflict'; END IF;
    RETURN existing.id;
  END IF;
  PERFORM 1 FROM mini_social.attachments f WHERE f.id=ANY(ids) AND f.article_id IS NULL
    AND f.created_by_user_id=actor_id AND f.status='ready' ORDER BY f.id FOR UPDATE;
  GET DIAGNOSTICS locked_count = ROW_COUNT;
  IF cardinality(ids)<>locked_count
    OR EXISTS(SELECT FROM mini_social.question_attachments WHERE attachment_id=ANY(ids))
    OR (SELECT sum(byte_size) FROM mini_social.attachments WHERE id=ANY(ids))>104857600 THEN
    RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_attachment_refs';
  END IF;
  FOR node IN SELECT jsonb_path_query(doc,'$.** ? (@.type == "labImage" || @.type == "labFile")') LOOP
    IF NOT EXISTS(SELECT FROM mini_social.attachments f WHERE f.id=ANY(ids)
      AND f.id=(node#>>'{attrs,attachmentId}')::uuid
      AND (node->>'type'='labFile' OR f.detected_mime IN ('image/png','image/jpeg','image/webp')))
    THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_inline_attachment'; END IF;
  END LOOP;
  INSERT INTO mini_social.questions(author_id,request_id,title,content_doc,content_text)
    VALUES(actor_id,request,heading,doc,plain) RETURNING id INTO qid;
  INSERT INTO mini_social.question_attachments SELECT qid,x,n FROM unnest(ids) WITH ORDINALITY AS t(x,n);
  RETURN qid;
END; $$;

CREATE OR REPLACE FUNCTION public.mini_social_file_action(p_actor uuid,p_action text,p_body jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor mini_social.users; admin boolean; f mini_social.attachments; aid uuid; descriptor jsonb;
BEGIN
 SELECT * INTO actor FROM mini_social.users WHERE auth_user_id=p_actor AND is_active AND NOT must_change_password;
 IF actor.id IS NULL THEN RAISE SQLSTATE 'PT401' USING MESSAGE='session_invalid'; END IF;
 SELECT EXISTS(SELECT 1 FROM mini_social.user_roles ur JOIN mini_social.roles r ON r.id=ur.role_id WHERE ur.user_id=actor.id AND r.name='Admin') INTO admin;
 IF p_action='question_create' THEN
  PERFORM 1 FROM mini_social.users WHERE id=actor.id FOR UPDATE;
  IF (SELECT count(*) FROM mini_social.attachments WHERE article_id IS NULL AND created_by_user_id=actor.id
    AND status IN ('uploading','pending','ready') AND created_at>now()-interval '24 hours')>=100
  THEN RAISE SQLSTATE 'PT422' USING MESSAGE='upload_quota'; END IF;
  INSERT INTO mini_social.attachments(id,storage_key,original_name,detected_mime,byte_size,sha256,status,created_by_user_id)
    VALUES(gen_random_uuid(),'questions/'||actor.id||'/'||gen_random_uuid(),p_body->>'name',p_body->>'mime',
      (p_body->>'size')::bigint,decode(p_body->>'sha256','hex'),'uploading',actor.id) RETURNING * INTO f;
 ELSIF p_action='create' THEN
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
  -- Never widen article permissions for a question upload, even for an Admin.
  IF f.article_id IS NULL THEN
    IF p_action='download' THEN
      IF f.created_by_user_id<>actor.id AND NOT EXISTS(SELECT FROM mini_social.question_attachments WHERE attachment_id=f.id)
        THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
    ELSIF f.created_by_user_id<>actor.id OR NOT (p_body @> '{"question":true}'::jsonb) THEN
      RAISE SQLSTATE 'PT404' USING MESSAGE='not_found';
    END IF;
    IF p_action='delete' AND EXISTS(SELECT FROM mini_social.question_attachments WHERE attachment_id=f.id)
      THEN RAISE SQLSTATE 'PT409' USING MESSAGE='file_referenced'; END IF;
  ELSIF p_body @> '{"question":true}'::jsonb THEN
    RAISE SQLSTATE 'PT404' USING MESSAGE='not_found';
  ELSIF NOT admin AND (p_action<>'download' OR NOT EXISTS(SELECT 1 FROM mini_social.articles a JOIN mini_social.revision_attachment_refs ref ON ref.revision_id=a.published_revision_id WHERE ref.attachment_id=f.id AND a.state='published')) THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
  IF p_action='uploaded' THEN
   IF (f.article_id IS NOT NULL AND NOT admin) OR f.status<>'uploading' THEN RAISE SQLSTATE 'PT409' USING MESSAGE='invalid_file_state'; END IF;
   UPDATE mini_social.attachments SET status=CASE WHEN coalesce((p_body->>'demoValidation')::boolean,false) THEN 'ready' ELSE 'pending' END,
    ready_at=CASE WHEN coalesce((p_body->>'demoValidation')::boolean,false) THEN now() END,
    scan_result_code=CASE WHEN coalesce((p_body->>'demoValidation')::boolean,false) THEN 'demo_validation_only' ELSE 'scanner_not_configured' END,row_version=row_version+1 WHERE id=f.id RETURNING * INTO f;
   IF f.status='pending' THEN INSERT INTO mini_social.background_jobs(id,kind,entity_id,version_key,status,next_attempt_at) VALUES(gen_random_uuid(),'attachment:scan',f.id,'1','pending',now()); END IF;
  ELSIF p_action='failed' THEN
   IF (f.article_id IS NOT NULL AND NOT admin) OR f.status<>'uploading' THEN RAISE SQLSTATE 'PT409' USING MESSAGE='invalid_file_state'; END IF;
   UPDATE mini_social.attachments SET status='failed',scan_result_code='storage_unavailable',row_version=row_version+1 WHERE id=f.id RETURNING * INTO f;
  ELSIF p_action='delete' THEN
   IF f.article_id IS NOT NULL AND NOT admin THEN RAISE SQLSTATE 'PT403' USING MESSAGE='access_denied'; END IF;
   PERFORM mini_social.expect_version(f.row_version,p_body->>'rowVersion');
   IF EXISTS(SELECT 1 FROM mini_social.revision_attachment_refs WHERE attachment_id=f.id) THEN RAISE SQLSTATE 'PT409' USING MESSAGE='file_referenced'; END IF;
   UPDATE mini_social.attachments SET status='deleting',row_version=row_version+1 WHERE id=f.id RETURNING * INTO f;
  ELSIF p_action='deleted' THEN
   IF (f.article_id IS NOT NULL AND NOT admin) OR f.status<>'deleting' THEN RAISE SQLSTATE 'PT409' USING MESSAGE='invalid_file_state'; END IF;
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

CREATE FUNCTION mini_social.question_links(actor_id uuid, code_arg integer, changes jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
  a mini_social.articles; ids uuid[]; current_ids uuid[]; items jsonb; version text;
BEGIN
  IF NOT EXISTS(SELECT FROM mini_social.user_roles ur JOIN mini_social.roles r ON r.id=ur.role_id
    WHERE ur.user_id=actor_id AND r.name='Admin') THEN RAISE SQLSTATE 'PT403' USING MESSAGE='access_denied'; END IF;
  SELECT * INTO a FROM mini_social.articles WHERE article_code=code_arg FOR UPDATE;
  IF a.id IS NULL THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
  current_ids := ARRAY(SELECT question_id FROM mini_social.article_questions WHERE article_id=a.id ORDER BY question_id);
  version := md5(current_ids::text);
  IF changes IS NOT NULL THEN
    IF jsonb_typeof(changes->'questionIds') IS DISTINCT FROM 'array' THEN
      RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_questions';
    END IF;
    ids := ARRAY(SELECT DISTINCT value::uuid FROM jsonb_array_elements_text(changes->'questionIds') ORDER BY 1);
    IF cardinality(ids)>0 AND NOT EXISTS(SELECT FROM mini_social.article_revisions
      WHERE id=coalesce(a.published_revision_id,a.working_draft_id) AND article_type='issue') THEN
      RAISE SQLSTATE 'PT422' USING MESSAGE='issue_required';
    END IF;
    IF cardinality(ids)<>(SELECT count(*) FROM mini_social.questions WHERE id=ANY(ids)) THEN
      RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_questions';
    END IF;
    IF ids<>current_ids THEN
      IF changes->>'version' IS DISTINCT FROM version THEN
        RAISE SQLSTATE 'PT409' USING MESSAGE='concurrency_conflict';
      END IF;
      DELETE FROM mini_social.article_questions WHERE article_id=a.id AND NOT question_id=ANY(ids);
      INSERT INTO mini_social.article_questions(article_id,question_id,linked_by)
        SELECT a.id,x,actor_id FROM unnest(ids) x ON CONFLICT DO NOTHING;
      version := md5(ids::text);
    END IF;
  END IF;
  SELECT coalesce(jsonb_agg(mini_social.question_card(c) ORDER BY c.code DESC),'[]') INTO items
    FROM mini_social.question_cards c JOIN mini_social.article_questions l ON l.question_id=c.id WHERE l.article_id=a.id;
  RETURN jsonb_build_object('items',items,'version',version);
END; $$;

ALTER FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) RENAME TO mini_social_api_before_questions;
REVOKE ALL ON FUNCTION public.mini_social_api_before_questions(text,text,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.mini_social_api(p_method text,p_path text,p_query jsonb DEFAULT '{}',p_body jsonb DEFAULT NULL,p_key text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  actor mini_social.users; result jsonb; qid uuid; aid uuid; items jsonb; total bigint;
  keyword text; filter_status text; page_no integer; page_size integer; response_status integer := 200;
BEGIN
  IF p_path !~ '^(questions(/[1-9][0-9]*(/articles)?)?|(admin/)?articles/[1-9][0-9]*/questions)$' THEN
    RETURN public.mini_social_api_before_questions(p_method,p_path,p_query,p_body,p_key);
  END IF;
  actor := mini_social.caller();
  IF actor.must_change_password THEN RAISE SQLSTATE 'PT403' USING MESSAGE='password_change_required'; END IF;
  IF p_path LIKE 'admin/%' AND p_method IN ('GET','PUT') THEN
    result := mini_social.question_links(actor.id,split_part(p_path,'/',3)::integer,
      CASE WHEN p_method='PUT' THEN coalesce(p_body,'{}') END);
  ELSIF p_path LIKE 'articles/%' AND p_method='GET' THEN
    SELECT a.id INTO aid FROM mini_social.articles a JOIN mini_social.article_revisions r ON r.id=a.published_revision_id
      WHERE a.article_code=split_part(p_path,'/',2)::integer AND a.state='published' AND r.article_type='issue';
    IF aid IS NULL THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
    SELECT coalesce(jsonb_agg(mini_social.question_card(c) ORDER BY c.code DESC),'[]') INTO items
      FROM mini_social.question_cards c JOIN mini_social.question_responses x ON x.question_id=c.id WHERE x.article_id=aid;
    result := jsonb_build_object('items',items);
  ELSIF p_path='questions' AND p_method='GET' THEN
    keyword := mini_social.search_text(p_query->>'keyword');
    filter_status := coalesce(p_query->>'status','all');
    page_no := coalesce((p_query->>'page')::integer,1);
    page_size := coalesce((p_query->>'pageSize')::integer,20);
    IF page_no<1 OR page_size NOT BETWEEN 1 AND 100 OR length(keyword)>300
      OR filter_status NOT IN ('all','answered','unanswered') THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_filter'; END IF;
    WITH matches AS MATERIALIZED (
      SELECT c FROM mini_social.question_cards c WHERE (filter_status='all' OR c.status=filter_status)
        AND (keyword='' OR strpos(c.search_text,keyword)>0
          OR to_tsvector('simple',c.search_text) @@ plainto_tsquery('simple',keyword))
    ), page_rows AS (
      SELECT c FROM matches ORDER BY (c).created_at DESC,(c).code DESC LIMIT page_size OFFSET (page_no-1)::bigint*page_size
    )
    SELECT (SELECT count(*) FROM matches),coalesce(jsonb_agg(mini_social.question_card(c) ORDER BY (c).created_at DESC,(c).code DESC),'[]')
      INTO total,items FROM page_rows;
    result := jsonb_build_object('items',items,'total',total,'page',page_no,'pageSize',page_size);
  ELSIF (p_path='questions' AND p_method='POST') OR (p_path LIKE 'questions/%' AND p_method='GET') THEN
    IF p_method='POST' THEN
      qid := mini_social.create_question(actor.id,p_body);
      response_status := 201;
    ELSE
      SELECT id INTO qid FROM mini_social.questions WHERE code=split_part(p_path,'/',2)::bigint;
    END IF;
    IF qid IS NULL THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
    SELECT coalesce(jsonb_agg(jsonb_build_object('code',article_code,'title',title,'url','/articles/'||article_code)
      ORDER BY last_published_at DESC,article_code DESC),'[]') INTO items FROM mini_social.question_responses WHERE question_id=qid;
    IF p_path LIKE '%/articles' THEN
      result := jsonb_build_object('items',items);
    ELSE
      SELECT mini_social.question_card(c)||jsonb_build_object('contentDoc',q.content_doc,'articles',items,
        'attachments',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',f.id,'name',f.original_name,'mime',f.detected_mime,
          'byteSize',f.byte_size,'contentUrl','/api/v1/files/'||f.id||'/content',
          'thumbnailUrl',CASE WHEN f.thumbnail_key IS NOT NULL THEN '/api/v1/files/'||f.id||'/thumbnail' END)
          ORDER BY ref.position),'[]') FROM mini_social.question_attachments ref JOIN mini_social.attachments f
          ON f.id=ref.attachment_id AND f.status='ready' WHERE ref.question_id=q.id))
        INTO result FROM mini_social.question_cards c JOIN mini_social.questions q ON q.id=c.id WHERE q.id=qid;
    END IF;
  ELSE RAISE SQLSTATE 'PT405' USING MESSAGE='method_not_allowed';
  END IF;
  RETURN jsonb_build_object('status',response_status,'body',result);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
  RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_request';
END; $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA mini_social FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) TO authenticated;
COMMIT;
