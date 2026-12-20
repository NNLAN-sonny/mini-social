import { useEffect, useId, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { apiRequest } from '@/features/identity/auth-api'
import { useIdentity, syncSession } from '@/features/identity/identity'

export type SearchArticle = { code:number; url:string; title:string; descriptionSnippet:string; publishedByDisplayName:string;
  product?:{id:string;name:string}|null; module?:{id:string;name:string}|null; appliedVersions?:string|null }
export type SearchResponse = { results:SearchArticle[]; directArticle:SearchArticle|null; codeLookupStatus:string|null; nextCursor:string|null }

let calls:number[] = []
let pauseUntil = 0
const cache = new Map<string,{at:number;items:SearchArticle[]}>()
useIdentity.subscribe((next,previous)=>{
  if(next.remoteUser?.id!==previous.remoteUser?.id || next.remoteStatus!==previous.remoteStatus) {
    calls=[]; pauseUntil=0; cache.clear()
  }
})

export function SearchCombobox({value,onChange,filters,onSubmit}:{value:string;onChange:(value:string)=>void;filters:URLSearchParams;onSubmit:()=>void}) {
  const id=useId()
  const navigate=useNavigate()
  const location=useLocation()
  const userId=useIdentity(s=>s.remoteUser?.id)
  const [open,setOpen]=useState(false)
  const [composing,setComposing]=useState(false)
  const [items,setItems]=useState<SearchArticle[]>([])
  const [selected,setSelected]=useState(-1)
  const [message,setMessage]=useState('')
  const input=useRef<HTMLInputElement>(null)
  const composition=useRef(false)
  const generation=useRef(0)
  const filterKey=filters.toString()
  const query=value.trim()
  const showSuggestions=open&&!composing
  function close() { generation.current++;setOpen(false);setSelected(-1) }
  function submit() { if(composition.current)return;close();onSubmit() }
  function choose(article:SearchArticle) {
    const target=new URLSearchParams(filters);target.set('q',query);target.delete('cursor')
    close()
    navigate(article.url,{state:{from:'/search?'+target,origin:location.pathname+location.search}})
  }
  useEffect(()=>{
    setItems([]);setSelected(-1);setMessage('')
    const current=++generation.current
    if(!open || composing || !userId || query.length<2 || query.length>300 || query.startsWith('#')&&!/^#[1-9][0-9]*$/.test(query)) return
    const controller=new AbortController()
    const params=new URLSearchParams(filterKey)
    params.delete('cursor');params.delete('attempt');params.set('q',query);params.set('pageSize','5')
    const key=userId+':'+params
    const valid=()=>!controller.signal.aborted && current===generation.current
    const timer=window.setTimeout(async()=>{
      if(!valid())return
      const saved=cache.get(key)
      if(saved && Date.now()-saved.at<15000) {setItems(saved.items);setMessage(saved.items.length?'':'Chưa có gợi ý phù hợp. Nhấn Tra cứu để tìm đầy đủ.');return}
      calls=calls.filter(at=>Date.now()-at<60000)
      if(Date.now()<pauseUntil || calls.length>=10 || calls.length>0 && Date.now()-calls[calls.length-1]<3000) {
        setMessage('Nhấn Tra cứu để xem kết quả. Gợi ý tự động đang tạm nghỉ.');return
      }
      calls.push(Date.now());setMessage('Đang tìm gợi ý…')
      try {
        const response=await apiRequest('search?'+params,{signal:controller.signal})
        if(!valid())return
        if(response.status===401) {void syncSession();throw new Error('Phiên đăng nhập cần được kiểm tra lại.')}
        if(response.status===429) {
          const retry=response.headers.get('Retry-After')
          const delay=retry ? (/^\d+$/.test(retry)?Number(retry)*1000:Date.parse(retry)-Date.now()) : 60000
          pauseUntil=Date.now()+(Number.isFinite(delay)&&delay>0?delay:60000)
          throw new Error('Gợi ý đang tạm nghỉ. Bạn có thể nhấn Tra cứu để thử tìm.')
        }
        if(!response.ok)throw new Error('Chưa lấy được gợi ý. Bạn vẫn có thể nhấn Tra cứu.')
        const data:SearchResponse=await response.json()
        if(!valid())return
        const unique=[...new Map([...(data.directArticle?[data.directArticle]:[]),...data.results].map(item=>[item.code,item])).values()].slice(0,5)
        if(cache.size>=30)cache.delete(cache.keys().next().value!)
        cache.set(key,{at:Date.now(),items:unique});setItems(unique)
        setMessage(unique.length?'':'Chưa có gợi ý phù hợp. Nhấn Tra cứu để tìm đầy đủ.')
      } catch(error) {
        if(valid())setMessage((error as Error).message)
      }
    },350)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[query,filterKey,open,composing,userId])
  return <div className="search-combobox" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))close()}}>
    <form onSubmit={e=>{e.preventDefault();submit()}} className="search-form" role="search"
      onClick={event=>{if(!(event.target instanceof Element)||!event.target.closest('input, button'))input.current?.focus()}}>
      <Search size={20} aria-hidden="true"/>
      <label className="sr-only" htmlFor={id}>Nhập mã bài, triệu chứng hoặc mã lỗi</label>
      <Input ref={input} id={id} role="combobox" autoComplete="off" maxLength={300} value={value}
        placeholder="Nhập mã bài, triệu chứng hoặc mã lỗi" aria-autocomplete="list"
        aria-expanded={showSuggestions} aria-controls={showSuggestions?id+'-list':undefined} aria-describedby={id+'-hint'}
        aria-activedescendant={showSuggestions&&selected>=0?id+'-option-'+selected:undefined}
        onFocus={()=>setOpen(true)} onClick={()=>setOpen(true)}
        onCompositionStart={()=>{composition.current=true;generation.current++;setItems([]);setSelected(-1);setComposing(true)}}
        onCompositionEnd={event=>{composition.current=false;onChange(event.currentTarget.value);setComposing(false)}}
        onBlur={()=>{composition.current=false;setComposing(false)}}
        onChange={e=>{generation.current++;setItems([]);setSelected(-1);onChange(e.target.value);setOpen(true)}}
        onKeyDown={e=>{
          if(e.nativeEvent.isComposing || composition.current){if(e.key==='Enter')e.preventDefault();return}
          if(e.key==='Escape'){e.preventDefault();close()}
          if(e.key==='ArrowDown'){e.preventDefault();setOpen(true);setSelected(n=>Math.min(n+1,items.length-1))}
          if(e.key==='ArrowUp'){e.preventDefault();setSelected(n=>Math.max(-1,n-1))}
          if(e.key==='Enter'&&open&&selected>=0&&items[selected]){e.preventDefault();choose(items[selected])}
        }}/>
      {value && <Button type="button" variant="ghost" aria-label="Xóa từ khóa" onClick={()=>{onChange('');input.current?.focus()}}>×</Button>}
      <Button type="submit">Tra cứu</Button>
    </form>
    <p id={id+'-hint'} className="muted search-hint">{composing?'Đang nhập tiếng Việt. Gợi ý sẽ xuất hiện sau khi bạn nhập xong.':'Ví dụ: #123 · E101 · không lưu được đơn'}</p>
    {showSuggestions && <div className="search-suggestions">
      <p className="muted search-hint">Gợi ý theo nội dung và bộ lọc đang chọn</p>
      <div id={id+'-list'} role="listbox" aria-label="Bài hướng dẫn gợi ý">
        {items.map((item,index)=><div key={item.code} id={id+'-option-'+index} role="option" aria-selected={selected===index}
          className={'search-option'+(selected===index?' selected':'')} onMouseDown={e=>e.preventDefault()}
          onMouseMove={()=>setSelected(index)} onClick={()=>choose(item)}>
          <strong>{item.title}</strong><span className="muted">#{item.code} · {item.product?.name||'Chưa phân loại'}</span>
        </div>)}
      </div>
      <p role="status" className="muted search-hint">{query.length<2?'Nhập ít nhất 2 ký tự để xem gợi ý.':query.startsWith('#')&&!/^#[1-9][0-9]*$/.test(query)?'Nhập mã bài dạng #123.':message||'Đang chờ tìm gợi ý…'}</p>
      <Button type="button" variant="ghost" onClick={submit}>Xem kết quả tra cứu</Button>
    </div>}
  </div>
}
