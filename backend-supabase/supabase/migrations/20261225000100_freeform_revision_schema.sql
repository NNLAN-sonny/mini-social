-- Additive schema only. API support for freeform documents follows separately.
BEGIN;

ALTER TABLE mini_social.article_revisions
  ADD COLUMN article_format text NOT NULL DEFAULT 'structured',
  ADD COLUMN content_doc jsonb,
  ADD COLUMN content_text text NOT NULL DEFAULT '',
  ADD CONSTRAINT article_revisions_format CHECK (
    article_format IN ('structured', 'freeform')
  ),
  ADD CONSTRAINT article_revisions_content_format CHECK (
    CASE article_format
      WHEN 'structured' THEN content_doc IS NULL AND content_text = ''
      WHEN 'freeform' THEN
        rich_text_version = 2
        AND content_doc IS NOT NULL
        AND jsonb_typeof(content_doc) IS NOT DISTINCT FROM 'object'
        AND content_doc->>'type' IS NOT DISTINCT FROM 'doc'
        AND jsonb_typeof(content_doc->'content') IS NOT DISTINCT FROM 'array'
      ELSE false
    END
  );

COMMENT ON COLUMN mini_social.article_revisions.article_format IS
  'Editor format belongs to the revision; existing revisions remain structured.';
COMMENT ON COLUMN mini_social.article_revisions.content_doc IS
  'Freeform Tiptap document v2. Drafts may be incomplete; API must validate nodes, section identity, and attachment references.';
COMMENT ON COLUMN mini_social.article_revisions.content_text IS
  'Server-derived plain text for freeform search. Structured revisions retain description_text and resolution_text.';

COMMIT;
