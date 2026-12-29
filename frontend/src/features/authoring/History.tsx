import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { ArticleBody, ArticleSummary } from '@/components/shared/ArticleContent'
import { State } from '@/components/shared/State'
import { Button } from '@/components/ui/button'
import { SelectField } from '@/components/shared/SelectField'
import { formatPublication, getPublishedArticles, type Article } from '@/mocks/articles'
import { useWorkspace } from './workspace'

export function ArchiveDialog({ article, onClose, onDone }: {
  article: Article; onClose: () => void; onDone: (message: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const items = useWorkspace((state) => state.items)
  const choices = getPublishedArticles(items).filter((item) => item.code !== article.code)
  const [replacement, setReplacement] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!useWorkspace.getState().archive(article.code, replacement ? Number(replacement) : undefined)) {
      setError('Chưa thể lưu trữ. Kiểm tra trạng thái bài và chọn lại bài thay thế.')
      return
    }
    onDone(`Đã lưu trữ bài ${article.code}.`)
  }

  return <dialog ref={dialog} aria-labelledby="archive-title" onCancel={(event) => { event.preventDefault(); onClose() }}>
    <form className="stack compact" onSubmit={submit}>
      <h2 id="archive-title">Lưu trữ bài {article.code}?</h2>
      <p>{article.published
        ? 'Bài sẽ rời kết quả tìm và vùng ghim. Liên kết cũ sẽ báo ngừng áp dụng. Quản trị viên vẫn xem được lịch sử.'
        : 'Bản nháp sẽ chuyển sang trạng thái lưu trữ và giữ mã bài.'}</p>
      {article.published && <label className="field">Bài thay thế (tùy chọn)
        <SelectField aria-label="Bài thay thế" value={replacement} onValueChange={value => { setReplacement(value); setError('') }}
          options={[{ value: '', label: 'Không chọn bài thay thế' }, ...choices.map(item => ({ value: String(item.code), label: `#${item.code} - ${item.title}` }))]} />
      </label>}
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="actions"><Button type="button" variant="outline" autoFocus onClick={onClose}>Hủy</Button>
        <Button type="submit">Xác nhận lưu trữ</Button></div>
    </form>
  </dialog>
}

export function HistoryPage() {
  const params = useParams()
  const code = Number(params.code)
  const number = Number(params.number)
  const item = useWorkspace((state) => state.items.find((article) => article.code === code))
  const revisions = useWorkspace((state) => state.revisions[code])
  const workingDraft = useWorkspace((state) => state.drafts[code])
  const navigate = useNavigate()
  const [message, setMessage] = useState('')
  const discardDialog = useRef<HTMLDialogElement>(null)
  const draftToDiscard = useRef<number | undefined>(undefined)
  const historyPath = `/admin/articles/${code}/history`
  const revision = revisions?.find((entry) => entry.number === number)

  function restore() {
    const result = useWorkspace.getState().restoreRevision(code, number)
    if (result === 'ok') navigate(`/admin/articles/${code}`)
    else setMessage(result === 'draft-exists' ? 'Bài đang có nháp. Mở nháp để tiếp tục hoặc xác nhận hủy trước khi khôi phục.' : 'Không tìm thấy phiên bản để khôi phục.')
  }

  function discard() {
    const version = draftToDiscard.current
    if (version === undefined || !useWorkspace.getState().discardDraft(code, version)) {
      setMessage('Nháp đã thay đổi. Kiểm tra lại trước khi hủy.')
    } else {
      setMessage('Đã hủy bản nháp. Bạn có thể khôi phục phiên bản.')
    }
    discardDialog.current?.close()
  }

  if (!item || (params.number && !revision)) return <State title="Không tìm thấy phiên bản">
    <Link className="text-link" to="/admin/articles"><ArrowLeft size={17} aria-hidden="true" /> Về quản lý bài</Link>
  </State>

  return <div className="stack">
    <Link className="back-link" to={revision ? historyPath : '/admin/articles'}><ArrowLeft size={17} aria-hidden="true" />
      {revision ? 'Về lịch sử phiên bản' : 'Về quản lý bài'}
    </Link>
    {workingDraft && <section className="notice stack compact">
      <h2>Bài đang có bản nháp</h2>
      <p>Để khôi phục một phiên bản, hãy xử lý bản nháp hiện tại trước.</p>
      <div className="actions"><Link className="button button-outline" to={`/admin/articles/${code}`}>Mở bản nháp hiện tại</Link>
        <Button variant="outline" onClick={() => { draftToDiscard.current = workingDraft.version; discardDialog.current?.showModal() }}>Hủy bản nháp</Button>
      </div>
    </section>}
    {message && <p className="panel" role="status">{message}</p>}
    <dialog ref={discardDialog} aria-labelledby="discard-draft-title">
      <h2 id="discard-draft-title">Hủy bản nháp của bài {code}?</h2>
      <p>Nội dung đang soạn trong nháp này sẽ bị bỏ. Lịch sử xuất bản vẫn được giữ.</p>
      <div className="actions"><Button variant="outline" autoFocus onClick={() => discardDialog.current?.close()}>Giữ bản nháp</Button>
        <Button onClick={discard}>Xác nhận hủy bản nháp</Button></div>
    </dialog>
    {revision ? <>
      <article className="panel detail stack">
        <header className="stack compact">
          <span className="eyebrow">Phiên bản {revision.number}</span>
          <ArticleSummary article={revision.article} />
          <p className="muted">Xuất bản {formatPublication(revision.article)} | {revision.article.verifiedBy}</p>
          {revision.restoredFrom && <p className="muted">Nội dung phục hồi từ phiên bản {revision.restoredFrom}.</p>}
        </header>
        <ArticleBody article={revision.article} />
      </article>
      <div className="panel stack compact">
        <p>Tạo bản nháp từ phiên bản này để kiểm tra trước khi xuất bản.</p>
        <div className="actions"><Button onClick={restore} disabled={!!workingDraft}>Khôi phục thành nháp</Button></div>
      </div>
    </> : <section className="panel stack compact">
      <h1>Lịch sử phiên bản</h1>
      <p>Mã bài {code} - {item.title || 'Bài chưa có tiêu đề'}</p>
      {item.state === 'archived' && <p className="muted">Bài đang lưu trữ.</p>}
      {item.state === 'archived' && !revisions?.length && !workingDraft &&
        <Link className="text-link" to={`/admin/articles/${code}`}>Soạn nháp để phục hồi bài</Link>}
      {revisions?.length ? <ul className="admin-list">{revisions.map((entry, index) => <li key={entry.number}>
        <div><strong>Phiên bản {entry.number}</strong><p>{entry.article.title}</p>
          <p className="muted">{formatPublication(entry.article)} | {entry.article.verifiedBy}</p>
          {index === 0 && item.state === 'published' && <p className="muted">Người xem đang đọc phiên bản này</p>}
          {entry.restoredFrom && <p className="muted">Phục hồi từ phiên bản {entry.restoredFrom}</p>}
        </div>
        <Link className="button button-outline" to={`${historyPath}/${entry.number}`}>Xem phiên bản {entry.number}</Link>
      </li>)}</ul> : <p className="muted">Bài chưa từng xuất bản.</p>}
    </section>}
  </div>
}
