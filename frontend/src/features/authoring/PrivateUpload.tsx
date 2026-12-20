import { useEffect, useRef, useState, type ReactNode } from 'react'
import { apiRequest } from '@/features/identity/auth-api'
import { Button } from '@/components/ui/button'
import { Paperclip } from 'lucide-react'

export function PrivateUpload({code,onReady,onBusy,children}:{children:ReactNode;code:number;onReady:(id:string,name:string,mime:string)=>void;onBusy:(busy:boolean)=>void}) {
  const active = useRef<AbortController | null>(null)
  const fileInput = useRef<HTMLInputElement | null>(null)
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
      const body = new FormData()
      body.append('file', file)
      const sent = await apiRequest(path, { method: 'POST', body, signal })
      const status = await sent.json().catch(() => ({})) as { id: string; status: string; mime: string; safeReasonCode?: string; title?: string }
      if (!sent.ok) throw new Error(sent.status === 413 ? 'Tệp vượt quá 20 MiB.' : sent.status === 415 ? 'Loại hoặc cấu trúc tệp không được hỗ trợ.' : status.title ?? 'Không tải được tệp.')
      if (status.status === 'ready') {
        onReady(status.id, file.name, status.mime)
        // Code cũ: setMessage(status.safeReasonCode === 'demo_validation_only' ? 'Đã thêm tệp. Chế độ dùng thử: đã kiểm định dạng, chưa quét antivirus.' : 'Đã thêm tệp.')
        setMessage('Đã thêm tệp.')
      } else setMessage('Đã tải lên vùng riêng tư. Tệp đang chờ quét và chưa thể gắn vào bài.')
      onBusy(false)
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
    {/* Code cũ:
    {children}<label>Thêm tệp<input type="file" disabled={busy} accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp"
    onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void upload(file)}}/></label>
    */}
    {children}
    <div className="actions"><Button type="button" variant="outline" disabled={busy} onClick={() => fileInput.current?.click()}><Paperclip size={17} />Thêm ảnh hoặc tệp</Button></div>
    <input ref={fileInput} type="file" hidden disabled={busy} aria-label="Chọn ảnh hoặc tệp" accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp"
      onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void upload(file)}} />
    {message && <p role="status">{message}</p>}
    {retry && <div className="actions"><button type="button" onClick={()=>void upload(retry)}>Thử lại</button>
      <button type="button" onClick={()=>{setRetry(undefined);setMessage('');onBusy(false)}}>Bỏ lượt tải</button></div>}</div>
}
