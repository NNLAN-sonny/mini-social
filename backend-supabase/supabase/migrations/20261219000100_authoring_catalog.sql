-- Additive compatibility API. Existing published revisions are never rewritten.
ALTER FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) RENAME TO mini_social_api_read_v1;
REVOKE ALL ON FUNCTION public.mini_social_api_read_v1(text,text,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION mini_social.version(v bigint) RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT encode(int8send(v),'base64');
$$;
CREATE FUNCTION mini_social.expect_version(actual bigint, expected text) RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF coalesce(expected,'')='' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='missing_row_version'; END IF;
 IF mini_social.version(actual)<>expected THEN RAISE SQLSTATE 'PT409' USING MESSAGE='concurrency_conflict'; END IF;
END; $$;

CREATE FUNCTION mini_social.normalized(value text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT lower(regexp_replace(trim(value),'[[:space:]]+',' ','g'));
$$;

CREATE FUNCTION mini_social.doc_text(node jsonb, allowed text[] DEFAULT ARRAY['doc'], depth integer DEFAULT 0)
RETURNS text LANGUAGE plpgsql SET search_path='' AS $$
DECLARE kind text:=node->>'type'; child jsonb; mark jsonb; attr jsonb; output text:=''; part text; permitted text[];
BEGIN
 IF depth>24 OR jsonb_typeof(node)<>'object' OR kind IS NULL OR NOT kind=ANY(allowed)
 OR octet_length(node::text)>204800 OR EXISTS(SELECT 1 FROM jsonb_object_keys(node) k WHERE k NOT IN ('type','attrs','content','marks','text')) THEN
 RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
 attr:=coalesce(node->'attrs','{}');
 IF jsonb_typeof(attr)<>'object' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
 IF kind='heading' THEN
   IF attr->>'level' NOT IN ('2','3') OR NOT attr ? 'level' OR EXISTS(SELECT 1 FROM jsonb_object_keys(attr) k WHERE k<>'level') THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
 ELSIF kind='orderedList' THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(attr) k WHERE k NOT IN ('start','type')) OR (attr ? 'start' AND ((attr->>'start') !~ '^[1-9][0-9]*$'))
     OR (attr->>'type' IS NOT NULL AND attr->>'type' NOT IN ('1','a','A','i','I')) THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
 ELSIF attr<>'{}' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
 IF node ? 'marks' THEN
  IF kind NOT IN ('text','hardBreak') OR jsonb_typeof(node->'marks')<>'array' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
  FOR mark IN SELECT value FROM jsonb_array_elements(node->'marks') LOOP
   IF jsonb_typeof(mark)<>'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(mark) k WHERE k NOT IN ('type','attrs')) THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
   IF mark->>'type' IN ('bold','italic','underline','strike','code') THEN
    IF coalesce(mark->'attrs','{}')<>'{}' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
   ELSIF mark->>'type'='textSize' THEN
    IF mark->'attrs'->>'size' NOT IN ('normal','small','large') OR (mark->'attrs'-'size')<>'{}' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
   ELSIF mark->>'type'='link' THEN
    attr:=mark->'attrs';
    IF jsonb_typeof(attr)<>'object' OR coalesce(attr->>'href','') !~ '^(https?://[^/[:space:]]+|mailto:[^[:space:]]+)' OR length(attr->>'href')>2048
      OR attr->>'href' ~ '[[:cntrl:]\\]' OR attr->>'href' ~* '%0[ad]' OR (attr->>'target' IS NOT NULL AND attr->>'target' NOT IN ('_blank','_self'))
      OR (attr->>'rel' IS NOT NULL AND attr->>'rel' NOT IN ('noopener noreferrer','noreferrer noopener','noopener','noreferrer'))
      OR attr->>'class' IS NOT NULL OR length(coalesce(attr->>'title',''))>200
      OR EXISTS(SELECT 1 FROM jsonb_object_keys(attr) k WHERE k NOT IN ('href','target','rel','class','title')) THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
   ELSE RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
  END LOOP;
 END IF;
 IF kind='text' THEN
  IF node ? 'content' OR jsonb_typeof(node->'text')<>'string' OR coalesce(node->>'text','')='' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
  RETURN node->>'text';
 END IF;
 IF node ? 'text' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
 IF NOT node ? 'content' THEN
  IF kind IN ('paragraph','heading','hardBreak') THEN RETURN CASE WHEN kind='hardBreak' THEN E'\n' ELSE '' END; END IF;
  RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document';
 END IF;
 IF jsonb_typeof(node->'content')<>'array' OR kind='hardBreak' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
 permitted:=CASE WHEN kind IN ('doc','listItem') THEN ARRAY['paragraph','heading','bulletList','orderedList'] WHEN kind IN ('paragraph','heading') THEN ARRAY['text','hardBreak'] ELSE ARRAY['listItem'] END;
 IF kind IN ('doc','listItem','bulletList','orderedList') AND jsonb_array_length(node->'content')=0 THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
 IF kind='listItem' AND node->'content'->0->>'type'<>'paragraph' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
 FOR child IN SELECT value FROM jsonb_array_elements(node->'content') LOOP
  part:=mini_social.doc_text(child,permitted,depth+1);
  output:=output||CASE WHEN output<>'' AND kind NOT IN ('paragraph','heading') THEN E'\n' ELSE '' END||part;
 END LOOP;
 RETURN output;
END; $$;

CREATE FUNCTION mini_social.revision_json(r mini_social.article_revisions) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('id',r.id,'revisionId',r.id,'revisionNumber',r.revision_number,'draftVersion',mini_social.version(r.row_version),
 'title',r.title,'descriptionDoc',r.description_doc,'resolutionDoc',r.resolution_doc,'richTextVersion',r.rich_text_version,
 'publishedAt',r.published_at,'publishedByDisplayName',(SELECT display_name FROM mini_social.users WHERE id=r.published_by_user_id),
 'updatedAt',r.updated_at,'updatedByDisplayName',(SELECT display_name FROM mini_social.users WHERE id=r.updated_by_user_id),
 'restoredFromRevisionNumber',(SELECT revision_number FROM mini_social.article_revisions WHERE id=r.restored_from_revision_id),
 'metadata',jsonb_build_object('productId',r.product_id,'moduleId',r.module_id,'appliedVersions',r.applied_versions,'errorCodes',r.error_codes,'alternativePhrases',r.alternative_phrases,
 'tagIds',coalesce((SELECT jsonb_agg(tag_id) FROM mini_social.revision_tags WHERE revision_id=r.id),'[]')),
 'attachmentRefs',coalesce((SELECT jsonb_agg(jsonb_build_object('attachmentId',ref.attachment_id,'section',ref.section,'position',ref.position,'caption',ref.caption,'name',f.original_name,'mime',f.detected_mime) ORDER BY ref.section,ref.position)
 FROM mini_social.revision_attachment_refs ref JOIN mini_social.attachments f ON f.id=ref.attachment_id WHERE ref.revision_id=r.id),'[]'));
$$;
CREATE FUNCTION mini_social.editor_json(a mini_social.articles) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('code',a.article_code,'state',a.state,'articleVersion',mini_social.version(a.row_version),
 'createdByDisplayName',(SELECT display_name FROM mini_social.users WHERE id=a.created_by_user_id),
 'hasEverPublished',a.has_ever_published,'lastPublishedAt',a.last_published_at,'currentPublishedRevisionId',a.published_revision_id,
 'publishedByDisplayName',(SELECT u.display_name FROM mini_social.article_revisions r JOIN mini_social.users u ON u.id=r.published_by_user_id WHERE r.id=a.published_revision_id),
 'currentPublicSummary',CASE WHEN a.published_revision_id IS NOT NULL THEN mini_social.public_card(a) END,
 'draft',(SELECT mini_social.revision_json(r) FROM mini_social.article_revisions r WHERE r.id=a.working_draft_id));
$$;

CREATE FUNCTION mini_social.authoring(method text,path text,query jsonb,body jsonb,key text,actor mini_social.users) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE a mini_social.articles; d mini_social.article_revisions; src mini_social.article_revisions; ref jsonb; meta jsonb;
 result jsonb; saved mini_social.operation_receipts; receipt_scope text; kh bytea; fp bytea; code integer; rid uuid; blank jsonb:='{"type":"doc","content":[{"type":"paragraph"}]}';
 dt text; rt text; tags uuid[]; errors text[]; phrases text[]; pid uuid; mid uuid; replacement uuid; n integer; total bigint; items jsonb;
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
  IF length(coalesce(body->>'title',''))>200 THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_title'; END IF;
  INSERT INTO mini_social.articles(id,state,created_by_user_id) VALUES(gen_random_uuid(),'draft',actor.id) RETURNING * INTO a;
  INSERT INTO mini_social.article_revisions(id,article_id,state,title,description_doc,resolution_doc,updated_at,updated_by_user_id)
   VALUES(gen_random_uuid(),a.id,'working',trim(coalesce(body->>'title','')),blank,blank,now(),actor.id) RETURNING * INTO d;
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
   INSERT INTO mini_social.article_revisions(id,article_id,state,title,description_doc,resolution_doc,description_text,resolution_text,product_id,module_id,applied_versions,error_codes,alternative_phrases,restored_from_revision_id,updated_at,updated_by_user_id)
    VALUES(gen_random_uuid(),a.id,'working',coalesce(src.title,''),coalesce(src.description_doc,blank),coalesce(src.resolution_doc,blank),coalesce(src.description_text,''),coalesce(src.resolution_text,''),src.product_id,src.module_id,src.applied_versions,coalesce(src.error_codes,'{}'),coalesce(src.alternative_phrases,'{}'),CASE WHEN path NOT LIKE '%/from-current' THEN src.id END,now(),actor.id) RETURNING * INTO d;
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
    IF coalesce(body->>'richTextVersion','')<>'1' OR jsonb_typeof(body->'title')<>'string' OR length(body->>'title')>200 THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_content'; END IF;
    dt:=mini_social.doc_text(body->'descriptionDoc'); rt:=mini_social.doc_text(body->'resolutionDoc'); meta:=body->'metadata';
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
     IF NOT FOUND OR ref->>'section' NOT IN ('description','resolution') OR coalesce(ref->>'position','') !~ '^[0-9]+$' OR length(coalesce(ref->>'caption',''))>500 THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_attachment_refs'; END IF;
    END LOOP;
    IF (SELECT count(DISTINCT value->>'attachmentId') FROM jsonb_array_elements(body->'attachmentRefs'))>20 OR (SELECT coalesce(sum(byte_size),0) FROM mini_social.attachments WHERE id IN (SELECT (value->>'attachmentId')::uuid FROM jsonb_array_elements(body->'attachmentRefs')))>104857600 THEN RAISE SQLSTATE 'PT422' USING MESSAGE='attachment_quota'; END IF;
    UPDATE mini_social.article_revisions SET title=trim(body->>'title'),description_doc=body->'descriptionDoc',resolution_doc=body->'resolutionDoc',description_text=dt,resolution_text=rt,product_id=pid,module_id=mid,applied_versions=nullif(trim(meta->>'appliedVersions'),''),error_codes=errors,alternative_phrases=phrases,updated_at=now(),updated_by_user_id=actor.id,row_version=row_version+1 WHERE id=d.id;
    DELETE FROM mini_social.revision_tags WHERE revision_id=d.id;
    INSERT INTO mini_social.revision_tags SELECT d.id,unnest(tags);
    DELETE FROM mini_social.revision_attachment_refs WHERE revision_id=d.id;
    INSERT INTO mini_social.revision_attachment_refs SELECT a.id,d.id,(value->>'attachmentId')::uuid,value->>'section',(value->>'position')::integer,value->>'caption' FROM jsonb_array_elements(body->'attachmentRefs');
    UPDATE mini_social.articles SET row_version=row_version+1 WHERE id=a.id RETURNING * INTO a;
   ELSE
    IF coalesce((body->>'confirmVerified')::boolean,false)<>true OR (a.state='archived' AND NOT coalesce((body->>'confirmRestore')::boolean,false)) THEN RAISE SQLSTATE 'PT422' USING MESSAGE='confirmation_required'; END IF;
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

CREATE FUNCTION mini_social.catalog_api(method text,path text,query jsonb,body jsonb,actor mini_social.users) RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE kind text; tab text; target uuid; current_row jsonb; output jsonb; items jsonb; total bigint; name text; source text; expansion text; pid uuid; rv bigint; page integer:=coalesce((query->>'page')::integer,1); size integer:=coalesce((query->>'pageSize')::integer,20);
BEGIN
 IF path !~ '^admin/(catalog/(products|modules|tags)|search-aliases)(/[0-9a-f-]+)?$' THEN RETURN NULL; END IF;
 kind:=CASE WHEN path LIKE 'admin/search-aliases%' THEN 'search_aliases' ELSE split_part(path,'/',3) END;
 tab:=kind;
 target:=CASE WHEN kind='search_aliases' THEN nullif(split_part(path,'/',3),'')::uuid ELSE nullif(split_part(path,'/',4),'')::uuid END;
 IF page<1 OR size NOT BETWEEN 1 AND 100 OR length(coalesce(query->>'q',''))>300 THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_filters'; END IF;
 IF method='GET' AND target IS NULL THEN
  EXECUTE format($q$SELECT count(*),coalesce(jsonb_agg(value ORDER BY value->>'name',value->>'id'),'[]') FROM (SELECT jsonb_build_object('id',id,'name',to_jsonb(t)->'name','rowVersion',mini_social.version(row_version),'productId',to_jsonb(t)->'product_id','sourcePhrase',to_jsonb(t)->'source_phrase','expansionPhrase',to_jsonb(t)->'expansion_phrase','isActive',is_active) value FROM mini_social.%I t WHERE ($1 OR is_active) AND ($2='' OR strpos(lower(coalesce(to_jsonb(t)->>'name','')||' '||coalesce(to_jsonb(t)->>'source_phrase','')||' '||coalesce(to_jsonb(t)->>'expansion_phrase','')),lower($2))>0) AND ($3 IS NULL OR to_jsonb(t)->>'product_id'=$3)) x$q$,tab) INTO total,items USING coalesce((query->>'includeInactive')::boolean,false),coalesce(query->>'q',''),query->>'productId';
  RETURN jsonb_build_object('status',200,'body',jsonb_build_object('items',(SELECT coalesce(jsonb_agg(v),'[]') FROM (SELECT value v FROM jsonb_array_elements(items) LIMIT size OFFSET (page::bigint-1)*size) p),'total',total,'page',page,'pageSize',size));
 END IF;
 IF target IS NOT NULL THEN
  EXECUTE format('SELECT to_jsonb(t) FROM mini_social.%I t WHERE id=$1 FOR UPDATE',tab) INTO current_row USING target;
  IF current_row IS NULL THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
  PERFORM mini_social.expect_version((current_row->>'row_version')::bigint,body->>'rowVersion');
 END IF;
 IF method NOT IN ('POST','PATCH') OR (method='PATCH' AND target IS NULL) OR (method='POST' AND target IS NOT NULL) THEN RETURN NULL; END IF;
 IF kind='search_aliases' THEN
  source:=trim(body->>'sourcePhrase'); expansion:=trim(body->>'expansionPhrase');
  IF coalesce(length(source),0) NOT BETWEEN 1 AND 200 OR coalesce(length(expansion),0) NOT BETWEEN 1 AND 200 THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_alias'; END IF;
  pid:=CASE WHEN method='POST' THEN (body->>'productId')::uuid ELSE (current_row->>'product_id')::uuid END;
  IF pid IS NOT NULL AND NOT EXISTS(SELECT 1 FROM mini_social.products WHERE id=pid) THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_product'; END IF;
  IF method='POST' THEN
   INSERT INTO mini_social.search_aliases(id,product_id,source_phrase,normalized_source,expansion_phrase,normalized_expansion,updated_by_user_id) VALUES(gen_random_uuid(),pid,source,mini_social.normalized(source),expansion,mini_social.normalized(expansion),actor.id) RETURNING to_jsonb(search_aliases.*) INTO output;
  ELSE
   UPDATE mini_social.search_aliases SET source_phrase=source,normalized_source=mini_social.normalized(source),expansion_phrase=expansion,normalized_expansion=mini_social.normalized(expansion),is_active=(body->>'isActive')::boolean,updated_at=now(),updated_by_user_id=actor.id,row_version=row_version+1 WHERE id=target RETURNING to_jsonb(search_aliases.*) INTO output;
  END IF;
 ELSE
  name:=trim(body->>'name');
  IF coalesce(length(name),0) NOT BETWEEN 1 AND 100 THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_name'; END IF;
  IF method='POST' THEN
   IF kind='modules' THEN
    pid:=(body->>'productId')::uuid;
    IF NOT EXISTS(SELECT 1 FROM mini_social.products WHERE id=pid AND is_active) THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_product'; END IF;
    INSERT INTO mini_social.modules(id,product_id,name,normalized_name) VALUES(gen_random_uuid(),pid,name,mini_social.normalized(name)) RETURNING to_jsonb(modules.*) INTO output;
   ELSE
    EXECUTE format('INSERT INTO mini_social.%I(id,name,normalized_name) VALUES(gen_random_uuid(),$1,$2) RETURNING to_jsonb(%I.*)',tab,tab) INTO output USING name,mini_social.normalized(name);
   END IF;
  ELSE
   IF body ? 'productId' AND body->>'productId' IS DISTINCT FROM current_row->>'product_id' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='scope_immutable'; END IF;
   EXECUTE format('UPDATE mini_social.%I SET name=$1,normalized_name=$2,is_active=$3,row_version=row_version+1 WHERE id=$4 RETURNING to_jsonb(%I.*)',tab,tab) INTO output USING name,mini_social.normalized(name),(body->>'isActive')::boolean,target;
  END IF;
 END IF;
 RETURN jsonb_build_object('status',CASE WHEN method='POST' THEN 201 ELSE 200 END,'body',jsonb_build_object('id',output->'id','name',output->'name','isActive',output->'is_active','productId',output->'product_id','sourcePhrase',output->'source_phrase','expansionPhrase',output->'expansion_phrase','rowVersion',mini_social.version((output->>'row_version')::bigint)));
END; $$;

CREATE FUNCTION public.mini_social_api(p_method text,p_path text,p_query jsonb DEFAULT '{}',p_body jsonb DEFAULT NULL,p_key text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor mini_social.users; result jsonb;
BEGIN
 actor:=mini_social.caller();
 IF actor.must_change_password AND p_path NOT IN ('auth/me','auth/logout','auth/change-password') THEN RAISE SQLSTATE 'PT403' USING MESSAGE='password_change_required'; END IF;
 IF p_path LIKE 'admin/%' THEN
  IF NOT EXISTS(SELECT 1 FROM mini_social.user_roles ur JOIN mini_social.roles r ON r.id=ur.role_id WHERE ur.user_id=actor.id AND r.name='Admin') THEN RAISE SQLSTATE 'PT403' USING MESSAGE='access_denied'; END IF;
  result:=mini_social.catalog_api(p_method,p_path,p_query,p_body,actor);
  IF result IS NOT NULL THEN RETURN result; END IF;
  IF p_path<>'admin/articles' OR p_method<>'GET' THEN result:=mini_social.authoring(p_method,p_path,p_query,p_body,p_key,actor); END IF;
  IF result IS NOT NULL THEN RETURN result; END IF;
 END IF;
 RETURN public.mini_social_api_read_v1(p_method,p_path,p_query,p_body,p_key);
EXCEPTION
 WHEN unique_violation THEN RAISE SQLSTATE 'PT409' USING MESSAGE='already_exists';
 WHEN foreign_key_violation OR check_violation OR not_null_violation OR invalid_text_representation OR numeric_value_out_of_range OR invalid_parameter_value THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_request';
END; $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA mini_social FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) TO authenticated;
