import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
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
  const publicSource = src && !privateFilePath(src) ? src : undefined
  const cover = useQuery({
    queryKey: ['article-cover', account, epoch, code, src, admin],
    enabled: status === 'ready' && !publicSource && Boolean(src || code !== undefined),
    staleTime: admin ? 15_000 : 60_000,
    queryFn: async (): Promise<Blob | null> => {
      let source = src
      if (!source && code !== undefined) {
        let detailPath = 'articles/' + code
        if (admin) {
          const response = await apiRequest('admin/articles/' + code)
          if (!response.ok) return null
          const editor = await response.json() as Editor
          if (editor.draft) {
            const first = editor.draft.attachmentRefs?.find(file => file.mime?.startsWith('image/'))
            if (!first) return null
            source = '/api/v1/files/' + first.attachmentId + '/content'
          } else if (editor.currentPublishedRevisionId) {
            detailPath = 'admin/articles/' + code + '/revisions/' + editor.currentPublishedRevisionId
          } else return null
        }
        if (!source) {
          const response = await apiRequest(detailPath)
          if (!response.ok) return null
          const detail = await response.json() as { attachments?: ImageRef[] }
          source = detail.attachments?.find(file => file.mime?.startsWith('image/'))?.contentUrl
        }
      }
      const path = source && privateFilePath(source)
      if (!path) return null
      const response = await apiRequest(path)
      if (!response.ok) return null
      const blob = await response.blob()
      return blob.type.startsWith('image/') ? blob : null
    },
  })
  const [preview, setPreview] = useState<{ identity: string; url: string }>()
  const [failed, setFailed] = useState('')
  useEffect(() => {
    if (!cover.data) return
    const url = URL.createObjectURL(cover.data)
    setPreview({ identity, url })
    return () => URL.revokeObjectURL(url)
  }, [cover.data, identity])
  const image = failed === identity ? undefined : publicSource ?? (preview?.identity === identity ? preview.url : undefined) ?? fallbackSrc

  return <span className="article-cover" aria-hidden="true">
    {image ? <img src={image} alt="" loading="lazy" onError={() => setFailed(identity)} /> : <FileText size={28} />}
  </span>
}
