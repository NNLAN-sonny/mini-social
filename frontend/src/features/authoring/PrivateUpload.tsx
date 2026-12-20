import { useRef, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Paperclip } from 'lucide-react'
import type { AttachmentSection, AttachmentUploads } from './attachment-uploads'

const states = { uploading: 'Đang tải', processing: 'Đang xử lý', checking: 'Đang kiểm tra', error: 'Tải thất bại' }

export function PrivateUpload({ uploads, section, children, disabled = false, allowAdd = true }: {
  uploads: AttachmentUploads; section: AttachmentSection; children?: ReactNode; disabled?: boolean; allowAdd?: boolean
}) {
  const fileInput = useRef<HTMLInputElement | null>(null)
  const add = (files: File[]) => { if (!disabled && allowAdd) uploads.add(files, section) }
  return <div className="stack compact"
    onDragOver={event => { if (allowAdd && event.dataTransfer.types.includes('Files')) event.preventDefault() }}
    onDropCapture={event => { if (allowAdd && event.dataTransfer.files.length) { event.preventDefault(); event.stopPropagation(); add(Array.from(event.dataTransfer.files)) } }}
    onPasteCapture={event => { if (allowAdd && event.clipboardData.files.length) { event.preventDefault(); event.stopPropagation(); add(Array.from(event.clipboardData.files)) } }}>
    {children}
    {allowAdd && <>
      <div className="actions"><Button type="button" variant="outline" disabled={disabled} onClick={() => fileInput.current?.click()}><Paperclip size={17} />Thêm ảnh hoặc tệp</Button></div>
      <input ref={fileInput} type="file" hidden multiple disabled={disabled} aria-label="Chọn ảnh hoặc tệp" accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp"
        onChange={event => { const files = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ''; add(files) }} />
    </>}
    {uploads.items.filter(item => item.section === section).map(item => <div className="upload-row stack compact" key={item.key} role="group" aria-label={'Tệp ' + item.file.name}>
      <strong>{item.file.name}</strong>
      <p role="status">{states[item.state]}{item.message ? ': ' + item.message : '…'}</p>
      {item.state === 'error' && <p className="field-error">Tệp chưa được gắn vào bài. Nội dung bài vẫn có thể lưu nháp.</p>}
      <div className="actions">
        {(item.state === 'error' || item.state === 'processing') && <Button type="button" variant="outline" disabled={disabled} onClick={() => uploads.retry(item.key)}>
          {item.attachmentId ? 'Kiểm tra lại' : 'Thử lại'}
        </Button>}
        <Button type="button" variant="ghost" disabled={disabled} onClick={() => uploads.remove(item.key)}>Bỏ tệp</Button>
      </div>
    </div>)}
  </div>
}
