-- Runs immediately after the new migration, in the same psql session as its before-fixture.
BEGIN;
DO $$
DECLARE invalid jsonb; expected_constraint text;
BEGIN
  IF (SELECT count(*) FROM freeform_before) <> 2 THEN RAISE EXCEPTION 'Missing before-migration fixture'; END IF;
  IF EXISTS (
    SELECT 1 FROM freeform_before b JOIN mini_social.article_revisions r USING (id)
    WHERE to_jsonb(r) - ARRAY['article_format','content_doc','content_text'] <> b.snapshot
      OR r.article_format <> 'structured' OR r.content_doc IS NOT NULL OR r.content_text <> ''
  ) THEN RAISE EXCEPTION 'Existing draft or published revision changed'; END IF;

  -- A freeform draft can be empty; section/publication validation belongs to the API.
  UPDATE mini_social.article_revisions SET article_format='freeform', rich_text_version=2,
    content_doc='{"type":"doc","content":[]}', content_text=''
  WHERE id='f2000000-0000-4000-8000-000000000003';

  -- Reject SQL NULL, JSON null, scalar/array roots, missing keys, and wrong key types.
  FOREACH invalid IN ARRAY ARRAY[NULL::jsonb, 'null', '[]', '"text"', '{}',
    '{"type":"doc"}', '{"content":[]}', '{"type":null,"content":[]}',
    '{"type":"paragraph","content":[]}', '{"type":"doc","content":null}',
    '{"type":"doc","content":{}}']::jsonb[] LOOP
    BEGIN
      UPDATE mini_social.article_revisions SET content_doc=invalid
      WHERE id='f2000000-0000-4000-8000-000000000003';
      RAISE EXCEPTION 'Invalid document accepted: %', invalid;
    EXCEPTION WHEN check_violation THEN
      GET STACKED DIAGNOSTICS expected_constraint = CONSTRAINT_NAME;
      IF expected_constraint <> 'article_revisions_content_format' THEN RAISE; END IF;
    END;
  END LOOP;
  BEGIN
    UPDATE mini_social.article_revisions SET rich_text_version=1 WHERE id='f2000000-0000-4000-8000-000000000003';
    RAISE EXCEPTION 'Freeform v1 accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE mini_social.article_revisions SET article_format='unknown' WHERE id='f2000000-0000-4000-8000-000000000003';
    RAISE EXCEPTION 'Unknown format accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE mini_social.article_revisions SET content_doc='{"type":"doc","content":[]}' WHERE id='f2000000-0000-4000-8000-000000000004';
    RAISE EXCEPTION 'Structured revision accepted freeform payload';
  EXCEPTION WHEN check_violation THEN NULL; END;
  -- Formats are per revision: the published revision remains structured while draft is freeform.
  IF (SELECT article_format FROM mini_social.article_revisions WHERE id='f2000000-0000-4000-8000-000000000004') <> 'structured'
  THEN RAISE EXCEPTION 'Published revision format changed'; END IF;
END; $$;
ROLLBACK;

-- Remove fixtures before the existing API suites, which assert their own row counts.
UPDATE mini_social.articles SET published_revision_id=NULL, working_draft_id=NULL, state='draft', has_ever_published=false
WHERE id='f2000000-0000-4000-8000-000000000002';
DELETE FROM mini_social.article_revisions WHERE article_id='f2000000-0000-4000-8000-000000000002';
DELETE FROM mini_social.articles WHERE id='f2000000-0000-4000-8000-000000000002';
DELETE FROM mini_social.users WHERE id='f2000000-0000-4000-8000-000000000001';
DROP TABLE freeform_before;
