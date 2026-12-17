DO $verify$
DECLARE
  first_article uuid;
  other_revision uuid;
BEGIN
  IF (SELECT count(*) FROM information_schema.tables
      WHERE table_schema = 'mini_social' AND table_name <> '__EFMigrationsHistory') <> 15 THEN
    RAISE EXCEPTION 'Expected 15 application tables';
  END IF;

  IF (SELECT count(*) FROM mini_social.users u JOIN mini_social.user_roles ur ON ur.user_id = u.id
      JOIN mini_social.roles r ON r.id = ur.role_id
      WHERE u.login_name LIKE '%@seed.example.invalid' AND r.name = 'Admin') <> 3
    OR NOT EXISTS (SELECT 1 FROM mini_social.users u JOIN mini_social.user_roles ur ON ur.user_id = u.id
      JOIN mini_social.roles r ON r.id = ur.role_id
      WHERE u.login_name = 'viewer@seed.example.invalid' AND r.name = 'Viewer') THEN
    RAISE EXCEPTION 'Expected three fixture admins and a viewer';
  END IF;

  IF (SELECT count(DISTINCT state) FROM mini_social.articles WHERE article_code BETWEEN 123 AND 130) <> 3
    OR (SELECT count(*) FROM mini_social.articles WHERE pinned_at IS NOT NULL AND article_code BETWEEN 123 AND 130) <> 5
    OR (SELECT count(DISTINCT product_id) FROM mini_social.article_revisions WHERE error_codes @> ARRAY['E101']) < 2
    OR NOT EXISTS (SELECT 1 FROM mini_social.revision_attachment_refs) THEN
    RAISE EXCEPTION 'Expected article lifecycle, pin, overlapping error code and attachment fixtures';
  END IF;

  SELECT id INTO STRICT first_article FROM mini_social.articles WHERE article_code = 123;
  SELECT published_revision_id INTO STRICT other_revision FROM mini_social.articles WHERE article_code = 126;

  BEGIN
    UPDATE mini_social.articles SET published_revision_id = other_revision WHERE id = first_article;
    RAISE EXCEPTION 'Cross-article revision pointer was accepted';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;

  BEGIN
    UPDATE mini_social.articles SET article_code = 126 WHERE id = first_article;
    RAISE EXCEPTION 'Duplicate article code was accepted';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
END
$verify$;
