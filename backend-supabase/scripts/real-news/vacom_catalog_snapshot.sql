-- Read-only catalog snapshot. Run using an account permitted to read mini_social catalogs.
SELECT jsonb_build_object(
  'tags',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.name,t.id) FROM (SELECT id,name,normalized_name,is_active,row_version FROM mini_social.tags) t),'[]'::jsonb),
  'articleTypes',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.name,t.id) FROM (SELECT id,name,normalized_name,is_active,row_version FROM mini_social.article_types) t),'[]'::jsonb),
  'products',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.name,t.id) FROM (SELECT id,name,normalized_name,is_active,row_version FROM mini_social.products) t),'[]'::jsonb),
  'modules',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.name,t.id) FROM (SELECT id,product_id,name,normalized_name,is_active,row_version FROM mini_social.modules) t),'[]'::jsonb)
) AS catalog_snapshot;
