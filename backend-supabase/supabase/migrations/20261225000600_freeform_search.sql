-- Search the entire server-derived freeform text, including blocks outside the two required sections.
-- No published revision is rewritten. Ranking continues to use only the current published snapshot.
BEGIN;
CREATE FUNCTION mini_social.search_fields(revision mini_social.article_revisions) RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE WHEN revision.article_format='freeform'
   THEN ARRAY[revision.title,revision.description_text,revision.resolution_text,revision.content_text]
   ELSE ARRAY[revision.title,revision.description_text,revision.resolution_text] END;
$$;

CREATE OR REPLACE FUNCTION mini_social.search_api(query jsonb, actor mini_social.users) RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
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
   CASE WHEN q='' THEN 1 ELSE mini_social.rank(mini_social.search_text(q),mini_social.search_fields(r),r.error_codes,r.alternative_phrases,r.product_id) END score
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

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA mini_social FROM PUBLIC,anon,authenticated;
COMMIT;
