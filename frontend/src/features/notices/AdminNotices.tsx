import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { State } from '@/components/shared/State'
import { useWorkspace } from '@/features/authoring/workspace'
import { noticeLimits, noticeText, noticeTime, pinNotice, updateNotice, type Incident, type NoticeText } from './notices'

type Action = 'edit' | 'unpin' | 'resolve'
const labels: Record<Action, string> = { edit: 'Sửa thông báo', unpin: 'Bỏ ghim', resolve: 'Đã xử lý' }

function NoticeDialog({ incident, action, onClose, onDone }: {
  incident: Incident; action: Action; onClose: () => void; onDone: (message: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [text, setText] = useState<NoticeText>({ title: incident.title, summary: incident.summary, scope: incident.scope })
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  function submit(event: FormEvent) {
    event.preventDefault()
    const result = updateNotice(incident.id, incident.version, action === 'edit' ? { kind: action, text } : { kind: action })
    if (result === 'stale') onDone('Thông báo đã thay đổi. Kiểm tra trạng thái hiện tại trước khi thử lại.')
    else if (result !== 'ok') onDone('Bạn không có quyền thay đổi thông báo.')
    else onDone(action === 'edit' ? 'Đã cập nhật thông báo.' : action === 'unpin'
      ? 'Đã bỏ ghim. Sự cố vẫn đang diễn ra.' : 'Đã đánh dấu sự cố đã xử lý.')
  }

  return <dialog ref={dialog} className="notice-dialog" aria-labelledby="notice-dialog-title"
    onCancel={(event) => { event.preventDefault(); onClose() }}>
    <form onSubmit={submit} className="stack compact">
      <h2 id="notice-dialog-title">{labels[action]} · Mã bài {incident.code}</h2>
      {action === 'edit' ? <>
        <p className="muted">Để trống để dùng thông tin mặc định từ bài đã xuất bản.</p>
        <label className="field">Tiêu đề thông báo<Input maxLength={noticeLimits.title} value={text.title}
          onChange={(event) => setText({ ...text, title: event.target.value })} /></label>
        <label className="field">Tóm tắt<textarea className="input" rows={3} maxLength={noticeLimits.summary} value={text.summary}
          onChange={(event) => setText({ ...text, summary: event.target.value })} /></label>
        <label className="field">Phạm vi ảnh hưởng<Input maxLength={noticeLimits.scope} value={text.scope}
          onChange={(event) => setText({ ...text, scope: event.target.value })} /></label>
      </> : <p>{action === 'unpin' ? 'Thông báo sẽ ẩn khỏi trang kho. Sự cố vẫn đang diễn ra và có thể ghim lại.'
        : 'Lần sự cố này sẽ kết thúc và thông báo sẽ ẩn khỏi trang kho. Bài hướng dẫn vẫn có thể tra cứu.'}</p>}
      <div className="actions">
        <Button type="button" variant="outline" autoFocus onClick={onClose}>Hủy</Button>
        <Button type="submit">{action === 'edit' ? 'Lưu thông báo' : action === 'unpin' ? 'Xác nhận bỏ ghim' : 'Xác nhận đã xử lý'}</Button>
      </div>
    </form>
  </dialog>
}

export function AdminNoticesPage() {
  const items = useWorkspace((state) => state.items)
  const notices = useWorkspace((state) => state.incidents)
  const [status, setStatus] = useState('')
  const [pinFilter, setPinFilter] = useState('')
  const [message, setMessage] = useState('')
  const [dialog, setDialog] = useState<{ incident: Incident; action: Action }>()
  const list = notices.filter((notice) => (!status || status === (notice.resolvedAt === null ? 'active' : 'resolved'))
    && (!pinFilter || pinFilter === (notice.pinnedAt === null ? 'hidden' : 'pinned')))
    .sort((left, right) => right.updatedAt - left.updatedAt || right.id - left.id)

  return <div className="stack">
    <header className="panel admin-heading"><div><h1>Quản lý sự cố</h1><p className="muted">Theo dõi thông báo đang ghim và các lần sự cố đã xử lý.</p></div>
      <Link className="text-link" to="/admin/articles">Đến quản lý bài</Link>
    </header>
    <section className="panel stack compact" aria-label="Danh sách sự cố">
      <div className="admin-filters">
        <label>Trạng thái sự cố<select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">Tất cả</option><option value="active">Đang diễn ra</option><option value="resolved">Đã xử lý</option>
        </select></label>
        <label>Tình trạng ghim<select value={pinFilter} onChange={(event) => setPinFilter(event.target.value)}>
          <option value="">Tất cả</option><option value="pinned">Đang ghim</option><option value="hidden">Không ghim</option>
        </select></label>
      </div>
      {message && <p role="status">{message}</p>}
      {!list.length && <State title="Không có sự cố phù hợp"><Button variant="outline" onClick={() => { setStatus(''); setPinFilter('') }}>Xóa bộ lọc</Button></State>}
      <ul className="incident-admin-list">{list.map((notice) => {
        const article = items.find((item) => item.code === notice.code && item.state === 'published')
        const text = noticeText(notice, items.find((item) => item.code === notice.code && item.published))
        return <li key={notice.id} className="stack compact" aria-label={`Thông báo bài ${notice.code}`}>
          <div className="metadata"><span>Mã bài {notice.code}</span><span>{notice.resolvedAt === null ? 'Đang diễn ra' : 'Đã xử lý'}</span>
            <span>{notice.pinnedAt !== null && article ? 'Đang ghim' : 'Không ghim'}</span></div>
          <h2>{text.title}</h2>
          {text.summary && <p>{text.summary}</p>}
          <p className="muted">{text.scope} · Cập nhật {noticeTime(notice.updatedAt)}</p>
          {notice.resolvedAt !== null && <p className="muted">Đã xử lý lúc {noticeTime(notice.resolvedAt)}</p>}
          <div className="actions">
            {article && <Link className="text-link" to={`/articles/${notice.code}`}>Mở bài {notice.code}</Link>}
            {notice.resolvedAt === null && <>
              <Button variant="outline" onClick={() => setDialog({ incident: notice, action: 'edit' })}>Sửa thông báo</Button>
              {notice.pinnedAt !== null && article && <Button variant="outline" onClick={() => setDialog({ incident: notice, action: 'unpin' })}>Bỏ ghim</Button>}
              {notice.pinnedAt === null && article && <Button variant="outline" onClick={() => {
                setMessage(pinNotice(notice.code) === 'ok' ? `Đã ghim lại thông báo bài ${notice.code}.` : 'Bài chưa thể ghim.')
              }}>Ghim lại</Button>}
              <Button variant="outline" onClick={() => setDialog({ incident: notice, action: 'resolve' })}>Đã xử lý</Button>
            </>}
          </div>
        </li>
      })}</ul>
    </section>
    {dialog && <NoticeDialog {...dialog} onClose={() => setDialog(undefined)}
      onDone={(result) => { setMessage(result); setDialog(undefined) }} />}
  </div>
}
