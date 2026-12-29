-- Local disposable database ONLY. Minimal fixtures; no excluded article content is imported.
CREATE TEMP TABLE misa_retired_fixtures(id uuid, revision_id uuid, original_title text, scenario integer);
INSERT INTO misa_retired_fixtures SELECT (x->>'articleId')::uuid,(x->>'revisionId')::uuid,x->>'title',(x->>'n')::integer
FROM jsonb_array_elements($fixtures$[{"articleId": "49e5c00c-9c23-56be-86da-d00ff2ff026f", "revisionId": "7bc4d268-8723-5dd8-9838-c56707b0e5aa", "title": "MISA SME: thông báo chưa chọn bản sao lưu khi phục hồi", "n": 1}, {"articleId": "eb235d3a-744a-5935-976e-e61cfc274b26", "revisionId": "19e148e3-1aac-53ea-b380-1c1a7d2b94b6", "title": "MISA SME: thiết lập thuật toán ký số khi phát hành hóa đơn", "n": 2}, {"articleId": "5641a219-09b4-5dd1-91e2-feb01cf5a501", "revisionId": "31b021e3-4b16-519f-b595-3355d47dd370", "title": "MISA SME: cảnh báo lỗi lưu trữ vật lý ảnh hưởng dữ liệu kế toán", "n": 3}, {"articleId": "e7dfaa19-711e-5e50-84b1-cdf431e76cfb", "revisionId": "3b29b808-ee5d-51e8-9cc9-543c1bd83c23", "title": "MISA SME: nhập tồn đầu kỳ không khớp số lượng mã quy cách", "n": 4}]$fixtures$::jsonb) x;
DO $local_fixture$
DECLARE f record; new_id uuid; blank jsonb:='{"type":"doc","content":[{"type":"paragraph"}]}';
BEGIN
 FOR f IN SELECT * FROM misa_retired_fixtures LOOP
  INSERT INTO mini_social.articles(id,state,created_by_user_id) VALUES(f.id,'draft','c0000000-0000-4000-8000-000000000001');
  INSERT INTO mini_social.article_revisions(id,article_id,revision_number,state,title,article_type,article_format,rich_text_version,
    content_doc,content_text,description_doc,resolution_doc,description_text,resolution_text,published_at,published_by_user_id)
   VALUES(f.revision_id,f.id,1,'published',f.original_title,'issue','freeform',2,blank,'',blank,blank,'','',now(),'c0000000-0000-4000-8000-000000000001');
  UPDATE mini_social.articles SET state='published',has_ever_published=true,published_revision_id=f.revision_id,last_published_at=now() WHERE id=f.id;
  IF f.scenario=2 THEN UPDATE mini_social.article_revisions SET title='Editor renamed this retained fixture' WHERE id=f.revision_id;
  ELSIF f.scenario IN (3,4) THEN
   new_id:=gen_random_uuid();
   INSERT INTO mini_social.article_revisions(id,article_id,revision_number,state,title,description_doc,resolution_doc,published_at,published_by_user_id)
    VALUES(new_id,f.id,CASE WHEN f.scenario=3 THEN 2 END,CASE WHEN f.scenario=3 THEN 'published' ELSE 'working' END,'Editor revision',blank,blank,
     CASE WHEN f.scenario=3 THEN now() END,CASE WHEN f.scenario=3 THEN 'c0000000-0000-4000-8000-000000000001'::uuid END);
   IF f.scenario=3 THEN UPDATE mini_social.articles SET published_revision_id=new_id WHERE id=f.id;
   ELSE UPDATE mini_social.articles SET working_draft_id=new_id WHERE id=f.id; END IF;
  END IF;
 END LOOP;
END; $local_fixture$;
