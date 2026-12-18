import { useEffect, useRef, useState, type ReactNode } from 'react'
import { apiRequest } from '@/features/identity/auth-api'

export function PrivateUpload({code,onReady,onBusy,children}:{children:ReactNode;code:number;onReady:(id:string,name:string,mime:string)=>void;onBusy:(busy:boolean)=>void}) {
  const active = useRef<AbortController | null>(null)
  const [message,setMessage] = useState('')
  const [retry,setRetry] = useState<File>()
  const [busy,setBusy] = useState(false)
  useEffect(()=>()=>{active.current?.abort()},[])
  async function upload(file:File) {
    if(active.current) return
    const controller = new AbortController()
    active.current = controller
    const signal = controller.signal
    setBusy(true); if(!retry)onBusy(true); setRetry(undefined); setMessage('Đang tải '+file.name)
    try {
      const path='admin/articles/'+code+'/attachments'
      const token=await (await apiRequest('auth/csrf',{signal})).json()
      const body=new FormData()
      body.append('file',file)
      const sent=await new Promise<XMLHttpRequest>((resolve,reject)=>{
        const xhr=new XMLHttpRequest()
        xhr.open('POST','/api/v1/'+path)
        xhr.setRequestHeader(token.headerName,token.token)
        xhr.timeout=120000
        const abort=()=>xhr.abort()
        signal.addEventListener('abort',abort,{once:true})
        xhr.onloadend=()=>signal.removeEventListener('abort',abort)
        xhr.upload.onprogress=e=>{if(e.lengthComputable)setMessage('Đang tải '+file.name+' · '+Math.round(e.loaded*100/e.total)+'%')}
        xhr.onload=()=>resolve(xhr)
        xhr.onerror=xhr.ontimeout=xhr.onabort=()=>reject(new Error('Tải tệp bị gián đoạn.'))
        if(signal.aborted)reject(new Error('Đã hủy tải.'))
        else xhr.send(body)
      })
      if(sent.status!==202) throw new Error(sent.status===413?'Tệp vượt quá 20 MiB.':sent.status===415?'Loại tệp không được hỗ trợ.':'Không tải được tệp.')
      const {id}=JSON.parse(sent.responseText)
      setMessage('Đang kiểm tra '+file.name)
      while(!signal.aborted) {
        const response=await apiRequest(path+'/'+id,{signal})
        if(!response.ok) throw new Error('Không đọc được trạng thái tệp.')
        const status=await response.json()
        if(status.status==='ready'){onReady(id,file.name,status.mime); onBusy(false); setMessage(''); break}
        if(status.status!=='pending') throw new Error('Tệp không vượt qua kiểm tra.')
        await new Promise(resolve=>window.setTimeout(resolve,500))
      }
    } catch(error) {
      if(!signal.aborted){setMessage(error instanceof Error?error.message:'Tải tệp thất bại.');setRetry(file)}
    } finally {
      active.current=null
      if(!signal.aborted)setBusy(false)
    }
  }
  return <div className="stack compact"
    onDragOver={e=>{if(e.dataTransfer.types.includes("Files"))e.preventDefault()}}
    onDropCapture={e=>{const file=e.dataTransfer.files[0];if(file){e.preventDefault();e.stopPropagation();void upload(file)}}}
    onPasteCapture={e=>{const file=e.clipboardData.files[0];if(file){e.preventDefault();e.stopPropagation();void upload(file)}}}>
    {children}<label>Thêm tệp<input type="file" disabled={busy}
    onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void upload(file)}}/></label>
    {message && <p role="status">{message}</p>}
    {retry && <div className="actions"><button type="button" onClick={()=>void upload(retry)}>Thử lại</button>
      <button type="button" onClick={()=>{setRetry(undefined);setMessage('');onBusy(false)}}>Bỏ lượt tải</button></div>}</div>
}
