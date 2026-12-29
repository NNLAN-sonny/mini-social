type Config = { url: string; key: string; serviceKey?: string; fileValidationMode?: string }
const limit = 20 * 1024 * 1024
function officeContainer(bytes: Uint8Array, kind: string) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let end = -1
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { end = i; break }
  }
  if (end < 0 || view.getUint16(end + 4, true) || view.getUint16(end + 6, true)) return false
  const entries = view.getUint16(end + 10, true)
  if (!entries || entries > 2000) return false
  let offset = view.getUint32(end + 16, true), expanded = 0
  const names = new Set<string>()
  for (let i = 0; i < entries; i++) {
    if (offset + 46 > end || view.getUint32(offset, true) !== 0x02014b50 || view.getUint16(offset + 8, true) & 1) return false
    const length = view.getUint16(offset + 28, true)
    if (offset + 46 + length > end) return false
    const name = new TextDecoder().decode(bytes.slice(offset + 46, offset + 46 + length))
    if (name.includes('..') || name.includes('\\') || name.startsWith('/') || /vbaProject|embeddings\/|activeX\//i.test(name)) return false
    names.add(name)
    expanded += view.getUint32(offset + 24, true)
    if (expanded > 100 * 1024 * 1024) return false
    offset += 46 + length + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true)
  }
  return names.has('[Content_Types].xml') && names.has('word/document.xml')
}
export function detectMime(name: string, bytes: Uint8Array): string | undefined {
  const ext = name.split('.').pop()?.toLowerCase()
  const begins = (...prefix: number[]) => prefix.every((n, i) => bytes[i] === n)
  if (ext === 'png' && bytes.length >= 45 && begins(137,80,78,71,13,10,26,10)) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const width = view.getUint32(16), height = view.getUint32(20)
    if (new TextDecoder().decode(bytes.slice(12,16)) === 'IHDR' && width > 0 && height > 0 && width * height <= 40000000 && new TextDecoder().decode(bytes.slice(-8,-4)) === 'IEND') return 'image/png'
  }
  if (['jpg','jpeg'].includes(ext ?? '') && bytes.length >= 10 && begins(255,216,255) && bytes.at(-2) === 255 && bytes.at(-1) === 217) return 'image/jpeg'
  if (ext === 'webp' && bytes.length >= 20 && new TextDecoder().decode(bytes.slice(0,4)) === 'RIFF' && new TextDecoder().decode(bytes.slice(8,12)) === 'WEBP' && ['VP8 ','VP8L','VP8X'].includes(new TextDecoder().decode(bytes.slice(12,16)))) return 'image/webp'
  if (ext === 'pdf' && new TextDecoder().decode(bytes.slice(0,5)) === '%PDF-' && new TextDecoder().decode(bytes.slice(-1024)).includes('%%EOF')) return 'application/pdf'
  if (ext === 'txt' && !bytes.includes(0)) {
    try { new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { return undefined }
    return 'text/plain'
  }
  if (ext === 'docx' && begins(80,75,3,4) && officeContainer(bytes,ext)) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  return undefined
}
export async function fileAction(req: Request, path: string, config: Config, request: typeof fetch): Promise<Response> {
  const problem = (status: number, code: string) => Response.json({ status, code, title: code }, { status })
  if (!config.serviceKey) return problem(503,'storage_admin_not_configured')
  const authorization = req.headers.get('authorization') ?? ''
  const base = config.url.replace(/\/$/,'')
  const userHeaders = { apikey: config.key, Authorization: authorization, 'Content-Type': 'application/json' }
  const verified = await request(base+'/auth/v1/user',{headers:userHeaders,signal:AbortSignal.timeout(15000)})
  if (!verified.ok) return problem(verified.status>=500?503:401,'session_invalid')
  const actor = await verified.json() as {id:string}
  const me = await request(base+'/rest/v1/rpc/mini_social_api',{method:'POST',headers:userHeaders,body:JSON.stringify({p_method:'GET',p_path:'auth/me'}),signal:AbortSignal.timeout(15000)})
  if (!me.ok) return problem(me.status>=500?503:401,'session_invalid')
  const current = await me.json() as {status:number;body:{role:string;mustChangePassword:boolean}}
  if (current.status!==200 || current.body.mustChangePassword) return problem(403,'password_change_required')
  const isAdmin = path.startsWith('admin/')
  if (isAdmin && current.body.role!=='Admin') return problem(403,'access_denied')
  const serviceHeaders = {apikey:config.serviceKey,Authorization:'Bearer '+config.serviceKey,'Content-Type':'application/json'}
  const question = path === 'questions/uploads' || path.startsWith('questions/uploads/')
  const metadata = async (action:string,body:Record<string,unknown>) => request(base+'/rest/v1/rpc/mini_social_file_action',{method:'POST',headers:serviceHeaders,body:JSON.stringify({p_actor:actor.id,p_action:action,p_body:question ? {...body,question:true} : body}),signal:AbortSignal.timeout(15000)})
  const sanitized = async (raw:Response) => {
    if (!raw.ok) {
      const error = await raw.json().catch(()=>({})) as {code?:string;message?:string}
      const status = ({PT401:401,PT403:403,PT404:404,PT409:409,PT422:422} as Record<string,number>)[error.code??'']??503
      return problem(status,status===503?'storage_metadata_unavailable':error.message??'request_failed')
    }
    const data=await raw.json() as Record<string,unknown>
    delete data.storageKey
    return Response.json(data)
  }
  const upload=/^admin\/articles\/([1-9][0-9]*)\/attachments$/.exec(path)
  const adminFile=/^admin\/articles\/([1-9][0-9]*)\/attachments\/([0-9a-f-]+)$/.exec(path)
  const download=/^files\/([0-9a-f-]+)\/(content|thumbnail)$/.exec(path)
  if((upload || path==='questions/uploads') && req.method==='POST') {
    if(Number(req.headers.get('content-length'))>limit+65536) return problem(413,'file_too_large')
    // Bound multipart bytes before parsing, including clients without Content-Length.
    const reader=req.body?.getReader(); const chunks:Uint8Array[]=[]; let size=0
    if(reader) while(true){const item=await reader.read();if(item.done)break;size+=item.value.byteLength;if(size>limit+65536){await reader.cancel();return problem(413,'file_too_large')}chunks.push(item.value)}
    const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
    let form:FormData
    try {form=await new Response(bytes,{headers:{'Content-Type':req.headers.get('content-type')??''}}).formData()} catch{return problem(400,'invalid_multipart')}
    const file=form.get('file')
    if(!(file instanceof File)||form.getAll('file').length!==1) return problem(422,'file_required')
    if(!file.size||file.size>limit) return problem(413,'file_too_large')
    const content=new Uint8Array(await file.arrayBuffer());const name=file.name.replace(/[\x00-\x1f\x7f\\/]/g,'_').slice(0,200)
    const mime=detectMime(name,content)
    if(!mime)return problem(415,'file_type_not_supported')
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',content)),b=>b.toString(16).padStart(2,'0')).join('')
    const created=await metadata(question?'question_create':'create',{...(upload ? {code:Number(upload[1])} : {}),name,mime,size:file.size,sha256:digest})
    if(!created.ok)return sanitized(created)
    const data=await created.json() as {id:string;storageKey:string}
    const stored=await request(base+'/storage/v1/object/mini-social-private/'+data.storageKey,{method:'POST',headers:{...serviceHeaders,'Content-Type':mime,'x-upsert':'false'},body:content,signal:AbortSignal.timeout(120000)})
    if(!stored.ok){await metadata('failed',{id:data.id});return problem(503,'storage_unavailable')}
    const marked=await metadata('uploaded',{id:data.id,demoValidation:config.fileValidationMode==='demo'})
    if(!marked.ok)return sanitized(marked)
    const status=await sanitized(marked)
    return Response.json(await status.json(),{status:202})
  }
  const questionFile=/^questions\/uploads\/([0-9a-f-]+)$/.exec(path)
  const target=adminFile ? {code:Number(adminFile[1]),id:adminFile[2]} : questionFile ? {id:questionFile[1]} : null
  if(target && req.method==='GET')return sanitized(await metadata('status',target))
  if(target && req.method==='DELETE') {
    let body:Record<string,unknown>;try{body=await req.json()}catch{return problem(400,'invalid_json')}
    const prepared=await metadata('delete',{...target,rowVersion:body.rowVersion})
    if(!prepared.ok)return sanitized(prepared)
    const data=await prepared.json() as {storageKey:string}
    const removed=await request(base+'/storage/v1/object/mini-social-private',{method:'DELETE',headers:serviceHeaders,body:JSON.stringify({prefixes:[data.storageKey]}),signal:AbortSignal.timeout(15000)})
    if(!removed.ok)return problem(503,'storage_delete_pending')
    const finalized=await metadata('deleted',{id:target.id})
    return finalized.ok?new Response(null,{status:204}):sanitized(finalized)
  }
  if(download && req.method==='GET') {
    const checked=await metadata('download',{id:download[1],thumbnail:download[2]==='thumbnail'})
    if(!checked.ok)return sanitized(checked)
    const data=await checked.json() as {storageKey:string;mime:string;originalName:string}
    const blob=await request(base+'/storage/v1/object/authenticated/mini-social-private/'+data.storageKey,{headers:serviceHeaders,signal:AbortSignal.timeout(15000)})
    if(!blob.ok)return problem(503,'storage_unavailable')
    const inline=data.mime.startsWith('image/')
    return new Response(blob.body,{headers:{'Content-Type':data.mime,'X-Content-Type-Options':'nosniff','Content-Disposition':(inline?'inline':'attachment')+"; filename*=UTF-8''"+encodeURIComponent(data.originalName),'Cache-Control':'private, no-store'}})
  }
  return problem(404,'not_found')
}
