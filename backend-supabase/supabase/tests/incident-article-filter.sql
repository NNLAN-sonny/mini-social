-- Run after seed-demo.sql in a disposable local database only.
BEGIN;
-- Mixed pinned types, plus a working draft that disagrees with the public type.
UPDATE mini_social.article_revisions SET article_type='news';
UPDATE mini_social.article_revisions r SET article_type='issue'
FROM mini_social.articles a
WHERE r.id=a.published_revision_id AND a.id IN ('5eed5000-0000-4000-8000-000000000001','5eed5000-0000-4000-8000-000000000002');
UPDATE mini_social.articles SET pinned_at=now()
WHERE state='published' AND id IN ('5eed5000-0000-4000-8000-000000000001','5eed5000-0000-4000-8000-000000000002','5eed5000-0000-4000-8000-000000000003');
SELECT set_config('request.jwt.claims','{"sub":"c0000000-0000-4000-8000-000000000002","session_id":"c0000000-0000-4000-8000-000000000012"}',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE result jsonb; first_code text; second_code text;
BEGIN
  result := public.mini_social_api('GET','articles','{"pinnedOnly":true,"articleType":"issue","pageSize":1,"page":1}');
  IF (result#>>'{body,total}')::int <> 2 OR jsonb_array_length(result#>'{body,items}') <> 1
     OR result#>>'{body,items,0,articleType}' <> 'issue' THEN
    RAISE EXCEPTION 'Incident filter/count/page 1 incorrect: %',result;
  END IF;
  first_code := result#>>'{body,items,0,code}';
  result := public.mini_social_api('GET','articles','{"pinnedOnly":true,"articleType":"issue","pageSize":1,"page":2}');
  second_code := result#>>'{body,items,0,code}';
  IF second_code IS NULL OR second_code=first_code OR result#>>'{body,items,0,articleType}' <> 'issue' THEN
    RAISE EXCEPTION 'Incident page 2 incorrect: %',result;
  END IF;
  result := public.mini_social_api('GET','articles','{"pinnedOnly":true}');
  IF (result#>>'{body,total}')::int <= 2 THEN RAISE EXCEPTION 'Unfiltered list unexpectedly excludes news'; END IF;
  BEGIN
    PERFORM public.mini_social_api('GET','articles','{"articleType":"missing-type"}');
    RAISE EXCEPTION 'Invalid type accepted';
  EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL;
  END;
END;
$$;
ROLLBACK;
