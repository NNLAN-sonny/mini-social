INSERT INTO mini_social.roles (id, name, normalized_name)
SELECT md5('mini-social:role:' || name)::uuid, name, upper(name)
FROM (VALUES ('Admin'), ('Viewer')) AS roles(name);

WITH sample_people(seed_key, display_name, role_name, password_hash) AS (
    VALUES ('admin-a', 'Admin A', 'Admin', @admin_a_hash),
           ('admin-b', 'Admin B', 'Admin', @admin_b_hash),
           ('admin-c', 'Admin C', 'Admin', @admin_c_hash),
           ('viewer', 'Người xem mẫu', 'Viewer', @viewer_hash)
), inserted_users AS (
    INSERT INTO mini_social.users
        (id, login_name, normalized_login_name, display_name, password_hash, must_change_password, temp_password_expires_at)
    SELECT md5('mini-social:user:' || seed_key)::uuid, seed_key || '@seed.example.invalid',
           upper(seed_key || '@seed.example.invalid'), display_name, password_hash, true, now() + interval '24 hours'
    FROM sample_people
    RETURNING id, login_name
)
INSERT INTO mini_social.user_roles (user_id, role_id)
SELECT u.id, md5('mini-social:role:' || p.role_name)::uuid
FROM inserted_users u JOIN sample_people p ON u.login_name = p.seed_key || '@seed.example.invalid';

INSERT INTO mini_social.products (id, name, normalized_name)
VALUES (md5('mini-social:product:sales')::uuid, 'Quản lý bán hàng', 'quan ly ban hang'),
       (md5('mini-social:product:inventory')::uuid, 'Quản lý kho', 'quan ly kho');

INSERT INTO mini_social.modules (id, product_id, name, normalized_name)
VALUES (md5('mini-social:module:orders')::uuid, md5('mini-social:product:sales')::uuid, 'Đơn bán hàng', 'don ban hang'),
       (md5('mini-social:module:receipts')::uuid, md5('mini-social:product:inventory')::uuid, 'Phiếu nhập kho', 'phieu nhap kho');

INSERT INTO mini_social.tags (id, name, normalized_name, is_active)
VALUES (md5('mini-social:tag:save')::uuid, 'Lưu chứng từ', 'luu chung tu', true),
       (md5('mini-social:tag:legacy')::uuid, 'Giao diện cũ', 'giao dien cu', false);

INSERT INTO mini_social.search_aliases
    (id, product_id, source_phrase, normalized_source, expansion_phrase, normalized_expansion, updated_by_user_id)
VALUES (md5('mini-social:alias:spinner')::uuid, NULL,
        'quay mãi', 'quay mai', 'đang tải', 'dang tai', md5('mini-social:user:admin-b')::uuid),
       (md5('mini-social:alias:order')::uuid, md5('mini-social:product:sales')::uuid,
        'đơn không vô', 'don khong vo', 'lưu đơn', 'luu don', md5('mini-social:user:admin-b')::uuid);

INSERT INTO mini_social.articles (id, article_code, state, created_at, created_by_user_id)
SELECT md5('mini-social:article:' || code)::uuid, code, 'draft', now() - interval '30 days',
       md5('mini-social:user:admin-a')::uuid
FROM generate_series(123, 130) AS codes(code);

WITH fixtures(code, revision, title, description, resolution, product, module, errors, phrases, publisher, days_ago) AS (
    VALUES
    (123, 1, 'Lưu đơn hàng báo E101', 'Quy trình cũ khi lưu đơn hàng.',
        'Ghi lại thông báo và chuyển cho người phụ trách.', 'sales', 'orders',
        ARRAY['E101'], ARRAY['không lưu được đơn'], 'admin-b', 15),
    (123, 2, 'Lưu đơn hàng báo E101', 'Bấm lưu đơn rồi hiện mã E101 hoặc vòng tải kéo dài.',
        'Kiểm tra trường khách hàng, tải lại danh sách rồi mở và lưu đơn một lần.', 'sales', 'orders',
        ARRAY['E101'], ARRAY['bấm lưu quay mãi'], 'admin-c', 2),
    (123, NULL, 'Bản nháp sửa hướng dẫn lưu đơn', 'Thêm trường hợp còn đang xác minh.',
        'Rà lại bước ghi nhận lỗi trước khi xuất bản.', 'sales', 'orders',
        ARRAY['E101'], ARRAY[]::text[], NULL, 0),
    (124, NULL, 'Bản nháp kiểm tra báo cáo cuối ngày', 'Báo cáo mẫu chưa hoàn tất.',
        '', NULL, NULL, ARRAY[]::text[], ARRAY[]::text[], NULL, 0),
    (125, 1, 'Lưu đơn trên giao diện cũ', 'Lỗi trên phiên bản giao diện đã ngừng dùng.',
        'Xem hướng dẫn thay thế cho giao diện hiện tại.', 'sales', 'orders',
        ARRAY['E099'], ARRAY[]::text[], 'admin-a', 20),
    (126, 1, 'Phiếu nhập kho báo E101', 'Lưu phiếu nhập kho báo E101 khi thiếu kho nhận.',
        'Chọn kho nhận và kiểm tra lại danh sách hàng nhập.', 'inventory', 'receipts',
        ARRAY['E101'], ARRAY['không nhập được kho'], 'admin-b', 1),
    (127, 1, 'Không thấy nút in phiếu', 'Thanh công cụ bị thu gọn.',
        'Mở rộng thanh công cụ rồi chọn In.', NULL, NULL, ARRAY[]::text[], ARRAY[]::text[], 'admin-c', 3),
    (128, 1, 'Đơn hàng vẫn ở trạng thái đang tải', 'Thông báo đang tải kéo dài sau khi mở đơn.',
        'Tải lại danh sách rồi mở lại đơn đang kiểm tra.', 'sales', 'orders',
        ARRAY['E110'], ARRAY[]::text[], 'admin-a', 4),
    (129, 1, 'Thiếu quyền xem báo cáo', 'Tài khoản mẫu không thấy mục báo cáo.',
        'Nhờ người quản trị kiểm tra vai trò của tài khoản.', NULL, NULL,
        ARRAY[]::text[], ARRAY[]::text[], 'admin-c', 5),
    (130, 1, 'Kiểm tra ngày chứng từ', 'Ngày chứng từ lệch với ngày người dùng chọn.',
        'Kiểm tra múi giờ hiển thị và nhập lại ngày chứng từ.', 'inventory', 'receipts',
        ARRAY[]::text[], ARRAY[]::text[], 'admin-b', 6)
)
INSERT INTO mini_social.article_revisions
    (id, article_id, revision_number, state, title, description_doc, resolution_doc, description_text, resolution_text,
     product_id, module_id, error_codes, alternative_phrases, created_at, updated_at, updated_by_user_id,
     published_at, published_by_user_id, verified_at)
SELECT md5('mini-social:revision:' || code || ':' || coalesce(revision::text, 'draft'))::uuid,
       md5('mini-social:article:' || code)::uuid, revision,
       CASE WHEN revision IS NULL THEN 'working' ELSE 'published' END, title,
       jsonb_build_object('type', 'doc', 'content', jsonb_build_array(jsonb_build_object('type', 'paragraph',
           'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', description))))),
       CASE WHEN resolution = '' THEN '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb
       ELSE jsonb_build_object('type', 'doc', 'content', jsonb_build_array(jsonb_build_object('type', 'paragraph',
           'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', resolution))))) END,
       description, resolution, md5('mini-social:product:' || product)::uuid,
       md5('mini-social:module:' || module)::uuid, errors, phrases, now() - interval '25 days',
       now() - make_interval(days => days_ago), md5('mini-social:user:admin-b')::uuid,
       CASE WHEN publisher IS NOT NULL THEN now() - make_interval(days => days_ago) END,
       md5('mini-social:user:' || publisher)::uuid,
       CASE WHEN publisher IS NOT NULL THEN now() - make_interval(days => days_ago) END
FROM fixtures;

UPDATE mini_social.articles a
SET state = CASE WHEN a.article_code = 125 THEN 'archived' ELSE 'published' END,
    has_ever_published = true,
    published_revision_id = r.id,
    last_published_at = r.published_at,
    pinned_at = CASE WHEN a.article_code IN (123, 126, 127, 128, 129) THEN r.published_at END,
    archived_at = CASE WHEN a.article_code = 125 THEN now() - interval '10 days' END,
    replacement_article_id = CASE WHEN a.article_code = 125 THEN md5('mini-social:article:123')::uuid END
FROM mini_social.article_revisions r
WHERE a.id = r.article_id AND r.revision_number = CASE WHEN a.article_code = 123 THEN 2 ELSE 1 END;

UPDATE mini_social.articles a
SET working_draft_id = r.id
FROM mini_social.article_revisions r
WHERE a.id = r.article_id AND r.state = 'working';

INSERT INTO mini_social.revision_tags (revision_id, tag_id)
VALUES (md5('mini-social:revision:123:2')::uuid, md5('mini-social:tag:save')::uuid),
       (md5('mini-social:revision:125:1')::uuid, md5('mini-social:tag:legacy')::uuid);

INSERT INTO mini_social.attachments
    (id, article_id, storage_key, original_name, detected_mime, byte_size, sha256, status, created_by_user_id, ready_at)
VALUES (md5('mini-social:file:current')::uuid, md5('mini-social:article:123')::uuid,
        @current_key, 'checklist-luu-don.txt', 'text/plain', @current_size, @current_hash,
        'ready', md5('mini-social:user:admin-b')::uuid, now()),
       (md5('mini-social:file:history')::uuid, md5('mini-social:article:123')::uuid,
        @history_key, 'ghi-chu-quy-trinh-cu.txt', 'text/plain', @history_size, @history_hash,
        'ready', md5('mini-social:user:admin-b')::uuid, now());

INSERT INTO mini_social.revision_attachment_refs (article_id, revision_id, attachment_id, section, position, caption)
VALUES (md5('mini-social:article:123')::uuid, md5('mini-social:revision:123:2')::uuid,
        md5('mini-social:file:current')::uuid, 'resolution', 0, 'Checklist hiện hành'),
       (md5('mini-social:article:123')::uuid, md5('mini-social:revision:123:1')::uuid,
        md5('mini-social:file:history')::uuid, 'resolution', 0, 'Tệp của bản lịch sử');
