import { DatabaseSearch } from '@/features/viewer/DatabaseSearch'
import { PinnedArticles, DatabaseHistory, DatabasePublicArticle, DatabasePublicCatalog } from '@/features/authoring/DatabasePublication'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import { ArrowRight, Compass, FlaskConical, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageLayout } from '@/layout/PageLayout'
import { State } from '@/components/shared/State'
import { ArticlePage, Home, SearchPage } from '@/features/viewer/Viewer'
import { ArticleAdminEditor, ArticleAdminList } from '@/features/authoring/Admin'
import { DatabaseArticleEditor, DatabaseArticleList } from '@/features/authoring/DatabaseDrafts'
import { HistoryPage } from '@/features/authoring/History'
import { useWorkspace } from '@/features/authoring/workspace'
import { AdminNoticesPage } from '@/features/notices/AdminNotices'
import { PublicNoticesPage } from '@/features/notices/PublicNotices'
import { LoginPage, ChangePasswordPage } from '@/features/identity/credentials'
import { ViewersAdmin } from '@/features/identity/ViewersAdmin'
import { AccountsAdmin } from '@/features/identity/AccountsAdmin'
import { CatalogAdmin } from '@/features/catalog/CatalogAdmin'
import { resetCatalog } from '@/features/catalog/catalog'
import { authPath, expireSession, logout, readyRole, resetIdentity, sessionDeadline, sessionStatus, setIdentityMode, syncSession, touchSession, useIdentity } from '@/features/identity/identity'
import { scenarios, useDemo, type Scenario } from '@/mocks/demo'

function FlowDirectory() {
  const role = useIdentity(readyRole)
  const demo = useDemo((state) => state.viewMode === 'demo')
  if (!demo) return <State title="Cẩm nang xử lý sự cố"><Link className="text-link" to="/">Về cẩm nang</Link></State>
  return <div className="stack">
    <section className="panel intro"><span className="icon-tile"><Compass size={24} /></span>
      <h1>Danh mục luồng demo</h1>
      <p>Chọn hành trình bạn muốn kiểm tra trong cẩm nang VACOM.</p>
      <Link className="button button-primary" to="/">Bắt đầu luồng tra cứu <ArrowRight size={17} /></Link>
    </section>
    {role === 'Admin' && <section className="panel stack compact"><h2>Các luồng quản trị viên</h2>
      <Link className="button button-outline" to="/admin/articles">Soạn và xuất bản hướng dẫn</Link>
      <Link className="button button-outline" to="/admin/notices">Quản lý sự cố đang diễn ra</Link>
      <Link className="button button-outline" to="/admin/articles">Quản lý vòng đời bài</Link>
      <Link className="button button-outline" to="/admin/viewers">Cấp quyền và đăng nhập</Link>
      <Link className="button button-outline" to="/admin/catalog">Danh mục và cách gọi khác</Link>
    </section>}
  </div>
}

export function App() {
  const { viewMode, switchMode, scenario, setScenario, reset } = useDemo()
  const demo = viewMode === 'demo'
  const role = useIdentity(readyRole)
  const session = useIdentity((state) => state.session)
  const remoteExpired = useIdentity((state) => state.remoteExpired)
  const [logoutError, setLogoutError] = useState('')
  const [loggingOut, setLoggingOut] = useState(false)
  const status = useIdentity(sessionStatus)
  const deadline = useIdentity(sessionDeadline)
  const resetDialog = useRef<HTMLDialogElement>(null)
  const logoutDialog = useRef<HTMLDialogElement>(null)
  const leavingSession = useRef(false)
  const navigate = useNavigate()
  const { pathname, search, hash } = useLocation()
  const locationPath = pathname + search + hash
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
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
    if (!demo) void syncSession()
  }, [demo, locationPath])
  useEffect(() => {
    const refresh = () => { if (!demo && document.visibilityState === 'visible') void syncSession() }
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [demo])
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
    ? <Navigate to={authPath('/login', leavingSession.current ? '/' : locationPath, demo ? !!session : remoteExpired)} replace />
    : status === 'change-password' ? <Navigate to={authPath('/change-password', locationPath)} replace /> : null
  const denied = accessRedirect ?? <State title="Bạn không có quyền truy cập">
    <Link className="text-link" to="/">Về cẩm nang</Link>
  </State>
  return <div data-mode={viewMode} className="mode-shell">
    <a className="skip-link" href="#content">Đến nội dung chính</a>
    <header className="site-header"><div className="header-inner">
      <Link className="brand" to="/"><img src="/logo.png" alt="VACOM" /><span>Bảng tin thời sự truyền hình Vacom</span></Link>
      <div className="actions">
        {demo && <Link className="header-link" to="/demo"><FlaskConical size={17} /> Danh mục demo</Link>}
        {!demo && status === 'ready' && <Link className="header-link" to={authPath('/change-password', locationPath)}>Đổi mật khẩu</Link>}
        {(status === 'ready' || status === 'change-password') && <Button variant="outline" disabled={loggingOut} onClick={() => {
          if (useWorkspace.getState().dirty) logoutDialog.current?.showModal()
          else signOut()
        }}>Đăng xuất</Button>}
      </div>
    </div></header>
    {logoutError && <p className="field-error" role="alert">{logoutError}</p>}
    {demo && <div className="toolbar"><div className="toolbar-inner">
      <span className="toolbar-title"><FlaskConical size={17} /> Công cụ demo</span>
      <label>Kịch bản <select value={scenario} onChange={(event) => setScenario(event.target.value as Scenario)}>
        {Object.entries(scenarios).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select></label>
      {status !== 'signed-out' && <Button variant="ghost" onClick={expireSession}>Mô phỏng hết phiên</Button>}
      <Button variant="ghost" onClick={() => resetDialog.current?.showModal()}><RotateCcw size={16} /> Đặt lại dữ liệu</Button>
    </div></div>}
    <dialog ref={resetDialog} aria-labelledby="reset-title">
      <h2 id="reset-title">Đặt lại dữ liệu demo?</h2>
      <p>Thao tác này xóa các thay đổi trong phiên demo và khôi phục tài khoản, kịch bản ban đầu.</p>
      <div className="actions">
        <Button variant="outline" autoFocus onClick={() => resetDialog.current?.close()}>Hủy</Button>
        <Button onClick={() => { resetIdentity(); useWorkspace.getState().reset(); resetCatalog(); reset(); resetDialog.current?.close(); signOut() }}>Đặt lại</Button>
      </div>
    </dialog>
    <dialog ref={logoutDialog} aria-labelledby="logout-title">
      <h2 id="logout-title">Đăng xuất khi nội dung chưa lưu?</h2>
      <p>Các thay đổi kể từ lần lưu gần nhất sẽ bị bỏ qua.</p>
      <div className="actions">
        <Button variant="outline" autoFocus onClick={() => logoutDialog.current?.close()}>Ở lại</Button>
        <Button onClick={signOut}>Xác nhận đăng xuất</Button>
      </div>
    </dialog>
    <PageLayout demo={demo} showNavigation={demo || status === 'ready'} isAdmin={role === 'Admin'}>
      {status === 'loading' ? <State title="Đang kiểm tra phiên đăng nhập" />
        : status === 'offline' ? <State title="Chưa thể kiểm tra phiên đăng nhập">
          <Button onClick={() => void syncSession(true)}>Thử lại</Button>
        </State> : <Routes>
        <Route path="/" element={accessRedirect ?? (demo ? <Home /> : <DatabasePublicCatalog />)} />
        <Route path="/demo" element={<FlowDirectory />} />
        <Route path="/frontend" element={<FlowDirectory />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/change-password" element={<ChangePasswordPage />} />
        <Route path="/search" element={accessRedirect ?? (demo ? <SearchPage /> : <DatabaseSearch />)} />
        <Route path="/articles/:code" element={accessRedirect ?? (demo ? <ArticlePage /> : <DatabasePublicArticle />)} />
        <Route path="/incidents" element={accessRedirect ?? (demo ? <PublicNoticesPage /> : <PinnedArticles />)} />
        <Route path="/admin" element={role === 'Admin' ? demo ? <ArticleAdminList /> : <DatabaseArticleList /> : denied} />
        <Route path="/admin/articles" element={role === 'Admin' ? demo ? <ArticleAdminList /> : <DatabaseArticleList /> : denied} />
        <Route path="/admin/articles/new" element={role === 'Admin' ? demo ? <ArticleAdminEditor /> : <DatabaseArticleEditor /> : denied} />
        <Route path="/admin/articles/:code" element={role === 'Admin' ? demo ? <ArticleAdminEditor /> : <DatabaseArticleEditor /> : denied} />
        <Route path="/admin/articles/:code/history" element={role === 'Admin' ? demo ? <HistoryPage /> : <DatabaseHistory /> : denied} />
        <Route path="/admin/articles/:code/history/:number" element={role === 'Admin' ? demo ? <HistoryPage /> : <DatabaseHistory /> : denied} />
        <Route path="/admin/notices" element={role === 'Admin' ? demo ? <AdminNoticesPage /> : <DatabaseArticleList key="notices" notices /> : denied} />
        <Route path="/admin/users" element={role === 'Admin' ? demo ? <Navigate to="/admin/viewers" replace /> : <AccountsAdmin /> : denied} />
        <Route path="/admin/viewers" element={role === 'Admin' ? demo ? <ViewersAdmin /> : <Navigate to="/admin/users" replace /> : denied} />
        <Route path="/admin/catalog" element={role === 'Admin' ? <CatalogAdmin /> : denied} />
        <Route path="/admin/*" element={role === 'Admin' ? <State title="Không tìm thấy trang"><Link className="text-link" to="/admin/articles">Về quản lý bài</Link></State> : denied} />
        <Route path="*" element={<State title="Không tìm thấy trang"><Link className="text-link" to="/">Về cẩm nang</Link></State>} />
      </Routes>}
    </PageLayout>
    <Button className="mode-switch" variant="outline" onClick={() => { switchMode(); setIdentityMode(useDemo.getState().viewMode) }} aria-label={demo ? 'Chế độ Demo. Chuyển sang Giao diện' : 'Chế độ Giao diện. Chuyển sang Demo'}
      title={demo ? 'Chuyển sang Giao diện' : 'Chuyển sang Demo'}>{demo ? 'Demo' : 'Giao diện'}</Button>
  </div>
}
