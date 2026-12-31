import { useListScroll } from '@/components/shared/ListScroll'
import { useGridView } from '@/components/shared/AdminGrid'
import { useEffect, useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router'
import { ArrowUpRight, Paperclip, Plus, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { State } from '@/components/shared/State'
import { BackButton } from '@/components/shared/BackButton'
import { Pagination } from '@/components/shared/Pagination'
import { Skeleton } from '@/components/ui/skeleton'
import { QuestionMeta, QuestionStatusFilter } from './QuestionMeta'
import { FreeformContent } from '@/components/shared/FreeformContent'
import { QuestionError, useQuestions, type Detail, type Page, type Question } from './question-api'
import './questions.css'

const date = new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short'})

const fullDate = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'long', timeStyle: 'short' })
const clock = new Intl.DateTimeFormat('vi-VN', { timeStyle: 'short' })

function preview(summary: string) {
  const text = summary.trim().replace(/\s+/g, ' ')
  const truncated = Array.from(summary).length >= 220
  return truncated && !/(?:…|\.\.\.)$/.test(text) ? text + '…' : text
}

function cardTime(created: Date) {
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  if (created.toDateString() === today.toDateString()) return 'Hôm nay, ' + clock.format(created)
  if (created.toDateString() === yesterday.toDateString()) return 'Hôm qua, ' + clock.format(created)
  return date.format(created)
}

function Author({question:q, card=false}:{question:Question; card?:boolean}) {
  const created = new Date(q.createdAt)
  return <div className="qa-meta muted">
    <span>{q.authorDisplayName}</span>
    <time dateTime={q.createdAt} title={card ? fullDate.format(created) : undefined}>
      {card ? cardTime(created) : date.format(created)}
    </time>
    {q.attachmentCount>0 && <span className="qa-count"><Paperclip size={14}/>{q.attachmentCount} tệp</span>}
  </div>
}

function Failure({error,retry}:{error:Error;retry:()=>void}) {
  const missing=error instanceof QuestionError && error.status===404
  return <State error title={missing?'Không tìm thấy câu hỏi':'Không tải được dữ liệu'}>
    {!missing && <Button variant="outline" onClick={retry}>Thử lại</Button>}
  </State>
}

function Loading() {
  return <div className="stack compact" role="status"><span className="sr-only">Đang tải câu hỏi…</span>
    {[1,2,3].map(i=><Skeleton key={i} className="qa-loading-card"/>)}
  </div>
}

export function BackToQuestions() {
  const [params]=useSearchParams()
  return <BackButton className="qa-back" label={params.get('scope')==='mine'?'Câu hỏi của tôi':'Hỏi đáp'} to={{pathname:'/questions',search:params.toString()}}/>
}

export function QuestionListPage() {
  const {grid, toggle} = useGridView('questions')
  const [params,setParams]=useSearchParams()
  const scope=params.get('scope')==='mine'?'mine':'all'
  const keyword=params.get('keyword')??''
  const status=['answered','unanswered'].includes(params.get('status')??'') ? params.get('status')! : 'all'
  const page=Math.min(2147483647,Math.max(1,parseInt(params.get('page')??'',10)||1))
  const [text,setText]=useState(keyword)
  useEffect(()=>setText(keyword),[keyword])
  useEffect(()=>{
    if(text.trim()===keyword)return
    const timer=setTimeout(()=>{
      const next=new URLSearchParams(params)
      if(text.trim()) next.set('keyword',text.trim())
      else next.delete('keyword')
      next.delete('page')
      setParams(next,{replace:true})
    },320)
    return ()=>clearTimeout(timer)
  },[text,keyword,params,setParams])
  function change(key:string,value:string) {
    const next=new URLSearchParams(params)
    next.delete('page')
    if(value==='all'||value==='1')next.delete(key)
    else next.set(key,value)
    setParams(next)
    if(key==='page')window.scrollTo(0,0)
  }
  const query=useQuestions<Page>('questions?'+new URLSearchParams({scope,keyword,status,page:String(page),pageSize:'20'}))
  const data=query.data
  useListScroll('/questions?'+params,!!data)
  useEffect(()=>{
    if(data && page>Math.max(1,Math.ceil(data.total/data.pageSize)))change('page',String(Math.max(1,Math.ceil(data.total/data.pageSize))))
  },[data,page])

  const filtered=keyword!==''||status!=='all'||page>1
  return <div className="qa stack">
    <h1 className="page-title">Hỏi đáp</h1>
    <nav className="scope-tabs" aria-label="Phạm vi câu hỏi">
      {(['all','mine'] as const).map(value=>{const next=new URLSearchParams(params);next.delete('page');if(value==='mine')next.set('scope',value);else next.delete('scope');return <Link key={value} to={'/questions?'+next} aria-current={scope===value?'page':undefined}>{value==='mine'?'Câu hỏi của tôi':'Tất cả'}</Link>})}
    </nav>
    <section className="stack" aria-label="Danh sách câu hỏi" aria-busy={query.isPending}>
    <div className="search-filter-section qa-filters qa-list-toolbar">
      <label className="search-form"><Search size={18}/><Input type="search" maxLength={300} aria-label="Tìm câu hỏi" placeholder="Tìm trong tiêu đề và nội dung" value={text} onChange={e=>setText(e.target.value)}/></label>
      <QuestionStatusFilter value={status} onValueChange={value=>change('status',value)}/>
      {(!data || data.items.length>0 || filtered) && <Button asChild><Link to={{pathname:'/questions/new',search:params.toString()}}><Plus size={17}/>Tạo câu hỏi</Link></Button>}
    </div>
    {query.isPending?<Loading/>:query.isError?<Failure error={query.error} retry={()=>void query.refetch()}/>:data && <>
      {data.items.length===0 ? <State title={filtered?'Không tìm thấy câu hỏi phù hợp':scope==='mine'?'Bạn chưa tạo câu hỏi nào':'Chưa có câu hỏi nào'}>
        {!filtered && <Link className="button button-primary" to={{pathname:'/questions/new',search:params.toString()}}>Tạo câu hỏi</Link>}
        {filtered && <Button variant="outline" onClick={()=>{setText('');setParams(scope==='mine'?{scope:'mine'}:{})}}>Xóa bộ lọc</Button>}
      </State> : <div className="stack compact">
        <div className="public-view-heading"><p className="muted" role="status">{data.total} câu hỏi</p>{toggle}</div>
        <div className={grid ? "public-grid recent-grid" : "stack"}>{data.items.map(q=><Link className="panel qa-card" key={q.id} to={{pathname:'/questions/'+q.code,search:params.toString()}}>
          <QuestionMeta question={q}/><h2>{q.title}</h2><p>{preview(q.summary)}</p><Author question={q} card/>
        </Link>)}</div>
      </div>}
      <Pagination page={page} total={data.total} size={data.pageSize} showSummary label="Phân trang câu hỏi"
        onPage={value=>change('page',String(value))}/>
    </>}
    </section>
  </div>
}

export function QuestionDetailPage() {
  const {code}=useParams()
  const location=useLocation()
  const query=useQuestions<Detail>('questions/'+(/^[1-9]\d*$/.test(code??'')?code:'0'))
  const q=query.data
  return <section className="qa stack"><BackToQuestions/>
    {query.isPending?<Loading/>:query.isError?<Failure error={query.error} retry={()=>void query.refetch()}/>:q && <>
      <article className="panel detail stack">
        <QuestionMeta question={q}/><h1>{q.title}</h1><Author question={q}/>
        <div className="stack article-lab-preview-panel qa-content">
          <FreeformContent document={q.contentDoc} files={q.attachments.map(f=>({
            name:f.name,src:f.contentUrl,caption:'',kind:f.mime.startsWith('image/')?'image':'file'
          }))}/>
        </div>
      </article>
      {q.articles.length>0 && <section className="panel stack compact"><h2>Bài Báo lỗi liên quan</h2>
        {q.articles.map(a=><Link key={a.code} className="qa-related" to={'/articles/'+a.code} state={{from:location.pathname+location.search}}>{a.title}<ArrowUpRight size={17}/></Link>)}
      </section>}
      {q.articles.length===0 && <section className="panel"><h2>Bài Báo lỗi liên quan</h2><p>Chưa có bài phản hồi</p></section>}
    </>}
  </section>
}
