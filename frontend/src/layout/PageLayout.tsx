import type { ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { Compass, House, Shield, Pin, Users } from 'lucide-react'

type PageLayoutProps = {
  showNavigation: boolean
  isAdmin: boolean
  children: ReactNode
}

export function PageLayout({ showNavigation, isAdmin, children }: PageLayoutProps) {
  const {pathname}=useLocation()
  const section=pathname.startsWith('/admin/articles')?'Quản lý bài viết':pathname.startsWith('/admin/users')?'Quản lý tài khoản':pathname.startsWith('/admin/catalog')?'Danh mục':pathname.startsWith('/incidents')?'Sự cố đang diễn ra':pathname.startsWith('/search')?'Tra cứu':pathname.startsWith('/articles/')?'Hướng dẫn':''
  return <div className={showNavigation ? 'layout' : 'layout layout-auth'}>
    {showNavigation && <aside className="sidebar">
      <nav aria-label="Điều hướng">
        <p className="nav-group-label">CẨM NANG</p>
        <NavLink to="/" end><House size={19} /> Cẩm nang xử lý sự cố</NavLink>
        <NavLink to="/incidents"><Pin size={19}/> Sự cố đang diễn ra</NavLink>
        {isAdmin && <p className="nav-group-label">QUẢN TRỊ</p>}
        {isAdmin && <NavLink to="/admin/articles"><Shield size={19} /> Quản lý bài viết</NavLink>}
        {isAdmin && <NavLink to="/admin/users"><Users size={19} /> Quản lý tài khoản</NavLink>}
        {isAdmin && <NavLink to="/admin/catalog"><Compass size={19} /> Danh mục</NavLink>}
      </nav>
    </aside>}
    <main id="content" tabIndex={-1}>
      {showNavigation&&section&&<nav className="breadcrumbs" aria-label="Đường dẫn trang"><Link to="/">Cẩm nang</Link><span aria-hidden="true">/</span><span>{section}</span></nav>}
      {children}
    </main>
  </div>
}
