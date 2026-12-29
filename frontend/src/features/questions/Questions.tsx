import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, ArrowUpRight, CheckCircle2, ChevronLeft, ChevronRight, Clock3, MessageCircleQuestion, Paperclip, Plus, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FreeformContent } from '@/components/shared/FreeformContent'
import { QuestionError, useQuestions, type Detail, type Page, type Question } from './question-api'
import './questions.css'

const date = new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short'})

export function QuestionMeta({question:q}:{question:Question}) {
  const answered=q.status==='answered'
  return <div className="qa-meta">
    <span className="qa-tag">{q.tag}</span>
    <span className={'qa-status '+q.status}>
      {answered ? <CheckCircle2 size={15}/> : <Clock3 size={15}/>}
      {answered?'Đã phản hồi':'Chưa phản hồi'}
    </span>
  </div>
}

function Author({question:q}:{question:Question}) {
  return <div className="qa-meta muted">
    <span>{q.authorDisplayName}</span><span>·</span>
    <time dateTime={q.createdAt}>{date.format(new Date(q.createdAt))}</time>
    {q.attachmentCount>0 && <span className="qa-count"><Paperclip size={14}/>{q.attachmentCount} tệp</span>}
  </div>
}

function Failure({error,retry}:{error:Error;retry:()=>void}) {
  const missing=error instanceof QuestionError && error.status===404
  return <section className="panel qa-state" role="alert">
    <h2>{missing?'Không tìm thấy câu hỏi':'Không tải được dữ liệu'}</h2>
    {!missing && <Button variant="outline" onClick={retry}>Thử lại</Button>}
  </section>
}

function Loading() {
  return <div className="stack compact" role="status"><span className="sr-only">Đang tải câu hỏi…</span>
    {[1,2,3].map(i=><div key={i} className="panel qa-skeleton" />)}
  </div>
}

export function BackToQuestions() {
  const [params]=useSearchParams()
  return <Link className="qa-back" to={{pathname:'/questions',search:params.toString()}}><ArrowLeft size={16}/> Hỏi đáp</Link>
}

export function QuestionListPage() {
  const [params,setParams]=useSearchParams()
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
  const query=useQuestions<Page>('questions?'+new URLSearchParams({keyword,status,page:String(page),pageSize:'20'}))
  const data=query.data
  const pages=data?Math.ceil(data.total/data.pageSize):0
  const filtered=keyword!==''||status!=='all'||page>1
  return <section className="qa stack">
    <div className="qa-row"><h1>Hỏi đáp</h1>
      <Link className="button button-primary" to={{pathname:'/questions/new',search:params.toString()}}><Plus size={17}/>Tạo câu hỏi</Link>
    </div>
    <div className="qa-filters">
      <label><Search size={18}/><Input type="search" maxLength={300} aria-label="Tìm câu hỏi" placeholder="Tìm trong tiêu đề và nội dung" value={text} onChange={e=>setText(e.target.value)}/></label>
      <select aria-label="Trạng thái phản hồi" value={status} onChange={e=>change('status',e.target.value)}>
        <option value="all">Tất cả trạng thái</option><option value="unanswered">Chưa phản hồi</option><option value="answered">Đã phản hồi</option>
      </select>
    </div>
    {query.isPending?<Loading/>:query.isError?<Failure error={query.error} retry={()=>void query.refetch()}/>:data && <>
      {data.items.length===0 ? <div className="panel qa-state" role="status">
        <MessageCircleQuestion size={32}/><h2>{filtered?'Không tìm thấy câu hỏi phù hợp':'Chưa có câu hỏi nào'}</h2>
        {filtered && <Button variant="outline" onClick={()=>{setText('');setParams({})}}>Xóa bộ lọc</Button>}
      </div> : <div className="stack compact">
        <p className="muted" role="status">{data.total} câu hỏi</p>
        {data.items.map(q=><Link className="panel qa-card" key={q.id} to={{pathname:'/questions/'+q.code,search:params.toString()}}>
          <QuestionMeta question={q}/><h2>{q.title}</h2><p>{q.summary}</p><Author question={q}/>
        </Link>)}
      </div>}
      {pages>1 && <nav className="qa-pages" aria-label="Phân trang câu hỏi">
        <Button variant="outline" aria-label="Trang trước" disabled={page<=1} onClick={()=>change('page',String(page-1))}><ChevronLeft size={16}/></Button>
        <span>Trang {page} / {pages}</span>
        <Button variant="outline" aria-label="Trang sau" disabled={page>=pages} onClick={()=>change('page',String(page+1))}><ChevronRight size={16}/></Button>
      </nav>}
    </>}
  </section>
}

export function QuestionDetailPage() {
  const {code}=useParams()
  const query=useQuestions<Detail>('questions/'+(/^[1-9]\d*$/.test(code??'')?code:'0'))
  const q=query.data
  return <section className="qa stack"><BackToQuestions/>
    {query.isPending?<Loading/>:query.isError?<Failure error={query.error} retry={()=>void query.refetch()}/>:q && <>
      <article className="panel stack qa-detail">
        <QuestionMeta question={q}/><h1>{q.title}</h1><Author question={q}/>
        <div className="stack article-lab-preview-panel qa-content">
          <FreeformContent document={q.contentDoc} files={q.attachments.map(f=>({
            name:f.name,src:f.contentUrl,caption:'',kind:f.mime.startsWith('image/')?'image':'file'
          }))}/>
        </div>
      </article>
      {q.articles.length>0 && <section className="panel stack compact"><h2>Bài Báo lỗi liên quan</h2>
        {q.articles.map(a=><Link key={a.code} className="qa-related" to={'/articles/'+a.code}>{a.title}<ArrowUpRight size={17}/></Link>)}
      </section>}
    </>}
  </section>
}
