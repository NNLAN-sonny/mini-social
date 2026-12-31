import './password.css'
import { useId, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Eye, EyeOff } from 'lucide-react'
import { useDemo } from '@/mocks/demo'
import { authPath, changePassword, demoPause, login, safeReturnTo, sessionAccount, sessionStatus, useIdentity } from './identity'

export function LoginPage() {
  const [params] = useSearchParams()
  const next = safeReturnTo(params.get('next'))
  const navigate = useNavigate()
  const demo = useDemo((state) => state.viewMode === 'demo')
  const status = useIdentity(sessionStatus)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const epoch = useIdentity((state) => state.epoch)

  if (status === 'ready') return <Navigate to={next} replace />
  if (status === 'change-password') return <Navigate to={authPath('/change-password', next)} replace />

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (lock.current) return
    setError('')
    setBusy(true)
    lock.current = true
    if (demo) await demoPause()
    try {
      if (useIdentity.getState().epoch !== epoch) return
      const result = await login(email, password)
      setPassword('')
      if (result === 'ready') navigate(next, { replace: true })
      else if (result === 'change-password') navigate(authPath('/change-password', next), { replace: true })
      else setError(result === 'throttled' ? 'Quá nhiều lần thử. Vui lòng thử lại sau.'
        : result === 'connection-unavailable' ? 'Không kết nối được dịch vụ đăng nhập. Kiểm tra kết nối mạng rồi thử lại.'
        : result === 'application-unavailable' ? 'Đã xác thực tài khoản nhưng chưa kết nối được ứng dụng. Hãy mở đúng địa chỉ được cung cấp hoặc liên hệ quản trị viên.'
        : result === 'profile-unavailable' ? 'Đã xác thực email và mật khẩu, nhưng tài khoản chưa được phép truy cập ứng dụng. Liên hệ quản trị viên để kiểm tra tài khoản.'
        : 'Email hoặc mật khẩu không hợp lệ.')
    } catch {
      setError('Chưa thể đăng nhập. Vui lòng thử lại.')
    } finally {
      setBusy(false)
      lock.current = false
    }
  }

  return <section className="panel auth-panel stack">
    <img src={import.meta.env.BASE_URL+'logo.png'} alt="VACOM" />
    <div className="stack compact"><h1>Đăng nhập</h1>
      {demo && <p className="muted">Dùng tài khoản đã được cấp hoặc tài khoản ghi trong hướng dẫn demo.</p>}
    </div>
    {params.get('expired') === '1' && <p className="notice" role="status">Phiên không còn hiệu lực. Hãy đăng nhập lại để tiếp tục.</p>}
    {next.startsWith('/articles/') && <p className="muted">Sau khi đăng nhập, bạn sẽ trở lại bài {next.match(/^\/articles\/(\d+)/)?.[1]}.</p>}
    <form className="stack compact" onSubmit={(event) => void submit(event)}>
      <label className="field">Email<Input type="email" required maxLength={254} autoComplete="username"
        value={email} onChange={(event) => setEmail(event.target.value)} /></label>
      <div className="field"><label htmlFor="login-password">Mật khẩu</label>
        <div className="password-field"><Input id="login-password" type={showPassword ? 'text' : 'password'} required maxLength={128} autoComplete="current-password"
          value={password} onChange={(event) => setPassword(event.target.value)} />
          <button type="button" className="password-toggle" aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>
            {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="actions">
        {demo && <Link className="button button-outline" to="/demo">Danh mục luồng</Link>}
        <Button className="ml-auto" type="submit" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</Button>
      </div>
    </form>
  </section>
}

export function ChangePasswordPage() {
  const [params] = useSearchParams()
  const next = safeReturnTo(params.get('next'))
  const navigate = useNavigate()
  const status = useIdentity(sessionStatus)
  const account = useIdentity(sessionAccount)
  const demo = useDemo((state) => state.viewMode === 'demo')
  const temporary = status === 'change-password'
  if (status === 'signed-out') return <Navigate to={authPath('/login', next, true)} replace />
  if (demo && status === 'ready') return <Navigate to={next} replace />

  return <section className="panel auth-panel stack">
    <img src={import.meta.env.BASE_URL+'logo.png'} alt="VACOM" />
    <div className="stack compact"><h1>{temporary ? 'Đổi mật khẩu lần đầu' : 'Đổi mật khẩu'}</h1>
      {temporary && <p className="muted">{account?.email} cần đổi mật khẩu tạm trước khi truy cập cẩm nang.</p>}</div>
    <PasswordForm temporary={temporary} onSuccess={() => navigate(next, {replace:true})}/>
  </section>
}

export function PasswordForm({temporary=false,onSuccess,onClose,onBusyChange}:{
  temporary?:boolean
  onSuccess:()=>void
  onClose?:()=>void
  onBusyChange?:(busy:boolean)=>void
}) {
  const [current, setCurrent] = useState('')
  const [nextPassword, setNextPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (lock.current) return
    if (nextPassword.length < 12 || nextPassword.length > 128) {
      setError('Mật khẩu mới phải có từ 12 đến 128 ký tự.')
      return
    }
    if (nextPassword === current || nextPassword !== confirmation) {
      setError(nextPassword === current ? 'Chọn mật khẩu khác mật khẩu hiện tại.' : 'Hai lần nhập mật khẩu mới chưa khớp.')
      return
    }
    setError('')
    setBusy(true)
    onBusyChange?.(true)
    lock.current = true
    try {
      if (await changePassword(current, nextPassword)) onSuccess()
      else setError('Không thể đổi mật khẩu. Kiểm tra lại mật khẩu hiện tại.')
    } catch {
      setError('Chưa thể đổi mật khẩu. Vui lòng thử lại.')
    } finally {
      setBusy(false)
      onBusyChange?.(false)
      lock.current = false
    }
  }

  return <form className="stack compact" onSubmit={(event) => void submit(event)}>
      <PasswordField label={temporary ? 'Mật khẩu tạm' : 'Mật khẩu hiện tại'}
        autoComplete="current-password" value={current} onChange={setCurrent}/>
      <PasswordField label="Mật khẩu mới" value={nextPassword} onChange={setNextPassword}/>
      <PasswordField label="Xác nhận mật khẩu mới" value={confirmation} onChange={setConfirmation}/>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="actions">
        {onClose && <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Hủy</Button>}
        <Button type="submit" disabled={busy}>{busy ? 'Đang lưu…' : temporary ? 'Đổi mật khẩu và tiếp tục' : 'Đổi mật khẩu'}</Button>
      </div>
    </form>
}

function PasswordField({label, value, onChange, autoComplete='new-password'}:{
  label:string; value:string; onChange:(value:string)=>void; autoComplete?:string
}) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  return <div className="password-row">
    <label htmlFor={id}>{label}</label>
    <div className="password-field">
      <Input id={id} required type={visible ? 'text' : 'password'} autoComplete={autoComplete}
        maxLength={128} value={value} onChange={event=>onChange(event.target.value)}/>
      <button type="button" className="password-toggle" aria-label={(visible ? 'Ẩn ' : 'Hiện ') + label.toLowerCase()}
        aria-pressed={visible} onClick={()=>setVisible(!visible)}>
        {visible ? <EyeOff size={18}/> : <Eye size={18}/>}
      </button>
    </div>
  </div>
}
