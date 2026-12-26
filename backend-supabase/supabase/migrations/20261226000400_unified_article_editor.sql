BEGIN;
CREATE OR REPLACE FUNCTION mini_social.doc_text(node jsonb, allowed text[] DEFAULT ARRAY['doc'], depth integer DEFAULT 0)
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
    IF mark->'attrs'->>'size' NOT IN ('normal','small','large') OR ((mark->'attrs')-'size')<>'{}' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_document'; END IF;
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


-- Preserve legacy text-size formatting when moving to the common Tiptap schema.
CREATE FUNCTION mini_social.convert_legacy_node(node jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE result jsonb:=node; children jsonb; marks jsonb;
BEGIN
 IF node ? 'content' THEN
   SELECT coalesce(jsonb_agg(mini_social.convert_legacy_node(value) ORDER BY ord),'[]') INTO children
   FROM jsonb_array_elements(node->'content') WITH ORDINALITY AS c(value,ord);
   result:=jsonb_set(result,'{content}',children);
 END IF;
 IF node ? 'marks' THEN
   SELECT coalesce(jsonb_agg(CASE WHEN value->>'type'='textSize' THEN
     jsonb_build_object('type','labStyle','attrs',jsonb_build_object('size',value->'attrs'->>'size','family','sans','color','default'))
     ELSE value END ORDER BY ord),'[]') INTO marks FROM jsonb_array_elements(node->'marks') WITH ORDINALITY AS m(value,ord);
   result:=jsonb_set(result,'{marks}',marks);
 END IF;
 RETURN result;
END; $$;

CREATE FUNCTION mini_social.convert_working_revision(revision uuid) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE r mini_social.article_revisions; document jsonb; blocks jsonb:='[]'; section_name text; section_doc jsonb; ref record;
BEGIN
 SELECT * INTO r FROM mini_social.article_revisions WHERE id=revision AND state='working' FOR UPDATE;
 IF r.id IS NULL THEN RAISE SQLSTATE 'PT409' USING MESSAGE='concurrency_conflict'; END IF;
 IF r.article_format='freeform' THEN RETURN; END IF;
 FOREACH section_name IN ARRAY ARRAY['description','resolution'] LOOP
   section_doc:=CASE WHEN section_name='description' THEN r.description_doc ELSE r.resolution_doc END;
   blocks:=blocks||jsonb_build_array(jsonb_build_object('type','heading','attrs',jsonb_build_object('level',1,'sectionKind',section_name),
     'content',jsonb_build_array(jsonb_build_object('type','text','text',CASE WHEN section_name='description' THEN 'Mô tả lỗi' ELSE 'Phương án xử lý' END))))
     ||coalesce(mini_social.convert_legacy_node(section_doc)->'content','[]');
   FOR ref IN SELECT f.*,a.caption FROM mini_social.revision_attachment_refs a JOIN mini_social.attachments f ON f.id=a.attachment_id
     WHERE a.revision_id=r.id AND a.section=section_name ORDER BY a.position,a.attachment_id LOOP
     blocks:=blocks||jsonb_build_array(jsonb_build_object('type',CASE WHEN ref.detected_mime IN ('image/png','image/jpeg','image/webp') THEN 'labImage' ELSE 'labFile' END,
       'attrs',jsonb_build_object('attachmentId',ref.id,'alt',ref.original_name,'src','','textAlign','left')));
     IF coalesce(ref.caption,'')<>'' THEN blocks:=blocks||jsonb_build_array(jsonb_build_object('type','paragraph','content',jsonb_build_array(jsonb_build_object('type','text','text',ref.caption)))); END IF;
   END LOOP;
 END LOOP;
 document:=jsonb_build_object('type','doc','content',blocks);
 UPDATE mini_social.article_revisions SET article_format='freeform',rich_text_version=2,content_doc=document,
   content_text=mini_social.freeform_text(document),row_version=row_version+1 WHERE id=r.id;
END; $$;

ALTER FUNCTION mini_social.authoring(text,text,jsonb,jsonb,text,mini_social.users) RENAME TO authoring_legacy_compat;
CREATE FUNCTION mini_social.authoring(method text,path text,query jsonb,body jsonb,key text,actor mini_social.users) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE a mini_social.articles; d mini_social.article_revisions; result jsonb;
BEGIN
 IF method='POST' AND path ~ '^admin/articles/[1-9][0-9]*/draft/convert$' THEN
   SELECT * INTO a FROM mini_social.articles WHERE article_code=split_part(path,'/',3)::integer FOR UPDATE;
   IF a.id IS NULL THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
   PERFORM mini_social.expect_version(a.row_version,body->>'articleVersion');
   SELECT * INTO d FROM mini_social.article_revisions WHERE id=a.working_draft_id FOR UPDATE;
   IF d.id IS NULL OR coalesce(body->>'draftId','')<>d.id::text THEN RAISE SQLSTATE 'PT409' USING MESSAGE='concurrency_conflict'; END IF;
   PERFORM mini_social.expect_version(d.row_version,body->>'draftVersion');
   PERFORM mini_social.convert_working_revision(d.id);
   UPDATE mini_social.articles SET row_version=row_version+1 WHERE id=a.id RETURNING * INTO a;
   RETURN jsonb_build_object('status',200,'body',mini_social.editor_json(a));
 END IF;
 result:=mini_social.authoring_legacy_compat(method,path,query,body,key,actor);
 IF method='POST' AND path ~ '^admin/articles/[1-9][0-9]*/draft/(from-current|from-revision/[0-9a-f-]+)$' THEN
   SELECT * INTO a FROM mini_social.articles WHERE article_code=split_part(path,'/',3)::integer FOR UPDATE;
   PERFORM mini_social.convert_working_revision(a.working_draft_id);
   RETURN jsonb_build_object('status',200,'body',mini_social.editor_json(a));
 END IF;
 RETURN result;
END; $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA mini_social FROM PUBLIC,anon,authenticated;
COMMIT;
