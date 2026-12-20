-- Structural baseline only: application ports and Auth integration follow in later migrations.
-- Deliberately fails if mini_social already exists; never overwrite an existing schema.
CREATE SCHEMA mini_social;

CREATE SEQUENCE mini_social.article_code_seq AS integer START WITH 1000 NO CYCLE;

CREATE TABLE mini_social.users (
    id uuid PRIMARY KEY,
    login_name text NOT NULL,
    normalized_login_name text NOT NULL UNIQUE,
    display_name text NOT NULL,
    password_hash text NOT NULL,
    access_failed_count integer NOT NULL DEFAULT 0 CHECK (access_failed_count >= 0),
    lockout_until timestamptz,
    is_active boolean NOT NULL DEFAULT true,
    must_change_password boolean NOT NULL DEFAULT false,
    temp_password_expires_at timestamptz,
    security_version bigint NOT NULL DEFAULT 1 CHECK (security_version > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by_user_id uuid REFERENCES mini_social.users,
    row_version bigint NOT NULL DEFAULT 1 CHECK (row_version > 0)
);

CREATE TABLE mini_social.roles (
    id uuid PRIMARY KEY,
    name text NOT NULL CHECK (name IN ('Admin', 'Viewer')),
    normalized_name text NOT NULL UNIQUE CHECK (normalized_name = upper(name))
);

CREATE TABLE mini_social.user_roles (
    user_id uuid NOT NULL REFERENCES mini_social.users,
    role_id uuid NOT NULL REFERENCES mini_social.roles,
    PRIMARY KEY (user_id, role_id),
    UNIQUE (user_id)
);

CREATE TABLE mini_social.user_sessions (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES mini_social.users,
    ticket_hash bytea NOT NULL UNIQUE,
    issued_at timestamptz NOT NULL,
    last_seen_at timestamptz NOT NULL,
    absolute_expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    security_version bigint NOT NULL CHECK (security_version > 0),
    CHECK (absolute_expires_at > issued_at)
);
CREATE INDEX user_sessions_user_expiration ON mini_social.user_sessions (user_id, revoked_at, absolute_expires_at);

CREATE TABLE mini_social.products (
    id uuid PRIMARY KEY,
    name text NOT NULL,
    normalized_name text NOT NULL UNIQUE,
    is_active boolean NOT NULL DEFAULT true,
    row_version bigint NOT NULL DEFAULT 1 CHECK (row_version > 0)
);

CREATE TABLE mini_social.modules (
    id uuid PRIMARY KEY,
    product_id uuid NOT NULL REFERENCES mini_social.products,
    name text NOT NULL,
    normalized_name text NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    row_version bigint NOT NULL DEFAULT 1 CHECK (row_version > 0),
    UNIQUE (product_id, normalized_name),
    UNIQUE (product_id, id)
);

CREATE TABLE mini_social.tags (
    id uuid PRIMARY KEY,
    name text NOT NULL,
    normalized_name text NOT NULL UNIQUE,
    is_active boolean NOT NULL DEFAULT true,
    row_version bigint NOT NULL DEFAULT 1 CHECK (row_version > 0)
);

CREATE TABLE mini_social.search_aliases (
    id uuid PRIMARY KEY,
    product_id uuid REFERENCES mini_social.products,
    source_phrase text NOT NULL,
    normalized_source text NOT NULL,
    expansion_phrase text NOT NULL,
    normalized_expansion text NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    updated_at timestamptz NOT NULL DEFAULT now(),
    updated_by_user_id uuid NOT NULL REFERENCES mini_social.users,
    row_version bigint NOT NULL DEFAULT 1 CHECK (row_version > 0)
);
CREATE UNIQUE INDEX search_aliases_global_scope ON mini_social.search_aliases (normalized_source, normalized_expansion)
    WHERE product_id IS NULL;
CREATE UNIQUE INDEX search_aliases_product_scope ON mini_social.search_aliases (product_id, normalized_source, normalized_expansion)
    WHERE product_id IS NOT NULL;

CREATE TABLE mini_social.articles (
    id uuid PRIMARY KEY,
    article_code integer NOT NULL UNIQUE DEFAULT nextval('mini_social.article_code_seq') CHECK (article_code > 0),
    state text NOT NULL CHECK (state IN ('draft', 'published', 'archived')),
    has_ever_published boolean NOT NULL DEFAULT false,
    published_revision_id uuid,
    working_draft_id uuid,
    replacement_article_id uuid REFERENCES mini_social.articles,
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by_user_id uuid NOT NULL REFERENCES mini_social.users,
    last_published_at timestamptz,
    pinned_at timestamptz,
    archived_at timestamptz,
    row_version bigint NOT NULL DEFAULT 1 CHECK (row_version > 0),
    CHECK (state <> 'published' OR published_revision_id IS NOT NULL),
    CHECK (has_ever_published = (published_revision_id IS NOT NULL)),
    CHECK (state <> 'draft' OR NOT has_ever_published),
    CHECK (pinned_at IS NULL OR state = 'published'),
    CHECK (replacement_article_id IS DISTINCT FROM id),
    CHECK (working_draft_id IS NULL OR working_draft_id IS DISTINCT FROM published_revision_id)
);
ALTER SEQUENCE mini_social.article_code_seq OWNED BY mini_social.articles.article_code;
CREATE INDEX articles_browse ON mini_social.articles (state, last_published_at DESC, article_code DESC);
CREATE INDEX articles_pinned ON mini_social.articles (pinned_at DESC, article_code DESC) WHERE pinned_at IS NOT NULL;

CREATE TABLE mini_social.article_revisions (
    id uuid PRIMARY KEY,
    article_id uuid NOT NULL REFERENCES mini_social.articles,
    revision_number integer CHECK (revision_number > 0),
    state text NOT NULL CHECK (state IN ('working', 'published')),
    title text NOT NULL DEFAULT '',
    description_doc jsonb NOT NULL,
    resolution_doc jsonb NOT NULL,
    rich_text_version integer NOT NULL DEFAULT 1 CHECK (rich_text_version > 0),
    description_text text NOT NULL DEFAULT '',
    resolution_text text NOT NULL DEFAULT '',
    product_id uuid REFERENCES mini_social.products,
    module_id uuid,
    applied_versions text,
    error_codes text[] NOT NULL DEFAULT '{}',
    alternative_phrases text[] NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    updated_by_user_id uuid REFERENCES mini_social.users,
    published_at timestamptz,
    published_by_user_id uuid REFERENCES mini_social.users,
    verified_at timestamptz,
    restored_from_revision_id uuid,
    publish_operation_id uuid,
    row_version bigint NOT NULL DEFAULT 1 CHECK (row_version > 0),
    UNIQUE (article_id, id),
    UNIQUE (article_id, revision_number),
    FOREIGN KEY (product_id, module_id) REFERENCES mini_social.modules (product_id, id),
    FOREIGN KEY (article_id, restored_from_revision_id) REFERENCES mini_social.article_revisions (article_id, id),
    CHECK (module_id IS NULL OR product_id IS NOT NULL),
    CHECK (
        (state = 'working' AND revision_number IS NULL AND published_at IS NULL AND published_by_user_id IS NULL)
        OR (state = 'published' AND revision_number IS NOT NULL AND published_at IS NOT NULL AND published_by_user_id IS NOT NULL)
    )
);
CREATE UNIQUE INDEX article_revisions_one_working ON mini_social.article_revisions (article_id) WHERE state = 'working';
CREATE INDEX article_revisions_publisher_date ON mini_social.article_revisions (published_by_user_id, published_at DESC);

ALTER TABLE mini_social.articles
    ADD CONSTRAINT articles_public_revision_same_article FOREIGN KEY (id, published_revision_id)
        REFERENCES mini_social.article_revisions (article_id, id),
    ADD CONSTRAINT articles_working_revision_same_article FOREIGN KEY (id, working_draft_id)
        REFERENCES mini_social.article_revisions (article_id, id);

CREATE TABLE mini_social.revision_tags (
    revision_id uuid NOT NULL REFERENCES mini_social.article_revisions,
    tag_id uuid NOT NULL REFERENCES mini_social.tags,
    PRIMARY KEY (revision_id, tag_id)
);
CREATE INDEX revision_tags_by_tag ON mini_social.revision_tags (tag_id, revision_id);

CREATE TABLE mini_social.attachments (
    id uuid PRIMARY KEY,
    article_id uuid NOT NULL REFERENCES mini_social.articles,
    storage_key text NOT NULL UNIQUE,
    original_name text NOT NULL,
    detected_mime text,
    byte_size bigint NOT NULL CHECK (byte_size > 0 AND byte_size <= 20971520),
    sha256 bytea NOT NULL CHECK (octet_length(sha256) = 32),
    status text NOT NULL CHECK (status IN ('uploading','pending','ready','rejected','failed','deleting','deleted')),
    scan_result_code text,
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by_user_id uuid NOT NULL REFERENCES mini_social.users,
    ready_at timestamptz,
    thumbnail_key text,
    row_version bigint NOT NULL DEFAULT 1 CHECK (row_version > 0),
    UNIQUE (article_id, id)
);
CREATE INDEX attachments_by_article_status ON mini_social.attachments (article_id, status, created_at);

CREATE TABLE mini_social.revision_attachment_refs (
    article_id uuid NOT NULL,
    revision_id uuid NOT NULL,
    attachment_id uuid NOT NULL,
    section text NOT NULL CHECK (section IN ('description', 'resolution')),
    position integer NOT NULL CHECK (position >= 0),
    caption text,
    PRIMARY KEY (revision_id, attachment_id, section),
    FOREIGN KEY (article_id, revision_id) REFERENCES mini_social.article_revisions (article_id, id),
    FOREIGN KEY (article_id, attachment_id) REFERENCES mini_social.attachments (article_id, id)
);
CREATE INDEX revision_attachment_refs_by_attachment ON mini_social.revision_attachment_refs (attachment_id);

CREATE TABLE mini_social.background_jobs (
    id uuid PRIMARY KEY,
    kind text NOT NULL,
    entity_id uuid NOT NULL,
    revision_id uuid REFERENCES mini_social.article_revisions,
    version_key text NOT NULL,
    status text NOT NULL CHECK (status IN ('pending', 'running', 'ready', 'failed')),
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    next_attempt_at timestamptz NOT NULL,
    lease_owner text,
    lease_until timestamptz,
    error_code text,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX background_jobs_schedule ON mini_social.background_jobs (status, next_attempt_at);
CREATE UNIQUE INDEX background_jobs_unfinished ON mini_social.background_jobs (kind, entity_id, version_key)
    WHERE status IN ('pending', 'running');

CREATE TABLE mini_social.operation_receipts (
    actor_id uuid NOT NULL REFERENCES mini_social.users,
    scope text NOT NULL,
    idempotency_key_hash bytea NOT NULL,
    request_fingerprint bytea NOT NULL,
    resource_id uuid,
    result_version bigint,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    PRIMARY KEY (actor_id, scope, idempotency_key_hash),
    CHECK (expires_at > created_at)
);
CREATE INDEX operation_receipts_expiry ON mini_social.operation_receipts (expires_at);

ALTER TABLE mini_social.users ADD COLUMN failed_login_window_started_at timestamptz;
ALTER TABLE mini_social.operation_receipts ADD COLUMN result_payload jsonb;

-- Private baseline: no browser access until reviewed RPC/RLS migrations exist.
ALTER TABLE mini_social.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_social.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_social.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_social.user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_social.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_social.modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_social.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_social.search_aliases ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_social.articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_social.article_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_social.revision_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_social.attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_social.revision_attachment_refs ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_social.background_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE mini_social.operation_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON SCHEMA mini_social FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA mini_social FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA mini_social FROM PUBLIC, anon, authenticated;
