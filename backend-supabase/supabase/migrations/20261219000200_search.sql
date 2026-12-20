CREATE TABLE mini_social.search_cursors (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid NOT NULL REFERENCES mini_social.users,
 scope jsonb NOT NULL, score integer NOT NULL, published_at timestamptz NOT NULL, code integer NOT NULL,
 expires_at timestamptz NOT NULL DEFAULT now()+interval '15 minutes'
);
CREATE TABLE mini_social.request_windows(actor_id uuid NOT NULL,scope text NOT NULL,window_at timestamptz NOT NULL,requests integer NOT NULL,PRIMARY KEY(actor_id,scope,window_at));
ALTER TABLE mini_social.search_cursors ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_social.request_windows ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mini_social.search_cursors,mini_social.request_windows FROM PUBLIC,anon,authenticated;
CREATE FUNCTION mini_social.search_text(value text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT trim(regexp_replace(replace(regexp_replace(normalize(lower(coalesce(value,'')),NFD),U&'[\0300-\036f]','','g'),'đ','d'),'[[:space:]]+',' ','g'));
$$;
CREATE FUNCTION mini_social.tokens(value text) RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT coalesce(array_agg(m[1]),'{}') FROM regexp_matches(value,'([[:alnum:]]+([-_.][[:alnum:]]+)*)','g') m;
$$;
CREATE FUNCTION mini_social.one_edit(a text,b text) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE i integer:=1; short text:=a; long text:=b;
BEGIN
 IF abs(length(a)-length(b))>1 THEN RETURN false; END IF;
 IF length(a)>length(b) THEN short:=b;long:=a; END IF;
 WHILE i<=length(short) AND substr(short,i,1)=substr(long,i,1) LOOP i:=i+1; END LOOP;
 RETURN CASE WHEN length(short)=length(long) THEN substr(short,i+1)=substr(long,i+1) ELSE substr(short,i)=substr(long,i+1) END;
END; $$;
CREATE FUNCTION mini_social.rank(query text, fields text[], errors text[], phrases text[], product uuid) RETURNS integer LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE variants text[]:=ARRAY[query]; variant text; words text[]; tokens text[]; score integer:=0; i integer; a record; w text; exact boolean; fuzzy boolean;
BEGIN
 FOR a IN SELECT * FROM (
  SELECT DISTINCT ON (mini_social.search_text(source_phrase)) source_phrase,expansion_phrase,product_id
  FROM mini_social.search_aliases WHERE is_active AND (product_id IS NULL OR product_id=product) AND query !~ '[0-9]'
  ORDER BY mini_social.search_text(source_phrase),product_id NULLS LAST
 ) scoped ORDER BY length(source_phrase) DESC,source_phrase LOOP
  IF cardinality(variants)>=6 THEN EXIT; END IF;
  -- Phrase boundaries are token boundaries, never substrings of error codes.
  IF strpos(' '||query||' ',' '||mini_social.search_text(a.source_phrase)||' ')>0 THEN
   variants:=array_append(variants,trim(replace(' '||query||' ',' '||mini_social.search_text(a.source_phrase)||' ',' '||mini_social.search_text(a.expansion_phrase)||' ')));
  END IF;
 END LOOP;
 FOREACH variant IN ARRAY variants LOOP
  words:=mini_social.tokens(variant);
  IF cardinality(words)=0 THEN CONTINUE; END IF;
  FOR i IN 1..cardinality(fields) LOOP
   tokens:=mini_social.tokens(mini_social.search_text(fields[i])); exact:=true;fuzzy:=true;
   FOREACH w IN ARRAY words LOOP
    IF NOT w=ANY(tokens) THEN
     exact:=false;
     IF length(w)<4 OR w !~ '^[[:alpha:]]+$' OR NOT EXISTS(SELECT 1 FROM unnest(tokens) t WHERE t ~ '^[[:alpha:]]+$' AND mini_social.one_edit(w,t)) THEN fuzzy:=false; END IF;
    END IF;
   END LOOP;
   IF exact THEN score:=greatest(score,31-i); ELSIF fuzzy THEN score:=greatest(score,11-i); END IF;
  END LOOP;
  IF EXISTS(SELECT 1 FROM unnest(errors) e WHERE mini_social.search_text(e)=variant)
   OR EXISTS(SELECT 1 FROM unnest(phrases) p WHERE strpos(' '||mini_social.search_text(p)||' ',' '||variant||' ')>0) THEN score:=greatest(score,27); END IF;
 END LOOP;
 RETURN score;
END; $$;
CREATE FUNCTION mini_social.search_api(query jsonb, actor mini_social.users) RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE q text:=trim(coalesce(query->>'q','')); size integer:=coalesce((query->>'pageSize')::integer,20); pid uuid:=(nullif(query->>'productId',''))::uuid; mid uuid:=(nullif(query->>'moduleId',''))::uuid;
 tag uuid:=(nullif(query->>'tagId',''))::uuid; publisher uuid:=(nullif(query->>'publishedByUserId',''))::uuid; start_at timestamptz; end_at timestamptz; code_only boolean:=q LIKE '#%'; code integer;
 direct jsonb; archived jsonb; lookup text; result jsonb; items jsonb; candidate_count bigint; next_token uuid; cursor_row mini_social.search_cursors; cursor_scope jsonb:=query-'cursor'; last_row record; calls integer;
BEGIN
 IF length(q)>300 OR size NOT BETWEEN 1 AND 50 OR (q='' AND pid IS NULL AND mid IS NULL AND tag IS NULL AND publisher IS NULL AND coalesce(query->>'publishedFrom','')='' AND coalesce(query->>'publishedTo','')='') THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_search'; END IF;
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
   CASE WHEN q='' THEN 1 ELSE mini_social.rank(mini_social.search_text(q),ARRAY[r.title,r.description_text,r.resolution_text],r.error_codes,r.alternative_phrases,r.product_id) END score
  FROM mini_social.articles a JOIN mini_social.article_revisions r ON r.id=a.published_revision_id
  WHERE NOT code_only AND a.state='published' AND (pid IS NULL OR r.product_id=pid OR (coalesce((query->>'includeUnclassified')::boolean,false) AND r.product_id IS NULL))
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
ALTER FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) RENAME TO mini_social_api_authoring_v2;
REVOKE ALL ON FUNCTION public.mini_social_api_authoring_v2(text,text,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.mini_social_api(p_method text,p_path text,p_query jsonb DEFAULT '{}',p_body jsonb DEFAULT NULL,p_key text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor mini_social.users;
BEGIN
 IF p_method='GET' AND p_path='search' THEN
  actor:=mini_social.caller();
  IF actor.must_change_password THEN RAISE SQLSTATE 'PT403' USING MESSAGE='password_change_required'; END IF;
  RETURN mini_social.search_api(p_query,actor);
 END IF;
 RETURN public.mini_social_api_authoring_v2(p_method,p_path,p_query,p_body,p_key);
EXCEPTION WHEN invalid_text_representation OR datetime_field_overflow OR invalid_datetime_format OR numeric_value_out_of_range THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_request';
END; $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA mini_social FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) TO authenticated;
