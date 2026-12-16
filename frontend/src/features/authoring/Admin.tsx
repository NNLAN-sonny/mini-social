import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useBeforeUnload, useBlocker, useLocation, useNavigate, useParams } from 'react-router'
import { ArrowLeft, Check, Eye, FilePlus2, ListOrdered, Plus, Save, Undo2 } from 'lucide-react'
import { ArticleBody, ArticleSummary } from '@/components/shared/ArticleContent'
import { State } from '@/components/shared/State'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { modules, products, tags, type Article } from '@/mocks/articles'
import { useDemo } from '@/mocks/demo'
import { pinNotice } from '@/features/notices/notices'
import { ArchiveDialog } from './History'
import { acceptedExtensions, checkImage, prepareUpload, samples } from './uploads'
import { articleFromDraft, draftFromArticle, useWorkspace, type Draft, type Section, type Upload } from './workspace'

const delay = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))
const bytes = (value: string) => new TextEncoder().encode(value).length
const statusLabels = { published: 'Đã xuất bản', draft: 'Bản nháp', archived: 'Đã lưu trữ' }
const uploadLabels = { ready: 'Sẵn sàng', pending: 'Đang tải', failed: 'Tải lỗi', rejected: 'Bị từ chối' }

export function ArticleAdminList() {
  const { items, drafts } = useWorkspace()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [noticeMessage, setNoticeMessage] = useState('')
  const incidents = useWorkspace((state) => state.incidents)
  const [archiveTarget, setArchiveTarget] = useState<Article>()
  const list = [...items].sort((a, b) => b.code - a.code).filter((item) => {
    const title = drafts[item.code]?.content.title ?? item.title
    const term = query.trim().toLocaleLowerCase('vi')
    return (!filter || item.state === filter) && (`${item.code} ${title}`.toLocaleLowerCase('vi').includes(term.replace(/^#/, '')))
  })
  return <div className="stack">
    <header className="panel admin-heading"><div><h1>Quản lý bài</h1><p className="muted">Soạn nháp và xuất bản hướng dẫn xử lý sự cố.</p></div>
      <div className="actions"><Link className="button button-primary" to="/admin/articles/new"><Plus size={17} /> Tạo bài</Link>
        <Link className="button button-outline" to="/admin/notices">Xem thông báo sự cố</Link></div>
    </header>
    <section className="panel stack compact" aria-label="Danh sách bài">
      <div className="admin-filters">
        <label>Tìm mã hoặc tiêu đề<Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ví dụ #123" /></label>
        <label>Trạng thái<select value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="">Tất cả</option>{Object.entries(statusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select></label>
      </div>
      {noticeMessage && <p role="status">{noticeMessage}</p>}
      {!list.length && <State title="Không có bài phù hợp"><Button variant="outline" onClick={() => { setQuery(''); setFilter('') }}>Xóa bộ lọc</Button></State>}
      {list.length > 0 && <ul className="admin-list">{list.map((item) => {
        const draft = drafts[item.code]
        const title = (draft?.content.title ?? item.title) || 'Bài chưa có tiêu đề'
        const pinned = incidents.some((notice) => notice.code === item.code && notice.pinnedAt !== null && notice.resolvedAt === null)
        return <li key={item.code}>
          <div><p className="eyebrow">Mã bài {item.code}</p><strong>{title}</strong>
            <p className="muted">{statusLabels[item.state]}{draft && item.state === 'published' ? ' · Có bản nháp' : ''}</p>
            {item.state === 'published' && pinned && <p className="muted">Đang ghim sự cố</p>}
          </div>
          <div className="actions">
          {item.state === 'archived' && !draft
            ? <Link className="text-link" to={`/admin/articles/${item.code}/history`}>Phục hồi bài {item.code}</Link>
            : <Link className="button button-outline" to={`/admin/articles/${item.code}`} aria-label={`${draft ? 'Mở nháp' : 'Soạn bản sửa'} bài ${item.code}`}>
              {draft ? 'Mở nháp' : 'Soạn bản sửa'}
            </Link>}
            <Link className="button button-outline" to={`/admin/articles/${item.code}/history`} aria-label={`Lịch sử bài ${item.code}`}>Lịch sử</Link>
            {item.state !== 'archived' && <Button variant="outline" aria-label={`Lưu trữ bài ${item.code}`} onClick={() => setArchiveTarget(item)}>Lưu trữ</Button>}
            {item.state === 'published' && <Button variant="outline" aria-label={`Ghim sự cố bài ${item.code}`} onClick={() => {
              const result = pinNotice(item.code)
              setNoticeMessage(result === 'ok' ? `Bài ${item.code} đang được ghim ở trang kho.` : 'Bài chưa thể ghim.')
            }}>Ghim sự cố</Button>}
          </div>
        </li>
      })}</ul>}
    </section>
    {archiveTarget && <ArchiveDialog article={archiveTarget} onClose={() => setArchiveTarget(undefined)}
      onDone={(message) => { setNoticeMessage(message); setArchiveTarget(undefined) }} />}
  </div>
}

type EditorMode = 'normal' | 'saveFailure' | 'conflict' | 'uploadPending' | 'uploadFailure' | 'publishFailure' | 'index'
const modes: Record<EditorMode, string> = {
  normal: 'Thông thường', saveFailure: 'Lỗi lưu nháp một lần', conflict: 'Xung đột khi lưu nháp',
  uploadPending: 'Tệp đang chờ kiểm tra', uploadFailure: 'Lỗi tải tệp một lần',
  publishFailure: 'Lỗi xuất bản một lần', index: 'Chỉ mục đang cập nhật',
}

type FormErrors = Partial<Record<'title' | Section | 'attachments', string>>

function validateDraft(draft: Draft, publishing: boolean): FormErrors {
  const errors: FormErrors = {}
  const titleLength = [...draft.title.trim()].length
  if (titleLength > 200) errors.title = 'Tiêu đề tối đa 200 ký tự.'
  else if (publishing && !titleLength) errors.title = 'Nhập tiêu đề bài.'
  for (const section of ['description', 'resolution'] as const) {
    if (bytes(draft[section]) > 200 * 1024) errors[section] = 'Phần nội dung này vượt 200 KiB.'
    else if (publishing && !draft[section].trim() &&
      !draft[`${section}Files`].some((file) => file.kind === 'image' && file.status === 'ready' && file.caption.trim())) {
      errors[section] = 'Nhập nội dung hoặc chú thích cho ảnh sẵn sàng.'
    }
  }
  const blocked = [...draft.descriptionFiles, ...draft.resolutionFiles].filter((file) => file.status !== 'ready')
  if (blocked.length) errors.attachments = `Hoàn tất, thử lại hoặc bỏ tệp chưa sẵn sàng: ${blocked.map((file) => file.name).join(', ')}.`
  return errors
}

function FieldError({ id, children }: { id?: string; children?: ReactNode }) {
  return children ? <p id={id} className="field-error" role="alert">{children}</p> : null
}

export function ArticleAdminEditor() {
  const { code } = useParams()
  const items = useWorkspace((state) => state.items)
  const item = code ? items.find((article) => String(article.code) === code) : undefined
  if (code && !item) return <State title="Không tìm thấy bài để soạn">
    <Link className="text-link" to="/admin/articles">Về quản lý bài</Link>
  </State>
  return <Editor key={code || 'new'} initialCode={item?.code} />
}

function Editor({ initialCode }: { initialCode?: number }) {
  const navigate = useNavigate()
  const { state } = useLocation()
  const existing = useWorkspace((state) => initialCode === undefined ? undefined : state.drafts[initialCode])
  const published = useWorkspace((state) => state.items.find((item) => item.code === initialCode && item.state === 'published'))
  const archived = useWorkspace((state) => state.items.some((item) => item.code === initialCode && item.state === 'archived'))
  const indexing = useWorkspace((state) => initialCode !== undefined && Boolean(state.indexing[initialCode]))
  const [baseline, setBaseline] = useState(() => existing?.content ?? draftFromArticle(published))
  const [draft, setDraft] = useState(baseline)
  const [version, setVersion] = useState(existing?.version ?? 0)
  const [mode, setMode] = useState<EditorMode>('normal')
  const [busy, setBusy] = useState<'save' | 'publish' | null>(null)
  const [view, setView] = useState<'edit' | 'preview' | 'done'>('edit')
  const [verified, setVerified] = useState(false)
  const [confirmRestore, setConfirmRestore] = useState(false)
  const [errors, setErrors] = useState<FormErrors>({})
  const [message, setMessage] = useState('')
  const [conflict, setConflict] = useState(false)
  const [confirmReload, setConfirmReload] = useState(false)
  const [undo, setUndo] = useState<Partial<Record<Section, boolean>>>({})
  const alive = useRef(true)
  const workLock = useRef(false)
  const epoch = useWorkspace.getState().epoch
  const dirty = draft !== baseline
  const canAttach = Boolean(initialCode && version)
  const blocker = useBlocker(() => useWorkspace.getState().epoch === epoch && useWorkspace.getState().dirty)
  useBeforeUnload((event) => {
    if (useWorkspace.getState().dirty) { event.preventDefault(); event.returnValue = '' }
  })

  useEffect(() => {
    alive.current = true
    return () => { alive.current = false; useWorkspace.getState().setDirty(false) }
  }, [])
  useEffect(() => { useWorkspace.getState().setDirty(dirty) }, [dirty])
  useEffect(() => { window.scrollTo({ top: 0 }) }, [view])
  useEffect(() => {
    const section = state?.attachmentSection
    if (canAttach && (section === 'description' || section === 'resolution')) {
      document.getElementById(`attachment-picker-${section}`)?.focus()
    }
  }, [canAttach, state?.attachmentSection])

  function change<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
    setVerified(false)
    setErrors({})
  }

  function toggleFormat(section: Section, undoing = false) {
    const key = `${section}List` as const
    const previous = undo[section]
    if (undoing && previous === undefined) return
    const next = undoing ? previous! : !draft[key]
    setUndo((current) => ({ ...current, [section]: undoing ? undefined : draft[key] }))
    change(key, next)
  }

  function updateAttachment(section: Section, id: string, patch: Partial<Upload>) {
    const key = `${section}Files` as const
    setDraft((current) => ({ ...current, [key]: current[key].map((file) => file.id === id ? { ...file, ...patch } : file) }))
    setErrors({})
    setVerified(false)
  }

  async function transfer(section: Section, file: Upload, fail: boolean) {
    const valid = await checkImage(file)
    await delay(fail ? 700 : 2200)
    if (!alive.current || useWorkspace.getState().epoch !== epoch) return
    const status = !valid ? 'rejected' : fail ? 'failed' : 'ready'
    updateAttachment(section, file.id, { status,
      reason: !valid ? 'Không đọc được nội dung ảnh.' : fail ? 'Kết nối gián đoạn. Hãy thử lại.' : undefined })
  }

  function addAttachment(section: Section, input: Parameters<typeof prepareUpload>[0]) {
    if (!canAttach || workLock.current) return
    const key = `${section}Files` as const
    if (draft[key].some((file) => file.name === input.name && file.size === input.size)) {
      setMessage('Tệp này đã có trong phần đang soạn.')
      return
    }
    const files = [...draft.descriptionFiles, ...draft.resolutionFiles].filter((file) => file.status !== 'rejected')
    const file = prepareUpload(input, files)
    change(key, [...draft[key], file])
    setMessage('')
    if (file.status !== 'pending') return
    if (mode === 'uploadPending') {
      updateAttachment(section, file.id, { reason: 'Chờ kiểm tra tệp mẫu.' })
      return
    }
    if (mode === 'uploadFailure') setMode('normal')
    void transfer(section, file, mode === 'uploadFailure')
  }

  async function submit(publishing: boolean, attachmentSection?: Section) {
    if (workLock.current || conflict) return
    const validation = validateDraft(draft, publishing)
    if (publishing && !canAttach) validation.attachments = 'Lưu nháp lần đầu để nhận mã bài trước khi xuất bản.'
    setErrors(validation)
    setMessage('')
    if (Object.keys(validation).length || (publishing && (!verified || (archived && !confirmRestore)))) {
      if (attachmentSection && validation.title) document.getElementById('draft-title')?.focus()
      return
    }
    workLock.current = true
    setBusy(publishing ? 'publish' : 'save')
    await delay(430)
    workLock.current = false
    if (!alive.current || useWorkspace.getState().epoch !== epoch || useDemo.getState().role !== 'Admin') return
    setBusy(null)
    if ((mode === 'saveFailure' && !publishing) || (mode === 'publishFailure' && publishing)) {
      setMode('normal')
      setMessage(publishing ? 'Xuất bản chưa thành công. Bản nháp vẫn còn. Bấm Thử xuất bản lại để tiếp tục.' : 'Chưa lưu được nháp. Nội dung đang soạn vẫn còn, hãy bấm Lưu nháp để thử lại.')
      return
    }

    const workspace = useWorkspace.getState()
    if (mode === 'conflict' && !publishing && initialCode !== undefined && version) {
      workspace.simulateConflict(initialCode, version)
      setMode('normal')
    }
    if (publishing && initialCode !== undefined) {
      if (workspace.publish(initialCode, version, draft, mode === 'index', confirmRestore)) {
        workspace.setDirty(false)
        setBaseline(draft)
        setView('done')
        return
      }
    } else {
      const saved = workspace.save(initialCode, version, draft)
      if (saved) {
        workspace.setDirty(false)
        setBaseline(draft)
        setVersion(saved.version)
        setMessage('')
        if (!initialCode) navigate(`/admin/articles/${saved.code}`, { replace: true, state: { attachmentSection } })
        return
      }
    }
    setConflict(true)
  }

  function reloadDraft() {
    if (!existing) return
    setBaseline(existing.content)
    setDraft(existing.content)
    setVersion(existing.version)
    setConflict(false)
    setConfirmReload(false)
    setVerified(false)
    setConfirmRestore(false)
    setView('edit')
  }

  if (view === 'done') return <section className="panel stack" aria-live="polite">
    <span className="icon-tile"><Check size={22} /></span>
    <h1>Đã xuất bản bài {initialCode}</h1>
    <p>{draft.title}</p>
    {indexing && <p className="notice">Chỉ mục tìm kiếm đang cập nhật. Bài có thể mở ngay bằng mã.</p>}
    <div className="actions">
      <Link className="button button-primary" to={`/articles/${initialCode}`}>Mở bài đã xuất bản</Link>
      <Link className="button button-outline" to="/admin/articles">Về quản lý bài</Link>
    </div>
  </section>

  return <div className="stack">
    <Link className="back-link" to="/admin/articles"><ArrowLeft size={17} /> Về quản lý bài</Link>
    {blocker.state === 'blocked' && <section className="panel stack compact" role="alert">
      <h2>Nội dung chưa lưu</h2><p>Rời màn hình sẽ bỏ các thay đổi kể từ lần lưu gần nhất.</p>
      <div className="actions"><Button variant="outline" onClick={blocker.reset}>Ở lại</Button>
        <Button onClick={() => { useWorkspace.getState().setDirty(false); blocker.proceed() }}>Rời trang</Button></div>
    </section>}
    <section className="panel stack compact">
      <h1>{view === 'preview' ? 'Xem trước bản nháp' : initialCode ? `Soạn bài ${initialCode}` : 'Tạo hướng dẫn'}</h1>
      <p className="muted" role="status">{busy === 'save' ? 'Đang lưu…' : busy === 'publish' ? 'Đang xuất bản…' :
        dirty ? 'Có thay đổi chưa lưu' : version ? 'Đã lưu nháp' : 'Lưu nháp để nhận mã và thêm tệp.'}</p>
      {published && <p className="notice">Đang sửa bản nháp · người xem vẫn thấy bản đã xuất bản.</p>}
      {archived && <p className="notice">Bài đang lưu trữ. Viewer chỉ đọc được sau khi bạn xác nhận phục hồi và xuất bản.</p>}
      {existing?.restoredFrom && <p className="muted">Nháp phục hồi từ phiên bản {existing.restoredFrom}.</p>}
      {initialCode && <Link className="text-link" to={`/admin/articles/${initialCode}/history`}>Xem lịch sử phiên bản</Link>}
      <label className="operation-switch">Kịch bản thao tác<select value={mode} onChange={(event) => setMode(event.target.value as EditorMode)} disabled={!!busy}>
        {Object.entries(modes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
    </section>
    {conflict && <section className="panel stack compact" role="alert">
      <h2>Bản nháp đã thay đổi</h2>
      <p>Nội dung bạn vừa nhập vẫn ở màn soạn. Hãy đối chiếu với bản đã lưu trước khi tải lại.</p>
      <details><summary>Xem bản đã lưu</summary>
        {existing && <div className="detail stack compact">
          <strong>{existing.content.title || 'Chưa có tiêu đề'}</strong>
          <ArticleBody article={articleFromDraft(initialCode ?? 0, existing.content)} />
        </div>}
      </details>
      {confirmReload ? <div className="actions"><Button variant="outline" onClick={() => setConfirmReload(false)}>Giữ phần đang soạn</Button>
        <Button onClick={reloadDraft}>Xác nhận tải lại nháp</Button></div>
        : <Button variant="outline" onClick={() => setConfirmReload(true)}>Tải lại bản đã lưu</Button>}
    </section>}
    <fieldset className="stack editor-fields" disabled={!!busy}>
      {view === 'edit' ? <>
        <section className="panel stack compact">
          <label className="field">Tiêu đề<Input id="draft-title" value={draft.title} onChange={(event) => change('title', event.target.value)}
            aria-invalid={!!errors.title} aria-describedby={errors.title ? 'title-error' : undefined} /></label>
          <FieldError id="title-error">{errors.title}</FieldError>
        </section>
        {(['description', 'resolution'] as const).map((section) => {
          const isDescription = section === 'description'
          const label = isDescription ? 'Mô tả lỗi' : 'Phương án xử lý'
          const files = draft[`${section}Files`]
          return <section className="panel stack compact" key={section}>
            <h2>{label}</h2>
            <div className="actions">
              <Button variant="outline" aria-label={`Danh sách bước · ${label}`} aria-pressed={draft[`${section}List`]} onClick={() => toggleFormat(section)}>
                <ListOrdered size={17} /> Danh sách bước
              </Button>
              <Button variant="ghost" aria-label={`Hoàn tác định dạng · ${label}`} disabled={undo[section] === undefined} onClick={() => toggleFormat(section, true)}>
                <Undo2 size={17} /> Hoàn tác định dạng
              </Button>
            </div>
            <textarea className="input" aria-label={label} value={draft[section]} aria-invalid={!!errors[section]}
              aria-describedby={errors[section] ? `${section}-error` : undefined}
              onChange={(event) => change(section, event.target.value)}
              placeholder={isDescription ? 'Người dùng gặp hiện tượng gì, khi thực hiện thao tác nào?' : 'Các bước xử lý, cách kiểm tra và khi nào cần liên hệ kỹ thuật.'} />
            {draft[`${section}List`] && <p className="muted">Mỗi dòng có chữ là một bước.</p>}
            <FieldError id={`${section}-error`}>{errors[section]}</FieldError>
            <div className="actions">
              <label className={`button button-outline file-picker${canAttach ? '' : ' file-picker-disabled'}`}><FilePlus2 size={17} /> Chọn ảnh hoặc tệp
                <input id={`attachment-picker-${section}`} type="file" aria-label={`Chọn tệp · ${label}`} accept={acceptedExtensions}
                  disabled={!canAttach} aria-describedby={canAttach ? undefined : `attachment-help-${section}`} onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) addAttachment(section, file)
                  event.target.value = ''
                }} />
              </label>
              <Button variant="ghost" disabled={!canAttach} onClick={() => addAttachment(section, samples.image)}>Thêm ảnh mẫu</Button>
              <Button variant="ghost" disabled={!canAttach} onClick={() => addAttachment(section, samples.file)}>Thêm tệp mẫu</Button>
            </div>
            {!canAttach && <div className="attachment-help">
              <p className="muted" id={`attachment-help-${section}`}>Lưu nháp lần đầu để nhận mã bài và mở đính kèm.</p>
              <Button variant="outline" onClick={() => void submit(false, section)} disabled={conflict}>Lưu nháp để đính kèm</Button>
              {message && <FieldError>{message}</FieldError>}
            </div>}
            {files.map((file) => <div key={file.id} className="upload-row stack compact">
              <div><strong>{file.name}</strong><p role="status">{uploadLabels[file.status]}{file.reason && ` · ${file.reason}`}</p></div>
              {file.status === 'pending' && <progress aria-label={`Tiến trình · ${file.name}`} />}
              {file.status === 'ready' && <label className="field">Chú thích · {file.name}
                <Input value={file.caption} maxLength={300} onChange={(event) => updateAttachment(section, file.id, { caption: event.target.value })} />
              </label>}
              <div className="actions">
                {file.status === 'pending' && file.reason && <Button variant="outline" onClick={() => {
                  updateAttachment(section, file.id, { reason: undefined })
                  void transfer(section, file, false)
                }}>Hoàn tất kiểm tra mẫu</Button>}
                {file.status === 'failed' && <Button variant="outline" onClick={() => {
                  updateAttachment(section, file.id, { status: 'pending', reason: undefined })
                  void transfer(section, file, false)
                }}>Thử tải lại</Button>}
                <Button variant="ghost" aria-label={`Bỏ tệp ${file.name}`} onClick={() => change(`${section}Files`, files.filter((item) => item.id !== file.id))}>Bỏ tệp</Button>
              </div>
            </div>)}
          </section>
        })}
        <details className="panel"><summary>Thông tin bổ sung</summary>
          <div className="editor-meta">
            <label className="field">Sản phẩm<select value={draft.product} onChange={(event) => {
              const product = event.target.value
              setDraft((current) => ({ ...current, product, module: '' }))
              setVerified(false)
            }}><option value="">Chưa chọn</option>{products.map((product) => <option key={product}>{product}</option>)}</select></label>
            <label className="field">Phân hệ<select value={draft.module} disabled={!draft.product} onChange={(event) => change('module', event.target.value)}>
              <option value="">Chưa chọn</option>{modules.filter((item) => item.product === draft.product).map((item) => <option key={item.name}>{item.name}</option>)}
            </select></label>
            <label className="field">Phiên bản áp dụng<Input maxLength={120} value={draft.version} onChange={(event) => change('version', event.target.value)} /></label>
            <label className="field">Mã lỗi<Input maxLength={80} value={draft.error} onChange={(event) => change('error', event.target.value)} /></label>
            <label className="field">Cách gọi khác<Input maxLength={300} value={draft.alternativePhrases} onChange={(event) => change('alternativePhrases', event.target.value)} /></label>
            <div className="field"><span>Nhãn</span><div className="actions">{tags.map((tag) => <label className="checkbox" key={tag}>
              <input type="checkbox" checked={draft.tags.includes(tag)} onChange={(event) => change('tags', event.target.checked
                ? [...draft.tags, tag] : draft.tags.filter((item) => item !== tag))} />{tag}
            </label>)}</div></div>
          </div>
        </details>
      </> : <article className="panel detail stack">
        <header className="stack compact"><ArticleSummary article={articleFromDraft(initialCode ?? 0, draft)} /></header>
        <ArticleBody article={articleFromDraft(initialCode ?? 0, draft)} />
      </article>}
      <section className="panel stack compact">
        {view === 'preview' && <>
          <FieldError>{errors.title}</FieldError>
          <FieldError>{errors.description && `Mô tả lỗi: ${errors.description}`}</FieldError>
          <FieldError>{errors.resolution && `Phương án xử lý: ${errors.resolution}`}</FieldError>
          <label className="checkbox"><input type="checkbox" checked={verified} onChange={(event) => setVerified(event.target.checked)} />
            Tôi đã kiểm tra và xác minh nội dung hướng dẫn.</label>
          {archived && <label className="checkbox"><input type="checkbox" checked={confirmRestore} onChange={(event) => setConfirmRestore(event.target.checked)} />
            Tôi xác nhận phục hồi bài đang lưu trữ.</label>}
        </>}
        <FieldError>{errors.attachments}</FieldError>
        <FieldError>{message}</FieldError>
        <div className="actions">
          {view === 'edit' ? <>
            <Button onClick={() => void submit(false)} disabled={conflict}><Save size={17} /> Lưu nháp</Button>
            <Button variant="outline" onClick={() => { setErrors({}); setMessage(''); setView('preview') }}><Eye size={17} /> Xem trước</Button>
          </> : <>
            <Button onClick={() => void submit(true)} disabled={!verified || conflict || (archived && !confirmRestore)}>
              {message ? 'Thử xuất bản lại' : archived ? 'Phục hồi và xuất bản' : 'Xuất bản'}
            </Button>
            <Button variant="outline" onClick={() => { setView('edit'); setMessage('') }}>Quay lại soạn</Button>
          </>}
        </div>
      </section>
    </fieldset>
  </div>
}
