BEGIN;

-- Validate the v2 allowlist and derive plain text; never trust client contentText.
CREATE FUNCTION mini_social.freeform_text(node jsonb, allowed text[] DEFAULT ARRAY['doc'], depth integer DEFAULT 0)
RETURNS text LANGUAGE plpgsql SET search_path='' AS $$
DECLARE kind text:=node->>'type'; attrs jsonb:=coalesce(node->'attrs','{}'); child jsonb; mark jsonb;
  ma jsonb; permitted text[]; output text:=''; part text;
BEGIN
  IF depth>24 OR jsonb_typeof(node) IS DISTINCT FROM 'object' OR kind IS NULL OR NOT kind=ANY(allowed)
    OR (depth=0 AND octet_length(node::text)>204800)
    OR EXISTS(SELECT 1 FROM jsonb_object_keys(node) k WHERE k NOT IN ('type','attrs','content','marks','text'))
    OR jsonb_typeof(attrs) IS DISTINCT FROM 'object'
  THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;

  IF kind IN ('paragraph','heading') THEN
    IF EXISTS(SELECT 1 FROM jsonb_object_keys(attrs) k WHERE k NOT IN ('textAlign','level','sectionKind'))
      OR (attrs ? 'textAlign' AND (jsonb_typeof(attrs->'textAlign') IS DISTINCT FROM 'string' OR attrs->>'textAlign' NOT IN ('left','center','right','justify')))
      OR (kind='paragraph' AND (attrs ? 'level' OR attrs ? 'sectionKind'))
      OR (kind='heading' AND (jsonb_typeof(attrs->'level') IS DISTINCT FROM 'number' OR attrs->>'level' NOT IN ('1','2','3')))
      OR (attrs ? 'sectionKind' AND attrs->'sectionKind'<>'null'::jsonb AND
        (depth<>1 OR attrs->>'level'<>'1' OR jsonb_typeof(attrs->'sectionKind') IS DISTINCT FROM 'string' OR attrs->>'sectionKind' NOT IN ('description','resolution')))
    THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
  ELSIF kind='orderedList' THEN
    IF EXISTS(SELECT 1 FROM jsonb_object_keys(attrs) k WHERE k NOT IN ('start','type'))
      OR (attrs ? 'start' AND (jsonb_typeof(attrs->'start') IS DISTINCT FROM 'number' OR attrs->>'start' !~ '^[1-9][0-9]{0,8}$'))
      OR (attrs ? 'type' AND attrs->'type'<>'null'::jsonb AND attrs->>'type' NOT IN ('1','a','A','i','I'))
    THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
  ELSIF kind='taskItem' THEN
    IF EXISTS(SELECT 1 FROM jsonb_object_keys(attrs) k WHERE k<>'checked') OR jsonb_typeof(attrs->'checked') IS DISTINCT FROM 'boolean'
    THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
  ELSIF kind='codeBlock' THEN
    IF EXISTS(SELECT 1 FROM jsonb_object_keys(attrs) k WHERE k<>'language')
      OR (attrs ? 'language' AND attrs->'language'<>'null'::jsonb AND (jsonb_typeof(attrs->'language')<>'string' OR length(attrs->>'language')>50))
    THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
  ELSIF kind='labImage' THEN
    IF EXISTS(SELECT 1 FROM jsonb_object_keys(attrs) k WHERE k NOT IN ('attachmentId','alt','src'))
      OR jsonb_typeof(attrs->'attachmentId') IS DISTINCT FROM 'string'
      OR attrs->>'attachmentId' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      OR (attrs ? 'alt' AND (jsonb_typeof(attrs->'alt') IS DISTINCT FROM 'string' OR length(attrs->>'alt')>500))
      OR (attrs ? 'src' AND attrs->>'src' IS DISTINCT FROM '' AND attrs->>'src' IS DISTINCT FROM ('/api/v1/files/'||(attrs->>'attachmentId')||'/content'))
    THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_image_reference'; END IF;
  ELSIF attrs<>'{}' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;

  IF node ? 'marks' THEN
    IF kind NOT IN ('text','hardBreak') OR jsonb_typeof(node->'marks') IS DISTINCT FROM 'array'
    THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
    FOR mark IN SELECT value FROM jsonb_array_elements(node->'marks') LOOP
      IF jsonb_typeof(mark) IS DISTINCT FROM 'object' OR mark->>'type' IS NULL
        OR EXISTS(SELECT 1 FROM jsonb_object_keys(mark) k WHERE k NOT IN ('type','attrs'))
      THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
      ma:=coalesce(mark->'attrs','{}');
      IF jsonb_typeof(ma) IS DISTINCT FROM 'object' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
      IF mark->>'type'='labStyle' THEN
        IF EXISTS(SELECT 1 FROM jsonb_object_keys(ma) k WHERE k NOT IN ('size','family','color'))
          OR (ma ? 'size' AND (jsonb_typeof(ma->'size') IS DISTINCT FROM 'string' OR ma->>'size' NOT IN ('small','normal','large','extra-large')))
          OR (ma ? 'family' AND (jsonb_typeof(ma->'family') IS DISTINCT FROM 'string' OR ma->>'family' NOT IN ('sans','serif','mono')))
          OR (ma ? 'color' AND (jsonb_typeof(ma->'color') IS DISTINCT FROM 'string' OR ma->>'color' NOT IN ('default','red','green','amber','purple')))
        THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
      ELSIF mark->>'type' IN ('bold','italic','underline','strike','code','link') THEN
        -- Reuse the existing URI/standard mark allowlist.
        PERFORM mini_social.doc_text(jsonb_build_object('type','text','text','x','marks',jsonb_build_array(mark)), ARRAY['text']);
      ELSE RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
    END LOOP;
  END IF;
  IF kind='text' THEN
    IF node ? 'content' OR jsonb_typeof(node->'text') IS DISTINCT FROM 'string' OR node->>'text'=''
    THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
    RETURN node->>'text';
  END IF;
  IF node ? 'text' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
  IF kind IN ('hardBreak','horizontalRule','labImage') THEN
    IF node ? 'content' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
    RETURN CASE WHEN kind='hardBreak' THEN E'\n' ELSE '' END;
  END IF;
  IF NOT node ? 'content' AND kind IN ('paragraph','heading','codeBlock') THEN RETURN ''; END IF;
  IF jsonb_typeof(node->'content') IS DISTINCT FROM 'array' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
  permitted:=CASE
    WHEN kind IN ('paragraph','heading') THEN ARRAY['text','hardBreak']
    WHEN kind='codeBlock' THEN ARRAY['text']
    WHEN kind IN ('bulletList','orderedList') THEN ARRAY['listItem']
    WHEN kind='taskList' THEN ARRAY['taskItem']
    ELSE ARRAY['paragraph','heading','bulletList','orderedList','taskList','blockquote','codeBlock','horizontalRule','labImage'] END;
  IF kind IN ('bulletList','orderedList','taskList','listItem','taskItem','blockquote') AND jsonb_array_length(node->'content')=0
    OR (kind IN ('listItem','taskItem') AND node->'content'->0->>'type' IS DISTINCT FROM 'paragraph')
  THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
  FOR child IN SELECT value FROM jsonb_array_elements(node->'content') LOOP
    part:=mini_social.freeform_text(child, permitted, depth+1);
    output:=output||CASE WHEN output<>'' AND kind NOT IN ('paragraph','heading','codeBlock') THEN E'\n' ELSE '' END||part;
  END LOOP;
  RETURN output;
END; $$;

CREATE FUNCTION mini_social.freeform_sections(document jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE node jsonb; active text; counts jsonb:='{"description":0,"resolution":0}';
  parts jsonb:='{"description":"","resolution":""}'; value text;
BEGIN
  PERFORM mini_social.freeform_text(document);
  FOR node IN SELECT v FROM jsonb_array_elements(document->'content') v LOOP
    IF node->>'type'='heading' AND node->'attrs'->>'level'='1' THEN
      active:=node->'attrs'->>'sectionKind';
      IF active IN ('description','resolution') THEN
        counts:=jsonb_set(counts,ARRAY[active],to_jsonb((counts->>active)::integer+1));
      END IF;
    ELSIF active IN ('description','resolution') THEN
      value:=mini_social.freeform_text(node,ARRAY[node->>'type'],1);
      parts:=jsonb_set(parts,ARRAY[active],to_jsonb((parts->>active)||E'\n'||value));
    END IF;
  END LOOP;
  RETURN jsonb_build_object('counts',counts,'description',trim(parts->>'description',E' \t\n\r'),'resolution',trim(parts->>'resolution',E' \t\n\r'));
END; $$;

-- Authoring and revision serializers are replaced below; their existing version,
-- idempotency, metadata, roles and file checks are preserved.

CREATE OR REPLACE FUNCTION mini_social.revision_json(r mini_social.article_revisions) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('id',r.id,'revisionId',r.id,'revisionNumber',r.revision_number,'draftVersion',mini_social.version(r.row_version),
 'articleFormat',r.article_format,'contentDoc',r.content_doc,'contentText',r.content_text,'title',r.title,'descriptionDoc',r.description_doc,'resolutionDoc',r.resolution_doc,'richTextVersion',r.rich_text_version,
 'publishedAt',r.published_at,'publishedByDisplayName',(SELECT display_name FROM mini_social.users WHERE id=r.published_by_user_id),
 'updatedAt',r.updated_at,'updatedByDisplayName',(SELECT display_name FROM mini_social.users WHERE id=r.updated_by_user_id),
 'restoredFromRevisionNumber',(SELECT revision_number FROM mini_social.article_revisions WHERE id=r.restored_from_revision_id),
 'metadata',jsonb_build_object('productId',r.product_id,'moduleId',r.module_id,'appliedVersions',r.applied_versions,'errorCodes',r.error_codes,'alternativePhrases',r.alternative_phrases,
 'tagIds',coalesce((SELECT jsonb_agg(tag_id) FROM mini_social.revision_tags WHERE revision_id=r.id),'[]')),
 'attachmentRefs',coalesce((SELECT jsonb_agg(jsonb_build_object('attachmentId',ref.attachment_id,'section',ref.section,'position',ref.position,'caption',ref.caption,'name',f.original_name,'mime',f.detected_mime) ORDER BY ref.section,ref.position)
 FROM mini_social.revision_attachment_refs ref JOIN mini_social.attachments f ON f.id=ref.attachment_id WHERE ref.revision_id=r.id),'[]'));
$$;

CREATE OR REPLACE FUNCTION mini_social.authoring(method text,path text,query jsonb,body jsonb,key text,actor mini_social.users) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE a mini_social.articles; d mini_social.article_revisions; src mini_social.article_revisions; ref jsonb; meta jsonb;
 result jsonb; saved mini_social.operation_receipts; receipt_scope text; kh bytea; fp bytea; code integer; rid uuid; blank jsonb:='{"type":"doc","content":[{"type":"paragraph"}]}';
 fmt text; doc jsonb; plain text; sections jsonb; image jsonb; dt text; rt text; tags uuid[]; errors text[]; phrases text[]; pid uuid; mid uuid; replacement uuid; n integer; total bigint; items jsonb;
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
  INSERT INTO mini_social.articles(id,state,created_by_user_id) VALUES(gen_random_uuid(),'draft',actor.id) RETURNING * INTO a;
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
   INSERT INTO mini_social.article_revisions(id,article_id,state,title,description_doc,resolution_doc,description_text,resolution_text,product_id,module_id,applied_versions,error_codes,alternative_phrases,article_format,rich_text_version,content_doc,content_text,restored_from_revision_id,updated_at,updated_by_user_id)
    VALUES(gen_random_uuid(),a.id,'working',coalesce(src.title,''),coalesce(src.description_doc,blank),coalesce(src.resolution_doc,blank),coalesce(src.description_text,''),coalesce(src.resolution_text,''),src.product_id,src.module_id,src.applied_versions,coalesce(src.error_codes,'{}'),coalesce(src.alternative_phrases,'{}'),coalesce(src.article_format,'structured'),coalesce(src.rich_text_version,1),src.content_doc,coalesce(src.content_text,''),CASE WHEN path NOT LIKE '%/from-current' THEN src.id END,now(),actor.id) RETURNING * INTO d;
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
      FOR image IN SELECT DISTINCT value FROM jsonb_path_query(doc, '$.** ? (@.type == "labImage")') AS images(value) LOOP
        IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(body->'attachmentRefs') AS refs(value) WHERE refs.value->>'attachmentId'=image->'attrs'->>'attachmentId')
          OR NOT EXISTS(SELECT 1 FROM mini_social.attachments f WHERE f.id=(image->'attrs'->>'attachmentId')::uuid AND f.article_id=a.id AND f.status='ready' AND f.detected_mime IN ('image/png','image/jpeg','image/webp'))
        THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_image_reference'; END IF;
      END LOOP;
    END IF;
    UPDATE mini_social.article_revisions SET article_format=fmt,rich_text_version=CASE WHEN fmt='freeform' THEN 2 ELSE 1 END,content_doc=doc,content_text=plain,
      title=trim(body->>'title'),description_doc=CASE WHEN fmt='freeform' THEN blank ELSE body->'descriptionDoc' END,resolution_doc=CASE WHEN fmt='freeform' THEN blank ELSE body->'resolutionDoc' END,description_text=dt,resolution_text=rt,product_id=pid,module_id=mid,applied_versions=nullif(trim(meta->>'appliedVersions'),''),error_codes=errors,alternative_phrases=phrases,updated_at=now(),updated_by_user_id=actor.id,row_version=row_version+1 WHERE id=d.id;
    DELETE FROM mini_social.revision_tags WHERE revision_id=d.id;
    INSERT INTO mini_social.revision_tags SELECT d.id,unnest(tags);
    DELETE FROM mini_social.revision_attachment_refs WHERE revision_id=d.id;
    INSERT INTO mini_social.revision_attachment_refs SELECT a.id,d.id,(value->>'attachmentId')::uuid,value->>'section',(value->>'position')::integer,value->>'caption' FROM jsonb_array_elements(body->'attachmentRefs');
    UPDATE mini_social.articles SET row_version=row_version+1 WHERE id=a.id RETURNING * INTO a;
   ELSE
    IF coalesce((body->>'confirmVerified')::boolean,false)<>true OR (a.state='archived' AND NOT coalesce((body->>'confirmRestore')::boolean,false)) THEN RAISE SQLSTATE 'PT422' USING MESSAGE='confirmation_required'; END IF;
    IF d.article_format='freeform' THEN
      sections:=mini_social.freeform_sections(d.content_doc);
      IF sections->'counts'->>'description'<>'1' OR sections->'counts'->>'resolution'<>'1'
        OR sections->>'description'='' OR sections->>'resolution'=''
      THEN RAISE SQLSTATE 'PT422' USING MESSAGE='freeform_sections_required'; END IF;
    END IF;
    IF length(trim(d.title)) NOT BETWEEN 1 AND 200 OR trim(d.description_text)='' OR trim(d.resolution_text)='' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='content_required'; END IF;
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


REVOKE ALL ON ALL FUNCTIONS IN SCHEMA mini_social FROM PUBLIC,anon,authenticated;
COMMIT;
