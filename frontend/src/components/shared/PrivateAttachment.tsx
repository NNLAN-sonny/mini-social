import { useEffect, useState, type MouseEvent } from 'react'
import { Download, FileText } from 'lucide-react'
import { apiRequest } from '@/features/identity/auth-api'
import { useIdentity } from '@/features/identity/identity'
import type { Attachment } from '@/mocks/articles'

export function privateFilePath(url: string) {
  return /^\/api\/v1\/files\/[0-9a-f-]+\/(content|thumbnail)$/.test(url) ? url.slice('/api/v1/'.length) : undefined
}

export function PrivateAttachment({ file, imageOnly = file.kind === 'image', compact = false }: { file: Attachment; imageOnly?: boolean; compact?:boolean }) {
  const [preview, setPreview] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const account = useIdentity(state => state.remoteUser?.id)
  const status = useIdentity(state => state.remoteStatus)
  const epoch = useIdentity(state => state.epoch)
  const path = privateFilePath(file.src)
  useEffect(() => {
    if (file.kind !== 'image' || !path || status !== 'ready') return
    const controller = new AbortController()
    let objectUrl = ''
    setPreview(''); setError('')
    void apiRequest(path, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('Không tải được ảnh hoặc bạn không còn quyền truy cập.')
      const blob = await response.blob()
      if (controller.signal.aborted) return
      objectUrl = URL.createObjectURL(blob)
      setPreview(objectUrl)
    }).catch(() => { if (!controller.signal.aborted) setError('Không tải được ảnh.') })
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [path, file.kind, account, status, epoch, attempt])
  async function download(event: MouseEvent<HTMLAnchorElement>) {
    if (!path) return
    event.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    try {
      const response = await apiRequest(path)
      if (!response.ok) throw new Error('Không tải được tệp hoặc bạn không còn quyền truy cập.')
      const blob = await response.blob()
      if (useIdentity.getState().remoteUser?.id !== account || useIdentity.getState().epoch !== epoch) return
      const objectUrl = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = objectUrl; anchor.download = file.name; anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    } catch (reason) { setError((reason as Error).message) }
    finally { setBusy(false) }
  }
  return <div className="stack compact">
    {file.kind === 'image' && (path ? preview && status === 'ready' : file.src) && <figure>
      <img src={path ? preview : file.thumbnailUrl ?? file.src} alt={file.name} />
      {file.caption && <figcaption>{file.caption}</figcaption>}
    </figure>}
    {imageOnly && file.kind === 'image' && path && !preview && !error && <p className="muted" role="status">{status === 'ready' ? 'Đang tải ảnh…' : 'Đăng nhập để xem ảnh.'}</p>}
    {!imageOnly && <a className={compact?'lab-inline-file-link':'attachment'} title={file.name} aria-label={'Tải '+file.name} href={file.src} download={file.name} onClick={event => void download(event)} aria-busy={busy}>
      {compact?<FileText size={20}/>:<Download size={20} />}<span>{busy ? 'Đang tải…' : compact&&Array.from(file.name).length>15?Array.from(file.name).slice(0,14).join('')+'…':file.name}{!compact&&file.kind !== 'image' && file.caption && <span> — {file.caption}</span>}</span>
    </a>}
    {error && <p className="field-error" role="alert">{error}</p>}
    {imageOnly && error && <button type="button" className="text-link" onClick={() => setAttempt(value => value + 1)}>Thử tải lại ảnh</button>}
  </div>
}
