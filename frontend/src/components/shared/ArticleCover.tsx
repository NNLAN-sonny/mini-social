import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FileText } from 'lucide-react'
import { apiRequest } from '@/features/identity/auth-api'
import { useIdentity } from '@/features/identity/identity'
import { privateFilePath } from './PrivateAttachment'

export function ArticleCover({ src, fallbackSrc }: { src?: string; fallbackSrc?: string }) {
  const account = useIdentity(state => state.remoteUser?.id)
  const status = useIdentity(state => state.remoteStatus)
  const epoch = useIdentity(state => state.epoch)
  const identity = JSON.stringify([src, account, status, epoch])
  const [visible, setVisible] = useState(false)
  const [element, setElement] = useState<HTMLSpanElement | null>(null)
  useEffect(() => {
    if (!element) return
    if (typeof IntersectionObserver === 'undefined') {setVisible(true);return}
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {setVisible(true);observer.disconnect()}
    }, {rootMargin:'200px'})
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])
  const publicSource = src && !privateFilePath(src) ? src : undefined
  const cover = useQuery({
    queryKey: ['article-cover', account, epoch, src],
    enabled: visible && status === 'ready' && !publicSource && Boolean(src),
    staleTime: 60_000,
    queryFn: async ({signal}): Promise<Blob | null> => {
      const path = src && privateFilePath(src)
      if (!path) return null
      const response = await apiRequest(path, {signal})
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

  return <span ref={setElement} className="article-cover" aria-hidden="true">
    {image ? <img src={image} alt="" loading="lazy" onError={() => setFailed(identity)} /> : <FileText size={28} />}
  </span>
}
