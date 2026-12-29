import { useEffect, useRef, useState } from 'react'
import { Link, useBeforeUnload } from 'react-router'
import { ArrowLeft, Eye, Paperclip, Plus, Save, Trash2 } from 'lucide-react'
import { Modal } from '@/components/shared/Modal'
import { State } from '@/components/shared/State'
import { fromLines } from '@/components/shared/richText'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useIdentity } from '@/features/identity/identity'
import { usePreviewNavigation } from './use-preview-navigation'
import { LabRichEditor, LabRichPreview } from './LabRichEditor'
import { freeformPublicationIssues } from './document'
import { deleteLabArticle, listLabArticles, resetLabArticles, saveLabArticle, type LabArticle, type LabFile } from './storage'

type View = 'list' | 'edit' | 'preview'
type Confirmation = { kind: 'delete'; id: string } | { kind: 'reset' } | { kind: 'discard' }
const maxFileSize = 20 * 1024 * 1024
const maxTotalSize = 100 * 1024 * 1024

function emptyArticle(ownerId: string): LabArticle {
  return { id: crypto.randomUUID(), ownerId, title: '', contentDoc: fromLines([]), files: [], updatedAt: Date.now() }
}

function readableError(reason: unknown) {
  if (reason instanceof DOMException && reason.name === 'QuotaExceededError') return 'Trình duyệt đã hết dung lượng lưu trữ. Bỏ bớt tệp rồi thử lại.'
  return reason instanceof Error && reason.message ? reason.message : 'Không thể đọc hoặc lưu dữ liệu thử nghiệm.'
}

function LocalFile({ file }: { file: LabFile }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const next = URL.createObjectURL(file.blob)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [file.blob])
  const image = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
  return <div className="article-lab-file">
    {image && url && <img src={url} alt={file.name} />}
    <a href={url || undefined} download={file.name}>{file.name}</a>
    <span className="muted">{(file.size / 1024 / 1024).toFixed(1)} MB</span>
  </div>
}

export function ArticleLab() {
  const ownerId = useIdentity(state => state.remoteUser?.id)
  const [items, setItems] = useState<LabArticle[]>([])
  const [draft, setDraft] = useState<LabArticle>()
  const [view, setView] = useState<View>('list')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState('')
  const [fileError, setFileError] = useState('')
  const [draggingFiles, setDraggingFiles] = useState(false)
  const [notice, setNotice] = useState('')
  const [confirmation, setConfirmation] = useState<Confirmation>()
  const [retry, setRetry] = useState(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const { blocker, openPreview } = usePreviewNavigation(view === 'preview', () => setView('edit'), () => dirty)
  useBeforeUnload(event => { if (dirty) event.preventDefault() })

  useEffect(() => {
    if (!ownerId) { setLoading(false); return }
    let active = true
    setLoading(true)
    setError('')
    void listLabArticles(ownerId).then(result => {
      if (active) { setItems(result); setLoading(false) }
    }).catch(reason => {
      if (active) { setError(readableError(reason)); setLoading(false) }
    })
    return () => { active = false }
  }, [ownerId, retry])

  function begin(article?: LabArticle) {
    if (!ownerId) return
    setDraft(article ? structuredClone(article) : emptyArticle(ownerId))
    setDirty(false)
    setFileError('')
    setNotice('')
    setView('edit')
  }

  function change(patch: Partial<LabArticle>) {
    setDraft(current => current ? { ...current, ...patch } : current)
    setDirty(true)
    setNotice('')
  }

  function addFiles(files: File[]) {
    if (!draft || !files.length) return
    const keys = new Set(draft.files.map(file => `${file.name}:${file.size}:${file.type}`))
    const unique = files.filter(file => {
      const key = `${file.name}:${file.size}:${file.type}`
      if (keys.has(key)) return false
      keys.add(key)
      return true
    })
    if (!unique.length) {
      setFileError('Tệp đã có trong bài thử này.')
      return
    }
    const total = draft.files.reduce((sum, file) => sum + file.size, 0) + unique.reduce((sum, file) => sum + file.size, 0)
    if (draft.files.length + unique.length > 20 || unique.some(file => file.size > maxFileSize) || total > maxTotalSize) {
      setFileError('Tối đa 20 tệp, 20 MB mỗi tệp và 100 MB cho mỗi bài thử.')
      return
    }
    const added: LabFile[] = unique.map(file => ({ id: crypto.randomUUID(), name: file.name, type: file.type, size: file.size, blob: file }))
    change({ files: [...draft.files, ...added] })
    setFileError(unique.length < files.length ? 'Tệp trùng đã được bỏ qua.' : '')
  }

  async function save() {
    if (!draft || busy) return
    setBusy(true)
    setError('')
    try {
      const saved = { ...draft, title: draft.title.trim(), updatedAt: Date.now() }
      await saveLabArticle(saved)
      setDraft(saved)
      setItems(current => [saved, ...current.filter(item => item.id !== saved.id)])
      setDirty(false)
      setNotice('Đã lưu bài thử trên trình duyệt này.')
    } catch (reason) { setError(readableError(reason)) }
    finally { setBusy(false) }
  }

  async function confirmAction() {
    if (!confirmation || busy || !ownerId) return
    setBusy(true)
    setError('')
    try {
      if (confirmation.kind === 'discard') {
        setView('list')
        setDraft(undefined)
        setDirty(false)
      } else if (confirmation.kind === 'reset') {
        await resetLabArticles(ownerId)
        setItems([])
        setNotice('Đã xóa toàn bộ bài thử của tài khoản này trên trình duyệt.')
      } else {
        await deleteLabArticle(confirmation.id)
        setItems(current => current.filter(item => item.id !== confirmation.id))
        setNotice('Đã xóa bài thử.')
      }
      setConfirmation(undefined)
    } catch (reason) { setError(readableError(reason)); setConfirmation(undefined) }
    finally { setBusy(false) }
  }

  return <div className="stack article-lab">
    <header className="panel stack compact">
      <div className="article-lab-heading"><div><p className="eyebrow">CHẾ ĐỘ THỬ NGHIỆM</p><h1>Bài viết tự do</h1></div>
        {view === 'list' ? <Button onClick={() => begin()} disabled={!ownerId || loading}><Plus size={17} /> Tạo bài thử</Button>
          : view === 'preview' ? <Button variant="outline" onClick={()=>setView('edit')}><ArrowLeft size={17} aria-hidden="true" /> Quay lại chỉnh sửa</Button>
          : <Button variant="outline" onClick={() => {
            if (dirty) setConfirmation({ kind: 'discard' })
            else { setView('list'); setDraft(undefined) }
          }}><ArrowLeft size={17} aria-hidden="true" /> Danh sách bài thử</Button>}</div>
      <p className="muted">Dữ liệu chỉ lưu trên trình duyệt này, tách khỏi bài viết và tìm kiếm đang dùng. Không gửi tệp lên máy chủ.</p>
      <Link className="text-link" to="/admin/articles/new?format=freeform">Soạn bài viết tự do trên máy chủ</Link>
      {notice && <p role="status" className="notice">{notice}</p>}
      {error && view !== 'list' && <p role="alert" className="field-error">{error} Nội dung đang soạn vẫn được giữ; bạn có thể thử lưu lại.</p>}
    </header>

    {view === 'list' && (loading ? <State title="Đang tải bài thử" /> : error ? <State title={error}>
      <Button variant="outline" onClick={() => setRetry(value => value + 1)}>Thử tải lại</Button>
    </State> : !items.length ? <State title="Chưa có bài thử">
      <p>Chọn “Tạo bài thử” để viết nội dung theo dạng một bài viết thông thường.</p>
    </State> : <section className="panel stack compact" aria-label="Danh sách bài thử">
      <div className="article-lab-heading"><h2>Bài đã lưu ({items.length})</h2><Button variant="ghost" onClick={() => setConfirmation({ kind: 'reset' })}><Trash2 size={16} /> Xóa tất cả</Button></div>
      {items.map(item => <div className="article-lab-row" key={item.id}>
        <div><strong>{item.title || 'Bài chưa có tiêu đề'}</strong><p className="muted">Lưu lúc {new Date(item.updatedAt).toLocaleString('vi-VN')} · {item.files.length} tệp</p></div>
        <div className="actions"><Button variant="outline" onClick={() => begin(item)}>Mở để sửa</Button>
          <Link className="button button-outline" to={'/admin/articles/new?format=freeform&import='+encodeURIComponent(item.id)}>Chuyển thành nháp trên máy chủ</Link>
          <Button variant="ghost" aria-label={'Xóa ' + (item.title || 'bài chưa có tiêu đề')} onClick={() => setConfirmation({ kind: 'delete', id: item.id })}><Trash2 size={17} /></Button></div>
      </div>)}
    </section>)}

    {draft && view === 'edit' && <section className="panel stack" aria-label="Soạn bài thử" onPaste={event => {
      if ((event.target as Element).closest('.lab-rich-page')) return
      const images = Array.from(event.clipboardData.items)
        .filter(item => item.kind === 'file' && item.type.startsWith('image/'))
        .map(item => item.getAsFile())
        .filter((file): file is File => file !== null)
      if (!images.length) return
      event.preventDefault()
      const stamp = new Date().toISOString().replace(/[:.]/g, '-')
      addFiles(images.map((file, index) => new File([file], `anh-dan-${stamp}-${index + 1}.${file.type.split('/')[1] || 'png'}`, { type: file.type })))
    }}>
      <div className="article-lab-heading"><h2>Soạn bài thử</h2><span className="muted" role="status">{dirty ? 'Có thay đổi chưa lưu' : 'Chưa có thay đổi'}</span></div>
      <label className="field">Tiêu đề<Input maxLength={200} value={draft.title} onChange={event => change({ title: event.target.value })} /></label>
      <div className="stack compact"><h2>Nội dung</h2><LabRichEditor value={draft.contentDoc} onChange={contentDoc => change({ contentDoc })} /></div>
      <div className="stack compact"><h2>Ảnh và tệp đính kèm</h2>
        <div className={'article-lab-dropzone' + (draggingFiles ? ' is-dragging' : '')}
          onDragEnter={event => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setDraggingFiles(true) } }}
          onDragOver={event => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy' } }}
          onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDraggingFiles(false) }}
          onDrop={event => { event.preventDefault(); setDraggingFiles(false); addFiles(Array.from(event.dataTransfer.files)) }}>
          <p>{draggingFiles ? 'Thả tệp để thêm vào bài thử' : 'Kéo thả tệp hoặc dán ảnh chụp màn hình bằng Ctrl+V'}</p>
          <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}><Paperclip size={17} /> Chọn tệp</Button>
          <p className="muted">Tối đa 20 tệp, 20 MB mỗi tệp, 100 MB cho bài thử. Tệp chỉ được lưu khi bạn bấm Lưu bài thử.</p>
        </div>
        <input ref={fileInput} hidden type="file" multiple aria-label="Chọn ảnh hoặc tệp" onChange={event => {
          addFiles(Array.from(event.currentTarget.files ?? [])); event.currentTarget.value = ''
        }} />
        {fileError && <p role="alert" className="field-error">{fileError}</p>}
        {draft.files.length > 0 && <p className="muted" role="status">Đã chọn {draft.files.length}/20 tệp</p>}
        {draft.files.map(file => <div className="article-lab-attachment" key={file.id}><LocalFile file={file} />
          <Button type="button" variant="ghost" aria-label={'Bỏ tệp ' + file.name}
            onClick={() => change({ files: draft.files.filter(item => item.id !== file.id) })}>Bỏ tệp</Button></div>)}
      </div>
      <div className="actions"><Button type="button" disabled={busy} onClick={() => void save()}><Save size={17} /> {busy ? 'Đang lưu' : 'Lưu bài thử'}</Button>
        <Button type="button" variant="outline" onClick={() => openPreview(() => setView('preview'))}><Eye size={17} /> Xem trước</Button></div>
    </section>}

    {draft && view === 'preview' && <article className="panel detail stack article-lab-preview-panel" aria-label="Xem trước bài thử">
      <div className="article-lab-heading"><div className="article-lab-preview-tags" role="status">
        <span className="article-lab-preview-tag">Xem trước</span>
        <span className={'article-lab-preview-tag ' + (dirty || !items.some(item => item.id === draft.id) ? 'is-unsaved' : 'is-saved')}>
          {dirty || !items.some(item => item.id === draft.id) ? 'Chưa lưu' : 'Đã lưu'}
        </span>
      </div><Button variant="outline" onClick={() => setView('edit')}><ArrowLeft size={17} aria-hidden="true" /> Quay lại soạn</Button></div>
      <h1>{draft.title.trim() || 'Bài chưa có tiêu đề'}</h1>
      <LabRichPreview value={draft.contentDoc} />
      {freeformPublicationIssues(draft.contentDoc).length > 0 && <aside className="notice" aria-label="Nội dung cần bổ sung">
        <strong>Nội dung cần bổ sung trước khi xuất bản</strong>
        <ul>{freeformPublicationIssues(draft.contentDoc).map(issue => <li key={issue}>{issue}</li>)}</ul>
        <p>Bạn có thể viết theo bố cục bất kỳ và lưu bài thử chưa hoàn chỉnh.</p>
      </aside>}
      {draft.files.length > 0 && <section className="stack compact"><h2>Ảnh và tệp đính kèm</h2>{draft.files.map(file => <LocalFile key={file.id} file={file} />)}</section>}
    </article>}

    {blocker?.state === 'blocked' && <Modal title="Bỏ thay đổi chưa lưu?" onClose={blocker.reset}>
      <p>Rời trang sẽ bỏ nội dung và tệp được thêm sau lần lưu gần nhất.</p>
      <div className="actions"><Button variant="outline" autoFocus onClick={blocker.reset}>Ở lại</Button>
        <Button onClick={() => { setDirty(false); blocker.proceed() }}>Rời trang</Button></div>
    </Modal>}
    {confirmation && <Modal title={confirmation.kind === 'reset' ? 'Xóa tất cả bài thử?' : confirmation.kind === 'delete' ? 'Xóa bài thử?' : 'Bỏ thay đổi chưa lưu?'} busy={busy} onClose={() => setConfirmation(undefined)}>
      <p>{confirmation.kind === 'discard' ? 'Các thay đổi sau lần lưu gần nhất sẽ bị bỏ.' : 'Dữ liệu đã xóa trên trình duyệt này không thể khôi phục.'}</p>
      <div className="actions"><Button variant="outline" autoFocus disabled={busy} onClick={() => setConfirmation(undefined)}>Giữ lại</Button>
        <Button disabled={busy} onClick={() => void confirmAction()}>{confirmation.kind === 'discard' ? 'Bỏ thay đổi' : 'Xác nhận xóa'}</Button></div>
    </Modal>}
  </div>
}
