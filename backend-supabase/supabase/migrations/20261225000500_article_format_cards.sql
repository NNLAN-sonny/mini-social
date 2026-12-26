-- Keep editor selection tied to the published revision when no draft exists.
BEGIN;
CREATE OR REPLACE FUNCTION mini_social.public_card(article mini_social.articles) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT jsonb_build_object(
      'articleFormat',r.article_format,'code',(article).article_code,'url','/articles/'||(article).article_code,'title',r.title,
      'descriptionSnippet',left(r.description_text,240),'pinnedAt',(article).pinned_at,
      'revisionId',r.id,'revisionNumber',r.revision_number,'publishedAt',r.published_at,
      'verifiedAt',r.verified_at,'publishedByDisplayName',u.display_name,
      'product',CASE WHEN p.id IS NOT NULL THEN jsonb_build_object('id',p.id,'name',p.name) END,
      'module',CASE WHEN m.id IS NOT NULL THEN jsonb_build_object('id',m.id,'name',m.name) END,
      'tags',coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'name',t.name) ORDER BY t.name)
          FROM mini_social.revision_tags rt JOIN mini_social.tags t ON t.id=rt.tag_id
          WHERE rt.revision_id=r.id),'[]'::jsonb),
      'appliedVersions',r.applied_versions)
    FROM mini_social.article_revisions r JOIN mini_social.users u ON u.id=r.published_by_user_id
    LEFT JOIN mini_social.products p ON p.id=r.product_id
    LEFT JOIN mini_social.modules m ON m.id=r.module_id
    WHERE r.id=(article).published_revision_id AND r.article_id=(article).id;
$$;

COMMIT;
