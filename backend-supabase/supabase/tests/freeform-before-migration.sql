-- Disposable local database only. Executed before the additive migration.
INSERT INTO mini_social.users(id, login_name, normalized_login_name, display_name, password_hash)
VALUES ('f2000000-0000-4000-8000-000000000001', 'freeform-fixture', 'FREEFORM-FIXTURE', 'Migration fixture', '');
INSERT INTO mini_social.articles(id, article_code, state, created_by_user_id)
VALUES ('f2000000-0000-4000-8000-000000000002', 990001, 'draft', 'f2000000-0000-4000-8000-000000000001');
INSERT INTO mini_social.article_revisions(id, article_id, state, title, description_doc, resolution_doc,
  description_text, resolution_text, updated_by_user_id)
VALUES ('f2000000-0000-4000-8000-000000000003', 'f2000000-0000-4000-8000-000000000002',
  'working', 'Existing draft', '{"type":"doc","content":[{"type":"paragraph"}]}',
  '{"type":"doc","content":[{"type":"paragraph"}]}', 'Existing description', 'Existing resolution',
  'f2000000-0000-4000-8000-000000000001');
INSERT INTO mini_social.article_revisions(id, article_id, state, revision_number, title, description_doc, resolution_doc,
  published_at, published_by_user_id)
VALUES ('f2000000-0000-4000-8000-000000000004', 'f2000000-0000-4000-8000-000000000002',
  'published', 1, 'Existing published revision', '{"type":"doc","content":[{"type":"paragraph"}]}',
  '{"type":"doc","content":[{"type":"paragraph"}]}', now(), 'f2000000-0000-4000-8000-000000000001');
UPDATE mini_social.articles SET state='published', has_ever_published=true,
  published_revision_id='f2000000-0000-4000-8000-000000000004', working_draft_id='f2000000-0000-4000-8000-000000000003'
WHERE id='f2000000-0000-4000-8000-000000000002';
CREATE TEMP TABLE freeform_before AS
SELECT id, to_jsonb(r) AS snapshot FROM mini_social.article_revisions r
WHERE article_id='f2000000-0000-4000-8000-000000000002';
