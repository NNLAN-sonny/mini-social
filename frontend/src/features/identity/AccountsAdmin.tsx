import { CardActions, GridSkeleton, StatusPill, useGridView } from '@/components/shared/AdminGrid'
import { Popover } from 'radix-ui'
import { Pagination } from '@/components/shared/Pagination'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Pencil, Plus } from 'lucide-react'
import { State } from '@/components/shared/State'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/shared/SelectField'
import { Modal } from '@/components/shared/Modal'
import { AccountRequestError, createAccount, listAccounts, renameAccount, resetAccountPassword, setAccountEnabled,
  type Account, type AccountPage, type AccountState } from './account-api'
import { syncSession, useIdentity, validateViewer } from './identity'

type Action = { kind: 'create' } | { kind: 'rename' | 'toggle' | 'reset'; account: Account }
type Reveal = Awaited<ReturnType<typeof resetAccountPassword>>

const stateLabels: Record<AccountState, string> = {
  '': 'Tất cả trạng thái', active: 'Hoạt động', disabled: 'Đã khóa',
  temporarily_locked: 'Tạm khóa do đăng nhập sai',
}

function accountStatus(account: Account) {
  if (!account.isActive) return stateLabels.disabled
  if (account.lockoutUntil && Date.parse(account.lockoutUntil) > Date.now()) return stateLabels.temporarily_locked
  if (account.mustChangePassword) return 'Chờ đổi mật khẩu'
  return stateLabels.active
}

function AccountAvatar({ account }: { account: Account }) {
  const words = account.displayName.trim().split(/\s+/)
  const initials = words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0][0]
  return <span className="avatar" aria-hidden="true">{(initials || account.loginName[0]).toUpperCase()}</span>
}

function actionTitle(action: Action) {
  switch (action.kind) {
    case 'create': return 'Cấp tài khoản'
    case 'rename': return 'Sửa tên hiển thị'
    case 'toggle': return action.account.isActive ? 'Khóa tài khoản' : 'Mở khóa tài khoản'
    case 'reset': return 'Đặt lại mật khẩu'
  }
}

function AccountDialog({ action, onClose, onRefresh, onFinish }: {
  action: Action
  onClose: () => void
  onRefresh: () => void
  onFinish: (result: string) => void
}) {
  const element = useRef<HTMLDialogElement>(null)
  const locked = useRef(false)
  const [name, setName] = useState(action.kind === 'rename' ? action.account.displayName : '')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Account['role'] | ''>('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reveal, setReveal] = useState<Reveal>()
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState(false)
  const title = actionTitle(action)

  useEffect(() => {
    const dialog = element.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (locked.current) return
    setError('')
    if (action.kind === 'create') {
      const validation = validateViewer(name, email.trim())
      if (validation || !role) {
        setError(validation || 'Chọn vai trò Admin hoặc Viewer.')
        return
      }
      if (!confirmed) {
        setConfirmed(true)
        return
      }
    }

    locked.current = true
    setBusy(true)
    try {
      switch (action.kind) {
        case 'create':
          if (!role) return
          // This check improves feedback only; the server still enforces uniqueness.
          const existing = await listAccounts(email.trim(), '', 1, AbortSignal.timeout(15000))
          if (existing.items.some(account => account.loginName.trim().toLowerCase() === email.trim().toLowerCase())) {
            setError('Email này đã có tài khoản. Kiểm tra danh sách hoặc dùng email khác.')
            return
          }
          setReveal(await createAccount(email.trim(), name.trim(), role))
          onRefresh()
          break
        case 'rename':
          await renameAccount(action.account, name.trim())
          onFinish('Đã cập nhật tên hiển thị.')
          break
        case 'toggle':
          await setAccountEnabled(action.account)
          onFinish(action.account.isActive ? 'Đã khóa tài khoản.' : 'Đã mở khóa tài khoản.')
          break
        case 'reset':
          setReveal(await resetAccountPassword(action.account))
          onRefresh()
          break
      }
    } catch (reason) {
      if (reason instanceof AccountRequestError && reason.status < 500) {
        if (reason.status === 401) {
          onClose()
          void syncSession()
        } else if (reason.code === 'concurrency_conflict') {
          onFinish('Tài khoản đã thay đổi. Danh sách đã được tải lại.')
        } else {
          setError(reason.message)
        }
      } else {
        onFinish(action.kind === 'create' || action.kind === 'reset'
          ? 'Chưa nhận được kết quả. Kiểm tra danh sách trước khi thực hiện lại.'
          : 'Chưa nhận được kết quả cập nhật. Danh sách đã được tải lại.')
      }
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  return <dialog ref={element} className="auth-dialog" aria-labelledby="account-dialog-title"
    onCancel={(event) => { event.preventDefault(); if (!locked.current) onClose() }}>
    <h2 id="account-dialog-title">{reveal ? 'Mật khẩu tạm' : title}</h2>
    {reveal ? <div className="stack compact">
      <p role="status">{action.kind === 'create' ? 'Đã cấp tài khoản thành công.' : 'Đã đặt lại mật khẩu.'}</p>
      <p>{reveal.account.loginName} ({reveal.account.role})</p>
      <p>Gửi mật khẩu qua kênh công ty trước khi đóng. Mật khẩu chỉ hiển thị trong lần này; người dùng phải đổi khi đăng nhập lần đầu.</p>
      <p>Hết hạn {new Date(reveal.expiresAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}.</p>
      <label className="field">Mật khẩu tạm
        <Input autoFocus readOnly value={reveal.temporaryPassword} onFocus={(event) => event.target.select()} />
      </label>
      <div className="actions">
        <Button variant="outline" onClick={async () => {
          try { await navigator.clipboard.writeText(reveal.temporaryPassword); setCopied(true); setCopyError(false) }
          catch { setCopied(false); setCopyError(true); element.current?.querySelector('input')?.select() }
        }}>{copied ? 'Đã sao chép' : 'Sao chép mật khẩu'}</Button>
        <Button onClick={onClose}>Đóng</Button>
      </div>
      {copyError && <p role="status">Không thể sao chép tự động. Mật khẩu đã được chọn, nhấn Ctrl+C để sao chép.</p>}
    </div> : <form className="stack compact" onSubmit={(event) => void submit(event)}>
      {action.kind !== 'create' && <p>{action.account.loginName} ({action.account.role})</p>}
      {action.kind === 'create' && (confirmed ? <dl>
        <dt>Tên hiển thị</dt><dd>{name.trim()}</dd>
        <dt>Email</dt><dd>{email.trim()}</dd>
        <dt>Vai trò</dt><dd>{role}</dd>
      </dl> : <>
        <label className="field">Tên hiển thị
          <Input autoFocus required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label className="field">Email
          <Input type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <fieldset>
          <legend>Vai trò</legend>
          <label><input type="radio" name="account-role" required checked={role === 'Viewer'} onChange={() => setRole('Viewer')} /> Viewer</label>
          {' '}
          <label><input type="radio" name="account-role" required checked={role === 'Admin'} onChange={() => setRole('Admin')} /> Admin</label>
        </fieldset>
      </>)}
      {action.kind === 'rename' && <label className="field">Tên hiển thị
        <Input autoFocus required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} />
      </label>}
      {action.kind === 'toggle' && <p>{action.account.isActive
        ? 'Các phiên hiện tại của tài khoản sẽ bị thu hồi.'
        : 'Người dùng có thể đăng nhập lại sau khi mở khóa.'}</p>}
      {action.kind === 'reset' && <p>Phiên hiện tại và mật khẩu cũ sẽ mất hiệu lực. Người dùng cần đổi mật khẩu tạm sau khi đăng nhập.</p>}
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="actions">
        <Button type="button" variant="outline" disabled={busy} onClick={confirmed ? () => setConfirmed(false) : onClose}>
          {confirmed ? <><ArrowLeft size={17} aria-hidden="true" /> Quay lại</> : 'Hủy'}
        </Button>
        <Button type="submit" disabled={busy}>{busy ? 'Đang xử lý…'
          : action.kind === 'create' ? confirmed ? 'Xác nhận cấp tài khoản' : 'Tiếp tục'
          : action.kind === 'rename' ? 'Lưu tên' : 'Xác nhận ' + title.toLowerCase()}</Button>
      </div>
    </form>}
  </dialog>
}

export function AccountsAdmin() {
  const {grid,toggle}=useGridView('accounts')
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [filter, setFilter] = useState<AccountState>('')
  const [page, setPage] = useState(1)
  const userId = useIdentity(state => state.remoteUser?.id)
  const queryClient = useQueryClient()
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 180)
    return () => window.clearTimeout(timer)
  }, [query])
  const accounts = useQuery({
    queryKey: ['admin-accounts', userId, debouncedQuery, filter, page],
    enabled: Boolean(userId) && query.trim() === debouncedQuery,
    staleTime: 15_000,
    queryFn: ({ signal }) => listAccounts(debouncedQuery, filter, page, signal),
  })
  const data: AccountPage | undefined = accounts.data
  const loading = accounts.isPending || accounts.isFetching || query.trim() !== debouncedQuery
  const error = accounts.error instanceof AccountRequestError ? accounts.error.message
    : accounts.isError ? 'Chưa thể tải danh sách tài khoản.' : ''
  const [message, setMessage] = useState('')
  const [action, setAction] = useState<Action>()
  const refresh = () => { void queryClient.invalidateQueries({ queryKey: ['admin-accounts', userId] }) }

  useEffect(() => {
    if (accounts.error instanceof AccountRequestError && accounts.error.status === 401) void syncSession()
  }, [accounts.error])
  useEffect(() => {
    if (!data) return
    const lastPage = Math.max(1, Math.ceil(data.total / data.pageSize))
    if (page > lastPage) setPage(lastPage)
  }, [data, page])

  function open(next: Action) {
    setMessage('')
    setAction(next)
  }

  return <div className="stack">
    <header className="admin-heading management-heading">
      <h1>Quản lý tài khoản</h1>
      <Button onClick={() => open({ kind: 'create' })}><Plus size={17} /> Cấp tài khoản</Button>
    </header>
    <section className="stack" aria-busy={loading}>
      <div className="admin-filters account-filters">
        <label><Input aria-label="Tìm email hoặc tên" placeholder="Tìm email hoặc tên" maxLength={254} value={query}
          onChange={(event) => { setQuery(event.target.value); setPage(1) }} /></label>
        <label><SelectField prefix="Trạng thái" aria-label="Trạng thái" value={filter} onValueChange={value => { setFilter(value as AccountState); setPage(1) }}
          options={Object.entries(stateLabels).map(([value, label]) => ({ value, label }))} /></label>
        {toggle}
      </div>
      {message && <Modal title="Thông báo tài khoản" onClose={()=>setMessage('')}>
        <p role="status">{message}</p><div className="actions"><Button autoFocus onClick={()=>setMessage('')}>Đóng</Button></div>
      </Modal>}
      {error ? <State title={error}><Button variant="outline" onClick={refresh}>Thử lại</Button></State>
        : loading ? grid ? <GridSkeleton/> : <State title="Đang tải tài khoản" />
        : !data?.items.length ? <State title="Không có tài khoản phù hợp" />
        : <>
          {grid ? <ul className="admin-grid">{data.items.map(account=>{
            const status=accountStatus(account)
            return <li key={account.id} className="panel">
              <div className="account-identity">
                <AccountAvatar account={account} />
                <div><strong>{account.displayName}</strong><p className="muted">{account.loginName}</p></div>
                <span className="status-badge">{account.role}</span>
              </div>
              <div className="actions">
                <div className="card-status">

                  <StatusPill tone={!account.isActive?'disabled':status===stateLabels.active?'good':'warning'}>{status}</StatusPill>
                </div>
                <Button variant="ghost" title="Sửa tên" aria-label="Sửa tên" onClick={() => open({kind:'rename',account})}><Pencil size={18} /></Button>
                <CardActions label={'Thao tác khác của '+account.displayName}>
                  <Popover.Close asChild><Button variant="ghost" onClick={()=>open({kind:'toggle',account})}>{account.isActive?'Khóa':'Mở khóa'}</Button></Popover.Close>
                  <Popover.Close asChild><Button variant="ghost" onClick={()=>open({kind:'reset',account})}>Đặt lại mật khẩu</Button></Popover.Close>
                </CardActions>

              </div>
            </li>
          })}</ul> : <ul className="panel admin-list account-list">{data.items.map((account) => <li key={account.id}>
            <div className="account-identity">
              <AccountAvatar account={account} />
              <div><strong>{account.displayName}</strong><p>{account.loginName}</p>
              <p className="muted">{account.role} | {accountStatus(account)}</p></div></div>
            <div className="actions">
              <Button variant="outline" onClick={() => open({ kind: 'rename', account })}>Sửa tên</Button>
              <Button variant="outline" onClick={() => open({ kind: 'toggle', account })}>{account.isActive ? 'Khóa' : 'Mở khóa'}</Button>
              <Button variant="outline" onClick={() => open({ kind: 'reset', account })}>Đặt lại mật khẩu</Button>
            </div>
          </li>)}</ul>}
          <Pagination page={page} total={data.total} size={data.pageSize} onPage={setPage}
            disabled={loading} label="Phân trang tài khoản" />
        </>}
    </section>
    {action && <AccountDialog action={action} onClose={() => setAction(undefined)} onRefresh={refresh}
      onFinish={(result) => { setMessage(result); setAction(undefined); refresh() }} />}
  </div>
}
