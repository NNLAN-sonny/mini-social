import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { MessageCircleQuestion, Compass, House, Shield, Pin, Users, Search, Layers, Tag, Clock, ChevronDown, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { useIdentity } from '@/features/identity/identity'
import { loadRecent, removeRecent } from '@/features/viewer/SearchCombobox'
import { useArticleTypes } from '@/features/authoring/article-types'
import { FileText } from 'lucide-react'
import { apiRequest } from '@/features/identity/auth-api'

type Product = { id: string; name?: string; displayName?: string }
type Module = { id: string; productId: string; name?: string; displayName?: string }
type CategoryTag = { id: string; name?: string; displayName?: string }

function ProductNavigation({ userId }: { userId?: string }) {
  const { pathname, search, state } = useLocation()
  const fromSidebar = pathname === '/search' && state?.sidebarSelection === 'product'
  const selected = fromSidebar ? new URLSearchParams(search).get('productId') : null
  const selectedModule = fromSidebar ? new URLSearchParams(search).get('moduleId') : null
  const [open, setOpen] = useState(Boolean(selected))
  const [products, setProducts] = useState<Product[]>([])
  const [modules, setModules] = useState<Module[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [moduleCounts, setModuleCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    if (selected) setOpen(true)
  }, [selected])
  useEffect(() => {
    if (!open || !userId) return
    const controller = new AbortController()
    setLoading(true)
    setError('')
    void apiRequest('catalog', { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Chưa tải được sản phẩm.')
        const catalog = await response.json() as { products?: Product[]; modules?: Module[] }
        setProducts(Array.isArray(catalog.products) ? catalog.products : [])
        setModules(Array.isArray(catalog.modules) ? catalog.modules : [])
      })
      .catch(() => { if (!controller.signal.aborted) setError('Chưa tải được sản phẩm.') })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [open, userId, retry])

  useEffect(() => {
    if (!open || !userId || products.length === 0) return
    const controller = new AbortController()
    setCounts({})
    void (async () => {
      for (let offset = 0; offset < products.length; offset += 4) {
        const batch = products.slice(offset, offset + 4)
        await Promise.all(batch.map(async product => {
          try {
            const response = await apiRequest('articles?productId=' + encodeURIComponent(product.id) + '&pageSize=1', { signal: controller.signal })
            if (!response.ok) return
            const result = await response.json() as { total?: number }
            if (!controller.signal.aborted && typeof result.total === 'number') {
              setCounts(previous => ({ ...previous, [product.id]: result.total! }))
            }
          } catch { /* Keep the product link available when its count cannot load. */ }
        }))
      }
    })()
    return () => controller.abort()
  }, [open, userId, products])

  useEffect(() => {
    if (!open || !userId || !selected) return
    const selectedModules = modules.filter(module => module.productId === selected)
    if (selectedModules.length === 0) return
    const controller = new AbortController()
    setModuleCounts({})
    void (async () => {
      for (let offset = 0; offset < selectedModules.length; offset += 4) {
        const batch = selectedModules.slice(offset, offset + 4)
        await Promise.all(batch.map(async module => {
          try {
            const params = new URLSearchParams({ productId: selected, moduleId: module.id, pageSize: '1' })
            const response = await apiRequest('articles?' + params, { signal: controller.signal })
            if (!response.ok) return
            const result = await response.json() as { total?: number }
            if (!controller.signal.aborted && typeof result.total === 'number') {
              setModuleCounts(previous => ({ ...previous, [module.id]: result.total! }))
            }
          } catch { /* Keep the module link available when its count cannot load. */ }
        }))
      }
    })()
    return () => controller.abort()
  }, [open, userId, selected, modules])

  return <div className="product-navigation">
    <button type="button" className="product-toggle" aria-expanded={open} aria-controls="sidebar-products" onClick={() => setOpen(value => !value)}>
      <Layers size={19} aria-hidden="true" /><span>Theo sản phẩm</span><ChevronDown size={16} className={open ? 'expanded' : ''} aria-hidden="true" />
    </button>
    {open && <div id="sidebar-products" className="product-list">
      {loading && <p className="recent-empty">Đang tải sản phẩm…</p>}
      {error && <div className="product-error"><p role="alert">{error}</p><button type="button" onClick={() => setRetry(value => value + 1)}>Thử lại</button></div>}
      {!loading && !error && (products.length ? products.map(product => <div key={product.id} className="product-group">
        <Link className={'product-chip' + (selected === product.id ? ' active' : '')} aria-current={selected === product.id && !selectedModule ? 'page' : undefined} state={{ sidebarSelection: 'product' }} to={'/search?productId=' + encodeURIComponent(product.id)}>#{product.name ?? product.displayName ?? product.id}{counts[product.id] !== undefined ? ` (${counts[product.id]})` : ''}</Link>
        {selected === product.id && <div className="module-list">
          <span className="module-list-label">Phân hệ</span>
          {modules.filter(module => module.productId === product.id).length ? modules.filter(module => module.productId === product.id).map(module =>
            <Link key={module.id} className={'module-chip' + (selectedModule === module.id ? ' active' : '')} aria-current={selectedModule === module.id ? 'page' : undefined} state={{ sidebarSelection: 'product' }} to={'/search?productId=' + encodeURIComponent(product.id) + '&moduleId=' + encodeURIComponent(module.id)}>#{module.name ?? module.displayName ?? module.id}{moduleCounts[module.id] !== undefined ? ` (${moduleCounts[module.id]})` : ''}</Link>
          ) : <span className="recent-empty">Chưa có phân hệ.</span>}
        </div>}
      </div>) : <p className="recent-empty">Chưa có sản phẩm.</p>)}
    </div>}
  </div>
}

function TagNavigation({ userId }: { userId?: string }) {
  const { pathname, search, state } = useLocation()
  const selected = pathname === '/search' && state?.sidebarSelection === 'tag' ? new URLSearchParams(search).get('tagId') : null
  const [open, setOpen] = useState(Boolean(selected))
  const [tags, setTags] = useState<CategoryTag[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => { if (selected) setOpen(true) }, [selected])
  useEffect(() => {
    if (!open || !userId) return
    const controller = new AbortController()
    setLoading(true)
    setError('')
    void apiRequest('catalog', { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Chưa tải được thẻ phân loại.')
        const catalog = await response.json() as { tags?: CategoryTag[] }
        setTags(Array.isArray(catalog.tags) ? catalog.tags : [])
      })
      .catch(() => { if (!controller.signal.aborted) setError('Chưa tải được thẻ phân loại.') })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [open, userId, retry])

  useEffect(() => {
    if (!open || !userId || tags.length === 0) return
    const controller = new AbortController()
    setCounts({})
    void (async () => {
      for (let offset = 0; offset < tags.length; offset += 4) {
        await Promise.all(tags.slice(offset, offset + 4).map(async tag => {
          try {
            const response = await apiRequest('articles?tagId=' + encodeURIComponent(tag.id) + '&pageSize=1', { signal: controller.signal })
            if (!response.ok) return
            const result = await response.json() as { total?: number }
            if (!controller.signal.aborted && typeof result.total === 'number') {
              setCounts(previous => ({ ...previous, [tag.id]: result.total! }))
            }
          } catch { /* Keep the tag link available when its count cannot load. */ }
        }))
      }
    })()
    return () => controller.abort()
  }, [open, userId, tags])

  return <div className="product-navigation">
    <button type="button" className="product-toggle" aria-expanded={open} aria-controls="sidebar-tags" onClick={() => setOpen(value => !value)}>
      <Tag size={19} aria-hidden="true" /><span>Thẻ phân loại</span><ChevronDown size={16} className={open ? 'expanded' : ''} aria-hidden="true" />
    </button>
    {open && <div id="sidebar-tags" className="product-list">
      {loading && <p className="recent-empty">Đang tải thẻ phân loại…</p>}
      {error && <div className="product-error"><p role="alert">{error}</p><button type="button" onClick={() => setRetry(value => value + 1)}>Thử lại</button></div>}
      {!loading && !error && (tags.length ? tags.map(tag =>
        <Link key={tag.id} className={'product-chip' + (selected === tag.id ? ' active' : '')} aria-current={selected === tag.id ? 'page' : undefined} state={{ sidebarSelection: 'tag' }} to={'/search?tagId=' + encodeURIComponent(tag.id)}>#{tag.name ?? tag.displayName ?? tag.id}{counts[tag.id] !== undefined ? ` (${counts[tag.id]})` : ''}</Link>
      ) : <p className="recent-empty">Chưa có thẻ phân loại.</p>)}
    </div>}
  </div>
}

function ArticleTypeNavigation() {
  const {pathname,search} = useLocation()
  const selected=pathname==='/search' ? new URLSearchParams(search).get('articleType') : null
  const [open,setOpen]=useState(Boolean(selected))
  const {items,loading,error,reload}=useArticleTypes(open)
  const types=items.filter(item=>item.active||item.id===selected)
  useEffect(()=>{if(selected)setOpen(true)},[selected])
  return <div className="product-navigation">
    <button type="button" className="product-toggle" aria-expanded={open} aria-controls="sidebar-article-types" onClick={()=>setOpen(value=>!value)}>
      <FileText size={19} aria-hidden="true"/><span>Loại bài viết</span><ChevronDown size={16} className={open?'expanded':''} aria-hidden="true"/>
    </button>
    {open && <div id="sidebar-article-types" className="product-list">
      {loading && <p className="recent-empty">Đang tải loại bài viết…</p>}
      {error && <div className="product-error"><p role="alert">{error}</p><button type="button" onClick={reload}>Thử lại</button></div>}
      {!loading&&!error&&!types.length && <p className="recent-empty">Chưa có loại bài đang sử dụng.</p>}
      {types.map(type=><Link key={type.id} className={'product-chip'+(selected===type.id?' active':'')}
        aria-current={selected===type.id?'page':undefined} state={{sidebarSelection:'articleType'}}
        to={'/search?articleType='+encodeURIComponent(type.id)}>#{type.name}{!type.active&&' (Đã ngừng sử dụng)'}</Link>)}
    </div>}
  </div>
}

type PageLayoutProps = {
  showNavigation: boolean
  isAdmin: boolean
  sidebarOpen: boolean
  onToggleSidebar: () => void
  children: ReactNode
}

export function PageLayout({ showNavigation, isAdmin, sidebarOpen, onToggleSidebar, children }: PageLayoutProps) {
  const {pathname}=useLocation()
  const userId=useIdentity(state=>state.remoteUser?.id)
  const [recent,setRecent]=useState<string[]>(()=>loadRecent(userId))
  useEffect(()=>{
    const update=()=>setRecent(loadRecent(userId))
    update()
    window.addEventListener('vacom:recent-searches',update)
    window.addEventListener('storage',update)
    return ()=>{window.removeEventListener('vacom:recent-searches',update);window.removeEventListener('storage',update)}
  },[userId,pathname])
  return <div className={showNavigation ? 'layout' : 'layout layout-auth'}>
    {showNavigation && <aside id="main-sidebar" className="sidebar">
      <div id="sidebar-content" className="sidebar-content" hidden={!sidebarOpen}>
      <nav aria-label="Điều hướng">
        <p className="nav-group-label">CẨM NANG</p>
        <NavLink to="/" end><House size={19} /> Cẩm nang xử lý sự cố</NavLink>
        <NavLink to="/search"><Search size={19} /> Tra cứu hướng dẫn</NavLink>
        <NavLink to="/incidents"><Pin size={19}/> Sự cố đang diễn ra</NavLink>
        <NavLink to="/questions"><MessageCircleQuestion size={19}/> Hỏi đáp</NavLink>
        {isAdmin && <p className="nav-group-label">QUẢN TRỊ</p>}
        {isAdmin && <NavLink to="/admin/articles"><Shield size={19} /> Quản lý bài viết</NavLink>}
        {isAdmin && <NavLink to="/admin/users"><Users size={19} /> Quản lý tài khoản</NavLink>}
        {isAdmin && <NavLink to="/admin/catalog"><Compass size={19} /> Danh mục</NavLink>}
        <p className="nav-group-label">KHÁM PHÁ</p>
        <ArticleTypeNavigation />
        <ProductNavigation userId={userId} />
        <TagNavigation userId={userId} />
        <p className="nav-group-label recent-heading"><Clock size={15} /> TÌM KIẾM GẦN ĐÂY</p>
        {recent.length ? recent.map(term=><div className="recent-item" key={term}>
          <Link className="recent-link" to={'/search?q='+encodeURIComponent(term)} title={term}><Search size={16} /><span>{term}</span></Link>
          <button type="button" className="recent-remove" aria-label={'Xóa "' + term + '" khỏi tìm kiếm gần đây'} title="Xóa khỏi lịch sử" onClick={() => removeRecent(userId, term)}><X size={16} aria-hidden="true" /></button>
        </div>) : <p className="recent-empty">Các từ khóa bạn tra cứu sẽ xuất hiện ở đây.</p>}
      </nav>
      </div>
      <button type="button" className="sidebar-toggle" aria-label={sidebarOpen ? 'Đóng thanh điều hướng' : 'Mở thanh điều hướng'} title={sidebarOpen ? 'Thu gọn sidebar' : 'Mở sidebar'} aria-expanded={sidebarOpen} aria-controls="sidebar-content" onClick={onToggleSidebar}>{sidebarOpen ? <PanelLeftClose size={19} /> : <PanelLeftOpen size={19} />}</button>
    </aside>}
    <main id="content" tabIndex={-1}>
      {children}
    </main>
  </div>
}
