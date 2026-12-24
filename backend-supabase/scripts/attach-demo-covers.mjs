import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const apply = process.argv.includes('--apply')
const selectedCode = process.argv.find(arg => arg.startsWith('--code='))?.slice(7)
const coverNames = ['1.jpg', '10.jpg', '11.jpg', '12.jpg', '13.jpg']

async function settings(path) {
  const values = {}
  for (const line of (await readFile(path, 'utf8')).split(/\r?\n/)) {
    const match = /^([A-Z_]+)=(.*)$/.exec(line.trim())
    if (match) values[match[1]] = match[2].trim()
  }
  return values
}

const config = { ...await settings(resolve(root, 'frontend/.env.local')), ...await settings(resolve(root, 'ACCOUNT.md')) }
const base = config.VITE_SUPABASE_URL?.replace(/\/$/, '')
const project = (await readFile(resolve(root, 'backend-supabase/supabase/.temp/project-ref'), 'utf8')).trim()
if (new URL(base).hostname !== `${project}.supabase.co`) throw new Error('Frontend và Supabase project đã liên kết không khớp.')
if (!config.MINI_SOCIAL_ADMIN_EMAIL || !config.MINI_SOCIAL_ADMIN_PASSWORD) throw new Error('ACCOUNT.md chưa đủ tài khoản Admin.')
const key = config.VITE_SUPABASE_PUBLISHABLE_KEY

async function readResponse(response, label) {
  if (response.ok) return response.status === 204 ? null : response.json()
  const problem = await response.json().catch(() => ({}))
  throw new Error(`${label}: HTTP ${response.status} ${problem.code ?? problem.title ?? ''}`)
}

const session = await readResponse(await fetch(`${base}/auth/v1/token?grant_type=password`, {
  method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: config.MINI_SOCIAL_ADMIN_EMAIL, password: config.MINI_SOCIAL_ADMIN_PASSWORD }),
  signal: AbortSignal.timeout(30_000),
}), 'Đăng nhập')
const commonHeaders = { apikey: key, Authorization: `Bearer ${session.access_token}` }

async function api(path, method = 'GET', body, idempotent = false) {
  const headers = { ...commonHeaders }
  if (body !== undefined && !(body instanceof FormData)) headers['Content-Type'] = 'application/json'
  if (idempotent) headers['Idempotency-Key'] = randomUUID()
  return readResponse(await fetch(`${base}/functions/v1/api/${path}`, {
    method, headers, body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  }), `${method} ${path}`)
}

const me = await api('auth/me')
if (me.role !== 'Admin' || me.mustChangePassword) throw new Error('Tài khoản không có quyền Admin sẵn sàng.')
const page = await api('articles?page=1&pageSize=100')
const candidates = page.items.filter(item => item.title.startsWith('[DEMO] ') && (!selectedCode || String(item.code) === selectedCode))
if (!candidates.length) throw new Error('Không tìm thấy bài demo phù hợp.')

for (const item of candidates) {
  const code = item.code
  const detail = await api(`articles/${code}`)
  const editor = await api(`admin/articles/${code}`)
  if (detail.attachments?.some(file => file.mime?.startsWith('image/'))) {
    console.log(`#${code}: đã có ảnh, bỏ qua`)
    continue
  }
  if (!/^5eed[67]000-/i.test(detail.revisionId ?? '') || editor.state !== 'published') {
    console.log(`#${code}: bỏ qua vì không phải revision seed đang xuất bản`)
    continue
  }
  if (editor.draft) {
    console.log(`#${code}: đang có bản nháp sửa, bỏ qua để giữ nguyên nội dung`)
    continue
  }
  const imageName = coverNames[Math.abs(code) % coverNames.length]
  console.log(`#${code}: ${apply ? 'đang gắn' : 'sẽ gắn'} ${imageName}`)
  if (!apply) continue

  const bytes = await readFile(resolve(root, 'frontend/public/demo-covers', imageName))
  const form = new FormData()
  form.append('file', new File([bytes], `demo-cover-${code}.jpg`, { type: 'image/jpeg' }))
  const uploaded = await api(`admin/articles/${code}/attachments`, 'POST', form)
  if (uploaded.status !== 'ready' || !uploaded.id) throw new Error(`#${code}: ảnh chưa ở trạng thái ready`)

  const working = await api(`admin/articles/${code}/draft/from-current`, 'POST', { articleVersion: editor.articleVersion })
  if (!working.draft) throw new Error(`#${code}: chưa tạo được bản nháp từ bài hiện hành`)
  const draft = working.draft
  const refs = draft.attachmentRefs ?? []
  const position = Math.max(-1, ...refs.filter(ref => ref.section === 'description').map(ref => ref.position)) + 1
  const saved = await api(`admin/articles/${code}/draft`, 'PUT', {
    draftId: draft.id, draftVersion: draft.draftVersion, articleVersion: working.articleVersion,
    title: draft.title, descriptionDoc: draft.descriptionDoc, resolutionDoc: draft.resolutionDoc,
    richTextVersion: draft.richTextVersion, metadata: draft.metadata,
    attachmentRefs: [...refs, { attachmentId: uploaded.id, section: 'description', position, caption: 'Ảnh minh họa' }],
  })
  if (!saved.draft) throw new Error(`#${code}: ảnh đã tải lên nhưng chưa lưu được vào bản nháp`)
  await api(`admin/articles/${code}/publish`, 'POST', {
    draftId: saved.draft.id, draftVersion: saved.draft.draftVersion,
    articleVersion: saved.articleVersion, confirmVerified: true, confirmRestore: false,
  }, true)
  const updated = await api(`articles/${code}`)
  if (!updated.attachments?.some(file => file.id === uploaded.id && file.mime?.startsWith('image/'))) {
    throw new Error(`#${code}: chưa xác minh được ảnh trên bài công khai`)
  }
  console.log(`#${code}: đã xuất bản ảnh thật`)
}
