import type { ReactNode } from 'react'
import { NavLink } from 'react-router'
import { BellRing, Compass, House, Shield } from 'lucide-react'

type PageLayoutProps = {
  showNavigation: boolean
  isAdmin: boolean
  children: ReactNode
}

export function PageLayout({ showNavigation, isAdmin, children }: PageLayoutProps) {
  return <div className={showNavigation ? 'layout' : 'layout layout-auth'}>
    {showNavigation && <aside className="sidebar">
      <nav aria-label="Điều hướng">
        <NavLink to="/" end><House size={19} /> Cẩm nang xử lý sự cố</NavLink>
        {isAdmin && <NavLink to="/admin/articles"><Shield size={19} /> Quản trị</NavLink>}
        {isAdmin && <NavLink to="/admin/notices"><BellRing size={19} /> Quản lý sự cố</NavLink>}
        {isAdmin && <NavLink to="/admin/users"><Shield size={19} /> Quản lý tài khoản</NavLink>}
        {isAdmin && <NavLink to="/admin/catalog"><Compass size={19} /> Danh mục</NavLink>}
      </nav>
    </aside>}
    <main id="content" tabIndex={-1}>{children}</main>
  </div>
}
