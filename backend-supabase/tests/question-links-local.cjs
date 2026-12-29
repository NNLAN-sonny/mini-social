// Run in a fresh, local database from scripts/test-local-sql.ps1. Only test accounts are used.
const {execFileSync}=require('node:child_process')
const fs=require('node:fs')
const path=require('node:path')
const db=process.env.QUESTION_TEST_DB
if(!/^mini_social_check_[a-f0-9]{32}$/.test(db))throw new Error('Expected isolated test database')
function sql(input) {
  return execFileSync(process.env.PSQL_BIN||'psql',['-X','-w','-qAt','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p','55439','-U','postgres','-d',db],
    {input,encoding:'utf8',env:{...process.env,PGCLIENTENCODING:'UTF8'}}).trim()
}
const fixture=fs.readFileSync(path.join(__dirname,'../supabase/tests/questions.sql'),'utf8')
sql(fixture.split('-- Service-only')[0]+ `
  INSERT INTO mini_social.questions(author_id,request_id,title,content_doc,content_text)
  SELECT 'f8000000-0000-4000-8000-000000000001',gen_random_uuid(),'Câu hỏi về hóa đơn số '||n,
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Chi tiết hóa đơn"}]}]}','Chi tiết hóa đơn'
  FROM generate_series(1,10) n;
  COMMIT;
`)
module.exports=function rpc(args,role='admin') {
  const actor=role==='viewer'?'f800':'f700'
  const payload=Buffer.from(JSON.stringify(args)).toString('base64')
  return JSON.parse(sql(`
    BEGIN;
    SET LOCAL request.jwt.claims='{"sub":"${actor}0000-0000-4000-8000-000000000001","session_id":"${actor}0000-0000-4000-8000-000000000011"}';
    SET LOCAL ROLE authenticated;
    SELECT public.mini_social_api(d->>'p_method',d->>'p_path',coalesce(d->'p_query','{}'),nullif(d->'p_body','null'),d->>'p_key')
      FROM (SELECT convert_from(decode('${payload}','base64'),'UTF8')::jsonb AS d) args;
    COMMIT;
  `))
}
