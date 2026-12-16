import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { State } from '@/components/shared/State'
import { useDemo } from '@/mocks/demo'
import { createViewer, demoPause, isAdmin, renameViewer, useIdentity, validateViewer, type Viewer } from './identity'

type Action = { kind: 'create' } | { kind: 'edit'; viewer: Viewer }
type Reveal = { kind: 'reveal'; email: string; password: string }
const titles = {
  create: 'Cấp tài khoản người xem', edit: 'Sửa tên hiển thị', reveal: 'Mật khẩu tạm',
}
const pageSize = 20

function ViewerDialog({ action, timeout, onClose, onDone }: {
  action: Action; timeout: boolean; onClose: () => void; onDone: (message: string) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const lock = useRef(false)
  const [name, setName] = useState('viewer' in action ? action.viewer.name : '')
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [currentReveal, setCurrentReveal] = useState<Reveal>()
  const [copied, setCopied] = useState(false)
  const visible = currentReveal ?? action

  useEffect(() => {
    const element = ref.current
    element?.showModal()
    return () => element?.close()
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (lock.current || currentReveal) return
    const validation = validateViewer(name, action.kind === 'create' ? email.trim() : action.viewer.email)
    if (validation) { setError(validation); return }
    setError('')
    setBusy(true)
    lock.current = true
    await demoPause()
    try {
      if (!isAdmin()) return
      if (action.kind === 'create') {
        const result = await createViewer(name, email)
        if (result.status === 'duplicate') setError('Email này đã có tài khoản người xem.')
        else if (result.status === 'unavailable') setError('Chưa thể cập nhật tài khoản.')
        else if (timeout && useDemo.getState().viewMode === 'demo') onDone('Không nhận được kết quả cấp tài khoản. Kiểm tra danh sách trước khi thử lại.')
        else setCurrentReveal({ kind: 'reveal', email: result.email, password: result.password })
      } else {
        renameViewer(action.viewer.id, name)
        onDone('Đã cập nhật tên hiển thị.')
      }
    } catch {
      setError('Chưa thể cập nhật tài khoản. Vui lòng thử lại.')
    } finally {
      setBusy(false)
      lock.current = false
    }
  }

  return <dialog ref={ref} className="auth-dialog" aria-labelledby="viewer-dialog-title"
    onCancel={(event) => { event.preventDefault(); if (!lock.current) onClose() }}>
    <h2 id="viewer-dialog-title">{titles[visible.kind]}</h2>
    {currentReveal ? <div className="stack compact">
      <p role="status">Đã cấp tài khoản · {currentReveal.email}</p>
      <p>Mật khẩu tạm chỉ hiện lần này và có hiệu lực 24 giờ. Chuyển mật khẩu cho người dùng qua kênh phù hợp.</p>
      <label className="field">Mật khẩu tạm<Input readOnly value={currentReveal.password} onFocus={(event) => event.target.select()} /></label>
      <div className="actions">
        <Button variant="outline" onClick={async () => {
          try { await navigator.clipboard.writeText(currentReveal.password); setCopied(true) }
          catch { ref.current?.querySelector('input')?.select() }
        }}>{copied ? 'Đã sao chép' : 'Sao chép mật khẩu'}</Button>
        <Button variant="ghost" onClick={() => onDone('Đã cấp mật khẩu tạm.')}>Đóng</Button>
      </div>
    </div> : <form className="stack compact" onSubmit={(event) => void submit(event)}>
      {'viewer' in action && <p>{action.viewer.email}</p>}
      <label className="field">Tên hiển thị
        <Input autoFocus required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} /></label>
      {action.kind === 'create' && <label className="field">Email người xem<Input type="email" required maxLength={254}
        value={email} onChange={(event) => setEmail(event.target.value)} /></label>}
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="actions">
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Hủy</Button>
        <Button type="submit" disabled={busy}>{busy ? 'Đang xử lý…' : action.kind === 'create' ? 'Cấp tài khoản' : 'Lưu tên'}</Button>
      </div>
    </form>}
  </dialog>
}

export function ViewersAdmin() {
  const accounts = useIdentity((state) => state.accounts)
  const [query, setQuery] = useState('')
  const demo = useDemo((state) => state.viewMode === 'demo')
  const [page, setPage] = useState(1)
  const [action, setAction] = useState<Action>()
  const [timeout, setTimeoutMode] = useState(false)
  const [message, setMessage] = useState('')
  const term = query.trim().toLocaleLowerCase('vi')
  const filtered = accounts.filter((item) => item.role === 'Viewer' &&
    `${item.name} ${item.email}`.toLocaleLowerCase('vi').includes(term))
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const current = Math.min(page, pages)

  return <div className="stack">
    <header className="panel admin-heading"><div><h1>Quản lý người xem</h1>
      <p className="muted">Cấp tài khoản, sửa tên và quản lý quyền truy cập.</p></div>
      <Button onClick={() => { setMessage(''); setAction({ kind: 'create' }) }}><Plus size={17} /> Cấp tài khoản người xem</Button>
    </header>
    <section className="panel stack compact">
      <div className="admin-filters">
        <label>Tìm email hoặc tên<Input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} /></label>
      </div>
      {demo && <label className="checkbox"><input type="checkbox" checked={timeout}
        onChange={(event) => setTimeoutMode(event.target.checked)} /> Mô phỏng mất kết quả cấp tài khoản</label>}
      {message && <p role="status">{message}</p>}
      {!filtered.length && <State title={accounts.some((item) => item.role === 'Viewer') ? 'Không có người xem phù hợp' : 'Chưa có tài khoản người xem'}>
        <p>{accounts.length ? 'Thử đổi từ khóa hoặc bộ lọc.' : 'Chọn Cấp tài khoản người xem để tạo tài khoản.'}</p>
      </State>}
      <ul className="admin-list">{filtered.slice((current - 1) * pageSize, current * pageSize).map((viewer) => <li key={viewer.id}>
        <div><strong>{viewer.name}</strong><p>{viewer.email}</p>
          <p className="muted">{viewer.temporaryUntil ? 'Chờ đổi mật khẩu' : 'Hoạt động'}</p></div>
        <div className="actions">
          <Button variant="outline" onClick={() => setAction({ kind: 'edit', viewer })}>Sửa tên</Button>
        </div>
      </li>)}</ul>
      {pages > 1 && <div className="actions"><Button variant="outline" disabled={current <= 1} onClick={() => setPage(current - 1)}>Trang trước</Button>
        <span>Trang {current}/{pages}</span><Button variant="outline" disabled={current >= pages} onClick={() => setPage(current + 1)}>Trang sau</Button></div>}
    </section>
    {action && <ViewerDialog action={action} timeout={demo && timeout} onClose={() => setAction(undefined)}
      onDone={(result) => { setMessage(result); setAction(undefined); setTimeoutMode(false) }} />}
  </div>
}
