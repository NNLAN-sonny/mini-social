import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router'
import { ArrowRight, BellRing, Compass, FlaskConical, House, RotateCcw, Search, Shield } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { State } from '@/components/shared/State'
import { ArticlePage, Home, SearchPage } from '@/features/viewer/Viewer'
import { ArticleAdminEditor, ArticleAdminList } from '@/features/authoring/Admin'
import { HistoryPage } from '@/features/authoring/History'
import { useWorkspace } from '@/features/authoring/workspace'
import { AdminNoticesPage } from '@/features/notices/AdminNotices'
import { PublicNoticesPage } from '@/features/notices/PublicNotices'
import { loadFiveNotices } from '@/features/notices/notices'
import { scenarios, useDemo, type Scenario } from '@/mocks/demo'

const plannedFlows = [
  'Cấp quyền và đăng nhập',
  'Danh mục và cách gọi khác',
]

function FlowDirectory() {
  const [selected, setSelected] = useState('')
  const navigate = useNavigate()
  const setRole = useDemo((state) => state.setRole)

  return <div className="stack">
    <section className="panel intro"><span className="icon-tile"><Compass size={24} /></span>
      <h1>Danh mục luồng demo</h1>
      <p>Chọn hành trình bạn muốn bấm thử trong kho hướng dẫn VACOM.</p>
      <Button onClick={() => { setRole('Viewer'); navigate('/') }}>Bắt đầu luồng tra cứu <ArrowRight size={17} /></Button>
    </section>
    <section className="panel stack compact"><h2>Các luồng Admin</h2>
      <Button variant="outline" onClick={() => { setRole('Admin'); navigate('/admin/articles') }}>Soạn và xuất bản hướng dẫn</Button>
      <Button variant="outline" onClick={() => { setRole('Admin'); navigate('/admin/notices') }}>Quản lý sự cố đang diễn ra</Button>
      <Button variant="outline" onClick={() => { setRole('Admin'); navigate('/admin/articles') }}>Quản lý vòng đời bài</Button>
      {plannedFlows.map((flow) => <Button key={flow} variant="outline" onClick={() => setSelected(flow)}>{flow}</Button>)}
      {selected && <p role="status">{selected} · Chưa có trong demo</p>}
    </section>
  </div>
}

export function App() {
  const { role, scenario, setRole, setScenario, reset } = useDemo()
  const resetDialog = useRef<HTMLDialogElement>(null)
  const switchDialog = useRef<HTMLDialogElement>(null)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  function switchRole(next: 'Viewer' | 'Admin') {
    if (role === next) return
    if (useWorkspace.getState().dirty) {
      switchDialog.current?.showModal()
      return
    }
    setRole(next)
  }
  const denied = <State title="Bạn không có quyền truy cập"><Link className="text-link" to="/demo">Về danh mục luồng</Link></State>
  return <>
    <a className="skip-link" href="#content">Đến nội dung chính</a>
    <header className="site-header"><div className="header-inner">
      <Link className="brand" to="/"><img src="/logo.png" alt="VACOM" /><span>Kho hướng dẫn</span></Link>
      <Link className="header-link" to="/demo"><FlaskConical size={17} /> Danh mục demo</Link>
    </div></header>
    <div className="toolbar"><div className="toolbar-inner">
      <span className="toolbar-title"><FlaskConical size={17} /> Công cụ demo</span>
      <label>Vai trò <select value={role} onChange={(event) => switchRole(event.target.value === 'Admin' ? 'Admin' : 'Viewer')}>
        <option value="Viewer">Viewer</option><option value="Admin">Admin</option>
      </select></label>
      <label>Kịch bản <select value={scenario} onChange={(event) => {
        const next = event.target.value as Scenario
        if (next === 'fiveNotices') loadFiveNotices()
        setScenario(next)
      }}>
        {Object.entries(scenarios).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select></label>
      <Button variant="ghost" onClick={() => resetDialog.current?.showModal()}><RotateCcw size={16} /> Đặt lại dữ liệu</Button>
    </div></div>
    <dialog ref={resetDialog} aria-labelledby="reset-title">
      <h2 id="reset-title">Đặt lại dữ liệu demo?</h2>
      <p>Thao tác này xóa các thay đổi trong phiên demo và đưa vai trò, kịch bản về mặc định.</p>
      <div className="actions">
        <Button variant="outline" autoFocus onClick={() => resetDialog.current?.close()}>Hủy</Button>
        <Button onClick={() => { useWorkspace.getState().reset(); reset(); resetDialog.current?.close(); navigate('/') }}>Đặt lại</Button>
      </div>
    </dialog>
    <dialog ref={switchDialog} aria-labelledby="switch-title">
      <h2 id="switch-title">Đổi vai khi nội dung chưa lưu?</h2>
      <p>Các thay đổi kể từ lần lưu gần nhất sẽ bị bỏ qua.</p>
      <div className="actions">
        <Button variant="outline" autoFocus onClick={() => switchDialog.current?.close()}>Ở lại</Button>
        <Button onClick={() => { useWorkspace.getState().setDirty(false); switchDialog.current?.close(); setRole('Viewer') }}>Đổi sang Viewer</Button>
      </div>
    </dialog>
    <div className="layout">
      <aside className="sidebar">
        <nav aria-label="Điều hướng">
          <NavLink to="/" end><House size={19} /> Kho hướng dẫn</NavLink>
          <NavLink to="/demo"><Compass size={19} /> Danh mục luồng</NavLink>
          {role === 'Admin' && <NavLink to="/admin/articles"><Shield size={19} /> Quản trị</NavLink>}
          {role === 'Admin' && <NavLink to="/admin/notices"><BellRing size={19} /> Quản lý sự cố</NavLink>}
        </nav>
      </aside>
      <main id="content" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/demo" element={<FlowDirectory />} />
          <Route path="/frontend" element={<FlowDirectory />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/articles/:code" element={<ArticlePage />} />
          <Route path="/incidents" element={<PublicNoticesPage />} />
          <Route path="/admin" element={role === 'Admin' ? <ArticleAdminList /> : denied} />
          <Route path="/admin/articles" element={role === 'Admin' ? <ArticleAdminList /> : denied} />
          <Route path="/admin/articles/new" element={role === 'Admin' ? <ArticleAdminEditor /> : denied} />
          <Route path="/admin/articles/:code" element={role === 'Admin' ? <ArticleAdminEditor /> : denied} />
          <Route path="/admin/articles/:code/history" element={role === 'Admin' ? <HistoryPage /> : denied} />
          <Route path="/admin/articles/:code/history/:number" element={role === 'Admin' ? <HistoryPage /> : denied} />
          <Route path="/admin/notices" element={role === 'Admin' ? <AdminNoticesPage /> : denied} />
          <Route path="/admin/*" element={role === 'Admin' ? <State title="Chưa có trong demo"><Link className="text-link" to="/demo">Về danh mục luồng</Link></State> : denied} />
          <Route path="*" element={<State title="Không tìm thấy trang"><Link className="text-link" to="/">Về kho hướng dẫn</Link></State>} />
        </Routes>
      </main>
      <aside className="tips panel stack compact" aria-label="Gợi ý tra cứu">
        <span className="icon-tile"><Search size={19} /></span>
        <h2>Gợi ý tra cứu</h2>
        <p>Nhập <strong>#123</strong> để tra đúng mã bài, hoặc mô tả thao tác khách hàng đang gặp lỗi.</p>
        <Link className="text-link" to="/search?q=%23123">Thử tra bài #123 <ArrowRight size={16} /></Link>
      </aside>
    </div>
  </>
}
