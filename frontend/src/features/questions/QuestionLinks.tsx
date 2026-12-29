import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ChevronLeft, ChevronRight, Link2, Search } from 'lucide-react'
import { Modal } from '@/components/shared/Modal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { QuestionMeta } from './Questions'
import {
  adminLinksPath, getQuestionLinks, QuestionError, saveQuestionLinks, useQuestions,
  type Page, type Question, type QuestionLinks,
} from './question-api'

type ManagerProps = {
  code?:number
  disabled:boolean
  published:boolean
  changingType:boolean
  needsType:boolean
  prepare:()=>Promise<number>
}

function LinkedList({items}:{items:Question[]}) {
  return <ul className="linked-questions">
    {items.map(item=><li key={item.id}>
      <Link className="text-link" to={'/questions/'+item.code}>#{item.code} · {item.title}</Link>
    </li>)}
  </ul>
}

export function RelatedQuestions({code}:{code:number}) {
  const query=useQuestions<{items:Question[]}>('articles/'+code+'/questions')
  if (query.isPending) return <p role="status">Đang tải câu hỏi liên quan…</p>
  if (query.isError) return <p role="alert">Chưa tải được câu hỏi liên quan. <Button variant="outline" onClick={()=>void query.refetch()}>Thử lại</Button></p>
  if (!query.data.items.length) return null
  return <section className="panel stack compact">
    <h2>Câu hỏi liên quan ({query.data.items.length})</h2>
    <LinkedList items={query.data.items}/>
  </section>
}

export function QuestionLinkManager({code,disabled,published,changingType,needsType,prepare}:ManagerProps) {
  const client=useQueryClient()
  const query=useQuestions<QuestionLinks>(code ? adminLinksPath(code) : 'new-article-links',Boolean(code))
  const [snapshot,setSnapshot]=useState<QuestionLinks>()
  const [notice,setNotice]=useState('')
  const [opening,setOpening]=useState(false)
  const items=query.data?.items??[]

  async function open() {
    setNotice('')
    if (!code) {
      setSnapshot({items:[],version:''})
      return
    }
    setOpening(true)
    try {
      const result=await query.refetch()
      if (result.isSuccess) setSnapshot(result.data)
    } finally {setOpening(false)}
  }

  async function reload() {
    const result=await query.refetch()
    if (!result.isSuccess) throw new Error('Không tải được liên kết. Hãy thử lại.')
    return result.data
  }

  async function save(ids:string[],version:string) {
    const target=await prepare()
    // A new draft has no link version until it has been created.
    if (!version) {
      const initial=await getQuestionLinks(target)
      if (initial.items.length) throw new QuestionError(409,'Liên kết đã thay đổi. Hãy tải lại để kiểm tra.')
      version=initial.version
    }
    const result=await saveQuestionLinks(target,ids,version)
    await client.invalidateQueries({queryKey:['questions']})
    setNotice(result.items.length ? 'Đã lưu liên kết với '+result.items.length+' câu hỏi.' : 'Đã bỏ tất cả liên kết.')
    setSnapshot(undefined)
  }

  if (changingType && query.isSuccess && !items.length && !snapshot) return null
  return <section className="panel stack compact" aria-label="Quản lý liên kết câu hỏi">
    <div className="qa-row">
      <Button type="button" variant="outline" disabled={disabled||opening} onClick={()=>void open()}>
        <Link2 size={16}/> Liên kết câu hỏi ({items.length})
      </Button>
      {opening && <span role="status">Đang tải liên kết…</span>}
    </div>
    {changingType && items.length>0 && <p className="notice">Hãy bỏ hết liên kết trước khi lưu loại bài khác.</p>}
    {query.isError && <p role="alert" className="field-error">Không tải được liên kết. Hãy mở lại để thử lại.</p>}
    {notice && <p role="status">{notice}</p>}
    {items.length>0 && <LinkedList items={items}/>}
    {snapshot && <QuestionLinkModal initial={snapshot} save={save} close={()=>setSnapshot(undefined)}
      reload={reload} published={published} needsType={needsType}/>}
  </section>
}

type ModalProps = {
  initial:QuestionLinks
  published:boolean
  needsType:boolean
  save:(ids:string[],version:string)=>Promise<void>
  reload:()=>Promise<QuestionLinks>
  close:()=>void
}

function QuestionLinkModal({initial,published,needsType,save,reload,close}:ModalProps) {
  const [baseline,setBaseline]=useState(initial)
  const [selected,setSelected]=useState(()=>new Set(initial.items.map(q=>q.id)))
  const [text,setText]=useState('')
  const [keyword,setKeyword]=useState('')
  const [status,setStatus]=useState('all')
  const [page,setPage]=useState(1)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [conflict,setConflict]=useState(false)
  const locked=useRef(false)
  useEffect(()=>{
    if (text.trim()===keyword) return
    const timer=setTimeout(()=>{setKeyword(text.trim());setPage(1)},300)
    return ()=>clearTimeout(timer)
  },[text,keyword])
  const query=useQuestions<Page>('questions?'+new URLSearchParams({keyword,status,page:String(page),pageSize:'8'}))
  const pages=query.data?Math.ceil(query.data.total/query.data.pageSize):0
  const changed=baseline.items.length!==selected.size||baseline.items.some(q=>!selected.has(q.id))

  async function submit() {
    if (locked.current) return
    locked.current=true
    setBusy(true)
    setError('')
    try {
      if (conflict) {
        const fresh=await reload()
        setBaseline(fresh)
        setSelected(new Set(fresh.items.map(q=>q.id)))
        setConflict(false)
      } else {
        await save([...selected],baseline.version)
      }
    } catch(reason) {
      if (reason instanceof QuestionError && reason.status===409) setConflict(true)
      setError(reason instanceof Error && !(reason instanceof TypeError) ? reason.message : 'Kết nối bị gián đoạn. Hãy thử lại.')
    } finally {locked.current=false;setBusy(false)}
  }

  return <Modal title="Liên kết câu hỏi" onClose={close} busy={busy}>
    <p className="muted">{published
      ? 'Liên kết có hiệu lực ngay. Nội dung bài đã xuất bản được giữ nguyên.'
      : needsType ? 'Khi lưu, hệ thống sẽ ghi loại Báo lỗi vào bản nháp. Nội dung đang soạn vẫn cần lưu riêng.'
      : 'Liên kết chỉ được tính là phản hồi khi bài Báo lỗi được xuất bản.'}</p>
    <div className="qa-filters">
      <label><Search size={17}/><Input type="search" aria-label="Tìm câu hỏi" placeholder="Tìm trong tiêu đề và nội dung" maxLength={300}
        value={text} onChange={e=>setText(e.target.value)}/></label>
      <select aria-label="Trạng thái phản hồi" value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}>
        <option value="all">Tất cả trạng thái</option><option value="unanswered">Chưa phản hồi</option><option value="answered">Đã phản hồi</option>
      </select>
    </div>
    <div className="qa-row">
      <strong aria-live="polite">Đã chọn {selected.size} câu hỏi</strong>
      <Button variant="ghost" disabled={busy||!selected.size} onClick={()=>setSelected(new Set())}>Bỏ chọn tất cả</Button>
    </div>
    <div className="question-picker" key={query.data?.page+'-'+status+'-'+keyword}>
      {query.isPending ? <p role="status">Đang tải câu hỏi…</p> : query.isError ?
        <p role="alert">Không tải được câu hỏi. <Button variant="outline" onClick={()=>void query.refetch()}>Thử lại</Button></p>
        : !query.data.items.length ? <p role="status">Không tìm thấy câu hỏi phù hợp.</p>
        : query.data.items.map(q=><label key={q.id}>
          <input type="checkbox" checked={selected.has(q.id)} disabled={busy} onChange={e=>{
            const ids=new Set(selected)
            if(e.target.checked)ids.add(q.id)
            else ids.delete(q.id)
            setSelected(ids)
          }}/>
          <div><strong>{q.title}</strong>
            <div className="qa-row muted"><span>{q.authorDisplayName} · {new Date(q.createdAt).toLocaleDateString('vi-VN')}</span>
              <QuestionMeta question={q}/>
            </div>
          </div>
        </label>)}
    </div>
    {pages>1 && <nav className="qa-pages" aria-label="Phân trang liên kết">
      <Button variant="outline" aria-label="Trang trước" disabled={page<=1} onClick={()=>setPage(page-1)}><ChevronLeft size={16}/></Button>
      <span>Trang {page} / {pages}</span>
      <Button variant="outline" aria-label="Trang sau" disabled={page>=pages} onClick={()=>setPage(page+1)}><ChevronRight size={16}/></Button>
    </nav>}
    {error && <p role="alert" className="field-error">{error}</p>}
    {conflict && <p>Tải lại sẽ thay lựa chọn hiện tại bằng liên kết đã lưu trên máy chủ.</p>}
    <div className="qa-actions">
      <Button variant="outline" disabled={busy} onClick={close}>Hủy</Button>
      <Button disabled={busy||(!changed&&!conflict)} onClick={()=>void submit()}>
        {busy?'Đang xử lý…':conflict?'Tải lại liên kết':'Lưu liên kết'}
      </Button>
    </div>
  </Modal>
}
