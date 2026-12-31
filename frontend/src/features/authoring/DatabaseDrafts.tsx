import { useListScroll } from '@/components/shared/ListScroll'
import { Modal } from '@/components/shared/Modal'
import { CardActions, GridSkeleton, StatusPill, useGridView } from '@/components/shared/AdminGrid'
import { Pagination } from '@/components/shared/Pagination'
import { ListPage } from '@/components/shared/ListPage'
import { ArticleTypeBadge, ArticleTypeField } from './article-types'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FreeformArticleEditor } from '@/features/article-lab/StorageArticleLab'
import { ArticleCover } from '@/components/shared/ArticleCover'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router'
import { Popover } from 'radix-ui'
import { ArrowLeft, History, Pin, PinOff, Plus } from 'lucide-react'
import { State } from '@/components/shared/State'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/shared/SelectField'
import { useAdminArticleList } from './article-navigation'
import { syncSession, useIdentity } from '@/features/identity/identity'
import { DraftApiError, getDraftArticle, listDraftArticles, toggleArticlePin, type ListItem } from './draft-api'
import { beginUiTiming, cancelUiTiming, finishUiTiming } from '@/lib/performance'

const statusText = { draft: 'Bản nháp', published: 'Đã xuất bản', archived: 'Đã lưu trữ' }
const sections = [
  ['descriptionDoc','Mô tả lỗi'], ['resolutionDoc','Phương án xử lý'],
] as const

function showError(reason: unknown, fallback: string) {
  if (reason instanceof DraftApiError) {
    if ((reason.status === 401 || reason.status === 403)) void syncSession()
    return reason.message
  }
  return fallback
}

function PinButton({article,onUpdate}:{article:ListItem;onUpdate:(success:boolean)=>void}) {
  const key=useRef(crypto.randomUUID())
  const client=useQueryClient()
  const [confirm,setConfirm]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function toggle() {
    setBusy(true);setError('')
    try { await toggleArticlePin(article,key.current);setConfirm(false);await client.invalidateQueries({predicate:q=>['article-read','all-articles','admin-articles'].includes(String(q.queryKey[0]))});onUpdate(true) }
    catch(reason) {
      if(reason instanceof DraftApiError && reason.status===409) {
        onUpdate(false)
        setError('Bài viết đã thay đổi. Vui lòng thử lại.')
      }
      else setError(showError(reason,'Thao tác chưa thành công. Vui lòng thử lại.'))
    } finally {setBusy(false)}
  }
  return <>
    <Button variant="ghost" disabled={busy} onClick={()=>setConfirm(true)}>
      {article.pinnedAt ? <PinOff size={16} /> : <Pin size={16} />}
      {article.pinnedAt?'Bỏ ghim khỏi Sự cố':'Ghim vào Sự cố'}</Button>
    {error && !confirm && <p role="alert">{error}</p>}
    {confirm && <Modal title={article.pinnedAt?'Bỏ ghim khỏi Sự cố?':'Ghim vào Sự cố?'} onClose={()=>setConfirm(false)} busy={busy}>
      <p>Bài #{article.code}: {article.title}</p>
      <p>Thao tác thay đổi mục Sự cố đang diễn ra của toàn công ty.</p>
      {error && <p role="alert">{error}</p>}
      <div className="actions"><Button variant="outline" disabled={busy} onClick={()=>setConfirm(false)}>Hủy</Button>
        <Button disabled={busy} onClick={()=>void toggle()}>{busy?'Đang xử lý…':'Xác nhận'}</Button></div>
    </Modal>}</>
}

export function DatabaseArticleList() {
  const {grid,toggle}=useGridView('articles')
  const [params,setParams] = useSearchParams()
  const pinFilter = params.get('pinnedOnly') === 'true' ? 'true' : params.get('pinnedOnly') === 'false' ? 'false' : ''
  const scope=params.get('scope')==='mine'?'mine':'all'
  const query=params.get('q')??''
  const articleType=params.get('articleType')??''
  const filter=params.get('state')??''
  const page=Math.max(1,Number(params.get('page'))||1)
  function updateFilters(name:string,value:string) {
    setParams(previous=>{const next=new URLSearchParams(previous);if(value)next.set(name,value);else next.delete(name);if(name!=='page')next.delete('page');return next},{replace:true})
  }
  const setPage=(value:number|((value:number)=>number))=>updateFilters('page',String(typeof value==='function'?value(page):value))
  const from='/admin/articles'+(params.size?'?'+params:'')
  const userId=useIdentity(state=>state.remoteUser?.id)
  const [debounced,setDebounced]=useState(query)
  useEffect(()=>{const timer=window.setTimeout(()=>setDebounced(query),160);return()=>clearTimeout(timer)},[query])
  const list=useQuery({queryKey:['admin-articles',userId,debounced.trim(),filter,page,pinFilter,articleType,scope],
    queryFn:({signal})=>listDraftArticles(debounced.trim(),filter,page,signal,pinFilter,articleType,scope)})
  const [actionError,setActionError]=useState('')
  const [openArticle, setOpenArticle] = useState<ListItem['code']>()
  useEffect(()=>setOpenArticle(undefined),[params.toString()])
  const result=list.data
  useListScroll(from,!!result)
  useEffect(()=>{
    if(result && page>Math.max(1,Math.ceil(result.total/result.pageSize)))setPage(Math.max(1,Math.ceil(result.total/result.pageSize)))
  },[result,page])
  useEffect(()=>{beginUiTiming('admin-list');return()=>cancelUiTiming('admin-list')},[debounced,filter,page,pinFilter,articleType])
  useEffect(()=>{if(result || list.error)finishUiTiming('admin-list')},[result,list.error])
  useEffect(()=>{if(list.error instanceof DraftApiError&&(list.error.status===401||list.error.status===403))void syncSession()},[list.error])
  const error=list.error?.message??''
  const setRetry=(_value:unknown)=>void list.refetch()

  function primaryAction(article:ListItem) {
    return <div>{(article.state !== 'archived' || article.hasDraft) ? <Link className={grid && !article.hasDraft ? "button button-ghost" : "button button-outline"}
                title={article.hasDraft ? "Mở nháp" : "Chỉnh sửa"} aria-label={(article.hasDraft ? 'Mở nháp bài ' : 'Chỉnh sửa bài ') + article.code}
                to={'/admin/articles/'+article.code} state={{from}}>{article.hasDraft ? 'Mở nháp' : 'Chỉnh sửa'}</Link>
                : <Link className="button button-outline" to={'/admin/articles/'+article.code} state={{from}}>Mở bài</Link>}</div>
  }
  function otherActions(article:ListItem) {
    return <CardActions label={'Thao tác khác bài '+article.code} showText={!grid}
      open={openArticle === article.code} onOpenChange={next => setOpenArticle(next ? article.code : undefined)}>
      {article.state === 'published' && <PinButton key={article.articleVersion} article={article} onUpdate={success => {
        setActionError(success?'':'Bài viết đã thay đổi. Danh sách đã được tải lại; hãy kiểm tra trước khi thao tác tiếp.')
        setOpenArticle(undefined)
        setRetry(0)
      }} />}
      {article.state==='published' && <Popover.Close asChild>
        <Link className="button button-ghost" to={'/articles/'+article.code} state={{from}}>Xem bản đã đăng</Link>
      </Popover.Close>}
      <Popover.Close asChild>
        <Link className="button button-ghost" to={'/admin/articles/'+article.code+'/history'} state={{from,fromList:true}}>
          <History size={16} /> Lịch sử
        </Link>
      </Popover.Close>
    </CardActions>
  }

  return <ListPage className="article-management" title="Quản lý bài viết" label="Danh sách bài" busy={!result && !error}
    actions={<Link className="button button-primary" to="/admin/articles/new" state={{from}}><Plus size={17} /> Tạo bài</Link>}>
      <nav className="scope-tabs" aria-label="Phạm vi bài viết">
        {(['all','mine'] as const).map(value=>{const next=new URLSearchParams(params);next.delete('page');if(value==='mine')next.set('scope',value);else next.delete('scope');return <Link key={value} to={'/admin/articles?'+next} aria-current={scope===value?'page':undefined}>{value==='mine'?'Do tôi tạo':'Tất cả'}</Link>})}
      </nav>
      <div className="admin-filters article-list-filters">
        <form role="search" aria-label="Tìm bài viết" onSubmit={event => {
          event.preventDefault()
          setPage(1)
          setRetry(0)
        }}>
          <Input aria-label="Tìm kiếm" id="article-search" type="search" value={query} maxLength={254} placeholder="Tìm mã hoặc tiêu đề"
              onChange={event => { updateFilters('q',event.target.value) }} />
        </form>
        <ArticleTypeField filter hideLabel prefix="Loại" value={articleType} onChange={value=>updateFilters('articleType',value)}/>
        <label><SelectField prefix="Trạng thái" aria-label="Trạng thái" value={filter} onValueChange={value => { updateFilters('state',value) }}
          options={[{ value: '', label: 'Tất cả' }, ...Object.entries(statusText).map(([value,label]) => ({ value, label }))]} /></label>
        <label><SelectField prefix="Ghim" aria-label="Ghim" value={pinFilter} onValueChange={value => {
          setPage(1)
          setParams(previous => {
            const next = new URLSearchParams(previous)
            if (value) next.set('pinnedOnly',value)
            else next.delete('pinnedOnly')
            return next
          })
        }} options={[{ value: '', label: 'Tất cả' }, { value: 'true', label: 'Đã ghim' }, { value: 'false', label: 'Chưa ghim' }]} /></label>
        {toggle}
      </div>
      {actionError && <p role="alert">{actionError}</p>}
      {error ? <State title={error}><Button onClick={() => setRetry(0)}>Thử lại</Button></State>
        : !result ? grid ? <GridSkeleton/> : <State title="Đang tải danh sách bài" />
        : !result.items.length ? <State title={query||filter||pinFilter||articleType?'Không có bài phù hợp':scope==='mine'?'Bạn chưa tạo bài viết nào':'Chưa có bài viết nào'}>
          {(query||filter||pinFilter||articleType) && <Button variant="outline" onClick={()=>setParams(scope==='mine'?{scope:'mine'}:{})}>Xóa bộ lọc</Button>}
        </State>
        : grid ? <ul className="admin-grid article-grid">{result.items.map(article=>
          <li className="panel" key={article.code}>
            <ArticleCover src={article.coverUrl ?? undefined}/>
            <strong className="article-name" title={article.title}>{article.title || 'Bài chưa có tiêu đề'}</strong>
            <div className="article-meta">
              <ArticleTypeBadge plain value={article.articleType}/>
              <span className="muted">· #{article.code}</span>
            </div>
            <div className="actions">
              <div className="card-status">
              <StatusPill tone={article.state==='published'?'good':article.state==='draft'?'warning':'neutral'}>{statusText[article.state]}</StatusPill>
              {article.pinnedAt && <span className="news-card-badge news-card-badge-pinned">Đang ghim</span>}
              {article.state==='published' && article.hasDraft && <span className="muted">Có bản nháp</span>}
              </div>
              {primaryAction(article)}
              {otherActions(article)}
            </div>
          </li>)}</ul>
        : <div className="panel article-table-scroll"><table className="article-admin-table">
          <caption className="sr-only">Danh sách quản lý bài viết</caption>
          <thead><tr><th scope="col">Ảnh</th><th scope="col">Mã bài</th><th scope="col">Tiêu đề</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead>
          <tbody>{result.items.map(article => <tr key={article.code}>
            <td><ArticleCover src={article.coverUrl ?? undefined} /></td>
            <td><span className="eyebrow">#{article.code}</span></td>
            <td><strong className="article-name" title={article.title}>{article.title || 'Bài chưa có tiêu đề'}</strong><div><ArticleTypeBadge value={article.articleType}/></div></td>
            <td><p className="status-badge">{statusText[article.state]}</p>{article.pinnedAt && <p className="muted">Đang ghim</p>}{article.state === 'published' && article.hasDraft && <p className="muted"><span className="article-draft-note">Có bản nháp</span></p>}</td>
            <td><div className="article-table-actions">

              {primaryAction(article)}
              {otherActions(article)}
            </div></td>
          </tr>)}</tbody>
        </table></div>}
      {result && <Pagination page={page} total={result.total} size={result.pageSize}
        label="Phân trang quản lý bài viết" onPage={setPage} />}
  </ListPage>
}

export function DatabaseArticleEditor() {
  const {code} = useParams()
  const location=useLocation()
  // Retain the live editor and caret when the first autosave assigns a permanent URL.
  return <LoadEditor key={location.state?.editorSession ?? code ?? location.key} code={code ? Number(code) : undefined} />
}

function LoadEditor({code}: {code?:number}) {
  const userId=useIdentity(state=>state.remoteUser?.id)
  const listPath=useAdminArticleList()
  const articleQuery=useQuery({queryKey:['article-detail',userId,code],enabled:code!==undefined,
    queryFn:({signal})=>getDraftArticle(code!,signal)})
  useEffect(()=>{if(articleQuery.error instanceof DraftApiError&&(articleQuery.error.status===401||articleQuery.error.status===403))void syncSession()},[articleQuery.error])
  const article=articleQuery.data
  if(code===undefined)return <FreeformArticleEditor />
  if(articleQuery.error && !article)return <State title={articleQuery.error.message||'Chưa thể tải bản nháp.'}>
    <Button variant="outline" onClick={()=>void articleQuery.refetch()}>Thử lại</Button><Link className="back-link" to={listPath}><ArrowLeft size={17} aria-hidden="true" /> Về quản lý bài</Link></State>
  if(!article)return <State title="Đang tải bản nháp" />
  return <FreeformArticleEditor initial={article} />
}
