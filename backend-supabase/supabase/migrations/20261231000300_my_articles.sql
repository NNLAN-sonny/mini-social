BEGIN;
ALTER FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) RENAME TO mini_social_api_before_my_articles;
REVOKE ALL ON FUNCTION public.mini_social_api_before_my_articles(text,text,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.mini_social_api(p_method text,p_path text,p_query jsonb DEFAULT '{}',p_body jsonb DEFAULT NULL,p_key text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor mini_social.users; scope text:=coalesce(p_query->>'scope','all');
 page_no integer; size integer; q text; state_filter text; kind text; pinned boolean; unpinned boolean; items jsonb; total bigint;
BEGIN
 IF p_path<>'admin/articles' OR p_method<>'GET' THEN RETURN public.mini_social_api_before_my_articles(p_method,p_path,p_query,p_body,p_key); END IF;
 actor:=mini_social.caller();
 IF actor.must_change_password THEN RAISE SQLSTATE 'PT403' USING MESSAGE='password_change_required'; END IF;
 IF NOT EXISTS(SELECT FROM mini_social.user_roles ur JOIN mini_social.roles r ON r.id=ur.role_id WHERE ur.user_id=actor.id AND r.name='Admin')
 THEN RAISE SQLSTATE 'PT403' USING MESSAGE='access_denied'; END IF;
 page_no:=coalesce((p_query->>'page')::integer,1);size:=coalesce((p_query->>'pageSize')::integer,20);
 q:=coalesce(p_query->>'q','');state_filter:=coalesce(p_query->>'state','');kind:=coalesce(p_query->>'articleType','');
 pinned:=coalesce((p_query->>'pinnedOnly')::boolean,false);unpinned:=coalesce((p_query->>'unpinnedOnly')::boolean,false);
 IF scope NOT IN ('all','mine') OR page_no<1 OR size NOT BETWEEN 1 AND 100 OR length(q)>254 OR (pinned AND unpinned)
  OR state_filter NOT IN ('','draft','published','archived') THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_article_filters'; END IF;
 IF kind<>'' AND NOT EXISTS(SELECT FROM mini_social.article_types WHERE id=kind) THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_article_type'; END IF;
 WITH filtered AS (
  SELECT a.article_code AS code,a.state,coalesce(d.title,p.title,'') AS title,
   mini_social.revision_cover_url(coalesce(d.id,p.id)) AS "coverUrl",
   CASE WHEN d.id IS NOT NULL THEN d.article_type ELSE p.article_type END AS "articleType",
   a.working_draft_id IS NOT NULL AS "hasDraft",a.pinned_at AS "pinnedAt",mini_social.version(a.row_version) AS "articleVersion"
  FROM mini_social.articles a LEFT JOIN mini_social.article_revisions d ON d.id=a.working_draft_id
   LEFT JOIN mini_social.article_revisions p ON p.id=a.published_revision_id
  WHERE (scope='all' OR a.created_by_user_id=actor.id) AND (state_filter='' OR a.state=state_filter)
   AND (NOT pinned OR a.pinned_at IS NOT NULL) AND (NOT unpinned OR a.pinned_at IS NULL)
   AND (kind='' OR (CASE WHEN d.id IS NOT NULL THEN d.article_type ELSE p.article_type END)=kind)
   AND (NOT (p_query ? 'hasDraft') OR (a.working_draft_id IS NOT NULL)=(p_query->>'hasDraft')::boolean)
   AND (q='' OR strpos(a.article_code::text,trim(leading '#' from q))>0 OR strpos(lower(coalesce(d.title,p.title,'')),lower(q))>0)
 ), paged AS (SELECT * FROM filtered ORDER BY code DESC LIMIT size OFFSET (page_no::bigint-1)*size)
 SELECT (SELECT count(*) FROM filtered),coalesce(jsonb_agg(to_jsonb(paged) ORDER BY paged.code DESC),'[]') INTO total,items FROM paged;
 RETURN jsonb_build_object('status',200,'body',jsonb_build_object('items',items,'total',total,'page',page_no,'pageSize',size));
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_request';
END; $$;
REVOKE ALL ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) TO authenticated;
COMMIT;
