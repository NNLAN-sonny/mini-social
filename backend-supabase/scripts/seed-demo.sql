-- Chạy TOÀN BỘ file trong Supabase SQL Editor, với role postgres.
-- Yêu cầu: đã áp đủ 6 migrations và có Admin Auth liên kết mini_social.users.
-- Không tạo tài khoản/mật khẩu, session hoặc tệp Storage giả.
-- Chạy lại giữ nguyên bài mẫu đã có, kể cả khi bạn đã sửa/ghim/lưu trữ chúng.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '60s';
SELECT pg_advisory_xact_lock(20261220, 1);

DO $seed$
DECLARE
  v_actor mini_social.users;
  v_sales uuid;
  v_invoices uuid;
  v_orders uuid;
  v_issuance uuid;
  v_saving uuid;
  v_display uuid;
  v_sync uuid;
  v_product uuid;
  v_module uuid;
  v_tag uuid;
  v_item jsonb;
  v_article uuid;
  v_revision uuid;
  v_previous uuid;
  v_working uuid;
  v_description jsonb;
  v_resolution jsonb;
  v_published_at timestamptz;
  v_number integer;
  v_revision_count integer;
  v_index integer;
  v_created integer := 0;
  v_skipped integer := 0;
BEGIN
  IF to_regprocedure('public.mini_social_file_action(uuid,text,jsonb)') IS NULL
     OR to_regprocedure('mini_social.doc_text(jsonb,text[],integer)') IS NULL
     OR to_regprocedure('mini_social.search_text(text)') IS NULL THEN
    RAISE EXCEPTION 'Thiếu migration. Áp đủ 6 file supabase/migrations/ trước khi seed.';
  END IF;

  -- Dùng Admin hợp lệ được tạo sớm nhất; không cần nhập email hay tạo tài khoản.
  SELECT u.* INTO v_actor
  FROM mini_social.users u
  JOIN auth.users au ON au.id = u.auth_user_id
  JOIN mini_social.user_roles ur ON ur.user_id = u.id
  JOIN mini_social.roles r ON r.id = ur.role_id AND r.name = 'Admin'
  WHERE u.is_active AND NOT u.must_change_password
    AND (u.lockout_until IS NULL OR u.lockout_until <= now())
  ORDER BY u.created_at, u.id
  LIMIT 1
  FOR SHARE OF u;

  IF v_actor.id IS NULL THEN
    RAISE EXCEPTION 'Chưa có Admin đang hoạt động đã liên kết Supabase Auth để làm người tạo bài.';
  END IF;

  -- Tái sử dụng danh mục cùng normalized_name; không đổi tên/trạng thái mục đã có.
  INSERT INTO mini_social.products(id, name, normalized_name) VALUES
    ('5eed1000-0000-4000-8000-000000000001', 'VACOM Bán hàng', mini_social.normalized('VACOM Bán hàng')),
    ('5eed1000-0000-4000-8000-000000000002', 'VACOM Hóa đơn', mini_social.normalized('VACOM Hóa đơn'))
  ON CONFLICT DO NOTHING;
  SELECT id INTO STRICT v_sales FROM mini_social.products
  WHERE id = '5eed1000-0000-4000-8000-000000000001' OR normalized_name = mini_social.normalized('VACOM Bán hàng')
  ORDER BY (id = '5eed1000-0000-4000-8000-000000000001') DESC LIMIT 1;
  SELECT id INTO STRICT v_invoices FROM mini_social.products
  WHERE id = '5eed1000-0000-4000-8000-000000000002' OR normalized_name = mini_social.normalized('VACOM Hóa đơn')
  ORDER BY (id = '5eed1000-0000-4000-8000-000000000002') DESC LIMIT 1;

  INSERT INTO mini_social.modules(id, product_id, name, normalized_name) VALUES
    ('5eed2000-0000-4000-8000-000000000001', v_sales, 'Đơn hàng', mini_social.normalized('Đơn hàng')),
    ('5eed2000-0000-4000-8000-000000000002', v_invoices, 'Phát hành', mini_social.normalized('Phát hành'))
  ON CONFLICT DO NOTHING;
  SELECT id INTO STRICT v_orders FROM mini_social.modules WHERE product_id = v_sales
    AND (id = '5eed2000-0000-4000-8000-000000000001' OR normalized_name = mini_social.normalized('Đơn hàng'))
  ORDER BY (id = '5eed2000-0000-4000-8000-000000000001') DESC LIMIT 1;
  SELECT id INTO STRICT v_issuance FROM mini_social.modules WHERE product_id = v_invoices
    AND (id = '5eed2000-0000-4000-8000-000000000002' OR normalized_name = mini_social.normalized('Phát hành'))
  ORDER BY (id = '5eed2000-0000-4000-8000-000000000002') DESC LIMIT 1;

  INSERT INTO mini_social.tags(id, name, normalized_name) VALUES
    ('5eed3000-0000-4000-8000-000000000001', 'Lưu dữ liệu', mini_social.normalized('Lưu dữ liệu')),
    ('5eed3000-0000-4000-8000-000000000002', 'Hiển thị', mini_social.normalized('Hiển thị')),
    ('5eed3000-0000-4000-8000-000000000003', 'Đồng bộ', mini_social.normalized('Đồng bộ'))
  ON CONFLICT DO NOTHING;
  SELECT id INTO STRICT v_saving FROM mini_social.tags
  WHERE id = '5eed3000-0000-4000-8000-000000000001' OR normalized_name = mini_social.normalized('Lưu dữ liệu')
  ORDER BY (id = '5eed3000-0000-4000-8000-000000000001') DESC LIMIT 1;
  SELECT id INTO STRICT v_display FROM mini_social.tags
  WHERE id = '5eed3000-0000-4000-8000-000000000002' OR normalized_name = mini_social.normalized('Hiển thị')
  ORDER BY (id = '5eed3000-0000-4000-8000-000000000002') DESC LIMIT 1;
  SELECT id INTO STRICT v_sync FROM mini_social.tags
  WHERE id = '5eed3000-0000-4000-8000-000000000003' OR normalized_name = mini_social.normalized('Đồng bộ')
  ORDER BY (id = '5eed3000-0000-4000-8000-000000000003') DESC LIMIT 1;

  INSERT INTO mini_social.search_aliases (
    id, product_id, source_phrase, normalized_source, expansion_phrase, normalized_expansion, updated_by_user_id
  ) VALUES
    ('5eed4000-0000-4000-8000-000000000001', v_sales, 'ghi đơn', mini_social.normalized('ghi đơn'),
     'lưu đơn', mini_social.normalized('lưu đơn'), v_actor.id),
    ('5eed4000-0000-4000-8000-000000000002', NULL, 'không thấy hóa đơn', mini_social.normalized('không thấy hóa đơn'),
     'hóa đơn', mini_social.normalized('hóa đơn'), v_actor.id)
  ON CONFLICT DO NOTHING;

  -- ID cố định nhận diện seed; mã bài luôn để sequence tự cấp (không gán #123).
  FOR v_item IN SELECT value FROM jsonb_array_elements($data$[
    {"n":1,"state":"published","product":"sales","tag":"saving","pin":true,"history":true,
     "title":"Không lưu được đơn hàng",
     "description":"Sau khi chọn Lưu trên màn hình lập đơn bán hàng, trạng thái xử lý kéo dài và chưa hiển thị thông báo hoàn tất. Có thể kèm mã E101.",
     "steps":["Ghi lại mã đơn đang thao tác và thời điểm xảy ra lỗi. Không bấm Lưu liên tục khi màn hình còn đang xử lý.","Mở danh sách đơn hàng ở tab khác và tìm theo mã đơn. Nếu đơn đã xuất hiện, mở lại để đối chiếu nội dung.","Nếu đơn chưa xuất hiện hoặc vẫn báo lỗi, giữ thông tin đã ghi nhận và chuyển cho kỹ thuật."],
     "versions":"3.8.2–3.8.4","errors":["E101"],"phrases":["bấm lưu nhưng không xong","đơn hàng chưa lưu"]},
    {"n":2,"state":"published","product":"invoices","tag":"display","pin":true,"working":true,
     "title":"Hóa đơn đã lập chưa hiển thị trên danh sách",
     "description":"Danh sách hóa đơn báo E101 khi người dùng tải lại sau khi lập chứng từ.",
     "steps":["Kiểm tra bộ lọc ngày lập và trạng thái trước khi đối chiếu danh sách.","Tìm theo số hóa đơn hoặc mã chứng từ đã ghi nhận.","Nếu vẫn chưa thấy hóa đơn, gửi số chứng từ và thời điểm lập cho kỹ thuật; không lập lại ngay."],
     "versions":"2.6","errors":["E101"],"phrases":["hóa đơn không hiện"]},
    {"n":3,"state":"published","tag":"sync",
     "title":"Thông báo lỗi 123 khi đồng bộ danh mục",
     "description":"Hệ thống hiển thị mã lỗi 123 khi đồng bộ danh mục. Thông tin phân loại đang được rà soát.",
     "steps":["Ghi lại mã lỗi, thời điểm và tên danh mục đang đồng bộ.","Chuyển thông tin cho kỹ thuật để đối chiếu trước khi thực hiện lại."],
     "errors":["123"],"phrases":["đồng bộ danh mục bị lỗi"]},
    {"n":4,"state":"published","product":"sales","tag":"display","pin":true,
     "title":"Danh sách đơn hàng tải chậm",
     "description":"Màn hình danh sách đơn hàng chờ lâu khi chọn khoảng thời gian rộng.",
     "steps":["Thu hẹp bộ lọc thời gian rồi tải lại danh sách.","Ghi lại thời gian chờ và số lượng dòng kết quả để gửi kỹ thuật nếu tình trạng lặp lại."],
     "errors":[],"phrases":["danh sách chạy chậm"]},
    {"n":5,"state":"published","product":"invoices","tag":"display",
     "title":"Bản xem trước hóa đơn chưa hiển thị",
     "description":"Khung xem trước để trống sau khi mở hóa đơn vừa lập.",
     "steps":["Đối chiếu số hóa đơn và mở lại bản xem trước từ danh sách.","Nếu khung vẫn trống, ghi lại trình duyệt và thời điểm xảy ra để chuyển kỹ thuật."],
     "errors":[],"phrases":["xem trước bị trắng"]},
    {"n":6,"state":"published","product":"sales","tag":"saving",
     "title":"Lưu đơn bị gián đoạn khi kết nối không ổn định",
     "description":"Thao tác ghi nhận chứng từ bị gián đoạn khi kết nối mạng thay đổi.",
     "steps":["Kiểm tra trạng thái kết nối mạng.","Đối chiếu chứng từ trên danh sách trước khi thao tác lại để tránh tạo trùng."],
     "errors":[],"phrases":[]},
    {"n":7,"state":"published","product":"sales","tag":"saving",
     "title":"Chứng từ chưa phản hồi sau khi xác nhận",
     "description":"Màn hình lưu đơn chưa trả kết quả dù người dùng đã xác nhận một lần.",
     "steps":["Ghi lại mã chứng từ.","Mở danh sách để đối chiếu trạng thái hiện tại và chuyển thông tin cho kỹ thuật nếu chưa xác định được kết quả."],
     "errors":[],"phrases":[]},
    {"n":8,"state":"published","product":"sales","tag":"saving",
     "title":"Kiểm tra kết quả ghi nhận chứng từ",
     "description":"Người dùng cần xác nhận một chứng từ đã được ghi nhận hay chưa.",
     "steps":["Sau thao tác lưu đơn, tìm theo mã chứng từ trên danh sách.","Đối chiếu khách hàng, ngày lập và tổng tiền trước khi tiếp tục."],
     "errors":[],"phrases":[]},
    {"n":9,"state":"draft","product":"sales","tag":"saving",
     "title":"Hướng dẫn đang rà soát",
     "description":"Bản nháp nội bộ để kiểm tra màn hình soạn và xem trước.",
     "steps":["Đối chiếu nội dung với người phụ trách trước khi xuất bản."],"errors":[],"phrases":[]},
    {"n":10,"state":"archived","product":"sales","tag":"saving",
     "title":"Quy trình lưu đơn cũ",
     "description":"Bản hướng dẫn cũ cho đơn bán hàng chờ xử lý sau khi bấm Lưu. Bài đã được thay thế.",
     "steps":["Ghi lại mã đơn và đối chiếu đơn đã xuất hiện trong danh sách.","Nếu vẫn chưa thấy đơn, gửi thông tin cho kỹ thuật."],
     "errors":[],"phrases":[]},
    {"n":11,"state":"published","product":"sales","tag":"display","pin":true,
     "title":"Thanh toán chưa cập nhật trạng thái đơn hàng",
     "description":"Sau thao tác thanh toán, màn hình vẫn giữ trạng thái trước đó và hiển thị mã E110.",
     "steps":["Đối chiếu kết quả giao dịch và mã đơn trước khi thực hiện lại.","Ghi lại thời điểm, trạng thái hiển thị và mã lỗi để chuyển kỹ thuật."],
     "errors":["E110"],"phrases":["trạng thái thanh toán chưa đổi"]},
    {"n":12,"state":"draft",
     "title":"Nháp mới chưa có phương án xử lý",
     "description":"Ghi nhận ban đầu; chưa đủ nội dung để xuất bản.",
     "steps":[],"errors":[],"phrases":[]}
  ]$data$::jsonb) LOOP
    v_index := (v_item->>'n')::integer;
    v_article := ('5eed5000-0000-4000-8000-' || lpad(v_index::text, 12, '0'))::uuid;
    IF EXISTS (SELECT 1 FROM mini_social.articles WHERE id = v_article) THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    v_product := CASE v_item->>'product' WHEN 'sales' THEN v_sales WHEN 'invoices' THEN v_invoices END;
    v_module := CASE v_item->>'product' WHEN 'sales' THEN v_orders WHEN 'invoices' THEN v_issuance END;
    v_tag := CASE v_item->>'tag' WHEN 'saving' THEN v_saving WHEN 'display' THEN v_display WHEN 'sync' THEN v_sync END;
    v_published_at := now() - make_interval(days => 20 - v_index);
    v_description := jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
      jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
        jsonb_build_object('type', 'text', 'text', v_item->>'description')))));
    IF jsonb_array_length(v_item->'steps') > 0 THEN
      SELECT jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
        jsonb_build_object('type', 'orderedList', 'content', jsonb_agg(
          jsonb_build_object('type', 'listItem', 'content', jsonb_build_array(
            jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
              jsonb_build_object('type', 'text', 'text', step.value))))) ORDER BY step.ordinality))))
      INTO v_resolution FROM jsonb_array_elements_text(v_item->'steps') WITH ORDINALITY AS step(value, ordinality);
    ELSE
      v_resolution := '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb;
    END IF;

    INSERT INTO mini_social.articles(id, state, created_by_user_id, created_at)
    VALUES (v_article, 'draft', v_actor.id, v_published_at - interval '2 days');

    v_previous := NULL;
    v_revision_count := CASE WHEN coalesce((v_item->>'history')::boolean, false) THEN 2 ELSE 1 END;
    FOR v_number IN 1..v_revision_count LOOP
      v_revision := (CASE WHEN v_number = 1 THEN '5eed6000' ELSE '5eed7000' END
        || '-0000-4000-8000-' || lpad(v_index::text, 12, '0'))::uuid;
      INSERT INTO mini_social.article_revisions (
        id, article_id, revision_number, state, title, description_doc, resolution_doc,
        description_text, resolution_text, product_id, module_id, applied_versions,
        error_codes, alternative_phrases, created_at, updated_at, updated_by_user_id,
        published_at, published_by_user_id, verified_at
      ) VALUES (
        v_revision, v_article,
        CASE WHEN v_item->>'state' <> 'draft' THEN v_number END,
        CASE WHEN v_item->>'state' = 'draft' THEN 'working' ELSE 'published' END,
        '[DEMO] ' || (v_item->>'title'), v_description,
        CASE WHEN v_revision_count = 2 AND v_number = 1
          THEN jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
            jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
              jsonb_build_object('type', 'text', 'text', 'Ghi lại mã đơn và chuyển thông tin cho kỹ thuật.')))))
          ELSE v_resolution END,
        mini_social.doc_text(v_description),
        CASE WHEN v_revision_count = 2 AND v_number = 1 THEN 'Ghi lại mã đơn và chuyển thông tin cho kỹ thuật.'
          ELSE mini_social.doc_text(v_resolution) END,
        v_product, v_module, v_item->>'versions',
        ARRAY(SELECT jsonb_array_elements_text(v_item->'errors')),
        ARRAY(SELECT jsonb_array_elements_text(v_item->'phrases')),
        v_published_at - make_interval(days => v_revision_count - v_number),
        v_published_at - make_interval(days => v_revision_count - v_number), v_actor.id,
        CASE WHEN v_item->>'state' <> 'draft' THEN v_published_at - make_interval(days => v_revision_count - v_number) END,
        CASE WHEN v_item->>'state' <> 'draft' THEN v_actor.id END,
        CASE WHEN v_item->>'state' <> 'draft' THEN v_published_at - make_interval(days => v_revision_count - v_number) END
      );
      IF v_tag IS NOT NULL THEN
        INSERT INTO mini_social.revision_tags(revision_id, tag_id) VALUES (v_revision, v_tag);
      END IF;
      v_previous := v_revision;
    END LOOP;

    UPDATE mini_social.articles SET
      state = v_item->>'state',
      has_ever_published = v_item->>'state' <> 'draft',
      published_revision_id = CASE WHEN v_item->>'state' <> 'draft' THEN v_previous END,
      working_draft_id = CASE WHEN v_item->>'state' = 'draft' THEN v_previous END,
      last_published_at = CASE WHEN v_item->>'state' <> 'draft' THEN v_published_at END,
      pinned_at = CASE WHEN coalesce((v_item->>'pin')::boolean, false) THEN now() - make_interval(mins => v_index) END,
      archived_at = CASE WHEN v_item->>'state' = 'archived' THEN now() - interval '1 day' END,
      replacement_article_id = CASE WHEN v_item->>'state' = 'archived' THEN '5eed5000-0000-4000-8000-000000000001'::uuid END
    WHERE id = v_article;

    IF coalesce((v_item->>'working')::boolean, false) THEN
      v_working := ('5eed8000-0000-4000-8000-' || lpad(v_index::text, 12, '0'))::uuid;
      INSERT INTO mini_social.article_revisions (
        id, article_id, state, title, description_doc, resolution_doc,
        description_text, resolution_text, product_id, module_id, applied_versions,
        error_codes, alternative_phrases, updated_at, updated_by_user_id
      ) SELECT v_working, article_id, 'working', '[DEMO] Đang rà soát: ' || (v_item->>'title'),
        description_doc, resolution_doc, description_text, resolution_text, product_id, module_id,
        applied_versions, error_codes, alternative_phrases, now(), v_actor.id
      FROM mini_social.article_revisions WHERE id = v_previous;
      INSERT INTO mini_social.revision_tags(revision_id, tag_id)
      SELECT v_working, tag_id FROM mini_social.revision_tags WHERE revision_id = v_previous;
      UPDATE mini_social.articles SET working_draft_id = v_working WHERE id = v_article;
    END IF;
    v_created := v_created + 1;
  END LOOP;
  RAISE NOTICE 'Seed hoàn tất: tạo % bài, giữ nguyên % bài đã có. Người tạo/xuất bản: %.', v_created, v_skipped, v_actor.login_name;
END;
$seed$;

-- Kết quả cuối: lấy mã thật được sequence cấp để mở/tra cứu trên giao diện.
SELECT a.article_code AS "Mã bài", a.state AS "Trạng thái",
  coalesce(p.title, d.title) AS "Tiêu đề công khai hoặc nháp",
  a.pinned_at IS NOT NULL AS "Đang ghim",
  a.working_draft_id IS NOT NULL AS "Có nháp",
  replacement.article_code AS "Mã bài thay thế"
FROM mini_social.articles a
LEFT JOIN mini_social.article_revisions p ON p.id = a.published_revision_id
LEFT JOIN mini_social.article_revisions d ON d.id = a.working_draft_id
LEFT JOIN mini_social.articles replacement ON replacement.id = a.replacement_article_id
WHERE a.id BETWEEN '5eed5000-0000-4000-8000-000000000001'::uuid
               AND '5eed5000-0000-4000-8000-000000000012'::uuid
ORDER BY a.article_code;
COMMIT;
