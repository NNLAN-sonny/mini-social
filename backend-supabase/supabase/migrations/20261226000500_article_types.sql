-- Revision-scoped classification. Existing revisions remain unclassified.
BEGIN;
ALTER TABLE mini_social.article_revisions ADD COLUMN article_type text
 CHECK (article_type IN ('news','issue','training'));
CREATE INDEX article_revisions_type_idx ON mini_social.article_revisions(article_type) WHERE article_type IS NOT NULL;
CREATE OR REPLACE FUNCTION mini_social.revision_json(r mini_social.article_revisions) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('id',r.id,'revisionId',r.id,'revisionNumber',r.revision_number,'draftVersion',mini_social.version(r.row_version),
 'articleType',r.article_type,'articleFormat',r.article_format,'contentDoc',r.content_doc,'contentText',r.content_text,'title',r.title,'descriptionDoc',r.description_doc,'resolutionDoc',r.resolution_doc,'richTextVersion',r.rich_text_version,
 'publishedAt',r.published_at,'publishedByDisplayName',(SELECT display_name FROM mini_social.users WHERE id=r.published_by_user_id),
 'updatedAt',r.updated_at,'updatedByDisplayName',(SELECT display_name FROM mini_social.users WHERE id=r.updated_by_user_id),
 'restoredFromRevisionNumber',(SELECT revision_number FROM mini_social.article_revisions WHERE id=r.restored_from_revision_id),
 'metadata',jsonb_build_object('articleType',r.article_type,'productId',r.product_id,'moduleId',r.module_id,'appliedVersions',r.applied_versions,'errorCodes',r.error_codes,'alternativePhrases',r.alternative_phrases,
 'tagIds',coalesce((SELECT jsonb_agg(tag_id) FROM mini_social.revision_tags WHERE revision_id=r.id),'[]')),
 'attachmentRefs',coalesce((SELECT jsonb_agg(jsonb_build_object('attachmentId',ref.attachment_id,'section',ref.section,'position',ref.position,'caption',ref.caption,'name',f.original_name,'mime',f.detected_mime,'byteSize',f.byte_size) ORDER BY ref.section,ref.position)
 FROM mini_social.revision_attachment_refs ref JOIN mini_social.attachments f ON f.id=ref.attachment_id WHERE ref.revision_id=r.id),'[]'));
$$;

CREATE OR REPLACE FUNCTION mini_social.public_card(article mini_social.articles) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT jsonb_build_object(
      'articleType',r.article_type,'articleFormat',r.article_format,'code',(article).article_code,'url','/articles/'||(article).article_code,'title',r.title,
      'descriptionSnippet',left(r.description_text,240),'pinnedAt',(article).pinned_at,
      'revisionId',r.id,'revisionNumber',r.revision_number,'publishedAt',r.published_at,
      'verifiedAt',r.verified_at,'publishedByDisplayName',u.display_name,
      'product',CASE WHEN p.id IS NOT NULL THEN jsonb_build_object('id',p.id,'name',p.name) END,
      'module',CASE WHEN m.id IS NOT NULL THEN jsonb_build_object('id',m.id,'name',m.name) END,
      'tags',coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'name',t.name) ORDER BY t.name)
          FROM mini_social.revision_tags rt JOIN mini_social.tags t ON t.id=rt.tag_id
          WHERE rt.revision_id=r.id),'[]'::jsonb),
      'appliedVersions',r.applied_versions)
    FROM mini_social.article_revisions r JOIN mini_social.users u ON u.id=r.published_by_user_id
    LEFT JOIN mini_social.products p ON p.id=r.product_id
    LEFT JOIN mini_social.modules m ON m.id=r.module_id
    WHERE r.id=(article).published_revision_id AND r.article_id=(article).id;
$$;

CREATE OR REPLACE FUNCTION mini_social.authoring_legacy_compat(method text,path text,query jsonb,body jsonb,key text,actor mini_social.users) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE a mini_social.articles; d mini_social.article_revisions; src mini_social.article_revisions; ref jsonb; meta jsonb;
 result jsonb; saved mini_social.operation_receipts; receipt_scope text; kh bytea; fp bytea; code integer; rid uuid; blank jsonb:='{"type":"doc","content":[{"type":"paragraph"}]}';
 client_id uuid; fmt text; doc jsonb; plain text; sections jsonb; image jsonb; dt text; rt text; tags uuid[]; errors text[]; phrases text[]; pid uuid; mid uuid; replacement uuid; n integer; total bigint; items jsonb;
BEGIN
 IF path ~ '/(pin|unpin|attachments)(/.*)?$' THEN RETURN NULL; END IF;
 IF method='POST' AND (path='admin/articles' OR path ~ '^admin/articles/[1-9][0-9]*/publish$') THEN
  IF key IS NULL OR length(key) NOT BETWEEN 1 AND 128 OR key ~ '[[:space:],]' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_idempotency_key'; END IF;
  receipt_scope:=CASE WHEN path='admin/articles' THEN 'article:create' ELSE 'article:publish' END;
  kh:=sha256(convert_to(key,'UTF8')); fp:=sha256(convert_to(path||coalesce(body::text,''),'UTF8'));
  PERFORM pg_advisory_xact_lock(hashtextextended(actor.id::text||receipt_scope||key,0));
  DELETE FROM mini_social.operation_receipts WHERE actor_id=actor.id AND mini_social.operation_receipts.scope=receipt_scope AND idempotency_key_hash=kh AND expires_at<=now();
  SELECT * INTO saved FROM mini_social.operation_receipts x WHERE x.actor_id=actor.id AND x.scope=receipt_scope AND x.idempotency_key_hash=kh;
  IF saved.actor_id IS NOT NULL THEN
   IF saved.request_fingerprint<>fp THEN RAISE SQLSTATE 'PT409' USING MESSAGE='idempotency_conflict'; END IF;
   RETURN saved.result_payload;
  END IF;
 END IF;
 IF path='admin/articles' AND method='POST' THEN
  fmt:=CASE WHEN body ? 'articleFormat' THEN body->>'articleFormat' ELSE 'structured' END;
  IF fmt IS NULL OR fmt NOT IN ('structured','freeform') THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_article_format'; END IF;
  IF length(coalesce(body->>'title',''))>200 THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_title'; END IF;
  IF body ? 'clientDraftId' THEN
    IF fmt<>'freeform' OR jsonb_typeof(body->'clientDraftId') IS DISTINCT FROM 'string'
      OR body->>'clientDraftId' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_client_draft_id'; END IF;
    client_id:=(body->>'clientDraftId')::uuid;
    -- Also serialize different idempotency keys using the same client UUID.
    PERFORM pg_advisory_xact_lock(hashtextextended('article:client-id:'||client_id::text,0));
    SELECT * INTO a FROM mini_social.articles WHERE id=client_id FOR UPDATE;
    IF a.id IS NOT NULL THEN
      -- Never reveal another account's article or resurrect a published/discarded draft.
      IF a.created_by_user_id<>actor.id OR a.has_ever_published OR a.state<>'draft'
        OR NOT EXISTS(SELECT 1 FROM mini_social.article_revisions r WHERE r.id=a.working_draft_id AND r.article_format='freeform' AND r.state='working')
      THEN RAISE SQLSTATE 'PT409' USING MESSAGE='client_draft_conflict'; END IF;
      result:=jsonb_build_object('status',200,'body',mini_social.editor_json(a));
      INSERT INTO mini_social.operation_receipts(actor_id,scope,idempotency_key_hash,request_fingerprint,resource_id,expires_at,result_payload)
        VALUES(actor.id,receipt_scope,kh,fp,a.id,now()+interval '24 hours',result);
      RETURN result;
    END IF;
  END IF;
  INSERT INTO mini_social.articles(id,state,created_by_user_id) VALUES(coalesce(client_id,gen_random_uuid()),'draft',actor.id) RETURNING * INTO a;
  INSERT INTO mini_social.article_revisions(id,article_id,state,title,description_doc,resolution_doc,article_format,rich_text_version,content_doc,updated_at,updated_by_user_id)
   VALUES(gen_random_uuid(),a.id,'working',trim(coalesce(body->>'title','')),blank,blank,fmt,CASE WHEN fmt='freeform' THEN 2 ELSE 1 END,CASE WHEN fmt='freeform' THEN blank END,now(),actor.id) RETURNING * INTO d;
  UPDATE mini_social.articles SET working_draft_id=d.id WHERE id=a.id RETURNING * INTO a;
  result:=jsonb_build_object('status',201,'body',mini_social.editor_json(a));
 ELSIF path ~ '^admin/articles/[1-9][0-9]*(/.*)?$' THEN
  code:=split_part(path,'/',3)::integer;
  SELECT * INTO a FROM mini_social.articles WHERE article_code=code FOR UPDATE;
  IF a.id IS NULL THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
  IF method='GET' AND path='admin/articles/'||code THEN RETURN jsonb_build_object('status',200,'body',mini_social.editor_json(a)); END IF;
  IF method='GET' AND path='admin/articles/'||code||'/revisions' THEN
   WITH filtered AS (SELECT r.* FROM mini_social.article_revisions r WHERE r.article_id=a.id AND r.state='published' AND (NOT query ? 'revisionNumber' OR r.revision_number=(query->>'revisionNumber')::integer)),
   paged AS (SELECT * FROM filtered ORDER BY revision_number DESC LIMIT coalesce((query->>'pageSize')::integer,20) OFFSET (coalesce((query->>'page')::integer,1)-1)*coalesce((query->>'pageSize')::integer,20))
   SELECT (SELECT count(*) FROM filtered),coalesce(jsonb_agg(mini_social.revision_json(paged::mini_social.article_revisions) ORDER BY revision_number DESC),'[]') INTO total,items FROM paged;
   RETURN jsonb_build_object('status',200,'body',jsonb_build_object('items',items,'total',total,'page',coalesce((query->>'page')::integer,1),'pageSize',coalesce((query->>'pageSize')::integer,20)));
  END IF;
  IF method='GET' AND path ~ '^admin/articles/[1-9][0-9]*/revisions/[0-9a-f-]+$' THEN
   SELECT * INTO src FROM mini_social.article_revisions WHERE article_id=a.id AND id=split_part(path,'/',5)::uuid AND state='published';
   IF src.id IS NULL THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
   RETURN jsonb_build_object('status',200,'body',mini_social.public_card(a)||mini_social.revision_json(src));
  END IF;
  PERFORM mini_social.expect_version(a.row_version,body->>'articleVersion');
  SELECT * INTO d FROM mini_social.article_revisions WHERE id=a.working_draft_id FOR UPDATE;
  IF method='POST' AND (path='admin/articles/'||code||'/draft/from-current' OR path ~ '^admin/articles/[1-9][0-9]*/draft/from-revision/[0-9a-f-]+$') THEN
   IF d.id IS NOT NULL THEN
    IF path LIKE '%/from-current' THEN RETURN jsonb_build_object('status',200,'body',mini_social.editor_json(a)); END IF;
    RAISE SQLSTATE 'PT409' USING MESSAGE='working_draft_exists';
   END IF;
   rid:=CASE WHEN path LIKE '%/from-current' THEN a.published_revision_id ELSE split_part(path,'/',6)::uuid END;
   IF rid IS NOT NULL THEN
    SELECT * INTO src FROM mini_social.article_revisions WHERE id=rid AND article_id=a.id AND state='published';
    IF src.id IS NULL THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
   END IF;
   INSERT INTO mini_social.article_revisions(id,article_id,state,title,article_type,description_doc,resolution_doc,description_text,resolution_text,product_id,module_id,applied_versions,error_codes,alternative_phrases,article_format,rich_text_version,content_doc,content_text,restored_from_revision_id,updated_at,updated_by_user_id)
    VALUES(gen_random_uuid(),a.id,'working',coalesce(src.title,''),src.article_type,coalesce(src.description_doc,blank),coalesce(src.resolution_doc,blank),coalesce(src.description_text,''),coalesce(src.resolution_text,''),src.product_id,src.module_id,src.applied_versions,coalesce(src.error_codes,'{}'),coalesce(src.alternative_phrases,'{}'),coalesce(src.article_format,'structured'),coalesce(src.rich_text_version,1),src.content_doc,coalesce(src.content_text,''),CASE WHEN path NOT LIKE '%/from-current' THEN src.id END,now(),actor.id) RETURNING * INTO d;
   INSERT INTO mini_social.revision_tags SELECT d.id,tag_id FROM mini_social.revision_tags WHERE revision_id=src.id;
   INSERT INTO mini_social.revision_attachment_refs SELECT article_id,d.id,attachment_id,section,position,caption FROM mini_social.revision_attachment_refs WHERE revision_id=src.id;
   UPDATE mini_social.articles SET working_draft_id=d.id,row_version=row_version+1 WHERE id=a.id RETURNING * INTO a;
  ELSIF method='POST' AND path='admin/articles/'||code||'/archive' THEN
   IF body->>'replacementCode' IS NOT NULL THEN
    SELECT id INTO replacement FROM mini_social.articles WHERE article_code=(body->>'replacementCode')::integer AND state='published' AND id<>a.id;
    IF replacement IS NULL THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_replacement'; END IF;
   END IF;
   UPDATE mini_social.articles SET state='archived',pinned_at=NULL,archived_at=now(),replacement_article_id=replacement,row_version=row_version+1 WHERE id=a.id RETURNING * INTO a;
  ELSIF (path='admin/articles/'||code||'/draft' AND method IN ('PUT','DELETE')) OR (method='POST' AND path='admin/articles/'||code||'/publish') THEN
   IF d.id IS NULL OR coalesce(body->>'draftId','')<>d.id::text THEN RAISE SQLSTATE 'PT409' USING MESSAGE='concurrency_conflict'; END IF;
   PERFORM mini_social.expect_version(d.row_version,body->>'draftVersion');
   IF method='DELETE' THEN
    UPDATE mini_social.articles SET working_draft_id=NULL,row_version=row_version+1 WHERE id=a.id;
    DELETE FROM mini_social.revision_attachment_refs WHERE revision_id=d.id;
    DELETE FROM mini_social.revision_tags WHERE revision_id=d.id;
    DELETE FROM mini_social.article_revisions WHERE id=d.id;
    RETURN jsonb_build_object('status',204,'body',NULL);
   ELSIF method='PUT' THEN
    fmt:=CASE WHEN body ? 'articleFormat' THEN body->>'articleFormat' ELSE d.article_format END;
    IF fmt IS NULL OR fmt NOT IN ('structured','freeform') THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_article_format'; END IF;
    IF coalesce(body->>'richTextVersion','')<>(CASE WHEN fmt='freeform' THEN '2' ELSE '1' END)
      OR jsonb_typeof(body->'title') IS DISTINCT FROM 'string' OR length(body->>'title')>200
    THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_content'; END IF;
    IF fmt='freeform' THEN
      doc:=body->'contentDoc'; plain:=mini_social.freeform_text(doc); sections:=mini_social.freeform_sections(doc);
      dt:=sections->>'description'; rt:=sections->>'resolution';
    ELSE
      IF body ? 'contentDoc' AND body->'contentDoc'<>'null'::jsonb THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_content'; END IF;
      doc:=NULL; plain:='';
      dt:=mini_social.doc_text(body->'descriptionDoc'); rt:=mini_social.doc_text(body->'resolutionDoc');
    END IF;
    meta:=body->'metadata';
    IF meta ? 'articleType' AND meta->'articleType'<>'null'::jsonb AND
      (jsonb_typeof(meta->'articleType')<>'string' OR meta->>'articleType' NOT IN ('news','issue','training'))
    THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_article_type'; END IF;
    IF jsonb_typeof(meta) IS DISTINCT FROM 'object' OR jsonb_typeof(meta->'tagIds') IS DISTINCT FROM 'array' OR jsonb_typeof(meta->'errorCodes') IS DISTINCT FROM 'array' OR jsonb_typeof(meta->'alternativePhrases') IS DISTINCT FROM 'array'
     OR jsonb_typeof(body->'attachmentRefs') IS DISTINCT FROM 'array' OR length(coalesce(meta->>'appliedVersions',''))>300 THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_metadata'; END IF;
    pid:=(meta->>'productId')::uuid; mid:=(meta->>'moduleId')::uuid;
    tags:=ARRAY(SELECT DISTINCT value::uuid FROM jsonb_array_elements_text(meta->'tagIds'));
    IF cardinality(tags)>10 OR jsonb_array_length(meta->'errorCodes')>20 OR jsonb_array_length(meta->'alternativePhrases')>20 THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_metadata'; END IF;
    IF EXISTS(SELECT 1 FROM jsonb_array_elements(meta->'errorCodes') v WHERE jsonb_typeof(v)<>'string' OR length(trim(v#>>'{}')) NOT BETWEEN 1 AND 100)
      OR EXISTS(SELECT 1 FROM jsonb_array_elements(meta->'alternativePhrases') v WHERE jsonb_typeof(v)<>'string' OR length(trim(v#>>'{}')) NOT BETWEEN 1 AND 200) THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_metadata'; END IF;
    SELECT coalesce(array_agg(s ORDER BY i),'{}') INTO errors FROM (SELECT DISTINCT ON (mini_social.normalized(value)) trim(value) s,ordinality i FROM jsonb_array_elements_text(meta->'errorCodes') WITH ORDINALITY ORDER BY mini_social.normalized(value),ordinality) x;
    SELECT coalesce(array_agg(s ORDER BY i),'{}') INTO phrases FROM (SELECT DISTINCT ON (mini_social.normalized(value)) trim(value) s,ordinality i FROM jsonb_array_elements_text(meta->'alternativePhrases') WITH ORDINALITY ORDER BY mini_social.normalized(value),ordinality) x;
    IF pid IS NOT NULL AND NOT EXISTS(SELECT 1 FROM mini_social.products WHERE id=pid AND (is_active OR id IS NOT DISTINCT FROM d.product_id)) THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_product'; END IF;
    IF mid IS NOT NULL AND NOT EXISTS(SELECT 1 FROM mini_social.modules WHERE id=mid AND product_id=pid AND (is_active OR id IS NOT DISTINCT FROM d.module_id)) THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_module'; END IF;
    IF EXISTS(SELECT 1 FROM unnest(tags) t WHERE NOT EXISTS(SELECT 1 FROM mini_social.tags x WHERE x.id=t AND (x.is_active OR EXISTS(SELECT 1 FROM mini_social.revision_tags old WHERE old.revision_id=d.id AND old.tag_id=x.id)))) THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_tag'; END IF;
    IF jsonb_array_length(body->'attachmentRefs')>40 THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_attachment_refs'; END IF;
    -- Lock before rewriting refs to serialize against staged-file cleanup.
    FOR ref IN SELECT value FROM jsonb_array_elements(body->'attachmentRefs') LOOP
     PERFORM 1 FROM mini_social.attachments WHERE id=(ref->>'attachmentId')::uuid AND article_id=a.id AND status='ready' FOR UPDATE;
     IF NOT FOUND OR coalesce(ref->>'section','') NOT IN ('description','resolution') OR coalesce(ref->>'position','') !~ '^[0-9]+$' OR length(coalesce(ref->>'caption',''))>500 THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_attachment_refs'; END IF;
    END LOOP;
    IF (SELECT count(DISTINCT value->>'attachmentId') FROM jsonb_array_elements(body->'attachmentRefs'))>20 OR (SELECT coalesce(sum(byte_size),0) FROM mini_social.attachments WHERE id IN (SELECT (value->>'attachmentId')::uuid FROM jsonb_array_elements(body->'attachmentRefs')))>104857600 THEN RAISE SQLSTATE 'PT422' USING MESSAGE='attachment_quota'; END IF;
    IF fmt='freeform' THEN
      FOR image IN SELECT DISTINCT value FROM jsonb_path_query(doc, '$.** ? (@.type == "labImage" || @.type == "labFile")') AS images(value) LOOP
        IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(body->'attachmentRefs') AS refs(value) WHERE refs.value->>'attachmentId'=image->'attrs'->>'attachmentId')
          OR NOT EXISTS(SELECT 1 FROM mini_social.attachments f WHERE f.id=(image->'attrs'->>'attachmentId')::uuid AND f.article_id=a.id AND f.status='ready' AND (image->>'type'='labFile' OR f.detected_mime IN ('image/png','image/jpeg','image/webp')))
        THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_image_reference'; END IF;
      END LOOP;
    END IF;
    UPDATE mini_social.article_revisions SET article_format=fmt,rich_text_version=CASE WHEN fmt='freeform' THEN 2 ELSE 1 END,content_doc=doc,content_text=plain,
      article_type=CASE WHEN meta ? 'articleType' THEN meta->>'articleType' ELSE d.article_type END,title=trim(body->>'title'),description_doc=CASE WHEN fmt='freeform' THEN blank ELSE body->'descriptionDoc' END,resolution_doc=CASE WHEN fmt='freeform' THEN blank ELSE body->'resolutionDoc' END,description_text=dt,resolution_text=rt,product_id=pid,module_id=mid,applied_versions=nullif(trim(meta->>'appliedVersions'),''),error_codes=errors,alternative_phrases=phrases,updated_at=now(),updated_by_user_id=actor.id,row_version=row_version+1 WHERE id=d.id;
    DELETE FROM mini_social.revision_tags WHERE revision_id=d.id;
    INSERT INTO mini_social.revision_tags SELECT d.id,unnest(tags);
    DELETE FROM mini_social.revision_attachment_refs WHERE revision_id=d.id;
    INSERT INTO mini_social.revision_attachment_refs SELECT a.id,d.id,(value->>'attachmentId')::uuid,value->>'section',(value->>'position')::integer,value->>'caption' FROM jsonb_array_elements(body->'attachmentRefs');
    UPDATE mini_social.articles SET row_version=row_version+1 WHERE id=a.id RETURNING * INTO a;
   ELSE
    IF d.article_type IS NULL THEN RAISE SQLSTATE 'PT422' USING MESSAGE='article_type_required'; END IF;
    IF coalesce((body->>'confirmVerified')::boolean,false)<>true OR (a.state='archived' AND NOT coalesce((body->>'confirmRestore')::boolean,false)) THEN RAISE SQLSTATE 'PT422' USING MESSAGE='confirmation_required'; END IF;
    IF length(trim(d.title)) NOT BETWEEN 1 AND 200
      OR (d.article_format='freeform' AND trim(mini_social.freeform_text(d.content_doc),E' \t\n\r')='')
      OR (d.article_format='structured' AND (trim(d.description_text)='' OR trim(d.resolution_text)=''))
    THEN RAISE SQLSTATE 'PT422' USING MESSAGE='content_required'; END IF;
    IF EXISTS(SELECT 1 FROM mini_social.revision_attachment_refs ref JOIN mini_social.attachments f ON f.id=ref.attachment_id WHERE ref.revision_id=d.id AND f.status<>'ready') THEN RAISE SQLSTATE 'PT422' USING MESSAGE='attachments_not_ready'; END IF;
    SELECT coalesce(max(revision_number),0)+1 INTO n FROM mini_social.article_revisions WHERE article_id=a.id;
    UPDATE mini_social.article_revisions SET state='published',revision_number=n,published_at=now(),published_by_user_id=actor.id,verified_at=now(),row_version=row_version+1 WHERE id=d.id;
    UPDATE mini_social.articles SET state='published',published_revision_id=d.id,working_draft_id=NULL,has_ever_published=true,last_published_at=now(),archived_at=NULL,replacement_article_id=NULL,row_version=row_version+1 WHERE id=a.id RETURNING * INTO a;
    result:=jsonb_build_object('status',200,'body',jsonb_build_object('code',code,'publishedRevisionId',d.id,'publishedAt',a.last_published_at,'articleVersion',mini_social.version(a.row_version)));
   END IF;
  ELSE RETURN NULL;
  END IF;
  result:=coalesce(result,jsonb_build_object('status',200,'body',mini_social.editor_json(a)));
 ELSE RETURN NULL;
 END IF;
 IF receipt_scope IS NOT NULL THEN
  INSERT INTO mini_social.operation_receipts(actor_id,scope,idempotency_key_hash,request_fingerprint,resource_id,expires_at,result_payload)
   VALUES(actor.id,receipt_scope,kh,fp,a.id,now()+interval '24 hours',result);
 END IF;
 RETURN result;
END; $$;

CREATE OR REPLACE FUNCTION mini_social.search_api(query jsonb, actor mini_social.users) RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE q text:=trim(coalesce(query->>'q','')); size integer:=coalesce((query->>'pageSize')::integer,20); pid uuid:=(nullif(query->>'productId',''))::uuid; mid uuid:=(nullif(query->>'moduleId',''))::uuid;
 tag uuid:=(nullif(query->>'tagId',''))::uuid; publisher uuid:=(nullif(query->>'publishedByUserId',''))::uuid; start_at timestamptz; end_at timestamptz; code_only boolean:=q LIKE '#%'; code integer;
 direct jsonb; archived jsonb; lookup text; result jsonb; items jsonb; candidate_count bigint; next_token uuid; cursor_row mini_social.search_cursors; cursor_scope jsonb:=query-'cursor'; last_row record; calls integer;
BEGIN
 IF coalesce(query->>'articleType','') NOT IN ('','news','issue','training') THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_article_type'; END IF;
 IF length(q)>300 OR size NOT BETWEEN 1 AND 50 OR (q='' AND coalesce(query->>'articleType','')='' AND pid IS NULL AND mid IS NULL AND tag IS NULL AND publisher IS NULL AND coalesce(query->>'publishedFrom','')='' AND coalesce(query->>'publishedTo','')='') THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_search'; END IF;
 IF mid IS NOT NULL AND pid IS NOT NULL AND NOT EXISTS(SELECT 1 FROM mini_social.modules WHERE id=mid AND product_id=pid) THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_filters'; END IF;
 IF coalesce(query->>'publishedFrom','')<>'' THEN
  IF query->>'publishedFrom' !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_date'; END IF;
  start_at:=(query->>'publishedFrom')::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh';
 END IF;
 IF coalesce(query->>'publishedTo','')<>'' THEN
  IF query->>'publishedTo' !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_date'; END IF;
  end_at:=((query->>'publishedTo')::date+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh';
 END IF;
 IF start_at>=end_at THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_date_range'; END IF;
 INSERT INTO mini_social.request_windows VALUES(actor.id,'search',date_trunc('minute',now()),1)
 ON CONFLICT(actor_id,scope,window_at) DO UPDATE SET requests=mini_social.request_windows.requests+1 RETURNING requests INTO calls;
 IF calls>30 THEN RAISE SQLSTATE 'PT429' USING MESSAGE='rate_limited'; END IF;
 DELETE FROM mini_social.search_cursors WHERE expires_at<=now();
 DELETE FROM mini_social.request_windows WHERE window_at<now()-interval '1 hour';
 IF query ? 'cursor' AND query->>'cursor'<>'' THEN
  BEGIN
   SELECT * INTO cursor_row FROM mini_social.search_cursors WHERE id=(query->>'cursor')::uuid AND actor_id=actor.id AND expires_at>now() AND mini_social.search_cursors.scope=cursor_scope;
  EXCEPTION WHEN invalid_text_representation THEN RAISE SQLSTATE 'PT409' USING MESSAGE='search_restart_required'; END;
  IF cursor_row.id IS NULL THEN RAISE SQLSTATE 'PT409' USING MESSAGE='search_restart_required'; END IF;
 END IF;
 IF code_only AND q !~ '^#[1-9][0-9]*$' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_article_code'; END IF;
 IF q ~ '^#?[1-9][0-9]*$' THEN
  code:=trim(leading '#' from q)::integer;
  SELECT CASE WHEN a.state='published' THEN mini_social.public_card(a) END,CASE WHEN a.state='archived' THEN jsonb_build_object('code',a.article_code,'state','archived','message','Bài viết đã ngừng áp dụng.') END INTO direct,archived FROM mini_social.articles a WHERE a.article_code=code AND a.has_ever_published;
  lookup:=CASE WHEN direct IS NOT NULL THEN 'found' WHEN archived IS NOT NULL THEN 'archived' ELSE 'not_found' END;
 END IF;
 WITH candidates AS MATERIALIZED (
  SELECT a.article_code code,r.published_at,mini_social.public_card(a) card,
   CASE WHEN q='' THEN 1 ELSE mini_social.rank(mini_social.search_text(q),mini_social.search_fields(r),r.error_codes,r.alternative_phrases,r.product_id) END score
  FROM mini_social.articles a JOIN mini_social.article_revisions r ON r.id=a.published_revision_id
  WHERE NOT code_only AND a.state='published' AND (pid IS NULL OR r.product_id=pid OR (coalesce((query->>'includeUnclassified')::boolean,false) AND r.product_id IS NULL))
   AND (coalesce(query->>'articleType','')='' OR r.article_type=query->>'articleType')
   AND (mid IS NULL OR r.module_id=mid) AND (tag IS NULL OR EXISTS(SELECT 1 FROM mini_social.revision_tags WHERE revision_id=r.id AND tag_id=tag))
   AND (publisher IS NULL OR r.published_by_user_id=publisher) AND (start_at IS NULL OR r.published_at>=start_at) AND (end_at IS NULL OR r.published_at<end_at)
 ), page AS (
  SELECT * FROM candidates c WHERE score>0 AND (cursor_row.id IS NULL OR (score,published_at,c.code)<(cursor_row.score,cursor_row.published_at,cursor_row.code)) ORDER BY score DESC,published_at DESC,c.code DESC LIMIT size+1
 ) SELECT (SELECT count(*) FROM candidates WHERE score>0),coalesce(jsonb_agg(to_jsonb(page) ORDER BY score DESC,published_at DESC,page.code DESC),'[]') INTO candidate_count,items FROM page;
 IF jsonb_array_length(items)>size THEN
  INSERT INTO mini_social.search_cursors(actor_id,scope,score,published_at,code) VALUES(actor.id,cursor_scope,(items->(size-1)->>'score')::integer,(items->(size-1)->>'published_at')::timestamptz,(items->(size-1)->>'code')::integer) RETURNING id INTO next_token;
 END IF;
 RETURN jsonb_build_object('status',200,'body',jsonb_build_object('query',q,'mode',CASE WHEN code_only THEN 'code' ELSE 'lexical' END,'message',NULL,'codeLookupStatus',lookup,'directArticle',direct,'archivedArticle',archived,'results',(SELECT coalesce(jsonb_agg(v->'card' ORDER BY i),'[]') FROM jsonb_array_elements(items) WITH ORDINALITY AS e(v,i) WHERE i<=size),'totalCandidates',candidate_count,'nextCursor',next_token,'requestId',gen_random_uuid()));
END; $$;

CREATE OR REPLACE FUNCTION public.mini_social_api_read_v1(
    p_method text, p_path text, p_query jsonb DEFAULT '{}', p_body jsonb DEFAULT NULL, p_key text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    actor mini_social.users;
    actor_role text;
    article mini_social.articles;
    revision mini_social.article_revisions;
    receipt mini_social.operation_receipts;
    result jsonb;
    items jsonb;
    total bigint;
    requested_page integer := coalesce((p_query->>'page')::integer,1);
    size integer := coalesce((p_query->>'pageSize')::integer,20);
    pinned boolean := coalesce((p_query->>'pinnedOnly')::boolean,false);
    unpinned boolean := coalesce((p_query->>'unpinnedOnly')::boolean,false);
    q text := coalesce(p_query->>'q','');
    state_filter text := coalesce(p_query->>'state','');
    code integer;
    target_pin boolean;
    fingerprint bytea;
    key_hash bytea;
BEGIN
    actor := mini_social.caller();
    SELECT r.name INTO actor_role FROM mini_social.user_roles ur JOIN mini_social.roles r ON r.id=ur.role_id WHERE ur.user_id=actor.id;
    IF actor_role IS NULL THEN RAISE SQLSTATE 'PT403' USING MESSAGE='access_denied'; END IF;
    IF p_method='POST' AND p_path='auth/logout' THEN
        UPDATE mini_social.supabase_sessions SET revoked_at=now() WHERE id=(auth.jwt()->>'session_id')::uuid;
        RETURN jsonb_build_object('status',204,'body',NULL);
    END IF;
    IF p_method='GET' AND p_path='auth/me' THEN
        RETURN jsonb_build_object('status',200,'body',jsonb_build_object('id',actor.id,'loginName',actor.login_name,
          'displayName',actor.display_name,'role',actor_role,'mustChangePassword',actor.must_change_password));
    END IF;
    IF actor.must_change_password THEN RAISE SQLSTATE 'PT403' USING MESSAGE='password_change_required'; END IF;
    IF p_path LIKE 'admin/%' AND actor_role <> 'Admin' THEN RAISE SQLSTATE 'PT403' USING MESSAGE='access_denied'; END IF;
    IF requested_page<1 OR size<1 OR size>100 OR length(q)>254 OR (pinned AND unpinned) THEN
        RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_article_filters';
    END IF;

    IF p_method='GET' AND p_path='catalog' THEN
        WITH current_revisions AS (
          SELECT r.* FROM mini_social.articles a JOIN mini_social.article_revisions r ON r.id=a.published_revision_id WHERE a.state='published'
        ) SELECT jsonb_build_object(
          'products',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name) ORDER BY p.name),'[]'::jsonb)
            FROM mini_social.products p WHERE p.is_active OR p.id IN (SELECT product_id FROM current_revisions)),
          'modules',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'productId',m.product_id) ORDER BY m.name),'[]'::jsonb)
            FROM mini_social.modules m WHERE m.is_active OR m.id IN (SELECT module_id FROM current_revisions)),
          'tags',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name) ORDER BY t.name),'[]'::jsonb)
            FROM mini_social.tags t WHERE t.is_active OR t.id IN (SELECT rt.tag_id FROM mini_social.revision_tags rt JOIN current_revisions c ON c.id=rt.revision_id)),
          'publishers',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',u.id,'displayName',u.display_name) ORDER BY u.display_name),'[]'::jsonb)
            FROM mini_social.users u WHERE u.id IN (SELECT published_by_user_id FROM current_revisions))
        ) INTO result;
        RETURN jsonb_build_object('status',200,'body',result);
    END IF;

    IF p_method='GET' AND p_path='articles' THEN
        WITH filtered AS (
          SELECT a.* FROM mini_social.articles a JOIN mini_social.article_revisions r ON r.id=a.published_revision_id
          WHERE a.state='published' AND (NOT pinned OR a.pinned_at IS NOT NULL)
            AND (coalesce(p_query->>'productId','')='' OR r.product_id::text=p_query->>'productId'
              OR (coalesce((p_query->>'includeUnclassified')::boolean,false) AND r.product_id IS NULL))
            AND (coalesce(p_query->>'moduleId','')='' OR r.module_id::text=p_query->>'moduleId')
            AND (coalesce(p_query->>'tagId','')='' OR EXISTS(SELECT 1 FROM mini_social.revision_tags rt WHERE rt.revision_id=r.id AND rt.tag_id::text=p_query->>'tagId'))
        ), paged AS (
          SELECT * FROM filtered ORDER BY CASE WHEN pinned THEN pinned_at ELSE last_published_at END DESC, article_code DESC
          LIMIT size OFFSET (requested_page::bigint-1)*size
        ) SELECT (SELECT count(*) FROM filtered),coalesce(jsonb_agg(mini_social.public_card(paged::mini_social.articles)
          ORDER BY CASE WHEN pinned THEN pinned_at ELSE last_published_at END DESC,article_code DESC),'[]'::jsonb)
          INTO total,items FROM paged;
        RETURN jsonb_build_object('status',200,'body',jsonb_build_object('items',items,'total',total,'page',requested_page,'pageSize',size));
    END IF;

    IF p_method='GET' AND p_path ~ '^articles/(by-code/)?[1-9][0-9]*$' THEN
        code := substring(p_path FROM '[0-9]+$')::integer;
        SELECT * INTO article FROM mini_social.articles a WHERE a.article_code=code AND a.has_ever_published AND a.state IN ('published','archived');
        IF article.id IS NULL THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
        IF article.state='archived' THEN
          SELECT mini_social.public_card(a) INTO result FROM mini_social.articles a WHERE a.id=article.replacement_article_id AND a.state='published';
          RETURN jsonb_build_object('status',410,'body',jsonb_build_object('code',code,'state','archived',
            'message','Bài viết đã ngừng áp dụng.','replacement',CASE WHEN result IS NOT NULL THEN jsonb_build_object('code',result->'code','title',result->'title','url',result->'url') END));
        END IF;
        IF EXISTS(SELECT 1 FROM mini_social.revision_attachment_refs ref WHERE ref.revision_id=article.published_revision_id) THEN
          RAISE SQLSTATE 'PT501' USING MESSAGE='attachments_migration_pending';
        END IF;
        SELECT * INTO revision FROM mini_social.article_revisions r WHERE r.id=article.published_revision_id AND r.article_id=article.id;
        result := mini_social.public_card(article) || jsonb_build_object('descriptionDoc',revision.description_doc,
          'resolutionDoc',revision.resolution_doc,'richTextVersion',revision.rich_text_version,
          'errorCodes',revision.error_codes,'alternativePhrases',revision.alternative_phrases,'attachments','[]'::jsonb);
        RETURN jsonb_build_object('status',200,'body',result);
    END IF;

    IF p_method='GET' AND p_path='admin/articles' THEN
        IF coalesce(p_query->>'articleType','') NOT IN ('','news','issue','training') THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_article_type'; END IF;
        IF state_filter NOT IN ('','draft','published','archived') THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_article_filters'; END IF;
        WITH filtered AS (
          SELECT a.article_code AS code,a.state,coalesce(d.title,p.title,'') AS title,
            CASE WHEN d.id IS NOT NULL THEN d.article_type ELSE p.article_type END AS "articleType",a.working_draft_id IS NOT NULL AS "hasDraft",a.pinned_at AS "pinnedAt",
            encode(int8send(a.row_version),'base64') AS "articleVersion"
          FROM mini_social.articles a
          LEFT JOIN mini_social.article_revisions d ON d.id=a.working_draft_id
          LEFT JOIN mini_social.article_revisions p ON p.id=a.published_revision_id
          WHERE (state_filter='' OR a.state=state_filter) AND (NOT pinned OR a.pinned_at IS NOT NULL)
            AND (NOT unpinned OR a.pinned_at IS NULL)
            AND (coalesce(p_query->>'articleType','')='' OR (CASE WHEN d.id IS NOT NULL THEN d.article_type ELSE p.article_type END)=p_query->>'articleType')
            AND (NOT (p_query ? 'hasDraft') OR (a.working_draft_id IS NOT NULL)=(p_query->>'hasDraft')::boolean)
            AND (q='' OR strpos(a.article_code::text,trim(leading '#' from q))>0 OR strpos(lower(coalesce(d.title,p.title,'')),lower(q))>0)
        ), paged AS (SELECT * FROM filtered ORDER BY filtered.code DESC LIMIT size OFFSET (requested_page::bigint-1)*size)
        SELECT (SELECT count(*) FROM filtered),coalesce(jsonb_agg(to_jsonb(paged) ORDER BY paged.code DESC),'[]'::jsonb) INTO total,items FROM paged;
        RETURN jsonb_build_object('status',200,'body',jsonb_build_object('items',items,'total',total,'page',requested_page,'pageSize',size));
    END IF;

    IF p_method='POST' AND p_path ~ '^admin/articles/[1-9][0-9]*/(pin|unpin)$' THEN
        target_pin := right(p_path,6) <> '/unpin';
        code := split_part(p_path,'/',3)::integer;
        IF target_pin AND (p_key IS NULL OR length(p_key) NOT BETWEEN 1 AND 128 OR p_key ~ '[[:space:],]') THEN
            RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_idempotency_key';
        END IF;
        SELECT * INTO article FROM mini_social.articles a WHERE a.article_code=code FOR UPDATE;
        IF article.id IS NULL THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
        IF target_pin THEN
          key_hash := sha256(convert_to(p_key,'UTF8'));
          fingerprint := sha256(convert_to(p_path||coalesce(p_body->>'articleVersion',''),'UTF8'));
          -- Serialize the same key even when two requests target different articles.
          PERFORM pg_advisory_xact_lock(hashtextextended(actor.id::text||'article:pin'||p_key,0));
          DELETE FROM mini_social.operation_receipts WHERE actor_id=actor.id AND scope='article:pin' AND idempotency_key_hash=key_hash AND expires_at<=now();
          SELECT * INTO receipt FROM mini_social.operation_receipts WHERE actor_id=actor.id AND scope='article:pin' AND idempotency_key_hash=key_hash;
          IF receipt.actor_id IS NOT NULL THEN
            IF receipt.request_fingerprint<>fingerprint THEN RAISE SQLSTATE 'PT409' USING MESSAGE='idempotency_conflict'; END IF;
            RETURN jsonb_build_object('status',200,'body',receipt.result_payload);
          END IF;
        END IF;
        IF coalesce(p_body->>'articleVersion','')='' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_article_version'; END IF;
        IF p_body->>'articleVersion' <> encode(int8send(article.row_version),'base64') THEN RAISE SQLSTATE 'PT409' USING MESSAGE='concurrency_conflict'; END IF;
        IF article.state<>'published' THEN RAISE SQLSTATE 'PT409' USING MESSAGE='article_not_published'; END IF;
        UPDATE mini_social.articles SET pinned_at=CASE WHEN target_pin THEN now() END,row_version=row_version+1
          WHERE id=article.id AND (pinned_at IS NOT NULL)<>target_pin RETURNING * INTO article;
        IF NOT FOUND THEN SELECT * INTO article FROM mini_social.articles a WHERE a.article_code=code; END IF;
        result := jsonb_build_object('code',code,'pinnedAt',article.pinned_at,'articleVersion',encode(int8send(article.row_version),'base64'));
        IF target_pin THEN
          INSERT INTO mini_social.operation_receipts(actor_id,scope,idempotency_key_hash,request_fingerprint,resource_id,result_version,expires_at,result_payload)
            VALUES(actor.id,'article:pin',key_hash,fingerprint,article.id,article.row_version,now()+interval '24 hours',result);
        END IF;
        RETURN jsonb_build_object('status',200,'body',result);
    END IF;
    RAISE SQLSTATE 'PT501' USING MESSAGE='migration_pending';
EXCEPTION
    WHEN invalid_text_representation OR numeric_value_out_of_range OR invalid_parameter_value THEN
      RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_request';
END;
$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA mini_social FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.mini_social_api_read_v1(text,text,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated;
COMMIT;
