import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FreeformArticleEditor } from '@/features/article-lab/StorageArticleLab'
import { articleEditorFormat } from '@/features/article-lab/document'
import { ArticleCover } from '@/components/shared/ArticleCover'
import { PrivateUpload } from './PrivateUpload'
import { useAttachmentUploads } from './attachment-uploads'
import { PrivateAttachment } from '@/components/shared/PrivateAttachment'
import { MetadataFields } from '@/features/catalog/MetadataFields'
import { useDatabaseCatalog } from '@/features/catalog/catalog-api'
import { PublicationActions } from './DatabasePublication'
import { Modal } from '@/components/shared/Modal'
import { useEffect, useRef, useState } from 'react'
import { Link, useBeforeUnload, useBlocker, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, Eye, Plus, Save, Search } from 'lucide-react'
import { ArticleBody, ArticleSummary } from '@/components/shared/ArticleContent'
import { documentText, fromLines } from '@/components/shared/richText'
import { State } from '@/components/shared/State'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/shared/SelectField'
import { safeReturnTo, syncSession, useIdentity } from '@/features/identity/identity'
import { RichEditor } from './RichEditor'
import { articleFromDraft, draftFromArticle, useWorkspace } from './workspace'
import { createDraftArticle, discardDraft, DraftApiError, getDraftArticle, listDraftArticles, saveDraft, startDraft,
  toggleArticlePin, type ListItem, type DraftForm, type EditorArticle } from './draft-api'

const statusText = { draft: 'Bản nháp', published: 'Đã xuất bản', archived: 'Đã lưu trữ' }
const sections = [
  ['descriptionDoc','Mô tả lỗi'], ['resolutionDoc','Phương án xử lý'],
] as const

function showError(reason: unknown, fallback: string) {
  if (reason instanceof DraftApiError) {
    if (reason.status === 401) void syncSession()
    return reason.message
  }
  return fallback
}

function PinButton({article,onUpdate}:{article:ListItem;onUpdate:()=>void}) {
  const key=useRef(crypto.randomUUID())
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function toggle() {
    setBusy(true);setError('')
    try { await toggleArticlePin(article,key.current);onUpdate() }
    catch(reason) {
      if(reason instanceof DraftApiError && reason.status===409) onUpdate()
      else setError(showError(reason,'Thao tác chưa thành công. Vui lòng thử lại.'))
    } finally {setBusy(false)}
  }
  return <div><Button variant="outline" disabled={busy} onClick={()=>void toggle()}>{article.pinnedAt?'Bỏ ghim':'Ghim'}</Button>
    {error && <p role="alert">{error}</p>}</div>
}

export function DatabaseArticleList() {
  const [params,setParams] = useSearchParams()
  const pinFilter = params.get('pinnedOnly') === 'true' ? 'true' : params.get('pinnedOnly') === 'false' ? 'false' : ''
  const query=params.get('q')??''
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
  const list=useQuery({queryKey:['admin-articles',userId,debounced.trim(),filter,page,pinFilter],
    queryFn:({signal})=>listDraftArticles(debounced.trim(),filter,page,signal,pinFilter)})
  const result=list.data
  useEffect(()=>{if(list.error instanceof DraftApiError&&list.error.status===401)void syncSession()},[list.error])
  const error=list.error?.message??''
  const setRetry=(_value:unknown)=>void list.refetch()

  return <div className="stack">
    <header className="panel admin-heading">
      <h1>Quản lý bài viết</h1>
      <Link className="button button-primary" to="/admin/articles/new" state={{from}}><Plus size={17} /> Tạo bài</Link>
    </header>
    <section className="panel stack compact" aria-label="Danh sách bài" aria-busy={!result && !error}>
      <div className="admin-filters article-list-filters">
        <form role="search" aria-label="Tìm bài viết" onSubmit={event => {
          event.preventDefault()
          setPage(1)
          setRetry(0)
        }}>
          <label className="article-search-label" htmlFor="article-search">Tìm kiếm</label>
          <div className="search-form">
            <Search size={19} aria-hidden="true" />
            <Input id="article-search" type="search" value={query} maxLength={254} placeholder="Tìm mã hoặc tiêu đề"
              onChange={event => { updateFilters('q',event.target.value) }} />
            <Button type="submit">Tìm kiếm</Button>
          </div>
        </form>
        <label>Trạng thái<SelectField aria-label="Trạng thái" value={filter} onValueChange={value => { updateFilters('state',value) }}
          options={[{ value: '', label: 'Tất cả' }, ...Object.entries(statusText).map(([value,label]) => ({ value, label }))]} /></label>
        <label>Ghim<SelectField aria-label="Ghim" value={pinFilter} onValueChange={value => {
          setPage(1)
          setParams(previous => {
            const next = new URLSearchParams(previous)
            if (value) next.set('pinnedOnly',value)
            else next.delete('pinnedOnly')
            return next
          })
        }} options={[{ value: '', label: 'Tất cả' }, { value: 'true', label: 'Đã ghim' }, { value: 'false', label: 'Chưa ghim' }]} /></label>
      </div>
      {error ? <State title={error}><Button onClick={() => setRetry(0)}>Thử lại</Button></State>
        : !result ? <State title="Đang tải danh sách bài" />
        : !result.items.length ? <State title="Không có bài phù hợp" />
        : <div className="article-table-scroll"><table className="article-admin-table">
          <caption className="sr-only">Danh sách quản lý bài viết</caption>
          <thead><tr><th scope="col">Ảnh</th><th scope="col">Mã bài</th><th scope="col">Tiêu đề</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead>
          <tbody>{result.items.map(article => <tr key={article.code}>
            <td><ArticleCover code={article.code} admin /></td>
            <td><span className="eyebrow">#{article.code}</span></td>
            <td><strong>{article.title || 'Bài chưa có tiêu đề'}</strong></td>
            <td><p className="status-badge">{statusText[article.state]}</p>{article.pinnedAt && <p className="muted">Đang ghim</p>}{article.state === 'published' && article.hasDraft && <p className="muted">Có bản nháp</p>}</td>
            <td><div className="article-table-actions">

              <div>{(article.state !== 'archived' || article.hasDraft) ? <Link className="button button-outline"
                aria-label={(article.hasDraft ? 'Mở nháp bài ' : 'Soạn bản sửa bài ') + article.code}
                to={'/admin/articles/'+article.code} state={{from}}>{article.hasDraft ? 'Mở nháp' : 'Soạn bản sửa'}</Link>
                : <Link className="button button-outline" to={'/admin/articles/'+article.code} state={{from}}>Mở bài</Link>}</div>
              <details className="row-menu"><summary className="button button-outline" aria-label={'Thao tác khác bài '+article.code}>Thao tác khác</summary><div className="row-menu-content">
                <Link className="text-link" to={'/admin/articles/'+article.code+'/history'} state={{from}}>Lịch sử</Link>
                {article.state==='published' && <PinButton key={article.articleVersion} article={article} onUpdate={()=>setRetry(0)}/>}
              </div></details>
            </div></td>
          </tr>)}</tbody>
        </table></div>}
      {result && result.total > result.pageSize && <div className="actions">
        <Button variant="outline" disabled={page === 1} onClick={() => setPage(value => value-1)}>Trang trước</Button>
        <span>Trang {page}/{Math.ceil(result.total/result.pageSize)}</span>
        <Button variant="outline" disabled={page*result.pageSize>=result.total} onClick={() => setPage(value => value+1)}>Trang sau</Button>
      </div>}
    </section>
  </div>
}

export function DatabaseArticleEditor() {
  const {code} = useParams()
  return <LoadEditor key={code || 'new'} code={code ? Number(code) : undefined} />
}

function LoadEditor({code}: {code?:number}) {
  const [params]=useSearchParams()
  const location=useLocation()
  const userId=useIdentity(state=>state.remoteUser?.id)
  const articleQuery=useQuery({queryKey:['article-detail',userId,code],enabled:code!==undefined,
    queryFn:({signal})=>getDraftArticle(code!,signal)})
  useEffect(()=>{if(articleQuery.error instanceof DraftApiError&&articleQuery.error.status===401)void syncSession()},[articleQuery.error])
  const article=articleQuery.data
  if(code===undefined){
    if(params.get('format')==='freeform')return <FreeformArticleEditor key={params.get('import')??'new'} />
    if(params.get('format')==='structured')return <Editor />
    return <section className="panel stack"><h1>Tạo bài viết</h1><p>Chọn cách soạn phù hợp với nội dung hướng dẫn.</p>
      <div className="actions"><Link className="button button-primary" to="/admin/articles/new?format=freeform" state={location.state}>Bài viết tự do</Link>
        <Link className="button button-outline" to="/admin/articles/new?format=structured" state={location.state}>Hai phần riêng</Link></div>
      <Link className="text-link" to="/admin/articles">Về quản lý bài</Link></section>
  }
  if(articleQuery.error)return <State title={articleQuery.error.message||'Chưa thể tải bản nháp.'}>
    <Button variant="outline" onClick={()=>void articleQuery.refetch()}>Thử lại</Button><Link to="/admin/articles">Về quản lý bài</Link></State>
  if(!article)return <State title="Đang tải bản nháp" />
  if(articleEditorFormat(article)==='freeform') return <FreeformArticleEditor initial={article} />
  return <Editor initial={article} />
}

function formFrom(article?: EditorArticle): DraftForm {
  const draft = article?.draft
  const meta = draft?.metadata
  return {attachmentRefs:draft?.attachmentRefs??[],title:draft?.title??'',descriptionDoc:draft?.descriptionDoc??fromLines([]),resolutionDoc:draft?.resolutionDoc??fromLines([]),
    productId:meta?.productId??'',moduleId:meta?.moduleId??'',version:meta?.appliedVersions??'',tagIds:meta?.tagIds??[],
    error:meta?.errorCodes.join('\n')??'',alternativePhrases:meta?.alternativePhrases.join('\n')??''}
}
function previewArticle(form:DraftForm,code:number) {
  const files=(section:string)=>form.attachmentRefs.filter(r=>r.section===section).map(r=>({
    src:"/api/v1/files/"+r.attachmentId+"/content",name:r.name??"Tệp đính kèm",caption:r.caption??"",
    kind:r.mime?.startsWith("image/")?"image" as const:"file" as const,
    thumbnailUrl:r.mime?.startsWith("image/")?"/api/v1/files/"+r.attachmentId+"/thumbnail":undefined
  }))
  const article=articleFromDraft(code,{...draftFromArticle(),...form,
    description:documentText(form.descriptionDoc),resolution:documentText(form.resolutionDoc)})
  return {...article,descriptionFiles:files("description"),resolutionFiles:files("resolution")}
}

function Editor({initial}: {initial?:EditorArticle}) {
  const remote = useDatabaseCatalog(true)
  const queryClient=useQueryClient()
  const location=useLocation()
  const returnTo=safeReturnTo(location.state?.from)
  const listPath=returnTo.startsWith('/admin/articles')?returnTo:'/admin/articles'
  const navigate = useNavigate()
  const [article,setArticle] = useState(initial)
  const [baseline,setBaseline] = useState(() => formFrom(initial))
  const [form,setForm] = useState(baseline)
  const attachmentUploads=useAttachmentUploads(initial&&article?.draft?article.code:undefined,file=>setForm(old=>{
    if(old.attachmentRefs.some(ref=>ref.attachmentId===file.id))return old
    const position=Math.max(-1,...old.attachmentRefs.filter(ref=>ref.section===file.section).map(ref=>ref.position))+1
    return {...old,attachmentRefs:[...old.attachmentRefs,{attachmentId:file.id,section:file.section,position,name:file.name,mime:file.mime,caption:null}]}
  }))
  const [preview,setPreview] = useState(Boolean(initial?.draft && location.state?.preview === true))
  const [reviewed,setReviewed] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [conflict,setConflict] = useState(false)
  const [showConflict,setShowConflict] = useState(false)
  const [server,setServer] = useState<EditorArticle>()
  const [confirm,setConfirm] = useState<'discard' | 'reload'>()
  const [savedNotice,setSavedNotice] = useState('')
  const pendingCreate = useRef<{key:string;title:string} | undefined>(undefined)
  const working = useRef(false)
  const dirty = form !== baseline || attachmentUploads.items.length>0
  const blocker = useBlocker(() => useWorkspace.getState().dirty)

  useEffect(() => { useWorkspace.getState().setDirty(dirty) },[dirty])
  useEffect(() => () => useWorkspace.getState().setDirty(false),[])
  useBeforeUnload(event => { if (dirty) { event.preventDefault(); event.returnValue = '' } })

  function adopt(value:EditorArticle,submitted?:DraftForm) {
    const saved = formFrom(value)
    setArticle(value)
    // Upload can finish while a save is in flight. Preserve refs added after that save's snapshot.
    setForm(current=>{
      if(!submitted)return saved
      const late=current.attachmentRefs.filter(ref=>!submitted.attachmentRefs.some(sent=>sent.attachmentId===ref.attachmentId)&&!saved.attachmentRefs.some(stored=>stored.attachmentId===ref.attachmentId))
      return late.length?{...saved,attachmentRefs:[...saved.attachmentRefs,...late]}:saved
    })
    setBaseline(saved); setConflict(false); setShowConflict(false); setServer(undefined)
    setConfirm(undefined)
    if(!submitted) {
      setPreview(false)
      setSavedNotice('')
      attachmentUploads.items.forEach(item=>attachmentUploads.remove(item.key))
      useWorkspace.getState().setDirty(false)
    }
  }

  function change<K extends keyof DraftForm>(field:K,value:DraftForm[K]) {
    setSavedNotice('')
    setForm(current => ({...current,[field]:value}))
  }

  async function act(action:'save'|'start'|'discard'|'reload') {
    if (working.current) return
    working.current = true
    setBusy(true); setError('')
    let target = article
    try {
      if (action === 'reload' && target) { adopt(await getDraftArticle(target.code)); return }
      if (action === 'discard' && target) {
        await discardDraft(target)
        useWorkspace.getState().setDirty(false)
        navigate(listPath)
        return
      }
      if (action === 'start' && target) { adopt(await startDraft(target)); return }
      if (action !== 'save') return
      if (!target) {
        pendingCreate.current ??= {key:crypto.randomUUID(),title:form.title.trim()}
        const request = pendingCreate.current
        target = await createDraftArticle(request.title,request.key)
        setArticle(target)
      }
      const saved = await saveDraft(target,form)
      void queryClient.invalidateQueries({predicate:query=>['admin-articles','article-detail','article-cover'].includes(String(query.queryKey[0]))})
      adopt(saved,form)
      setSavedNotice('Đã lưu nháp')
      if (!initial) {
        useWorkspace.getState().setDirty(false)
        navigate('/admin/articles/'+saved.code,{replace:true,state:{from:listPath,preview}})
      }
    } catch(reason) {
      setConfirm(undefined)
      if (reason instanceof DraftApiError && reason.code === 'concurrency_conflict' && target) {
        setConflict(true)
        setShowConflict(true)
        try { setServer(await getDraftArticle(target.code)) } catch { /* Có thể tải lại riêng khi cần. */ }
      } else {
        setError(showError(reason,'Chưa thể lưu thay đổi. Nội dung đang soạn vẫn ở đây.'))
      }
    } finally { working.current = false; setBusy(false) }
  }

  const rendered = previewArticle(form,article?.code??0)
  const titleError=reviewed&&!form.title.trim()?'Nhập tiêu đề trước khi xuất bản.':''
  const sectionError=(key:typeof sections[number][0])=>reviewed&&!documentText(form[key]).trim()?'Bổ sung nội dung có chữ trước khi xuất bản.':''
  return <div className="stack">
    <Link className="back-link" to={listPath}><ArrowLeft size={17} /> Về quản lý bài</Link>
    {blocker.state === 'blocked' && <Modal title="Nội dung chưa lưu" onClose={blocker.reset}>
      <p>Rời màn hình sẽ bỏ các thay đổi kể từ lần lưu gần nhất. Tệp chưa hoàn tất có thể cần chọn lại.</p>
      <div className="actions"><Button variant="outline" autoFocus onClick={blocker.reset}>Ở lại</Button>
        <Button onClick={() => { useWorkspace.getState().setDirty(false); blocker.proceed() }}>Rời trang</Button></div>
    </Modal>}
    <section className="panel stack compact">
      <h1>{preview ? 'Xem trước bản nháp' : article ? 'Soạn bài '+article.code : 'Tạo hướng dẫn'}</h1>
      {article && <p className="status-badge">{statusText[article.state]}{article.state === 'published' && article.draft ? ' · Có bản nháp' : ''}</p>}
      <p className="muted" role="status">{busy ? 'Đang xử lý…' : form!==baseline ? 'Có thay đổi chưa lưu'
        : attachmentUploads.items.length>0 ? 'Đã lưu nội dung; còn tệp chưa hoàn tất.'
        : savedNotice || (article?.draft ? 'Đã lưu nháp' : article ? 'Chưa có bản nháp' : 'Lưu nháp để nhận mã bài. Nội dung chỉ được lưu khi bạn bấm Lưu nháp.')}</p>
      {article?.state === 'published' && article.draft && <p className="notice">Bạn đang sửa bản nháp; người đọc vẫn xem bản đã xuất bản.</p>}
      {article?.state === 'published' && !article.draft && <p>Bài đang được công khai. Tạo bản nháp khi cần soạn bản sửa.</p>}
      {article?.state === 'archived' && <p className="notice">Bài đã ngừng áp dụng và không còn trong kết quả tra cứu thông thường. Vào lịch sử phiên bản để phục hồi thành nháp nếu cần.</p>}
      {conflict && <Button variant="outline" onClick={()=>setShowConflict(true)}>Xem xung đột bản nháp</Button>}
    </section>
    {conflict && showConflict && !confirm && <Modal title="Bản nháp đã thay đổi" onClose={()=>setShowConflict(false)}>
      <p>Nội dung bạn đang soạn vẫn ở đây. Đối chiếu bản đã lưu trước khi quyết định tải lại.</p>
      {server?.draft && <details><summary>Xem bản đã lưu</summary>
        <strong>{server.draft.title || 'Bài chưa có tiêu đề'}</strong>
        <ArticleBody article={previewArticle(formFrom(server),server.code)} />
      </details>}
      <div className="actions"><Button variant="outline" autoFocus onClick={()=>setShowConflict(false)}>Đóng để đối chiếu</Button>
        <Button onClick={() => setConfirm('reload')}>Tải lại bản đã lưu</Button></div>
    </Modal>}
    {error && <Modal title="Chưa thể lưu thay đổi" onClose={() => setError('')}>
      <p role="alert">{error}</p><p>Nội dung đang soạn vẫn được giữ. Đóng thông báo để kiểm tra hoặc thử lại.</p>
      <div className="actions"><Button autoFocus onClick={() => setError('')}>Đóng</Button></div>
    </Modal>}
    {confirm && <Modal title={confirm === 'discard' ? 'Hủy bản nháp?' : 'Bỏ thay đổi để tải lại?'} busy={busy} onClose={() => setConfirm(undefined)}>
      <p>{confirm === 'discard' ? 'Bản nháp và các thay đổi đang soạn sẽ bị bỏ. Bản đã xuất bản và lịch sử phiên bản vẫn được giữ.' : 'Nội dung đang soạn sẽ được thay bằng bản đã lưu trên hệ thống. Các thay đổi chưa lưu sẽ bị bỏ.'}</p>
      <div className="actions"><Button variant="outline" autoFocus disabled={busy} onClick={() => setConfirm(undefined)}>Quay lại</Button>
        <Button disabled={busy} onClick={() => void act(confirm)}>{confirm === 'discard' ? 'Xác nhận hủy nháp' : 'Xác nhận tải lại nháp'}</Button></div>
    </Modal>}
    {initial && !article?.draft ? <section className="panel stack compact">
      {article?.currentPublicSummary && <strong>{article.currentPublicSummary.title}</strong>}
      {article?.state === 'archived'
        ? <Link className="button button-outline" to={'/admin/articles/'+article.code+'/history'}>Chọn phiên bản để phục hồi</Link>
        : <Button disabled={busy} onClick={() => void act('start')}>Tạo bản nháp</Button>}
    </section> : <fieldset className="stack editor-fields" disabled={busy}>
      {preview ? <article className="panel detail stack">
        <ArticleSummary catalog={remote.catalog} article={rendered} /><ArticleBody article={rendered} />
        {form.attachmentRefs.map(ref=><p className="muted" key={ref.attachmentId}>{ref.name||'Tệp đính kèm'}: {baseline.attachmentRefs.some(saved=>saved.attachmentId===ref.attachmentId)?'Đã lưu vào bản nháp':'Đã tải, chưa lưu vào bản nháp'}</p>)}
        {attachmentUploads.items.length>0&&<section className="stack compact" aria-label="Tệp cần xử lý">
          <h2>Tệp chưa hoàn tất</h2><p>Hoàn tất hoặc chủ động bỏ các tệp dưới đây trước khi xuất bản.</p>
          <PrivateUpload uploads={attachmentUploads} section="description" disabled={busy} allowAdd={false}/>
          <PrivateUpload uploads={attachmentUploads} section="resolution" disabled={busy} allowAdd={false}/>
        </section>}
      </article> : <>
        <section className="panel stack compact">
          <label className="field">Tiêu đề<Input aria-invalid={!!titleError} aria-describedby={titleError?'article-title-error':undefined} maxLength={200} value={form.title} onChange={event => change('title',event.target.value)} /></label>
          {titleError&&<p id="article-title-error" className="field-error">{titleError}</p>}
        </section>
        {sections.map(([key,label]) => <section className="panel stack compact" key={key}>
          <h2>{label}</h2>

          {initial&&article?.draft ? <PrivateUpload uploads={attachmentUploads} section={key==='descriptionDoc'?'description':'resolution'} disabled={busy}>
          <RichEditor label={label} value={form[key]} error={sectionError(key)} disabled={busy} onChange={value => change(key,value)} />
          </PrivateUpload> : <>
            <RichEditor label={label} value={form[key]} error={sectionError(key)} disabled={busy} onChange={value=>change(key,value)} />
            <p className="muted">Lưu nháp lần đầu để cấp mã bài trước khi thêm ảnh hoặc tệp.</p>
            <div className="actions"><Button type="button" variant="outline" disabled={busy} onClick={() => void act('save')}>Lưu nháp để thêm ảnh/tệp</Button></div>
          </>}
          {sectionError(key)&&<p className="field-error">{sectionError(key)}</p>}
          {form.attachmentRefs.filter(r=>r.section===(key==="descriptionDoc"?"description":"resolution")).map(r=><div key={r.attachmentId} role="group" aria-label={'Tệp '+(r.name||'đính kèm')}>
            {/* Code cũ: <a href={"/api/v1/files/"+r.attachmentId+"/content"} target="_blank" rel="noreferrer">{r.name || r.caption || "Mở tệp"}</a> */}
            <PrivateAttachment file={{ src: '/api/v1/files/'+r.attachmentId+'/content', name: r.name || 'Tệp đính kèm', caption: r.caption || '', kind: r.mime?.startsWith('image/') ? 'image' : 'file' }} />
            <p className="muted" role="status">{baseline.attachmentRefs.some(saved=>saved.attachmentId===r.attachmentId)?'Đã lưu vào bản nháp':'Đã tải, chưa lưu vào bản nháp'}</p>
            <button type="button" aria-label={'Bỏ tệp '+(r.name||'đính kèm')} onClick={()=>setForm(old=>({...old,attachmentRefs:old.attachmentRefs.filter(x=>x!==r)}))}>Bỏ tệp</button></div>)}
        </section>)}
        {remote.catalog ? <MetadataFields draft={form} catalog={remote.catalog} change={change}
          changeProduct={productId=>setForm(current=>({...current,productId,moduleId:''}))} />
          : <State title={remote.error || 'Đang tải thông tin phân loại'}>
            {remote.error && <Button onClick={remote.reload}>Thử lại</Button>}</State>}
      </>}
      <section className="panel actions editor-actions" aria-label="Thao tác bản nháp">
        <Button disabled={conflict || !!confirm} onClick={() => void act('save')}><Save size={17} /> Lưu nháp</Button>
        <Button variant="outline" disabled={!!confirm || conflict} onClick={() => {setReviewed(true);setPreview(value => !value)}}><Eye size={17} /> {preview ? 'Quay lại soạn' : 'Xem trước'}</Button>
        {article?.draft && <Button variant="outline" disabled={conflict || !!confirm} onClick={() => setConfirm('discard')}>Hủy nháp</Button>}
      </section>
    </fieldset>}
    {article && <PublicationActions article={article} preview={preview} previewContent={form} dirty={form !== baseline} saving={busy} attachmentIssues={attachmentUploads.items.map(item=>item.file.name)} onArchived={value=>{adopt(value);setSavedNotice('Đã lưu trữ bài '+value.code)}} />}
  </div>
}
