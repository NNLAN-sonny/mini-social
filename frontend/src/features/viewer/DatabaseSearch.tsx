import { ArticleCover } from '@/components/shared/ArticleCover'
import { useEffect, useState, type ReactNode } from 'react'
import { BackButton } from '@/components/shared/BackButton'
import { ChevronDown } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { apiRequest } from '@/features/identity/auth-api'
import { syncSession } from '@/features/identity/identity'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type Option = {id:string;name?:string;displayName?:string;productId?:string}
type Catalog = Record<'products'|'modules'|'tags'|'publishers',Option[]>
type Card = {code:number;url:string;title:string;descriptionSnippet:string;publishedByDisplayName:string}
type Result = {results:Card[];directArticle:Card|null;codeLookupStatus:string|null;nextCursor:string|null}

const selectors = [
  ['productId','Sản phẩm','products'], ['moduleId','Phân hệ','modules'],
  ['tagId','Nhãn','tags'], ['publishedByUserId','Người xuất bản','publishers'],
] as const

async function load<T>(path:string,signal:AbortSignal):Promise<T> {
  const response=await apiRequest(path,{signal})
  if(response.status===401) void syncSession()
  if(!response.ok) {
    const problem=await response.json().catch(()=>({}))
    throw Object.assign(new Error(problem.title || 'Tra cứu đang tạm gián đoạn.'),{status:response.status})
  }
  return response.json()
}

function SearchCard({card}:{card:Card}) {
  return <article><Link className="panel public-article-link article-card-with-cover" to={card.url}>
    <ArticleCover code={card.code} />
    <div className="stack compact"><h3>{card.title}</h3><p>{card.descriptionSnippet}</p>
      <p className="muted">Mã bài {card.code} · {card.publishedByDisplayName}</p></div>
  </Link></article>
}

export function DatabaseSearchFilters({params,change,children}:{params:URLSearchParams;change:(name:string,value:string)=>void;children?:ReactNode}) {
  const count = [...selectors.map(([key])=>key), 'publishedFrom', 'publishedTo', 'includeUnclassified']
    .filter(key=>Boolean(params.get(key))).length
  const [catalog,setCatalog]=useState<Catalog>()
  const [catalogError,setCatalogError]=useState('')
  const [retry,setRetry]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    setCatalogError('')
    void load<Catalog>('catalog',controller.signal).then(setCatalog).catch(e=>{
      if(!controller.signal.aborted)setCatalogError(e.message)
    })
    return ()=>controller.abort()
  },[retry])
  return <details className="search-filter-disclosure" open>
      <summary><h2>Bộ lọc{count > 0 && <span className="muted text-sm font-normal"> - Đã chọn {count} điều kiện</span>}</h2>
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      {catalogError && <p role="alert">{catalogError} <Button onClick={()=>setRetry(n=>n+1)}>Tải lại bộ lọc</Button></p>}
      <fieldset className="filters"><legend className="sr-only">Điều kiện lọc</legend>
        {selectors.map(([key,label,list])=><label key={key}>{label}<select value={params.get(key)??''}
          onChange={e=>change(key,e.target.value)}>
          <option value="">Tất cả</option>
          {catalog?.[list].filter(x=>list!=='modules'||!params.get('productId')||params.get('productId')===x.productId)
            .map(x=><option value={x.id} key={x.id}>{x.name??x.displayName}</option>)}
        </select></label>)}
        <label>Từ ngày<Input type="date" value={params.get('publishedFrom')??''} onChange={e=>change('publishedFrom',e.target.value)}/></label>
        <label>Đến ngày<Input type="date" value={params.get('publishedTo')??''} onChange={e=>change('publishedTo',e.target.value)}/></label>
        <label className="checkbox"><input type="checkbox" checked={params.get('includeUnclassified')==='true'}
          onChange={e=>change('includeUnclassified',e.target.checked?'true':'')}/> Gồm bài chưa phân loại</label>
      </fieldset>
      {children && <div className="mt-4">{children}</div>}
  </details>
}

export function DatabaseSearch() {
  const [params,setParams]=useSearchParams()
  return <div className="stack"><BackButton/><SearchResults key={params.toString()} params={params} update={setParams}/></div>
}

function SearchResults({params,update}:{params:URLSearchParams;update:(params:URLSearchParams)=>void}) {
  const [query,setQuery]=useState(params.get('q')??'')
  const [result,setResult]=useState<Result>()
  const [cursor,setCursor]=useState<string|null>(null)
  const [error,setError]=useState<{message:string;status?:number}>()
  const [retry,setRetry]=useState(0)
  const [pending,setPending]=useState(false)
  const active=Boolean(params.get('q')?.trim() || selectors.some(([key])=>params.get(key)) ||
    params.get('publishedFrom') || params.get('publishedTo') || params.get('includeUnclassified')==='true')

  useEffect(()=>{
    if(!active)return
    const controller=new AbortController()
    const search=new URLSearchParams(params)
    if(cursor)search.set('cursor',cursor)
    setPending(true);setError(undefined)
    void load<Result>('search?'+search,controller.signal).then(value=>{
      if(!controller.signal.aborted)setResult(previous=>cursor&&previous?
        {...value,results:[...previous.results,...value.results]}:value)
    }).catch(e=>{if(!controller.signal.aborted)setError(e)}).finally(()=>{
      if(!controller.signal.aborted)setPending(false)
    })
    return ()=>controller.abort()
  },[params,cursor,retry,active])

  function change(name:string,value:string) {
    const next=new URLSearchParams(params)
    if(value)next.set(name,value);else next.delete(name)
    if(name==='productId')next.delete('moduleId')
    next.delete('cursor')
    update(next)
  }

  return <div className="stack">
    <section className="panel stack">
      <h1>Kết quả tra cứu</h1>
      <form className="actions" onSubmit={e=>{e.preventDefault();change('q',query.trim())}}>
        <Input aria-label="Từ khóa hoặc mã bài" value={query} onChange={e=>setQuery(e.target.value)}/>
        <Button type="submit">Tra cứu</Button>
      </form>
      <DatabaseSearchFilters params={params} change={change}/>
    </section>
    {pending && <p role="status">Đang tra cứu…</p>}
    {error && <div role="alert">{error.message} {error.status!==422 && <Button onClick={()=>{
      if(error.status===409){setResult(undefined);setCursor(null)}
      setRetry(n=>n+1)
    }}>Thử lại</Button>}</div>}
    {result?.directArticle && <section aria-label={'Bài có mã '+result.directArticle.code}>
      <h2>Bài có mã {result.directArticle.code}</h2><SearchCard card={result.directArticle}/>
    </section>}
    {result?.results.map(card=><SearchCard key={card.code} card={card}/>)}
    {result && !result.directArticle && !result.results.length && <p>
      {result.codeLookupStatus==='archived'?'Bài viết đã ngừng áp dụng.':'Không tìm thấy bài phù hợp.'}</p>}
    {result?.nextCursor && <Button disabled={pending || !!error} onClick={()=>setCursor(result.nextCursor)}>Tải thêm</Button>}
  </div>
}
