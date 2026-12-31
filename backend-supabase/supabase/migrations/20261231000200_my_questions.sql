BEGIN;
ALTER FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) RENAME TO mini_social_api_before_my_questions;
REVOKE ALL ON FUNCTION public.mini_social_api_before_my_questions(text,text,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.mini_social_api(p_method text,p_path text,p_query jsonb DEFAULT '{}',p_body jsonb DEFAULT NULL,p_key text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor mini_social.users; scope text:=coalesce(p_query->>'scope','all'); keyword text; filter_status text;
 page_no integer; page_size integer; items jsonb; total bigint;
BEGIN
 IF p_path<>'questions' OR p_method<>'GET' THEN RETURN public.mini_social_api_before_my_questions(p_method,p_path,p_query,p_body,p_key); END IF;
 actor:=mini_social.caller();
 IF actor.must_change_password THEN RAISE SQLSTATE 'PT403' USING MESSAGE='password_change_required'; END IF;
 keyword:=mini_social.search_text(p_query->>'keyword');filter_status:=coalesce(p_query->>'status','all');
 page_no:=coalesce((p_query->>'page')::integer,1);page_size:=coalesce((p_query->>'pageSize')::integer,20);
 IF scope NOT IN ('all','mine') OR page_no<1 OR page_size NOT BETWEEN 1 AND 100 OR length(keyword)>300
  OR filter_status NOT IN ('all','answered','unanswered') THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_filter'; END IF;
 WITH matches AS MATERIALIZED (
  SELECT c FROM mini_social.question_cards c JOIN mini_social.questions q ON q.id=c.id
  WHERE (scope='all' OR q.author_id=actor.id) AND (filter_status='all' OR c.status=filter_status)
   AND (keyword='' OR strpos(c.search_text,keyword)>0 OR to_tsvector('simple',c.search_text) @@ plainto_tsquery('simple',keyword))
 ), page_rows AS (
  SELECT c FROM matches ORDER BY (c).created_at DESC,(c).code DESC LIMIT page_size OFFSET (page_no-1)::bigint*page_size
 ) SELECT (SELECT count(*) FROM matches),coalesce(jsonb_agg(mini_social.question_card(c) ORDER BY (c).created_at DESC,(c).code DESC),'[]')
 INTO total,items FROM page_rows;
 RETURN jsonb_build_object('status',200,'body',jsonb_build_object('items',items,'total',total,'page',page_no,'pageSize',page_size));
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_request';
END; $$;
REVOKE ALL ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) TO authenticated;
COMMIT;
