import { useEffect, useRef, useState } from 'react'
import { apiRequest } from '@/features/identity/auth-api'

export type AttachmentSection = 'description' | 'resolution'
export type UploadItem = { key:string; file:File; section:AttachmentSection; state:'uploading'|'processing'|'checking'|'error'; attachmentId?:string; message?:string }
type Status = { id?:string; status?:string; mime?:string; code?:string; title?:string }
type Ready = { id:string; name:string; mime:string; section:AttachmentSection }

async function readStatus(response:Response):Promise<Status> {
  const data:Status=await response.json().catch(()=>({}))
  if(!response.ok) {
    const code=data.code??data.title??''
    const reasons:Record<string,string>={database_unavailable:'Dịch vụ dữ liệu chưa xử lý được tệp.',storage_metadata_unavailable:'Chưa lưu được thông tin tệp.',storage_unavailable:'Kho tệp đang tạm gián đoạn.',storage_admin_not_configured:'Dịch vụ đính kèm chưa được cấu hình.',migration_pending:'Dịch vụ đính kèm chưa sẵn sàng.'}
    const message=response.status===413?'Tệp vượt quá 20 MiB.':response.status===415?'Loại hoặc cấu trúc tệp không được hỗ trợ.':reasons[code]??'Chưa thể xử lý tệp. Hãy thử lại.'
    throw new Error(message+(reasons[code]?' ('+code+')':''))
  }
  if(!data.id||!data.status)throw new Error('Chưa nhận được trạng thái tệp hợp lệ.')
  return data
}

// Owned by the editor: requests and unresolved rows survive preview and draft saves.
export function useAttachmentUploads(code:number|undefined,onReady:(file:Ready)=>void) {
  const [items,setItems]=useState<UploadItem[]>([])
  const current=useRef<UploadItem[]>([])
  const active=useRef(new Map<string,AbortController>())
  const ready=useRef(onReady)
  ready.current=onReady
  function update(change:(items:UploadItem[])=>UploadItem[]) {current.current=change(current.current);setItems(current.current)}
  useEffect(()=>()=>{active.current.forEach(controller=>controller.abort());active.current.clear()},[])
  async function run(item:UploadItem,checkOnly=false) {
    if(code===undefined||active.current.has(item.key))return
    const controller=new AbortController()
    active.current.set(item.key,controller)
    update(rows=>rows.map(row=>row.key===item.key?{...row,state:checkOnly?'checking':'uploading',message:undefined}:row))
    const valid=()=>active.current.get(item.key)===controller&&!controller.signal.aborted
    const timeout=window.setTimeout(()=>{
      if(!valid())return
      controller.abort();active.current.delete(item.key)
      update(rows=>rows.map(row=>row.key===item.key?{...row,state:'error',message:'Kết nối quá lâu. Kiểm tra lại trạng thái tệp hoặc thử tải lại.'}:row))
    },120000)
    try {
      const path='admin/articles/'+code+'/attachments'
      let response:Response
      if(checkOnly&&item.attachmentId)response=await apiRequest(path+'/'+item.attachmentId,{signal:controller.signal})
      else {const body=new FormData();body.append('file',item.file);response=await apiRequest(path,{method:'POST',body,signal:controller.signal})}
      const status=await readStatus(response)
      if(!valid())return
      if(status.status==='ready') {
        if(!status.mime)throw new Error('Chưa nhận được loại tệp hợp lệ.')
        ready.current({id:status.id!,name:item.file.name,mime:status.mime,section:item.section})
        update(rows=>rows.filter(row=>row.key!==item.key))
      } else if(['pending','uploading'].includes(status.status!)) {
        update(rows=>rows.map(row=>row.key===item.key?{...row,state:'processing',attachmentId:status.id,message:'Tệp đang xử lý, chưa được gắn vào bản nháp.'}:row))
      } else update(rows=>rows.map(row=>row.key===item.key?{...row,state:'error',attachmentId:undefined,message:'Tệp không sẵn sàng hoặc đã bị từ chối. Thử tải lại hoặc bỏ tệp.'}:row))
    } catch(error) {
      if(valid())update(rows=>rows.map(row=>row.key===item.key?{...row,state:'error',message:error instanceof Error?error.message:'Chưa tải được tệp. Hãy thử lại.'}:row))
    } finally {clearTimeout(timeout);if(active.current.get(item.key)===controller)active.current.delete(item.key)}
  }
  function add(files:File[],section:AttachmentSection) {
    if(code===undefined)return
    for(const file of files) {
      const item:UploadItem={key:crypto.randomUUID(),file,section,state:'uploading'}
      const extension=file.name.split('.').pop()?.toLowerCase()
      const invalid=!file.size?'Tệp rỗng, hãy chọn tệp khác.':file.size>20*1024*1024?'Tệp vượt quá 20 MiB.':!['pdf','docx','txt','jpg','jpeg','png','webp'].includes(extension??'')?'Loại tệp không được hỗ trợ.':''
      update(rows=>[...rows,invalid?{...item,state:'error',message:invalid}:item])
      if(!invalid)void run(item)
    }
  }
  function retry(key:string) {const item=current.current.find(row=>row.key===key);if(item)void run(item,Boolean(item.attachmentId))}
  function remove(key:string) {active.current.get(key)?.abort();active.current.delete(key);update(rows=>rows.filter(row=>row.key!==key))}
  return {items,add,retry,remove,busy:items.some(item=>item.state==='uploading'||item.state==='checking')}
}
export type AttachmentUploads=ReturnType<typeof useAttachmentUploads>
