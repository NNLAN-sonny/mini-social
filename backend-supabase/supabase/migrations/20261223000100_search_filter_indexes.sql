-- Support the product and module filters used by published article searches.
-- Free-text ranking in mini_social.rank still needs a separate query-plan review.
CREATE INDEX article_revisions_published_product_date
  ON mini_social.article_revisions (product_id, published_at DESC);

CREATE INDEX article_revisions_published_module_date
  ON mini_social.article_revisions (module_id, published_at DESC);
