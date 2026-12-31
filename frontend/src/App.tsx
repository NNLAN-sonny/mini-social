import { ProfilePage } from '@/features/identity/ProfilePage'
import { AccountMenu } from '@/features/identity/AccountMenu'
import { QuestionListPage, QuestionDetailPage } from '@/features/questions/Questions'
import { CreateQuestionPage } from '@/features/questions/CreateQuestionPage'
import { DatabaseSearch } from '@/features/viewer/DatabaseSearch'
import { PinnedArticles, DatabaseHistory, DatabasePublicArticle, DatabasePublicCatalog } from '@/features/authoring/DatabasePublication'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import { ArrowLeft, Plus } from 'lucide-react'
import { ThemeSwitcher } from '@/theme/ThemeSwitcher'
import { HeaderSearch } from '@/features/viewer/HeaderSearch'
import { Button } from '@/components/ui/button'
import { PageLayout } from '@/layout/PageLayout'
import { State } from '@/components/shared/State'
import { RouteProgress } from '@/components/shared/RouteProgress'
import { DatabaseArticleEditor, DatabaseArticleList } from '@/features/authoring/DatabaseDrafts'
import { ArticleLab } from '@/features/article-lab/ArticleLab'
import { StorageArticleLab } from '@/features/article-lab/StorageArticleLab'
import { useWorkspace } from '@/features/authoring/workspace'
import { LoginPage, ChangePasswordPage } from '@/features/identity/credentials'
import { AccountsAdmin } from '@/features/identity/AccountsAdmin'
import { CatalogAdmin } from '@/features/catalog/CatalogAdmin'
import { resetCatalog } from '@/features/catalog/catalog'
import { authPath, expireSession, logout, readyRole, sessionDeadline, sessionStatus, syncSession, touchSession, useIdentity } from '@/features/identity/identity'

export function App() {
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    try { return window.localStorage.getItem('vacom.sidebar.open') !== 'false' } catch { return true }
  })
  const role = useIdentity(readyRole)
  const remoteExpired = useIdentity((state) => state.remoteExpired)
  const [logoutError, setLogoutError] = useState('')
  const [loggingOut, setLoggingOut] = useState(false)
  const status = useIdentity(sessionStatus)
  const deadline = useIdentity(sessionDeadline)
  const logoutDialog = useRef<HTMLDialogElement>(null)
  const leavingSession = useRef(false)
  const navigate = useNavigate()
  const { pathname, search, hash, state, key: routeKey } = useLocation()
  const locationPath = pathname + search + hash
  useEffect(() => {
    try { window.localStorage.setItem('vacom.sidebar.open', String(sidebarOpen)) } catch { /* Storage may be unavailable. */ }
  }, [sidebarOpen])
  const previousKey = useRef<string | undefined>(undefined)
  useEffect(() => {
    // Assigning a code on first autosave keeps the same editor and scroll position.
    if (!state?.editorSession || state.editorSession !== previousKey.current) window.scrollTo(0, 0)
    previousKey.current = routeKey
  }, [pathname])
  useEffect(() => {
    if (pathname === '/login') leavingSession.current = false
  }, [pathname])
  useEffect(() => {
    if (deadline === undefined || status === 'signed-out') return
    const timer = window.setTimeout(expireSession, Math.max(0, deadline - Date.now()) + 1)
    return () => window.clearTimeout(timer)
  }, [deadline, status])
  useEffect(() => {
    if (status === 'ready') touchSession()
  }, [status, locationPath])

  useEffect(() => {
    void syncSession(false, false)
  }, [locationPath])
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') void syncSession(false, false) }
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [])
  useEffect(() => useIdentity.subscribe((next, previous) => {
    if (previous.remoteUser && previous.remoteUser.id !== next.remoteUser?.id) {
      useWorkspace.getState().reset()
      resetCatalog()
    }
  }), [])

  async function signOut() {
    if (loggingOut) return
    setLoggingOut(true)
    setLogoutError('')
    try {
      leavingSession.current = true
      await logout()
      logoutDialog.current?.close()
      useWorkspace.getState().setDirty(false)
      navigate('/login', { replace: true })
    } catch {
      leavingSession.current = false
      logoutDialog.current?.close()
      setLogoutError('Chưa thể đăng xuất. Vui lòng thử lại.')
    } finally {
      setLoggingOut(false)
    }
  }

  const accessRedirect = status === 'signed-out'
    ? <Navigate to={authPath('/login', leavingSession.current ? '/' : locationPath, remoteExpired)} replace />
    : status === 'change-password' ? <Navigate to={authPath('/change-password', locationPath)} replace /> : null
  const denied = accessRedirect ?? <State title="Bạn không có quyền truy cập">
    <Link className="text-link" to="/"><ArrowLeft size={17} aria-hidden="true" /> Về cẩm nang</Link>
  </State>
  return <div data-mode="interface" data-sidebar-open={sidebarOpen} data-ready={status === 'ready'} className="mode-shell">
    <a className="skip-link" href="#content" onClick={event=>{event.preventDefault();document.getElementById('content')?.focus()}}>Đến nội dung chính</a>
    <header className="site-header"><div className="header-inner">
      <div className="brand-area"><Link className="brand" to="/"><img src={import.meta.env.BASE_URL+'logo.png'} alt="VACOM" /><span>Cẩm nang xử lý sự cố</span></Link></div>
      {status === 'ready' && <HeaderSearch />}
      <div className="actions header-actions">
        <ThemeSwitcher />
        {role === 'Admin' && status === 'ready' && !['/admin','/admin/articles'].includes(pathname) && <Link className="header-create" to="/admin/articles/new"><Plus size={17} aria-hidden="true" /> Tạo bài</Link>}
        {status === 'ready' && <AccountMenu busy={loggingOut} onLogout={() => {
          if (useWorkspace.getState().dirty) logoutDialog.current?.showModal()
          else void signOut()
        }}/>}
        {status === 'change-password' && <Button variant="outline" disabled={loggingOut} onClick={()=>void signOut()}>Đăng xuất</Button>}
      </div>
    </div><RouteProgress checkingSession={status === 'loading'} /></header>
    {logoutError && <p className="field-error" role="alert">{logoutError}</p>}
    <dialog ref={logoutDialog} aria-labelledby="logout-title">
      <h2 id="logout-title">Đăng xuất khi nội dung chưa lưu?</h2>
      <p>Các thay đổi kể từ lần lưu gần nhất sẽ bị bỏ qua.</p>
      <div className="actions">
        <Button variant="outline" autoFocus onClick={() => logoutDialog.current?.close()}>Ở lại</Button>
        <Button onClick={signOut}>Xác nhận đăng xuất</Button>
      </div>
    </dialog>
    <PageLayout showNavigation={status === 'ready'} isAdmin={role === 'Admin'} sidebarOpen={sidebarOpen} onToggleSidebar={() => setSidebarOpen(open => !open)}>
      {status === 'loading' ? <State title="Đang kiểm tra phiên đăng nhập" />
        : status === 'offline' ? <State title="Chưa thể kiểm tra phiên đăng nhập">
          <Button onClick={() => void syncSession(true)}>Thử lại</Button>
        </State> : <Routes>
        <Route path="/" element={accessRedirect ?? <DatabasePublicCatalog />} />
        <Route path="/demo" element={<Navigate to="/" replace />} />
        <Route path="/frontend" element={<Navigate to="/" replace />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/change-password" element={<ChangePasswordPage />} />
        <Route path="/me" element={accessRedirect ?? <ProfilePage />} />
        <Route path="/search" element={accessRedirect ?? <DatabaseSearch />} />
        <Route path="/articles/:code" element={accessRedirect ?? <DatabasePublicArticle />} />
        <Route path="/questions" element={accessRedirect ?? <QuestionListPage />} />
        <Route path="/questions/new" element={accessRedirect ?? <CreateQuestionPage />} />
        <Route path="/questions/:code" element={accessRedirect ?? <QuestionDetailPage />} />
        <Route path="/incidents" element={accessRedirect ?? <PinnedArticles />} />
        <Route path="/admin" element={role === 'Admin' ? <DatabaseArticleList /> : denied} />
        <Route path="/admin/articles" element={role === 'Admin' ? <DatabaseArticleList /> : denied} />
        <Route path="/admin/articles/new" element={role === 'Admin' ? <DatabaseArticleEditor /> : denied} />
        <Route path="/admin/articles/:code" element={role === 'Admin' ? <DatabaseArticleEditor /> : denied} />
        <Route path="/admin/articles/:code/history" element={role === 'Admin' ? <DatabaseHistory /> : denied} />
        <Route path="/admin/articles/:code/history/:number" element={role === 'Admin' ? <DatabaseHistory /> : denied} />
        <Route path="/admin/article-lab" element={role === 'Admin' ? <ArticleLab /> : denied} />
        <Route path="/admin/article-lab/storage/:code?" element={role === 'Admin' ? <StorageArticleLab /> : denied} />
        <Route path="/admin/notices" element={role === 'Admin' ? <Navigate to="/admin/articles?pinnedOnly=true" replace /> : denied} />
        <Route path="/admin/users" element={role === 'Admin' ? <AccountsAdmin /> : denied} />
        <Route path="/admin/viewers" element={role === 'Admin' ? <Navigate to="/admin/users" replace /> : denied} />
        <Route path="/admin/catalog" element={role === 'Admin' ? <CatalogAdmin /> : denied} />
        <Route path="/admin/*" element={role === 'Admin' ? <State title="Không tìm thấy trang"><Link className="text-link" to="/admin/articles"><ArrowLeft size={17} aria-hidden="true" /> Về quản lý bài</Link></State> : denied} />
        <Route path="*" element={<State title="Không tìm thấy trang"><Link className="text-link" to="/"><ArrowLeft size={17} aria-hidden="true" /> Về cẩm nang</Link></State>} />
      </Routes>}
    </PageLayout>

  </div>
}
