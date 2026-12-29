BEGIN;
-- Return only a protected file route; file authorization stays in the existing API.
CREATE OR REPLACE FUNCTION mini_social.revision_cover_url(revision uuid) RETURNS text
LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT '/api/v1/files/' || f.id || CASE WHEN f.thumbnail_key IS NOT NULL THEN '/thumbnail' ELSE '/content' END
  FROM mini_social.revision_attachment_refs ref
  JOIN mini_social.attachments f ON f.id=ref.attachment_id AND f.status='ready'
  WHERE ref.revision_id=revision AND f.detected_mime LIKE 'image/%'
  ORDER BY ref.section, ref.position, f.id
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION mini_social.revision_cover_url(uuid) FROM PUBLIC,anon,authenticated;

DO $patch$
DECLARE definition text; old text; replacement text;
BEGIN
  definition := replace(pg_get_functiondef('mini_social.public_card(mini_social.articles)'::regprocedure), E'\r','');
  old := $s$'articleType',r.article_type$s$;
  IF strpos(definition,old)=0 THEN RAISE EXCEPTION 'Cannot patch public cover'; END IF;
  IF strpos(definition,$s$'coverUrl',mini_social.revision_cover_url(r.id)$s$)=0 THEN
    EXECUTE replace(definition,old,$s$'coverUrl',mini_social.revision_cover_url(r.id),'articleType',r.article_type$s$);
  END IF;
  definition := replace(pg_get_functiondef('public.mini_social_api_read_v1(text,text,jsonb,jsonb,text)'::regprocedure), E'\r','');
  old := $s$CASE WHEN d.id IS NOT NULL THEN d.article_type ELSE p.article_type END AS "articleType",$s$;
  replacement := $s$mini_social.revision_cover_url(CASE WHEN d.id IS NOT NULL THEN d.id ELSE p.id END) AS "coverUrl",
            CASE WHEN d.id IS NOT NULL THEN d.article_type ELSE p.article_type END AS "articleType",$s$;
  IF strpos(definition,old)=0 THEN RAISE EXCEPTION 'Cannot patch admin cover'; END IF;
  IF strpos(definition,replacement)=0 THEN
    EXECUTE replace(definition,old,replacement);
  END IF;
END;
$patch$;
COMMIT;
