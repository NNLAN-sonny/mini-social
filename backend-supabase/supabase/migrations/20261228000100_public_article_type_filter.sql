-- Public lists filter the published revision before counting and pagination.
BEGIN;
DO $patch$
DECLARE definition text; old text; replacement text;
BEGIN
  definition := replace(pg_get_functiondef(
    'public.mini_social_api_read_v1(text,text,jsonb,jsonb,text)'::regprocedure), E'\r', '');
  old := $old$IF p_method='GET' AND p_path='articles' THEN
        WITH filtered AS ($old$;
  replacement := $new$IF p_method='GET' AND p_path='articles' THEN
        IF NOT mini_social.valid_article_type_filter(p_query->>'articleType') THEN
          RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_article_type';
        END IF;
        WITH filtered AS ($new$;
  IF strpos(definition, old)=0 THEN RAISE EXCEPTION 'Cannot patch public list type validation'; END IF;
  definition := replace(definition, old, replacement);
  old := $old$WHERE a.state='published' AND (NOT pinned OR a.pinned_at IS NOT NULL)$old$;
  replacement := old || E'\n            AND (coalesce(p_query->>''articleType'','''')='''' OR r.article_type=p_query->>''articleType'')';
  IF strpos(definition, old)=0 THEN RAISE EXCEPTION 'Cannot patch public list type filter'; END IF;
  EXECUTE replace(definition, old, replacement);
END;
$patch$;
COMMIT;
