import { ArticleTypeBadge } from './article-types'
import { ArticleNewsCard } from '@/components/shared/ArticleNewsCard'
import { ArticleCopyActions } from '@/components/shared/ArticleCopyActions'
import { PinnedCarousel } from './PinnedCarousel'
import { Modal } from '@/components/shared/Modal'
import { PinnedBadge } from '@/components/shared/PinnedBadge'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { RelatedQuestions } from '@/features/questions/QuestionLinks'
import { ArticleBody } from '@/components/shared/ArticleContent'
import { documentText, type RichDocument } from '@/components/shared/richText'
import { State } from '@/components/shared/State'
import { Button } from '@/components/ui/button'
import { apiRequest, writeWithCsrf } from '@/features/identity/auth-api'
import { safeReturnTo, syncSession, useIdentity } from '@/features/identity/identity'
import { getDraftArticle, type DraftForm, type EditorArticle } from './draft-api'
import { publicationIssues } from '../article-lab/document'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { refreshArticleQueries } from './article-cache'
import { invalidateSearchSuggestions } from '../viewer/search-suggestion-cache'
import { beginUiTiming, cancelUiTiming, finishUiTiming } from '@/lib/performance'

type Card = {coverUrl?:string|null;articleType?:string|null;code:number;title:string;publishedByDisplayName:string;publishedAt:string;descriptionSnippet:string;url:string;verifiedAt?:string|null;pinnedAt?:string|null;product?:{id:string;name:string}|null;module?:{id:string;name:string}|null;tags?:{id:string;name:string}[];appliedVersions?:string|null}
type Label = {id:string;name:string}
type Revision = Card & {articleFormat?:'structured'|'freeform';contentDoc?:RichDocument;attachments:{name:string;mime:string;contentUrl:string;thumbnailUrl?:string;caption:string|null;section:string}[];product:Label|null;module:Label|null;tags:Label[];appliedVersions:string|null;errorCodes:string[];revisionId:string;revisionNumber:number;descriptionDoc:RichDocument;resolutionDoc:RichDocument}
type Page<T> = {items:T[];page:number;pageSize:number;total:number}
type Archived = {state:'archived';message:string;replacement?:Pick<Card,'title'|'url'|'code'>}
const date = (input:string) => new Date(input).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})

async function read<T>(response:Promise<Response>,archived=false):Promise<T> {
  const result=await response
  if(result.ok || archived && result.status===410) return result.json() as Promise<T>
  if(result.status===401) void syncSession()
  const data=await result.json().catch(()=>({})) as {title?:string}
  throw new Error(result.status===409 ? 'Bài viết đã thay đổi ở nơi khác. Nội dung đang soạn vẫn được giữ; tải lại bản đã lưu trước khi tiếp tục.' : data.title === 'article_type_required' ? 'Chọn loại bài viết và lưu nháp trước khi xuất bản.' : data.title ?? 'Không thể mở dữ liệu bài viết.')
}
const articlePath = (code:number) => 'admin/articles/'+code

function useRead<T>(path:string,archived=false) {
  const userId=useIdentity(state=>state.remoteUser?.id)
  const epoch=useIdentity(state=>state.epoch)
  const query=useQuery({queryKey:['article-read',userId,epoch,path,archived],
    queryFn:({signal})=>read<T>(apiRequest(path,{signal}),archived),staleTime:30000})
  const listTiming = path.startsWith('articles?') ? (path.includes('pinnedOnly') ? 'incidents-list' : 'catalog-list') : undefined
  useEffect(()=>{if(listTiming)beginUiTiming(listTiming);return ()=>{if(listTiming)cancelUiTiming(listTiming)}},[path,listTiming])
  useEffect(()=>{if(listTiming && (query.data || query.error))finishUiTiming(listTiming)},[path,listTiming,query.data,query.error])
  return {data:query.data,error:query.error?.message??'',reload:()=>void query.refetch()}
}

export function PublicationActions({article,preview,dirty,onArchived,attachmentIssues=[],previewContent,saving=false,onBusyChange}:{article:EditorArticle;preview:boolean;dirty:boolean;onArchived:(value:EditorArticle)=>void;attachmentIssues?:string[];previewContent?:Pick<DraftForm,'title'|'descriptionDoc'|'resolutionDoc'|'articleFormat'|'contentDoc'>;saving?:boolean;onBusyChange?:(busy:boolean)=>void}) {
  const navigate=useNavigate()
  const client=useQueryClient()
  const invalidate=()=>refreshArticleQueries(client,true,invalidateSearchSuggestions)
  const [verified,setVerified]=useState(false)
  const [restore,setRestore]=useState(false)
  const [archiving,setArchiving]=useState(false)
  const [archiveSuccess,setArchiveSuccess]=useState(false)
  const [replacement,setReplacement]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const receipt=useRef<{input:string;key:string}|undefined>(undefined)
  const working=useRef(false)
  const path=articlePath(article.code)
  const content=previewContent??article.draft
  const missing=[...publicationIssues(content),...(!article.draft?.metadata.articleType ? ['Chưa chọn loại bài viết'] : [])]
  const filesBlocked=attachmentIssues.length>0
  useEffect(()=>{setVerified(false);setRestore(false)},[dirty,filesBlocked,article.draft?.draftVersion])

  async function publish() {
    if(working.current || saving || !article.draft || dirty || filesBlocked || !verified || missing.length>0 || (article.state==='archived'&&!restore)) return
    const body={draftId:article.draft.id,draftVersion:article.draft.draftVersion,articleVersion:article.articleVersion,
      confirmVerified:true,confirmRestore:restore}
    const input=JSON.stringify(body)
    if(receipt.current?.input!==input) receipt.current={input,key:crypto.randomUUID()}
    working.current=true;setBusy(true);onBusyChange?.(true);setError('')
    beginUiTiming('publish-to-article')
    try {
      await read(writeWithCsrf(path+'/publish','POST',body,{'Idempotency-Key':receipt.current.key}))
      client.removeQueries({predicate:query=>
        (query.queryKey[0]==='article-read' && query.queryKey[3]==='articles/'+article.code) ||
        (query.queryKey[0]==='article-detail' && query.queryKey[2]===article.code)})
      // Mark stale immediately; refetch in the background while opening the public article.
      void invalidate().catch(() => {})
      navigate('/articles/'+article.code)
    } catch(reason) { cancelUiTiming('publish-to-article'); setError((reason as Error).message) }
    finally {working.current=false;setBusy(false);onBusyChange?.(false)}
  }
  async function archive() {
    if(working.current || saving || dirty) return
    const code=replacement.trim()
    if(code && !/^\d+$/.test(code)) {setError('Nhập mã bài thay thế hợp lệ.');return}
    working.current=true;setBusy(true);onBusyChange?.(true);setError('')
    try {
      const archived=await read<EditorArticle>(writeWithCsrf(path+'/archive','POST',{
        articleVersion:article.articleVersion,replacementCode:code?Number(code):null}))
      await invalidate()
      setArchiving(false)
      onArchived(archived)
      setArchiveSuccess(true)
    } catch(reason) {setError((reason as Error).message)}
    finally {working.current=false;setBusy(false);onBusyChange?.(false)}
  }

  return <section className="panel stack compact">
    <div className="actions">
      <Link className="button button-outline" to={'/admin/articles/'+article.code+'/history'}>Lịch sử phiên bản</Link>
      {article.state!=='archived' && <Button variant="outline" disabled={busy||saving||dirty} onClick={()=>{setError('');setArchiving(true)}}>Lưu trữ bài</Button>}
    </div>
    {archiving && <Modal title={'Lưu trữ bài '+article.code+'?'} busy={busy} onClose={()=>setArchiving(false)}>
      <p>Bài sẽ ngừng áp dụng, bị gỡ khỏi kết quả tra cứu thông thường và mục Sự cố. Liên kết cũ sẽ thông báo ngừng áp dụng.</p>
      <label className="field">Mã bài thay thế (tùy chọn)<input className="input" value={replacement} inputMode="numeric"
        onChange={e=>setReplacement(e.target.value)} /></label>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="actions"><Button variant="outline" autoFocus disabled={busy} onClick={()=>setArchiving(false)}>Hủy</Button>
        <Button disabled={busy||saving||dirty} onClick={()=>void archive()}>{busy?'Đang lưu trữ…':'Xác nhận lưu trữ'}</Button></div>
    </Modal>}
    {archiveSuccess && <Modal title={'Đã lưu trữ bài '+article.code} onClose={()=>setArchiveSuccess(false)}>
      <p>Bài đã ngừng áp dụng. Bạn có thể xem lịch sử và phục hồi thành nháp khi cần.</p>
      <div className="actions"><Button autoFocus onClick={()=>setArchiveSuccess(false)}>Đóng</Button></div>
    </Modal>}
    {preview && article.draft && <div className="stack compact">
      <h2>Kiểm tra trước khi xuất bản</h2>
      {filesBlocked&&<p className="field-error" role="alert">Chưa thể xuất bản: còn tệp lỗi, đang tải hoặc đang xử lý ({attachmentIssues.join(', ')}). Hoàn tất hoặc bỏ tệp trước khi tiếp tục.</p>}
      {missing.length>0 && <div className="field-error" role="alert">Chưa thể xuất bản. Bổ sung: {missing.join(', ')}. Quay lại soạn rồi lưu nháp.</div>}
      {dirty && <p role="status">Nội dung hoặc tệp mới chưa được lưu. Bấm Lưu nháp ngay trên màn hình này trước khi xuất bản.</p>}
      <label className="checkbox"><input type="checkbox" checked={verified} disabled={busy||saving||dirty||filesBlocked} onChange={e=>setVerified(e.target.checked)} /> Tôi đã kiểm tra nội dung.</label>
      {article.state==='archived' && <label className="checkbox"><input type="checkbox" checked={restore} disabled={busy||saving||dirty||filesBlocked} onChange={e=>setRestore(e.target.checked)} /> Tôi xác nhận phục hồi bài.</label>}
      <div className="actions"><Button disabled={busy||saving||dirty||filesBlocked||!verified||missing.length>0||(article.state==='archived'&&!restore)}
        onClick={()=>void publish()}>Xuất bản</Button></div>
    </div>}
    {error && !archiving && <Modal title="Thao tác chưa thành công" onClose={()=>setError('')}>
      <p role="alert">{error}</p><div className="actions"><Button autoFocus onClick={()=>setError('')}>Đóng</Button></div>
    </Modal>}
  </section>
}

function Content({item,historical=false}:{item:Revision;historical?:boolean}) {
  const verifiedAt = item.verifiedAt ? Date.parse(item.verifiedAt) : NaN
  const needsReview = Number.isFinite(verifiedAt) && Date.now() - verifiedAt >= 90 * 24 * 60 * 60 * 1000
  const files=(section:string)=>item.attachments.filter(f=>f.section===section).map(f=>({
    src:f.contentUrl,thumbnailUrl:f.thumbnailUrl,name:f.name,caption:f.caption??"",kind:f.mime.startsWith("image/")?"image" as const:"file" as const
  }))
  return <article className="panel detail stack">
    <header className="stack compact"><div className="article-detail-topline"><p className="eyebrow">Mã bài {item.code}</p>{!historical && item.pinnedAt && <PinnedBadge linked />}</div><h1>{item.title}</h1>
      <p className="muted">Người xuất bản: {item.publishedByDisplayName} | {date(item.publishedAt)}</p></header>
    {historical ? <p className="notice">Đang xem phiên bản lịch sử. <Link className="text-link" to={'/articles/'+item.code}>Mở bài hiện hành</Link></p> : <>
      <ArticleCopyActions key={item.code} code={item.code} />
    </>}
    <p className="muted">{Number.isFinite(verifiedAt) ? 'Đã xác minh nội dung: '+date(item.verifiedAt!) : 'Chưa có thông tin xác minh nội dung.'}</p>
    {needsReview && <p className="notice" role="status">{historical ? 'Phiên bản này' : 'Hướng dẫn này'} đã quá 90 ngày kể từ lần xác minh. Cần rà soát lại điều kiện áp dụng trước khi sử dụng.</p>}
    <div className="metadata"><ArticleTypeBadge value={item.articleType}/><span>{item.product?.name || 'Chưa phân loại'}</span>
      {item.module && <span>{item.module.name}</span>}
      {item.tags.map(tag=><span key={tag.id}>{tag.name}</span>)}
      <span>Phiên bản {item.appliedVersions || 'chưa xác định'}</span>
      {item.errorCodes?.map(code=><span key={code}>Mã lỗi {code}</span>)}
    </div>
    {(item.articleFormat==='freeform'&&item.contentDoc ? documentText(item.contentDoc).length : documentText(item.descriptionDoc).length+documentText(item.resolutionDoc).length)>1500 && <nav aria-label="Mục lục bài viết" className="article-toc"><a href="#error-description" onClick={event=>{event.preventDefault();document.getElementById('error-description')?.scrollIntoView({behavior:'smooth'})}}>Mô tả lỗi</a><a href="#resolution" onClick={event=>{event.preventDefault();document.getElementById('resolution')?.scrollIntoView({behavior:'smooth'})}}>Phương án xử lý</a></nav>}
    <ArticleBody article={{code:item.code,title:item.title,state:'published',published:item.publishedAt,
      description:documentText(item.descriptionDoc),steps:documentText(item.resolutionDoc).split('\n'),
      descriptionFiles:files("description"),resolutionFiles:files("resolution"),descriptionDoc:item.descriptionDoc,resolutionDoc:item.resolutionDoc,articleFormat:item.articleFormat,contentDoc:item.contentDoc}} />
  </article>
}

function Pagination({page,total,size,onPage}:{page:number;total:number;size:number;onPage:(page:number)=>void}) {
  const pageCount=Math.ceil(total/size)
  if(pageCount<=1)return null
  const pages=[...new Set([1,page-1,page,page+1,pageCount])].filter(value=>value>=1&&value<=pageCount).sort((a,b)=>a-b)
  return <nav className="article-pagination" aria-label="Chọn trang bài viết">
    <button type="button" disabled={page<=1} onClick={()=>onPage(page-1)}>Trước</button>
    {pages.map((value,index)=><span key={value} className="pagination-slot">
      {index>0&&value-pages[index-1]>1&&<span className="pagination-ellipsis" aria-hidden="true">…</span>}
      <button type="button" className={value===page?'active':''} aria-label={'Trang '+value} aria-current={value===page?'page':undefined} onClick={()=>onPage(value)}>{value}</button>
    </span>)}
    <button type="button" disabled={page>=pageCount} onClick={()=>onPage(page+1)}>Sau</button>
  </nav>
}

function PublicCards({items,embedded=false}:{items:Card[];embedded?:boolean}) {
  return <ul className={embedded ? 'public-article-list' : 'public-article-list public-article-list-standalone'}>{items.map(item =>
    <li key={item.code}><ArticleNewsCard article={item} /></li>)}</ul>
}

export function PinnedArticles({home=false}:{home?:boolean}) {
  const [page,setPage]=useState(1)
  const {data,error,reload}=useRead<Page<Card>>('articles?pinnedOnly=true'+(home?'&articleType=issue':'')+'&pageSize='+(home?5:20)+'&page='+page)
  if(home && data && !data.items.length) return null
  if(home) return <div className="stack compact">
    {error ? <State title={error}><Button onClick={reload}>Thử tải lại bài ghim</Button></State> : !data ? <State title="Đang tải bài ghim"/> : <PinnedCarousel items={data.items} />}
    {data && data.total > 0 && <Link className="text-link pinned-view-all" to="/incidents">Xem tất cả sự cố đang diễn ra →</Link>}
  </div>
  return <div className="stack">
    <h1 className="page-title">Sự cố đang diễn ra</h1>
    <section className="panel stack compact" aria-label="Sự cố đang diễn ra">
    {error ? <State title={error}><Button onClick={reload}>Thử tải lại sự cố</Button></State> : !data ? <State title="Đang tải bài ghim"/> :
      data.items.length ? <PublicCards items={data.items} embedded/> : <State title="Chưa có bài ghim"/>}
    {data && <Pagination page={page} total={data.total} size={data.pageSize} onPage={setPage}/>}
    </section>
  </div>
}

export function DatabasePublicCatalog() {
  const [page,setPage]=useState(1)
  const {data,error,reload}=useRead<Page<Card>>('articles?page='+page+'&pageSize=6')
  function changePage(nextPage:number) {
    setPage(nextPage)
    document.getElementById('recent-articles')?.scrollIntoView({behavior:'smooth',block:'start'})
  }
  return <div className="stack"><h1 className="page-title">Cẩm nang xử lý sự cố</h1>
    <PinnedArticles home/>
    <section id="recent-articles" className="panel stack compact" aria-label="Bài viết">
      <h2>Bài cập nhật gần đây</h2>
      {error ? <State title={error}><Button onClick={reload}>Thử tải lại bài viết</Button></State> : !data ? <State title="Đang tải bài viết"/> : !data.items.length ? <State title="Chưa có bài đã xuất bản" /> : <PublicCards items={data.items} embedded />}
      {data&&<Pagination page={page} total={data.total} size={data.pageSize} onPage={changePage} />}
    </section>
  </div>
}

export function DatabasePublicArticle() {
  const location=useLocation()
  const from=safeReturnTo(location.state?.from)
  return <div className="stack">{from.startsWith('/search?')
    ? <Link className="back-link" to={from} state={{searchPages:location.state?.searchPages??1,searchScroll:location.state?.searchScroll??0}}>← Về kết quả tra cứu</Link>
    : <Link className="back-link" to="/">← Về cẩm nang</Link>}<PublicArticleContent/></div>
}

function PublicArticleContent() {
  const {code}=useParams()
  const {data,error,reload}=useRead<Revision|Archived>('articles/'+code,true)
  useEffect(()=>{if(data)finishUiTiming('publish-to-article');if(error)cancelUiTiming('publish-to-article')},[data,error])
  if(error)return <State title={error}><Button onClick={reload}>Thử lại</Button><Link to="/">Về cẩm nang</Link></State>
  if(!data)return <State title="Đang tải bài viết" />
  if('state' in data)return <State title={data.message}>{data.replacement && <Link to={data.replacement.url}>
    Bài thay thế {data.replacement.code} - {data.replacement.title}</Link>}<p><Link to="/">Về cẩm nang</Link></p></State>
  return <><Content item={data} />
    {data.articleType==='issue' && <RelatedQuestions code={data.code}/>}
  </>
}

export function DatabaseHistory() {
  const {code,number}=useParams()
  return <History key={code+':'+number} code={Number(code)} number={number?Number(number):undefined} />
}
function History({code,number}:{code:number;number?:number}) {
  const location=useLocation()
  const from=safeReturnTo(location.state?.from)
  const navigationState={from:from.startsWith('/admin/articles')?from:'/admin/articles'}
  const [page,setPage]=useState(1)
  const path=articlePath(code)+'/revisions'
  const {data,error}=useRead<Page<Revision>>(path+(number===undefined?'?page='+page:'?revisionNumber='+number))
  if(error)return <State title={error} />
  if(!data)return <State title="Đang tải lịch sử" />
  return <div className="stack">
    <Link className="back-link" to={'/admin/articles/'+code} state={navigationState}>Về màn soạn</Link>
    <h1>Lịch sử bài {code}</h1>
    {number===undefined ? <>
      {!data.items.length && <State title="Chưa có phiên bản đã xuất bản" />}
      <ul className="panel admin-list">{data.items.map(item=><li key={item.revisionId}><div>
        <Link to={'/admin/articles/'+code+'/history/'+item.revisionNumber} state={navigationState}>Phiên bản {item.revisionNumber}</Link>
        <p className="muted">{item.publishedByDisplayName} | {date(item.publishedAt)}</p>
      </div></li>)}</ul>
      <Pagination page={page} total={data.total} size={data.pageSize} onPage={setPage} />
    </> : <>
      <Link to={'/admin/articles/'+code+'/history'} state={navigationState}>Tất cả phiên bản</Link>
      {data.items[0] ? <HistoryRevision path={path} code={code} revision={data.items[0].revisionId} /> : <State title="Không tìm thấy phiên bản" />}
    </>}
  </div>
}
function HistoryRevision({path,code,revision}:{path:string;code:number;revision:string}) {
  const {data,error}=useRead<Revision>(path+'/'+revision)
  const [failure,setFailure]=useState('')
  const [confirm,setConfirm]=useState(false)
  const [busy,setBusy]=useState(false)
  const [existingDraft,setExistingDraft]=useState(false)
  const navigate=useNavigate()
  const client=useQueryClient()
  async function restore() {
    setBusy(true);setFailure('')
    try {
      const current=await getDraftArticle(code)
      if(current.draft) {setExistingDraft(true);setFailure('Bài này đã có bản nháp. Mở nháp hiện tại để xử lý trước khi phục hồi phiên bản.');setConfirm(false);return}
      await read(writeWithCsrf(articlePath(code)+'/draft/from-revision/'+revision,'POST',{articleVersion:current.articleVersion}))
      await refreshArticleQueries(client)
      navigate('/admin/articles/'+code)
    } catch(reason) {setFailure((reason as Error).message)}
    finally{setBusy(false)}
  }
  if(error)return <State title={error} />
  if(!data)return <State title="Đang tải phiên bản" />
  return <><p className="eyebrow">Phiên bản {data.revisionNumber}</p><Content item={data} historical />
    <div className="actions"><Button onClick={()=>{setFailure('');setConfirm(true)}}>Phục hồi thành nháp</Button></div>
    {confirm && <Modal title="Phục hồi thành nháp?" busy={busy} onClose={()=>setConfirm(false)}>
      <p>Phiên bản {data.revisionNumber} sẽ được đưa vào bản nháp để rà soát. Bản công khai chỉ thay đổi sau khi bạn xuất bản.</p>
      {failure && <p className="field-error" role="alert">{failure}</p>}
      <div className="actions"><Button variant="outline" autoFocus disabled={busy} onClick={()=>setConfirm(false)}>Hủy</Button>
        <Button disabled={busy} onClick={()=>void restore()}>Xác nhận phục hồi thành nháp</Button></div>
    </Modal>}
    {failure && !confirm && <Modal title="Chưa thể phục hồi phiên bản" onClose={()=>setFailure('')}>
      <p role="alert">{failure}</p>
      <div className="actions"><Button autoFocus onClick={()=>setFailure('')}>Đóng</Button></div>
    </Modal>}
    {existingDraft&&<Link className="button button-outline" to={'/admin/articles/'+code}>Mở bản nháp hiện tại</Link>}</>
}
