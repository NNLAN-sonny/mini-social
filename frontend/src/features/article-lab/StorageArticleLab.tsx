import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useBeforeUnload, useBlocker, useLocation, useNavigate, useParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/shared/Modal'
import { PrivateAttachment } from '@/components/shared/PrivateAttachment'
import { documentText, fromLines, type RichDocument } from '@/components/shared/richText'
import { QuestionLinkManager } from '@/features/questions/QuestionLinks'
import { classifyIssueDraft, createDraftArticle, discardDraft, startDraft, convertLegacyDraft, DraftApiError, getDraftArticle, saveFreeformDraft, type AttachmentRef, type EditorArticle, type FreeformMetadata } from '@/features/authoring/draft-api'
import { normalizeEditorFiles, useAttachmentUploads } from '@/features/authoring/attachment-uploads'
import { LabRichEditor } from './LabRichEditor'
import { FreeformContent } from '@/components/shared/FreeformContent'
import { ArticleSummary } from '@/components/shared/ArticleContent'
import { PublicationActions } from '@/features/authoring/DatabasePublication'
import { MetadataFields } from '@/features/catalog/MetadataFields'
import { useDatabaseCatalog } from '@/features/catalog/catalog-api'
import { useQueryClient } from '@tanstack/react-query'
import { refreshArticleQueries } from '@/features/authoring/article-cache'
import { safeReturnTo, useIdentity } from '@/features/identity/identity'
import { useWorkspace } from '@/features/authoring/workspace'
import { listLabArticles } from './storage'
import { prepareLocalImport } from './import-local'
import { createDraftGate } from './ensure-draft'
import { hasInlineUpload, inlineImageIds, resolveInlineUpload, type InlineUpload } from './storage-document'
import { ArticleTypeField } from '@/features/authoring/article-types'
import { X } from 'lucide-react'

type WaitingFile = { key:string; file:File; inlineKey?:string; failed?:boolean }
type Form = { title: string; doc: RichDocument; refs: AttachmentRef[]; meta:FreeformMetadata }
const empty = (): Form => ({title:'',doc:fromLines([]),refs:[],meta:{articleType:'',productId:'',moduleId:'',tagIds:[],error:'',alternativePhrases:'',version:''}})
function formFrom(article: EditorArticle): Form {
  if (article.draft?.articleFormat !== 'freeform' || article.draft.richTextVersion !== 2 || !article.draft.contentDoc) {
    throw new Error('Mã bài này chưa có bản nháp tự do. Hãy mở một bài tự do đang có bản nháp.')
  }
  return {title:article.draft.title,doc:article.draft.contentDoc,refs:article.draft.attachmentRefs,meta:{articleType:article.draft.metadata.articleType??'',productId:article.draft.metadata.productId??'',moduleId:article.draft.metadata.moduleId??'',tagIds:article.draft.metadata.tagIds,error:article.draft.metadata.errorCodes.join('\n'),alternativePhrases:article.draft.metadata.alternativePhrases.join('\n'),version:article.draft.metadata.appliedVersions??''}}
}
function message(error: unknown) {
  if (error instanceof DraftApiError && error.code === 'unlink_questions_first') return 'Hãy bỏ các liên kết câu hỏi trước khi đổi loại bài viết.'
  if (error instanceof DraftApiError && error.code === 'invalid_article_type') return 'Loại bài viết không hợp lệ hoặc đã ngừng sử dụng. Hãy chọn một loại đang sử dụng trong danh mục.'
  if (error instanceof DraftApiError && error.code === 'concurrency_conflict') return 'Bản nháp đã được sửa ở nơi khác. Nội dung ở đây vẫn được giữ; tải lại bản đã lưu để tiếp tục.'
  if (error instanceof DraftApiError && error.code === 'attachment_quota') return 'Bài đã vượt giới hạn 20 tệp hoặc tổng 100 MiB. Bỏ bớt tệp rồi lưu lại.'
  if (error instanceof DraftApiError && error.code === 'invalid_image_reference') return 'Ảnh chưa có tham chiếu hợp lệ. Bỏ ảnh đó và chọn hoặc dán lại để tải lên.'
  if (error instanceof DraftApiError && ['invalid_document','invalid_content'].includes(error.code)) return 'Nội dung chưa lưu được do định dạng không được hỗ trợ. Nội dung đang soạn vẫn được giữ.'
  return error instanceof Error ? error.message : 'Chưa thể xử lý bài. Vui lòng thử lại.'
}

export function StorageArticleLab() {
  const {code} = useParams()
  return <Navigate to={code ? '/admin/articles/'+code : '/admin/articles/new?format=freeform'} replace />
}

export function FreeformArticleEditor({initial}:{initial?:EditorArticle}) {
  const code=initial ? String(initial.code) : undefined
  const catalog=useDatabaseCatalog(true)
  const client=useQueryClient()
  const location=useLocation()
  const from=safeReturnTo(location.state?.from)
  const listPath=from.startsWith('/admin/articles')?from:'/admin/articles'
  const ownerId=useIdentity(state=>state.remoteUser?.id)
  const importId=new URLSearchParams(location.search).get('import')
  const refresh=()=>refreshArticleQueries(client)
  const navigate = useNavigate()
  const [article,setArticle] = useState<EditorArticle|undefined>(initial)
  const [form,setForm] = useState<Form>(()=>initial?.draft?.articleFormat==='freeform' ? formFrom(initial) : empty())
  const [busy,setBusy] = useState(false)
  const [dirty,setDirty] = useState(false)
  const [preview,setPreview] = useState(Boolean(location.state?.preview))
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')
  const [discardConfirm,setDiscardConfirm] = useState(false)
  const [publicationBusy,setPublicationBusy] = useState(false)
  const [reloadConfirm,setReloadConfirm] = useState(false)
  const [loadAttempt,setLoadAttempt] = useState(0)
  const articleRef = useRef<EditorArticle | undefined>(initial)
  const formRef = useRef(form)
  formRef.current=form
  // Keep removed inline refs available to undo, but never save refs for removed images.
  const inlineRefs=useRef(new Set<string>())
  inlineImageIds(form.doc).forEach(id=>inlineRefs.current.add(id))
  const visibleRefs=form.refs.filter(ref=>!inlineImageIds(form.doc).has(ref.attachmentId)&&!inlineRefs.current.has(ref.attachmentId))
  const cleanNavigation = useRef(false)
  const started = useRef(false)
  const [creating,setCreating] = useState(false)
  const [waiting,setWaiting] = useState<WaitingFile[]>([])
  const waitingRef = useRef<WaitingFile[]>([])
  const [draftGate] = useState(() => createDraftGate(crypto.randomUUID(),async id => {
    // A fixed request body keeps retries idempotent while the user continues typing.
    const value = await createDraftArticle('',id,'freeform',id)
    formFrom(value)
    if (value.articleId!==id) throw new Error('Dịch vụ chưa hỗ trợ tạo nháp theo phiên soạn này. Nội dung của bạn vẫn được giữ.')
    return value
  }))
  const mounted = useRef(true)
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false}},[])
  const working = useRef(false)
  const pending = useRef(new Map<string,string>())
  const insertFilesRef=useRef<((files:File[])=>void)|null>(null)
  const uploads = useAttachmentUploads(article?.code, file => {
    const inlineKey = pending.current.get(file.key)
    pending.current.delete(file.key)
    setForm(current => {
      // If an inline block was removed during upload, keep the ready file visible as an attachment.
      const refs = current.refs.some(ref => ref.attachmentId === file.id) ? current.refs : [...current.refs,{
        attachmentId:file.id,name:file.name,mime:file.mime,byteSize:file.size,section:file.section,
        position:Math.max(-1,...current.refs.map(ref => ref.position))+1,caption:null,
      }]
      return {...current,refs,doc:inlineKey ? resolveInlineUpload(current.doc,inlineKey,{id:file.id,name:file.name,mime:file.mime}) : current.doc}
    })
    setDirty(true); setNotice('')
  })
  const mutationBusy=busy||publicationBusy
  const unresolved = waiting.length>0 || uploads.items.length > 0 || hasInlineUpload(form.doc)
  useEffect(()=>{useWorkspace.getState().setDirty(dirty||unresolved||creating)},[dirty,unresolved,creating])
  useEffect(()=>()=>useWorkspace.getState().setDirty(false),[])
  const blocker = useBlocker(() => !cleanNavigation.current && (dirty || uploads.items.length>0 || waiting.length>0 || creating))
  useBeforeUnload(event => { if (dirty || uploads.items.length || waiting.length || creating) event.preventDefault() })

  useEffect(() => {
    if (!code || loadAttempt===0) return
    if (!/^[1-9][0-9]*$/.test(code)) {setError('Mã bài không hợp lệ.');return}
    const controller = new AbortController()
    setBusy(true); setError('')
    void getDraftArticle(Number(code),controller.signal).then(value => {
      if (controller.signal.aborted) return
      const next = value.draft?.articleFormat==='freeform' ? formFrom(value) : empty()
      articleRef.current=value; setArticle(value); setForm(next); setDirty(false); setNotice('')
    }).catch(reason => {if (!controller.signal.aborted) setError(message(reason))})
      .finally(() => {if (!controller.signal.aborted) setBusy(false)})
    return () => controller.abort()
  },[code,loadAttempt])

  useEffect(()=>{
    if(code||!importId||!ownerId)return
    let cancelled=false
    setBusy(true);setError('')
    void listLabArticles(ownerId).then(items=>{
      if(cancelled)return
      const local=items.find(item=>item.id===importId)
      if(!local)throw new Error('Không tìm thấy bài thử của tài khoản này trên trình duyệt.')
      const prepared=prepareLocalImport(local)
      const next={...empty(),title:prepared.title,doc:prepared.doc}
      formRef.current=next;setForm(next);setDirty(true);started.current=true
      if(prepared.uploads.length)add(prepared.uploads.map(item=>item.file),prepared.uploads)
      else void ensureAndFlush()
      setNotice('Đã sao chép bài thử vào phiên soạn. Lưu nháp sau khi các tệp tải xong; bản cục bộ vẫn được giữ.')
    }).catch(reason=>{if(!cancelled)setError(message(reason))})
      .finally(()=>{if(!cancelled)setBusy(false)})
    return()=>{cancelled=true}
  },[code,importId,ownerId])

  function add(files:File[], inline?:InlineUpload[]) {
    if (!files.length) return
    started.current=true
    const knownCount = new Set(form.refs.map(ref => ref.attachmentId)).size + uploads.items.length + waitingRef.current.length
    const queuedBytes = uploads.items.reduce((sum,item)=>sum+item.file.size,0) + form.refs.reduce((sum,ref)=>sum+(ref.byteSize ?? 0),0) + waitingRef.current.reduce((sum,item)=>sum+item.file.size,0)
    const tooMany = knownCount + files.length > 20 || queuedBytes + files.reduce((sum,file)=>sum+file.size,0)>100*1024*1024
    if (tooMany) {
      setError('Tối đa 20 tệp và 100 MiB mỗi bài. Bỏ bớt tệp rồi thử lại.')
      if (inline) setForm(current => ({...current,doc:inline.reduce((doc,item)=>resolveInlineUpload(doc,item.uploadKey),current.doc)}))
      return
    }
    const normalized = normalizeEditorFiles(files)
    updateWaiting([...waitingRef.current,...normalized.map((file,index)=>({key:crypto.randomUUID(),file,inlineKey:inline?.[index].uploadKey}))])
    setDirty(true); setNotice('')
    void ensureAndFlush()

  }
  function removeUpload(key:string) {
    const inlineKey = pending.current.get(key)
    pending.current.delete(key); uploads.remove(key)
    if (inlineKey) setForm(current => ({...current,doc:resolveInlineUpload(current.doc,inlineKey)}))
  }
  function updateWaiting(items:WaitingFile[]) {waitingRef.current=items;setWaiting(items)}
  async function ensureDraft() {
    if (articleRef.current) return articleRef.current
    setCreating(true)
    try {
      const value = await draftGate.ensure()
      if (!mounted.current) throw new Error('Phiên soạn đã đóng.')
      articleRef.current=value;setArticle(value)
      return value
    } finally {if (mounted.current) setCreating(false)}
  }
  async function ensureAndFlush() {
    setError('')
    try {
      const target = await ensureDraft()
      if (!mounted.current) return
      const queued=waitingRef.current
      updateWaiting([])
      const keys=uploads.add(queued.map(item=>item.file),'description',target.code)
      keys.forEach((key,index)=>{const inlineKey=queued[index].inlineKey;if(inlineKey)pending.current.set(key,inlineKey)})
    } catch(reason) {
      if (!mounted.current) return
      updateWaiting(waitingRef.current.map(item=>({...item,failed:true})))
      setError(message(reason))
    }
  }
  function edited() {
    started.current=true
    setDirty(true);setNotice('')
    // Do not retry a failed creation on every keystroke; expose an explicit retry.
    if (!articleRef.current && draftGate.state==='idle') void ensureAndFlush()
  }
  function removeWaiting(key:string) {
    const item=waitingRef.current.find(row=>row.key===key)
    updateWaiting(waitingRef.current.filter(row=>row.key!==key))
    if (item?.inlineKey) setForm(current=>({...current,doc:resolveInlineUpload(current.doc,item.inlineKey!)}))
  }
  async function save() {
    if (working.current || unresolved || !dirty || (!articleRef.current && !started.current)) return
    working.current=true;setBusy(true);setError('')
    try {
      const target = await ensureDraft()
      if (!mounted.current) return
      const current=formRef.current
      const present=inlineImageIds(current.doc)
      const refs=current.refs.filter(ref=>!inlineRefs.current.has(ref.attachmentId)||present.has(ref.attachmentId))
      const saved = await saveFreeformDraft(target,current.title,current.doc,refs,current.meta)
      if (!mounted.current) return
      articleRef.current=saved
      setForm(formFrom(saved));setArticle(saved);setDirty(false);setNotice('Đã lưu nội dung và tham chiếu tệp lên máy chủ.')
      await refresh()
      if (!code) {cleanNavigation.current=true;useWorkspace.getState().setDirty(false);navigate('/admin/articles/'+saved.code,{replace:true,state:{preview,from:listPath}})}
    } catch(reason) {if(mounted.current)setError(message(reason))}
    finally {working.current=false;if(mounted.current)setBusy(false)}
  }

  async function prepareLinks() {
    const target=await ensureDraft()
    if (target.currentPublicSummary || target.draft?.metadata.articleType==='issue') return target.code
    try {
      const saved=await classifyIssueDraft(target)
      articleRef.current=saved
      setArticle(saved)
      void refresh()
      return saved.code
    } catch(reason) {
      throw new Error(message(reason))
    }
  }

  async function beginRevision() {
    if (!article || working.current) return
    working.current=true;setBusy(true);setError('')
    try {const value=await (article.draft ? convertLegacyDraft(article) : startDraft(article));articleRef.current=value;setArticle(value);setForm(formFrom(value));setDirty(false);await refresh()}
    catch(reason){setError(message(reason))}finally{working.current=false;setBusy(false)}
  }
  async function discard() {
    if (!article || working.current) return
    working.current=true;setBusy(true);setError('')
    try {await discardDraft(article);await refresh();cleanNavigation.current=true;useWorkspace.getState().setDirty(false);navigate(listPath)}
    catch(reason){setError(message(reason))}finally{working.current=false;setBusy(false);setDiscardConfirm(false)}
  }
  return <div className="stack article-lab">
    <Link className="back-link" to={listPath}>Về quản lý bài</Link>
    <section className="panel stack compact">
      <h1>Bài viết{article ? ` · ${article.code}` : ''}</h1>
      <p className="muted">Ảnh và tệp được tải lên kho riêng tư. Lưu nháp để giữ nội dung và gắn các tệp đã tải vào bài.</p>
      {error && <p role="alert" className="field-error">{error}</p>}
      {notice && <p role="status" className="notice">{notice}</p>}
      {busy && <p role="status">Đang xử lý…</p>}
      {creating && <p role="status">Đang chuẩn bị bản nháp. Bạn có thể tiếp tục viết.</p>}
      {error && dirty && !article && <Button variant="outline" disabled={creating} onClick={()=>void ensureAndFlush()}>Thử lại kết nối bản nháp</Button>}
      {article && <p className="status-badge">{article.state==='published'?'Đã xuất bản':article.state==='archived'?'Đã lưu trữ':'Bản nháp'}{article.state==='published'&&article.draft?' · Có bản nháp':''}</p>}
      {article?.state==='published'&&article.draft && <p className="notice">Bạn đang sửa bản nháp; người đọc vẫn xem bản đã xuất bản.</p>}
    </section>
    {(article?.currentPublicSummary?.articleType==='issue' ||
      (!article?.currentPublicSummary && (form.meta.articleType==='issue' || article?.draft?.metadata.articleType==='issue'))) &&
      <QuestionLinkManager code={article?.code} disabled={mutationBusy||creating} prepare={prepareLinks}
        published={article?.state==='published'}
        needsType={!article?.currentPublicSummary && article?.draft?.metadata.articleType!=='issue'}
        changingType={Boolean(article?.draft?.articleFormat==='freeform' && form.meta.articleType!=='issue')}/>}
    {article?.currentPublicSummary && article.currentPublicSummary.articleType!=='issue' && form.meta.articleType==='issue' &&
      <p className="notice">Có thể liên kết câu hỏi sau khi xuất bản phiên bản Báo lỗi đầu tiên của bài này.</p>}
    {article && (!article.draft || article.draft.articleFormat!=='freeform') ? <section className="panel stack compact">
      <h2>{article.currentPublicSummary?.title}</h2>
      {article.draft ? <><p>Chuyển nháp cũ sang vùng soạn chung, giữ nội dung và tệp hiện có.</p><Button disabled={mutationBusy} onClick={()=>void beginRevision()}>Mở để chỉnh sửa</Button></> : article.state==='archived' ? <Link className="button button-outline" to={'/admin/articles/'+article.code+'/history'}>Chọn phiên bản để phục hồi</Link>
        : <Button disabled={mutationBusy} onClick={()=>void beginRevision()}>Soạn bản sửa</Button>}
    </section> : <fieldset className="panel stack editor-fields" disabled={mutationBusy}>
      <p role="status" className="muted">{dirty ? 'Có thay đổi chưa lưu' : article ? 'Đã lưu nháp' : 'Bắt đầu viết hoặc chọn tệp để tạo bản nháp'}</p>
      <label className="field">Tiêu đề<Input maxLength={200} value={form.title} onChange={event=>{const title=event.target.value;setForm(current=>({...current,title}));if(title.trim())edited();else setDirty(true)}} /></label>
      {!preview && <ArticleTypeField value={form.meta.articleType??''} onChange={articleType=>{setForm(current=>({...current,meta:{...current.meta,articleType}}));setDirty(true);started.current=true}} />}
      <div hidden={preview}>
        <LabRichEditor insertFilesRef={insertFilesRef} disabled={mutationBusy} value={form.doc} onChange={doc=>{setForm(current=>({...current,doc}));if(documentText(doc).trim())edited();else setDirty(true)}} onUploadImages={items=>add(items.map(item=>item.file),items)} />
      </div>
      {preview && <article className="stack article-lab-preview-panel">
        <ArticleSummary catalog={catalog.catalog} article={{code:article?.code??0,state:'draft',title:form.title,description:'',steps:[],published:'',...form.meta}} />
        <FreeformContent document={form.doc} files={form.refs.filter(ref=>!inlineRefs.current.has(ref.attachmentId)||inlineImageIds(form.doc).has(ref.attachmentId)).map(ref=>({src:`/api/v1/files/${ref.attachmentId}/content`,name:ref.name||'Tệp đính kèm',caption:ref.caption??'',kind:ref.mime?.startsWith('image/')?'image':'file'}))} />
      </article>}
    <section style={preview?{display:'none'}:undefined} className="stack compact" aria-label="Ảnh và tệp trên máy chủ">
        <h2>Ảnh và tệp đính kèm</h2>
        <div className="article-lab-dropzone" onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();if (!mutationBusy) insertFilesRef.current?.(Array.from(event.dataTransfer.files))}}
          onPaste={event=>{if (!mutationBusy && event.clipboardData.files.length) {event.preventDefault();insertFilesRef.current?.(Array.from(event.clipboardData.files))}}}>
          <label className="field">Chọn tệp để chèn vào nội dung<input type="file" multiple accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp" onChange={event=>{insertFilesRef.current?.(Array.from(event.target.files ?? []));event.target.value=''}} /></label>
          <p className="muted">PDF, DOCX, TXT, PNG, JPEG, WebP · 20 MiB/tệp · tối đa 20 tệp, tổng 100 MiB.</p>
        </div>
        {waiting.map(item=><div key={item.key} className="upload-row stack compact" role="group" aria-label={'Tệp '+item.file.name}>
          <strong>{item.file.name}</strong><p role="status">{item.failed?'Chưa tạo được nháp. Tệp vẫn được giữ để thử lại.':'Đang chờ bản nháp để tải tệp…'}</p>
          <div className="actions">{item.failed && <Button variant="outline" disabled={creating} onClick={()=>void ensureAndFlush()}>Thử lại</Button>}
            <Button variant="ghost" onClick={()=>removeWaiting(item.key)}>Bỏ tệp</Button></div>
        </div>)}
        {uploads.items.map(item=><div key={item.key} className="upload-row stack compact" role="group" aria-label={'Tệp '+item.file.name}>
          <strong>{item.file.name}</strong><p role="status">{item.message || (item.state==='uploading' ? 'Đang tải…' : item.state==='checking' ? 'Đang kiểm tra…' : 'Đang xử lý…')}</p>
          <div className="actions">
            {(item.state==='error'||item.state==='processing') && <Button variant="outline" onClick={()=>uploads.retry(item.key)}>{item.attachmentId ? 'Kiểm tra lại' : 'Thử lại'}</Button>}
            <Button variant="ghost" onClick={()=>removeUpload(item.key)}>Bỏ tệp</Button>
          </div>
        </div>)}
        {visibleRefs.map(ref=><div className="article-lab-attachment lab-file-card" key={ref.attachmentId}>
          <PrivateAttachment file={{src:`/api/v1/files/${ref.attachmentId}/content`,name:ref.name || 'Tệp đính kèm',caption:'',kind:ref.mime?.startsWith('image/') ? 'image' : 'file'}} />
          <Button variant="ghost" aria-label={'Gỡ tệp '+(ref.name||'đính kèm')} title="Gỡ tệp" onClick={()=>{setForm(current=>({...current,refs:current.refs.filter(item=>item.attachmentId!==ref.attachmentId),doc:removeImage(current.doc,ref.attachmentId)}));setDirty(true)}}><X size={17}/></Button>
        </div>)}
        {!visibleRefs.length && !uploads.items.length && !waiting.length && <p className="muted">Chưa có tệp đính kèm riêng.</p>}
      </section>
      {!preview && (catalog.catalog ? <MetadataFields catalog={catalog.catalog} draft={form.meta}
        change={(key,value)=>{setForm(current=>({...current,meta:{...current.meta,[key]:value}}));setDirty(true)}}
        changeProduct={productId=>{setForm(current=>({...current,meta:{...current.meta,productId,moduleId:''}}));setDirty(true)}} />
        : <p role="status">{catalog.error||'Đang tải thông tin phân loại…'}{catalog.error&&<Button variant="outline" onClick={()=>void catalog.reload()}>Thử lại</Button>}</p>)}
      {unresolved && <p className="notice">Hoàn tất hoặc bỏ các tệp chưa tải xong trước khi lưu nháp.</p>}
      <div className="actions"><Button disabled={!dirty || unresolved || creating || (!article && !started.current)} onClick={()=>void save()}>Lưu nháp</Button>
        <Button variant="outline" onClick={()=>setPreview(value=>!value)}>{preview?'Quay lại soạn':'Xem trước'}</Button>
        {article?.draft && <Button variant="outline" onClick={()=>setDiscardConfirm(true)}>Hủy nháp</Button>}
        {article && <Button variant="ghost" onClick={()=>setReloadConfirm(true)}>Tải lại bản đã lưu</Button>}
      </div>
    </fieldset>}
    {article && (!article.draft || article.draft.articleFormat==='freeform') && <PublicationActions article={article} preview={preview} dirty={dirty} saving={busy||creating}
      attachmentIssues={[...waiting.map(item=>item.file.name),...uploads.items.map(item=>item.file.name),...(hasInlineUpload(form.doc)?['Ảnh chưa hoàn tất']:[])]}
      previewContent={{title:form.title,articleFormat:'freeform',contentDoc:form.doc,descriptionDoc:fromLines([]),resolutionDoc:fromLines([])}}
      onBusyChange={setPublicationBusy} onArchived={value=>{articleRef.current=value;setArticle(value);setDirty(false);if(value.draft)setForm(formFrom(value));void refresh()}} />}
    {discardConfirm && <Modal title="Hủy bản nháp?" busy={busy} onClose={()=>setDiscardConfirm(false)}>
      <p>Bản nháp và nội dung đang soạn sẽ bị bỏ. Bản đã xuất bản và lịch sử vẫn được giữ.</p>
      <div className="actions"><Button variant="outline" disabled={busy} onClick={()=>setDiscardConfirm(false)}>Giữ lại</Button><Button disabled={busy} onClick={()=>void discard()}>Xác nhận hủy nháp</Button></div>
    </Modal>}
    {reloadConfirm && <Modal title="Tải lại bản đã lưu?" onClose={()=>setReloadConfirm(false)}>
      <p>Nội dung chưa lưu sẽ bị thay thế. Tệp đã tải lên nhưng chưa lưu tham chiếu sẽ không nằm trong bản được tải lại.</p>
      <div className="actions"><Button variant="outline" onClick={()=>setReloadConfirm(false)}>Giữ lại</Button><Button onClick={()=>{
        uploads.items.forEach(item=>removeUpload(item.key));waitingRef.current.forEach(item=>removeWaiting(item.key));pending.current.clear();setReloadConfirm(false);
        if (!code && article) {cleanNavigation.current=true;navigate('/admin/articles/'+article.code,{replace:true})}
        else setLoadAttempt(value=>value+1)
      }}>Tải lại</Button></div>
    </Modal>}
    {blocker.state==='blocked' && <Modal title="Rời bản nháp chưa lưu?" onClose={blocker.reset}>
      <p>Thay đổi chưa lưu và tệp đang tải sẽ bị bỏ. Các tệp tải xong chỉ được gắn vào bài sau khi lưu nháp.</p>
      <div className="actions"><Button variant="outline" onClick={blocker.reset}>Ở lại</Button><Button onClick={()=>blocker.proceed()}>Rời trang</Button></div>
    </Modal>}
  </div>
}

function removeImage(node:RichDocument,id:string):RichDocument {
  return {...node,content:node.content?.filter(child=>!['labImage','labFile'].includes(child.type??'')||child.attrs?.attachmentId!==id).map(child=>removeImage(child,id))}
}
