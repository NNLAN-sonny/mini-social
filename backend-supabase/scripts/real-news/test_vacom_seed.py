"""Local disposable PostgreSQL only: VACOM fresh import, immutable upgrades and guards."""
import argparse
import copy
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--psql', required=True)
    parser.add_argument('--port', required=True)
    parser.add_argument('--user', required=True)
    parser.add_argument('--database', required=True)
    args = parser.parse_args()
    command = [args.psql, '-h', '127.0.0.1', '-p', args.port, '-U', args.user,
               '-d', args.database, '-v', 'ON_ERROR_STOP=1', '-q']
    records = [r for r in json.loads((ROOT/'articles.json').read_text(encoding='utf-8')) if r['source']=='vacom']
    scoped = (ROOT/'seed-vacom.sql').read_text(encoding='utf-8').replace('BEGIN;\n','',1).rstrip().removesuffix('COMMIT;')
    manifest = json.loads((ROOT/'articles-vacom.json').read_text(encoding='utf-8'))
    assert records == manifest and len(manifest)==44
    assert '__RETIRED_DATA__' not in scoped and '$retired_data$' not in scoped
    previous = copy.deepcopy(records)
    for r in previous:
        r.update(r['previousClassification'])
    template = (ROOT/'seed-real-news.template.sql').read_text(encoding='utf-8')
    # Keep the production statements, with transaction boundaries owned by this test.
    template = template.replace('BEGIN;\n', '', 1).rstrip().removesuffix('COMMIT;')
    assert 'COMMIT;' not in template
    def seed(items):
        return template.replace('__NEWS_DATA__', json.dumps(items, ensure_ascii=False)).replace('__RETIRED_DATA__', '[]')
    expected = json.dumps([dict(id=r['articleId'], rid=r['revisionId'], upgraded=r['classificationRevisionId'],
                               articleType=r['articleType'], tags=r['tagNames']) for r in records], ensure_ascii=False)
    admin = """
INSERT INTO auth.users(id,email) VALUES('c1000000-0000-4000-8000-000000000001','vacom@local.invalid');
INSERT INTO mini_social.users(id,auth_user_id,login_name,normalized_login_name,display_name,password_hash)
VALUES('c1000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','vacom@local.invalid','VACOM@LOCAL.INVALID','VACOM test','');
INSERT INTO mini_social.user_roles SELECT 'c1000000-0000-4000-8000-000000000001',id FROM mini_social.roles WHERE name='Admin';
INSERT INTO mini_social.tags(id,name,normalized_name)
VALUES('c1000000-0000-4000-8000-000000000099','Đồng bộ',mini_social.normalized('Đồng bộ'));
"""
    expectation = f"CREATE TEMP TABLE expected AS SELECT value AS item FROM jsonb_array_elements($expected${expected}$expected$::jsonb);\n"
    exact = """
DO $$ BEGIN
 IF (SELECT count(*) FROM mini_social.articles)<>44 THEN RAISE EXCEPTION 'Scoped seed must contain exactly 44 articles'; END IF;
 IF EXISTS(SELECT 1 FROM expected e JOIN mini_social.articles a ON a.id=(e.item->>'id')::uuid
   JOIN mini_social.article_revisions r ON r.id=a.published_revision_id
   WHERE r.article_type<>e.item->>'articleType' OR
   (SELECT array_agg(t.normalized_name ORDER BY t.normalized_name) FROM mini_social.revision_tags rt JOIN mini_social.tags t ON t.id=rt.tag_id WHERE rt.revision_id=r.id)
   <>ARRAY(SELECT mini_social.normalized(value) FROM jsonb_array_elements_text(e.item->'tags') ORDER BY 1))
 THEN RAISE EXCEPTION 'VACOM type/tag mapping differs from approved review'; END IF;
 IF (SELECT count(*) FROM mini_social.revision_tags WHERE tag_id='c1000000-0000-4000-8000-000000000099')<>3
 THEN RAISE EXCEPTION 'Existing Dong bo tag was not reused'; END IF;
END $$;
"""
    snapshots = """
CREATE TEMP TABLE articles_before AS TABLE mini_social.articles;
CREATE TEMP TABLE revisions_before AS TABLE mini_social.article_revisions;
CREATE TEMP TABLE tags_before AS TABLE mini_social.revision_tags;
"""
    unchanged = """
DO $$ BEGIN
 IF EXISTS((TABLE mini_social.articles EXCEPT TABLE articles_before) UNION ALL (TABLE articles_before EXCEPT TABLE mini_social.articles))
 OR EXISTS((TABLE mini_social.article_revisions EXCEPT TABLE revisions_before) UNION ALL (TABLE revisions_before EXCEPT TABLE mini_social.article_revisions))
 OR EXISTS((TABLE mini_social.revision_tags EXCEPT TABLE tags_before) UNION ALL (TABLE tags_before EXCEPT TABLE mini_social.revision_tags))
 THEN RAISE EXCEPTION 'Retry changed articles, revisions or tags'; END IF;
END $$;
"""
    def run(sql, expected_error=None):
        result = subprocess.run(command, input=sql, encoding='utf-8', capture_output=True)
        if expected_error:
            assert result.returncode and expected_error in result.stderr, result.stderr
        elif result.returncode:
            raise AssertionError(result.stderr)

    run('BEGIN;\n'+admin+scoped+expectation+exact+snapshots+scoped+unchanged+'ROLLBACK;')
    upgrade_assert = """
DO $$ BEGIN
 IF (SELECT count(*) FROM mini_social.article_revisions)<>88 THEN RAISE EXCEPTION 'Expected 44 new revisions'; END IF;
 IF EXISTS(SELECT 1 FROM expected e JOIN mini_social.articles a ON a.id=(e.item->>'id')::uuid WHERE a.published_revision_id<>(e.item->>'upgraded')::uuid)
 THEN RAISE EXCEPTION 'Upgrade revision ID mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM old_revisions old LEFT JOIN mini_social.article_revisions r ON r.id=old.id WHERE r IS NULL OR to_jsonb(r)<>to_jsonb(old))
 THEN RAISE EXCEPTION 'Published revision history mutated'; END IF;
 IF EXISTS((TABLE old_tags EXCEPT TABLE mini_social.revision_tags)) THEN RAISE EXCEPTION 'Old revision tags mutated'; END IF;
END $$;
"""
    run('BEGIN;\n'+admin+seed(previous)+expectation+
        'CREATE TEMP TABLE old_revisions AS TABLE mini_social.article_revisions; CREATE TEMP TABLE old_tags AS TABLE mini_social.revision_tags;\n'+
        scoped+exact+upgrade_assert+snapshots+scoped+unchanged+'ROLLBACK;')
    # All four edited cases stay unchanged; the other 40 VACOM articles upgrade.
    edits = f"""
UPDATE mini_social.article_revisions SET title='Edited title' WHERE id='{records[0]['revisionId']}';
UPDATE mini_social.articles SET row_version=2 WHERE id='{records[1]['articleId']}';
UPDATE mini_social.articles SET state='archived' WHERE id='{records[2]['articleId']}';
INSERT INTO mini_social.article_revisions(id,article_id,state,title,description_doc,resolution_doc,created_at,updated_at,updated_by_user_id)
SELECT 'c1000000-0000-4000-8000-000000000077',article_id,'working','User draft',description_doc,resolution_doc,now(),now(),updated_by_user_id
FROM mini_social.article_revisions WHERE id='{records[3]['revisionId']}';
UPDATE mini_social.articles SET working_draft_id='c1000000-0000-4000-8000-000000000077' WHERE id='{records[3]['articleId']}';
CREATE TEMP TABLE protected AS SELECT to_jsonb(a) AS body FROM mini_social.articles a WHERE id IN ({','.join(repr(r['articleId'])+'::uuid' for r in records[:4])});
"""
    run('BEGIN;\n'+admin+seed(previous)+edits+scoped+"""
DO $$ BEGIN
 IF (SELECT count(*) FROM mini_social.article_revisions)<>85 THEN RAISE EXCEPTION 'Expected 40 upgrades and one working draft'; END IF;
 IF EXISTS(SELECT body FROM protected EXCEPT SELECT to_jsonb(a) FROM mini_social.articles a) THEN RAISE EXCEPTION 'Edited article was overwritten'; END IF;
END $$;
ROLLBACK;
""")
    run('BEGIN;\n'+admin+"INSERT INTO mini_social.tags(id,name,normalized_name,is_active) VALUES(gen_random_uuid(),'HTKK',mini_social.normalized('HTKK'),false);\n"+scoped, 'Required tag is inactive: HTKK')
    # Fixture identities match the global retirement targets: scoped import must preserve them.
    misa = next(r for r in json.loads((ROOT/'misa_review.json').read_text(encoding='utf-8'))['reviews'] if r['decision']=='exclude')
    fixtures = [copy.deepcopy(previous[0]), copy.deepcopy(previous[0])]
    fixtures[0].update(source='other',articleId='5eed5000-0000-4000-8000-000000000001',
                       revisionId='c1000000-0000-4000-8000-000000000055',title='[DEMO] Preserve existing fixture')
    fixtures[1].update(source='amis',articleId=misa['articleId'],revisionId=misa['revisionId'],title=misa['title'])
    fixture_template = template[:template.index('  -- Retire only the published fixtures')]+'END;\n$seed_news$;\n'
    fixture_sql = fixture_template.replace('__NEWS_DATA__',json.dumps(fixtures,ensure_ascii=False))
    run('BEGIN;\n'+admin+fixture_sql+
        'CREATE TEMP TABLE unrelated_before AS TABLE mini_social.articles; CREATE TEMP TABLE unrelated_revisions AS TABLE mini_social.article_revisions; CREATE TEMP TABLE unrelated_tags AS TABLE mini_social.revision_tags;\n'+scoped+"""
DO $$ BEGIN
 IF (SELECT count(*) FROM mini_social.articles)<>46 THEN RAISE EXCEPTION 'Expected only 44 added articles'; END IF;
 IF EXISTS(TABLE unrelated_before EXCEPT TABLE mini_social.articles)
 OR EXISTS(TABLE unrelated_revisions EXCEPT TABLE mini_social.article_revisions)
 OR EXISTS(TABLE unrelated_tags EXCEPT TABLE mini_social.revision_tags)
 THEN RAISE EXCEPTION 'Scoped VACOM seed changed unrelated demo/MISA articles'; END IF;
END $$;
ROLLBACK;
""")
    run("DO $$ BEGIN IF EXISTS(SELECT 1 FROM mini_social.articles) THEN RAISE EXCEPTION 'Failed import did not roll back'; END IF; END $$;")
    print('PASS: Scoped VACOM file: exactly 44, demo/MISA preserved, exact tags/types, reuse, 44 immutable upgrades, retry, edited/archived/draft guards, inactive-tag rollback')

if __name__ == '__main__':
    main()

