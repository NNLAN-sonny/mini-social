-- Auth and the initial compatibility API. Run after the private baseline.
ALTER TABLE mini_social.users ADD COLUMN auth_user_id uuid UNIQUE REFERENCES auth.users(id);
CREATE TABLE mini_social.supabase_sessions (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES mini_social.users(id),
    security_version bigint NOT NULL,
    issued_at timestamptz NOT NULL,
    last_seen_at timestamptz NOT NULL DEFAULT now(),
    revoked_at timestamptz
);
ALTER TABLE mini_social.supabase_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mini_social.supabase_sessions FROM PUBLIC, anon, authenticated;

-- No self-registration or role inference from user_metadata.
-- Provision auth.users through the Dashboard, then map it explicitly (see runbook).
INSERT INTO mini_social.roles(id,name,normalized_name) VALUES
 ('00000000-0000-4000-8000-000000000001','Admin','ADMIN'),
 ('00000000-0000-4000-8000-000000000002','Viewer','VIEWER');

CREATE FUNCTION mini_social.caller() RETURNS mini_social.users
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    actor mini_social.users;
    sid uuid;
    started timestamptz;
    active_session mini_social.supabase_sessions;
BEGIN
    IF auth.uid() IS NULL THEN RAISE SQLSTATE 'PT401' USING MESSAGE='session_invalid'; END IF;
    sid := (auth.jwt()->>'session_id')::uuid;
    SELECT s.created_at INTO started FROM auth.sessions s
      WHERE s.id=sid AND s.user_id=auth.uid() AND (s.not_after IS NULL OR s.not_after>now());
    IF started IS NULL OR started <= now()-interval '8 hours' THEN
        RAISE SQLSTATE 'PT401' USING MESSAGE='session_invalid';
    END IF;
    SELECT * INTO actor FROM mini_social.users u WHERE u.auth_user_id=auth.uid();
    IF actor.id IS NULL OR NOT actor.is_active OR actor.lockout_until > now() THEN
        RAISE SQLSTATE 'PT401' USING MESSAGE='session_invalid';
    END IF;
    INSERT INTO mini_social.supabase_sessions(id,user_id,security_version,issued_at,last_seen_at)
      VALUES(sid,actor.id,actor.security_version,started,started) ON CONFLICT DO NOTHING;
    SELECT * INTO active_session FROM mini_social.supabase_sessions s WHERE s.id=sid FOR UPDATE;
    IF active_session.user_id <> actor.id OR active_session.security_version <> actor.security_version
        OR active_session.revoked_at IS NOT NULL OR active_session.last_seen_at <= now()-interval '30 minutes' THEN
        RAISE SQLSTATE 'PT401' USING MESSAGE='session_invalid';
    END IF;
    UPDATE mini_social.supabase_sessions SET last_seen_at=now() WHERE id=sid;
    RETURN actor;
END;
$$;
REVOKE ALL ON FUNCTION mini_social.caller() FROM PUBLIC, anon, authenticated;

CREATE FUNCTION mini_social.public_card(article mini_social.articles) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT jsonb_build_object(
      'code',(article).article_code,'url','/articles/'||(article).article_code,'title',r.title,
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
REVOKE ALL ON FUNCTION mini_social.public_card(mini_social.articles) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.mini_social_api(
    p_method text, p_path text, p_query jsonb DEFAULT '{}', p_body jsonb DEFAULT NULL, p_key text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    actor mini_social.users;
    actor_role text;
    article mini_social.articles;
    revision mini_social.article_revisions;
    receipt mini_social.operation_receipts;
    result jsonb;
    items jsonb;
    total bigint;
    requested_page integer := coalesce((p_query->>'page')::integer,1);
    size integer := coalesce((p_query->>'pageSize')::integer,20);
    pinned boolean := coalesce((p_query->>'pinnedOnly')::boolean,false);
    unpinned boolean := coalesce((p_query->>'unpinnedOnly')::boolean,false);
    q text := coalesce(p_query->>'q','');
    state_filter text := coalesce(p_query->>'state','');
    code integer;
    target_pin boolean;
    fingerprint bytea;
    key_hash bytea;
BEGIN
    actor := mini_social.caller();
    SELECT r.name INTO actor_role FROM mini_social.user_roles ur JOIN mini_social.roles r ON r.id=ur.role_id WHERE ur.user_id=actor.id;
    IF actor_role IS NULL THEN RAISE SQLSTATE 'PT403' USING MESSAGE='access_denied'; END IF;
    IF p_method='POST' AND p_path='auth/logout' THEN
        UPDATE mini_social.supabase_sessions SET revoked_at=now() WHERE id=(auth.jwt()->>'session_id')::uuid;
        RETURN jsonb_build_object('status',204,'body',NULL);
    END IF;
    IF p_method='GET' AND p_path='auth/me' THEN
        RETURN jsonb_build_object('status',200,'body',jsonb_build_object('id',actor.id,'loginName',actor.login_name,
          'displayName',actor.display_name,'role',actor_role,'mustChangePassword',actor.must_change_password));
    END IF;
    IF actor.must_change_password THEN RAISE SQLSTATE 'PT403' USING MESSAGE='password_change_required'; END IF;
    IF p_path LIKE 'admin/%' AND actor_role <> 'Admin' THEN RAISE SQLSTATE 'PT403' USING MESSAGE='access_denied'; END IF;
    IF requested_page<1 OR size<1 OR size>100 OR length(q)>254 OR (pinned AND unpinned) THEN
        RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_article_filters';
    END IF;

    IF p_method='GET' AND p_path='catalog' THEN
        WITH current_revisions AS (
          SELECT r.* FROM mini_social.articles a JOIN mini_social.article_revisions r ON r.id=a.published_revision_id WHERE a.state='published'
        ) SELECT jsonb_build_object(
          'products',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name) ORDER BY p.name),'[]'::jsonb)
            FROM mini_social.products p WHERE p.is_active OR p.id IN (SELECT product_id FROM current_revisions)),
          'modules',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'productId',m.product_id) ORDER BY m.name),'[]'::jsonb)
            FROM mini_social.modules m WHERE m.is_active OR m.id IN (SELECT module_id FROM current_revisions)),
          'tags',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name) ORDER BY t.name),'[]'::jsonb)
            FROM mini_social.tags t WHERE t.is_active OR t.id IN (SELECT rt.tag_id FROM mini_social.revision_tags rt JOIN current_revisions c ON c.id=rt.revision_id)),
          'publishers',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',u.id,'displayName',u.display_name) ORDER BY u.display_name),'[]'::jsonb)
            FROM mini_social.users u WHERE u.id IN (SELECT published_by_user_id FROM current_revisions))
        ) INTO result;
        RETURN jsonb_build_object('status',200,'body',result);
    END IF;

    IF p_method='GET' AND p_path='articles' THEN
        WITH filtered AS (
          SELECT a.* FROM mini_social.articles a JOIN mini_social.article_revisions r ON r.id=a.published_revision_id
          WHERE a.state='published' AND (NOT pinned OR a.pinned_at IS NOT NULL)
            AND (coalesce(p_query->>'productId','')='' OR r.product_id::text=p_query->>'productId'
              OR (coalesce((p_query->>'includeUnclassified')::boolean,false) AND r.product_id IS NULL))
            AND (coalesce(p_query->>'moduleId','')='' OR r.module_id::text=p_query->>'moduleId')
            AND (coalesce(p_query->>'tagId','')='' OR EXISTS(SELECT 1 FROM mini_social.revision_tags rt WHERE rt.revision_id=r.id AND rt.tag_id::text=p_query->>'tagId'))
        ), paged AS (
          SELECT * FROM filtered ORDER BY CASE WHEN pinned THEN pinned_at ELSE last_published_at END DESC, article_code DESC
          LIMIT size OFFSET (requested_page::bigint-1)*size
        ) SELECT (SELECT count(*) FROM filtered),coalesce(jsonb_agg(mini_social.public_card(paged::mini_social.articles)
          ORDER BY CASE WHEN pinned THEN pinned_at ELSE last_published_at END DESC,article_code DESC),'[]'::jsonb)
          INTO total,items FROM paged;
        RETURN jsonb_build_object('status',200,'body',jsonb_build_object('items',items,'total',total,'page',requested_page,'pageSize',size));
    END IF;

    IF p_method='GET' AND p_path ~ '^articles/(by-code/)?[1-9][0-9]*$' THEN
        code := substring(p_path FROM '[0-9]+$')::integer;
        SELECT * INTO article FROM mini_social.articles a WHERE a.article_code=code AND a.has_ever_published AND a.state IN ('published','archived');
        IF article.id IS NULL THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
        IF article.state='archived' THEN
          SELECT mini_social.public_card(a) INTO result FROM mini_social.articles a WHERE a.id=article.replacement_article_id AND a.state='published';
          RETURN jsonb_build_object('status',410,'body',jsonb_build_object('code',code,'state','archived',
            'message','Bài viết đã ngừng áp dụng.','replacement',CASE WHEN result IS NOT NULL THEN jsonb_build_object('code',result->'code','title',result->'title','url',result->'url') END));
        END IF;
        IF EXISTS(SELECT 1 FROM mini_social.revision_attachment_refs ref WHERE ref.revision_id=article.published_revision_id) THEN
          RAISE SQLSTATE 'PT501' USING MESSAGE='attachments_migration_pending';
        END IF;
        SELECT * INTO revision FROM mini_social.article_revisions r WHERE r.id=article.published_revision_id AND r.article_id=article.id;
        result := mini_social.public_card(article) || jsonb_build_object('descriptionDoc',revision.description_doc,
          'resolutionDoc',revision.resolution_doc,'richTextVersion',revision.rich_text_version,
          'errorCodes',revision.error_codes,'alternativePhrases',revision.alternative_phrases,'attachments','[]'::jsonb);
        RETURN jsonb_build_object('status',200,'body',result);
    END IF;

    IF p_method='GET' AND p_path='admin/articles' THEN
        IF state_filter NOT IN ('','draft','published','archived') THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_article_filters'; END IF;
        WITH filtered AS (
          SELECT a.article_code AS code,a.state,coalesce(d.title,p.title,'') AS title,
            a.working_draft_id IS NOT NULL AS "hasDraft",a.pinned_at AS "pinnedAt",
            encode(int8send(a.row_version),'base64') AS "articleVersion"
          FROM mini_social.articles a
          LEFT JOIN mini_social.article_revisions d ON d.id=a.working_draft_id
          LEFT JOIN mini_social.article_revisions p ON p.id=a.published_revision_id
          WHERE (state_filter='' OR a.state=state_filter) AND (NOT pinned OR a.pinned_at IS NOT NULL)
            AND (NOT unpinned OR a.pinned_at IS NULL)
            AND (NOT (p_query ? 'hasDraft') OR (a.working_draft_id IS NOT NULL)=(p_query->>'hasDraft')::boolean)
            AND (q='' OR strpos(a.article_code::text,trim(leading '#' from q))>0 OR strpos(lower(coalesce(d.title,p.title,'')),lower(q))>0)
        ), paged AS (SELECT * FROM filtered ORDER BY filtered.code DESC LIMIT size OFFSET (requested_page::bigint-1)*size)
        SELECT (SELECT count(*) FROM filtered),coalesce(jsonb_agg(to_jsonb(paged) ORDER BY paged.code DESC),'[]'::jsonb) INTO total,items FROM paged;
        RETURN jsonb_build_object('status',200,'body',jsonb_build_object('items',items,'total',total,'page',requested_page,'pageSize',size));
    END IF;

    IF p_method='POST' AND p_path ~ '^admin/articles/[1-9][0-9]*/(pin|unpin)$' THEN
        target_pin := right(p_path,6) <> '/unpin';
        code := split_part(p_path,'/',3)::integer;
        IF target_pin AND (p_key IS NULL OR length(p_key) NOT BETWEEN 1 AND 128 OR p_key ~ '[[:space:],]') THEN
            RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_idempotency_key';
        END IF;
        SELECT * INTO article FROM mini_social.articles a WHERE a.article_code=code FOR UPDATE;
        IF article.id IS NULL THEN RAISE SQLSTATE 'PT404' USING MESSAGE='not_found'; END IF;
        IF target_pin THEN
          key_hash := sha256(convert_to(p_key,'UTF8'));
          fingerprint := sha256(convert_to(p_path||coalesce(p_body->>'articleVersion',''),'UTF8'));
          -- Serialize the same key even when two requests target different articles.
          PERFORM pg_advisory_xact_lock(hashtextextended(actor.id::text||'article:pin'||p_key,0));
          DELETE FROM mini_social.operation_receipts WHERE actor_id=actor.id AND scope='article:pin' AND idempotency_key_hash=key_hash AND expires_at<=now();
          SELECT * INTO receipt FROM mini_social.operation_receipts WHERE actor_id=actor.id AND scope='article:pin' AND idempotency_key_hash=key_hash;
          IF receipt.actor_id IS NOT NULL THEN
            IF receipt.request_fingerprint<>fingerprint THEN RAISE SQLSTATE 'PT409' USING MESSAGE='idempotency_conflict'; END IF;
            RETURN jsonb_build_object('status',200,'body',receipt.result_payload);
          END IF;
        END IF;
        IF coalesce(p_body->>'articleVersion','')='' THEN RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_article_version'; END IF;
        IF p_body->>'articleVersion' <> encode(int8send(article.row_version),'base64') THEN RAISE SQLSTATE 'PT409' USING MESSAGE='concurrency_conflict'; END IF;
        IF article.state<>'published' THEN RAISE SQLSTATE 'PT409' USING MESSAGE='article_not_published'; END IF;
        UPDATE mini_social.articles SET pinned_at=CASE WHEN target_pin THEN now() END,row_version=row_version+1
          WHERE id=article.id AND (pinned_at IS NOT NULL)<>target_pin RETURNING * INTO article;
        IF NOT FOUND THEN SELECT * INTO article FROM mini_social.articles a WHERE a.article_code=code; END IF;
        result := jsonb_build_object('code',code,'pinnedAt',article.pinned_at,'articleVersion',encode(int8send(article.row_version),'base64'));
        IF target_pin THEN
          INSERT INTO mini_social.operation_receipts(actor_id,scope,idempotency_key_hash,request_fingerprint,resource_id,result_version,expires_at,result_payload)
            VALUES(actor.id,'article:pin',key_hash,fingerprint,article.id,article.row_version,now()+interval '24 hours',result);
        END IF;
        RETURN jsonb_build_object('status',200,'body',result);
    END IF;
    RAISE SQLSTATE 'PT501' USING MESSAGE='migration_pending';
EXCEPTION
    WHEN invalid_text_representation OR numeric_value_out_of_range OR invalid_parameter_value THEN
      RAISE SQLSTATE 'PT422' USING MESSAGE='invalid_request';
END;
$$;
REVOKE ALL ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mini_social_api(text,text,jsonb,jsonb,text) TO authenticated;

-- No public bucket, signed URLs, browser policies or arbitrary file downloads.
INSERT INTO storage.buckets(id,name,public,file_size_limit)
  VALUES('mini-social-private','mini-social-private',false,20971520);
