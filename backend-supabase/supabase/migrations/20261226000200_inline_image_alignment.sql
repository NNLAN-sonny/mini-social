-- Persist image alignment using a bounded attribute allowlist.
BEGIN;
CREATE OR REPLACE FUNCTION mini_social.freeform_text(node jsonb, allowed text[] DEFAULT ARRAY['doc'], depth integer DEFAULT 0)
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
    IF EXISTS(SELECT 1 FROM jsonb_object_keys(attrs) k WHERE k NOT IN ('attachmentId','alt','src','textAlign'))
      OR (attrs ? 'textAlign' AND (jsonb_typeof(attrs->'textAlign') IS DISTINCT FROM 'string' OR attrs->>'textAlign' NOT IN ('left','center','right')))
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


REVOKE ALL ON ALL FUNCTIONS IN SCHEMA mini_social FROM PUBLIC,anon,authenticated;
COMMIT;
