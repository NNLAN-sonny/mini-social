-- Replace the fixed allowlist with a managed catalog while retaining existing IDs.
BEGIN;
CREATE TABLE mini_social.article_types (
 id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
 name text NOT NULL CHECK (length(name) BETWEEN 1 AND 100 AND name=trim(name)),
 normalized_name text NOT NULL UNIQUE CHECK (normalized_name=mini_social.normalized(name)),
 is_active boolean NOT NULL DEFAULT true,
 row_version bigint NOT NULL DEFAULT 1 CHECK (row_version>0)
);
ALTER TABLE mini_social.article_types ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mini_social.article_types FROM PUBLIC,anon,authenticated;
INSERT INTO mini_social.article_types(id,name,normalized_name) VALUES
 ('news','Tin tức',mini_social.normalized('Tin tức')),
 ('issue','Báo lỗi',mini_social.normalized('Báo lỗi')),
 ('training','Đào tạo (HDSD)',mini_social.normalized('Đào tạo (HDSD)'));
ALTER TABLE mini_social.article_revisions DROP CONSTRAINT article_revisions_article_type_check;
ALTER TABLE mini_social.article_revisions ADD CONSTRAINT article_revisions_article_type_fkey
 FOREIGN KEY (article_type) REFERENCES mini_social.article_types(id);

CREATE FUNCTION mini_social.valid_article_type_filter(value text) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(value,'')='' OR EXISTS(SELECT 1 FROM mini_social.article_types WHERE id=value);
$$;

-- Keep all existing version, attachment, publication and document checks intact.
-- Fail migration rather than silently skipping a changed function body.
DO $patch$
DECLARE definition text; old text; replacement text; signature text;
BEGIN
 old:=$old$IF meta ? 'articleType' AND meta->'articleType'<>'null'::jsonb AND
      (jsonb_typeof(meta->'articleType')<>'string' OR meta->>'articleType' NOT IN ('news','issue','training'))
    THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_article_type'; END IF;$old$;
 replacement:=$new$IF meta ? 'articleType' AND meta->'articleType'<>'null'::jsonb THEN
      IF jsonb_typeof(meta->'articleType') IS DISTINCT FROM 'string' THEN
        RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_article_type';
      END IF;
      PERFORM 1 FROM mini_social.article_types t WHERE t.id=meta->>'articleType'
        AND (t.is_active OR t.id IS NOT DISTINCT FROM d.article_type) FOR SHARE;
      IF NOT FOUND THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_article_type'; END IF;
    END IF;$new$;
 old:=replace(old,E'\r',''); replacement:=replace(replacement,E'\r','');
 definition:=replace(pg_get_functiondef('mini_social.authoring_legacy_compat(text,text,jsonb,jsonb,text,mini_social.users)'::regprocedure),E'\r','');
 IF strpos(definition,old)=0 THEN RAISE EXCEPTION 'Cannot patch article type save validation'; END IF;
 EXECUTE replace(definition,old,replacement);
 FOREACH signature IN ARRAY ARRAY['mini_social.search_api(jsonb,mini_social.users)','public.mini_social_api_read_v1(text,text,jsonb,jsonb,text)'] LOOP
   definition:=replace(pg_get_functiondef(signature::regprocedure),E'\r','');
   old:=CASE WHEN signature LIKE 'mini_social.search_api%' THEN
     $s$coalesce(query->>'articleType','') NOT IN ('','news','issue','training')$s$ ELSE
     $s$coalesce(p_query->>'articleType','') NOT IN ('','news','issue','training')$s$ END;
   replacement:=CASE WHEN signature LIKE 'mini_social.search_api%' THEN
     $s$NOT mini_social.valid_article_type_filter(query->>'articleType')$s$ ELSE
     $s$NOT mini_social.valid_article_type_filter(p_query->>'articleType')$s$ END;
   IF strpos(definition,old)=0 THEN RAISE EXCEPTION 'Cannot patch article type filter: %',signature; END IF;
   EXECUTE replace(definition,old,replacement);
 END LOOP;
END; $patch$;

ALTER FUNCTION mini_social.catalog_api(text,text,jsonb,jsonb,mini_social.users) RENAME TO catalog_before_article_types;
CREATE FUNCTION mini_social.catalog_api(method text,path text,query jsonb,body jsonb,actor mini_social.users) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE target text; current_row mini_social.article_types; saved mini_social.article_types;
 label text; items jsonb; total bigint; page integer:=coalesce((query->>'page')::integer,1);
 size integer:=coalesce((query->>'pageSize')::integer,20);
BEGIN
 IF path !~ '^admin/catalog/article-types(/[a-z0-9-]+)?$' THEN
   RETURN mini_social.catalog_before_article_types(method,path,query,body,actor);
 END IF;
 target:=nullif(split_part(path,'/',4),'');
 IF page<1 OR size NOT BETWEEN 1 AND 100 OR length(coalesce(query->>'q',''))>300 THEN
   RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_filters';
 END IF;
 IF method='GET' AND target IS NULL THEN
   WITH filtered AS (SELECT * FROM mini_social.article_types t
     WHERE (coalesce((query->>'includeInactive')::boolean,false) OR t.is_active)
       AND (coalesce(query->>'q','')='' OR strpos(mini_social.normalized(t.name),mini_social.normalized(query->>'q'))>0)),
   paged AS (SELECT * FROM filtered ORDER BY name,id LIMIT size OFFSET (page::bigint-1)*size)
   SELECT (SELECT count(*) FROM filtered),coalesce(jsonb_agg(jsonb_build_object(
     'id',id,'name',name,'isActive',is_active,'rowVersion',mini_social.version(row_version)) ORDER BY name,id),'[]')
   INTO total,items FROM paged;
   RETURN jsonb_build_object('status',200,'body',jsonb_build_object('items',items,'total',total,'page',page,'pageSize',size));
 END IF;
 IF (method='POST' AND target IS NOT NULL) OR (method='PATCH' AND target IS NULL) OR method NOT IN ('POST','PATCH') THEN
   RAISE SQLSTATE 'PT404' USING MESSAGE='not_found';
 END IF;
 label:=trim(regexp_replace(body->>'name','[[:space:]]+',' ','g'));
 IF jsonb_typeof(body->'name') IS DISTINCT FROM 'string' OR coalesce(length(label),0) NOT BETWEEN 1 AND 100 THEN
   RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_name';
 END IF;
 IF method='POST' THEN
   INSERT INTO mini_social.article_types(name,normalized_name) VALUES(label,mini_social.normalized(label)) RETURNING * INTO saved;
 ELSE
   SELECT * INTO current_row FROM mini_social.article_types WHERE id=target FOR UPDATE;
   IF current_row.id IS NULL THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
   PERFORM mini_social.expect_version(current_row.row_version,body->>'rowVersion');
   IF jsonb_typeof(body->'isActive') IS DISTINCT FROM 'boolean' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_request'; END IF;
   UPDATE mini_social.article_types SET name=label,normalized_name=mini_social.normalized(label),
     is_active=(body->>'isActive')::boolean,row_version=row_version+1 WHERE id=target RETURNING * INTO saved;
 END IF;
 RETURN jsonb_build_object('status',CASE WHEN method='POST' THEN 201 ELSE 200 END,'body',jsonb_build_object(
   'id',saved.id,'name',saved.name,'isActive',saved.is_active,'rowVersion',mini_social.version(saved.row_version)));
END; $$;

-- Shared read endpoint for editor labels, filters and exploration, including retired
-- entries so old articles keep their label and remain searchable.
ALTER FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) RENAME TO mini_social_api_before_article_types;
REVOKE ALL ON FUNCTION public.mini_social_api_before_article_types(text,text,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.mini_social_api(p_method text,p_path text,p_query jsonb DEFAULT '{}',p_body jsonb DEFAULT NULL,p_key text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor mini_social.users; items jsonb;
BEGIN
 IF p_method='GET' AND p_path='article-types' THEN
   actor:=mini_social.caller();
   IF actor.must_change_password THEN RAISE SQLSTATE 'PT403' USING MESSAGE='password_change_required'; END IF;
   SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'isActive',is_active) ORDER BY name,id),'[]')
     INTO items FROM mini_social.article_types;
   RETURN jsonb_build_object('status',200,'body',jsonb_build_object('items',items));
 END IF;
 RETURN public.mini_social_api_before_article_types(p_method,p_path,p_query,p_body,p_key);
END; $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA mini_social FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) TO authenticated;
COMMIT;
