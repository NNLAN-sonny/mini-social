import { useEffect, useState } from 'react'
import { FileText } from 'lucide-react'
import { apiRequest } from '@/features/identity/auth-api'
import { useIdentity } from '@/features/identity/identity'
import { privateFilePath } from './PrivateAttachment'

type ImageRef = { mime?: string; contentUrl: string }
type Editor = {
  currentPublishedRevisionId?: string | null
  draft?: { attachmentRefs?: { mime?: string; attachmentId: string }[] } | null
}

export function ArticleCover({ code, src, fallbackSrc, admin = false }: { code?: number; src?: string; fallbackSrc?: string; admin?: boolean }) {
  const account = useIdentity(state => state.remoteUser?.id)
  const status = useIdentity(state => state.remoteStatus)
  const epoch = useIdentity(state => state.epoch)
  const identity = JSON.stringify([code, src, admin, account, status, epoch])
  const [preview, setPreview] = useState<{ identity: string; url: string }>()
  const [failed, setFailed] = useState('')
  const publicSource = src && !privateFilePath(src) ? src : undefined
  const image = failed === identity ? undefined : publicSource ?? (preview?.identity === identity ? preview.url : undefined) ?? fallbackSrc

  useEffect(() => {
    if (publicSource || status !== 'ready' || (!src && code === undefined)) return
    const controller = new AbortController()
    let objectUrl = ''
    async function load() {
      let source = src
      if (!source && code !== undefined) {
        let detailPath = 'articles/' + code
        if (admin) {
          const response = await apiRequest('admin/articles/' + code, { signal: controller.signal })
          if (!response.ok) return
          const editor = await response.json() as Editor
          if (editor.draft) {
            const first = editor.draft.attachmentRefs?.find(file => file.mime?.startsWith('image/'))
            if (!first) return
            source = '/api/v1/files/' + first.attachmentId + '/content'
          } else if (editor.currentPublishedRevisionId) {
            // Archived articles are read through the existing authorized revision route.
            detailPath = 'admin/articles/' + code + '/revisions/' + editor.currentPublishedRevisionId
          } else return
        }
        if (!source) {
          const response = await apiRequest(detailPath, { signal: controller.signal })
          if (!response.ok) return
          const detail = await response.json() as { attachments?: ImageRef[] }
          source = detail.attachments?.find(file => file.mime?.startsWith('image/'))?.contentUrl
        }
      }
      const path = source && privateFilePath(source)
      if (!path || controller.signal.aborted) return
      // Fetch with the Supabase bearer session; img src cannot attach Authorization.
      const response = await apiRequest(path, { signal: controller.signal })
      if (!response.ok) return
      const blob = await response.blob()
      if (controller.signal.aborted || !blob.type.startsWith('image/')) return
      objectUrl = URL.createObjectURL(blob)
      setPreview({ identity, url: objectUrl })
    }
    void load().catch(() => { /* Keep the default cover if the image is unavailable. */ })
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [identity, publicSource, src, code, admin, status])

  return <span className="article-cover" aria-hidden="true">
    {image ? <img src={image} alt="" loading="lazy" onError={() => setFailed(identity)} /> : <FileText size={28} />}
  </span>
}
