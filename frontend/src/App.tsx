import { useRef, useState } from 'react'
import { Link, NavLink, Route, Routes, useNavigate } from 'react-router'
import { ArrowRight, BookOpen, Compass, FlaskConical, House, RotateCcw, Search, Shield } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { State } from '@/components/shared/State'
import { ArticlePage, Home, SearchPage } from '@/features/viewer/Viewer'
import { scenarios, useDemo, type Scenario } from '@/mocks/demo'

const plannedFlows = [
  'Soạn và xuất bản hướng dẫn',
  'Quản lý sự cố đang diễn ra',
  'Quản lý vòng đời bài',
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
      {plannedFlows.map((flow) => <Button key={flow} variant="outline" onClick={() => setSelected(flow)}>{flow}</Button>)}
      {selected && <p role="status">{selected} · Chưa có trong demo</p>}
    </section>
  </div>
}

export function App() {
  const { role, scenario, setRole, setScenario, reset } = useDemo()
  const resetDialog = useRef<HTMLDialogElement>(null)
  const navigate = useNavigate()
  return <>
    <a className="skip-link" href="#content">Đến nội dung chính</a>
    <header className="site-header"><div className="header-inner">
      <Link className="brand" to="/"><img src="/logo.png" alt="VACOM" /><span>Kho hướng dẫn</span></Link>
      <Link className="header-link" to="/demo"><FlaskConical size={17} /> Danh mục demo</Link>
    </div></header>
    <div className="toolbar"><div className="toolbar-inner">
      <span className="toolbar-title"><FlaskConical size={17} /> Công cụ demo</span>
      <label>Vai trò <select value={role} onChange={(event) => setRole(event.target.value === 'Admin' ? 'Admin' : 'Viewer')}>
        <option value="Viewer">Viewer</option><option value="Admin">Admin</option>
      </select></label>
      <label>Kịch bản <select value={scenario} onChange={(event) => setScenario(event.target.value as Scenario)}>
        {Object.entries(scenarios).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select></label>
      <Button variant="ghost" onClick={() => resetDialog.current?.showModal()}><RotateCcw size={16} /> Đặt lại dữ liệu</Button>
    </div></div>
    <dialog ref={resetDialog} aria-labelledby="reset-title">
      <h2 id="reset-title">Đặt lại dữ liệu demo?</h2>
      <p>Vai trò và kịch bản sẽ trở về mặc định.</p>
      <div className="actions">
        <Button variant="outline" autoFocus onClick={() => resetDialog.current?.close()}>Hủy</Button>
        <Button onClick={() => { reset(); resetDialog.current?.close(); navigate('/') }}>Đặt lại</Button>
      </div>
    </dialog>
    <div className="layout">
      <aside className="sidebar">
        <nav aria-label="Điều hướng">
          <NavLink to="/" end><House size={19} /> Kho hướng dẫn</NavLink>
          <NavLink to="/demo"><Compass size={19} /> Danh mục luồng</NavLink>
          {role === 'Admin' && <NavLink to="/admin"><Shield size={19} /> Quản trị</NavLink>}
        </nav>
      </aside>
      <main id="content" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/demo" element={<FlowDirectory />} />
          <Route path="/frontend" element={<FlowDirectory />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/articles/:code" element={<ArticlePage />} />
          <Route path="/admin/*" element={<State title={role === 'Admin' ? 'Chưa có trong demo' : 'Bạn không có quyền truy cập'}><Link className="text-link" to="/demo">Về danh mục luồng</Link></State>} />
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
