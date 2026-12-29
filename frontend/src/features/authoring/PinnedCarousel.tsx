import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { ArticleCover } from '@/components/shared/ArticleCover'
import { demoCoverFor } from '@/components/shared/demoCover'
import { PinnedBadge } from '@/components/shared/PinnedBadge'

type PinnedCard = {
  coverUrl?: string | null
  code: number
  title: string
  descriptionSnippet: string
  url: string
  publishedAt: string
  publishedByDisplayName: string
  product?: { name: string } | null
  module?: { name: string } | null
}

export function PinnedCarousel({ items }: { items: PinnedCard[] }) {
  const {pathname,search}=useLocation()
  const [activeIndex, setActiveIndex] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (paused || items.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => setActiveIndex(index => (index + 1) % items.length), 6000)
    return () => window.clearInterval(timer)
  }, [paused, items.length])

  if (!items.length) return null
  const index = activeIndex % items.length
  const article = items[index]

  return <section className="pinned-carousel" aria-label="Sự cố đang diễn ra" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocusCapture={() => setPaused(true)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false) }}>
    <Link className="pinned-slide" to={article.url} state={{from:pathname+search}} aria-label={'Đọc bài ghim: ' + article.title}>
      <ArticleCover src={article.coverUrl ?? undefined} fallbackSrc={demoCoverFor(article.code)} />
      <span className="pinned-slide-shade" aria-hidden="true" />
      <span className="pinned-slide-content">
        <span className="pinned-slide-meta">Mã bài {article.code} · {article.publishedByDisplayName} · {new Date(article.publishedAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</span>
        <strong>{article.title}</strong>
        <span className="pinned-slide-description">{article.descriptionSnippet}</span>
        <span className="pinned-slide-tags">{article.product?.name && <span>{article.product.name}</span>}{article.module?.name && <span>{article.module.name}</span>}</span>
      </span>
    </Link>
    <PinnedBadge className="pinned-carousel-label" />
    {items.length > 1 && <>
      <div className="pinned-carousel-arrows">
        <button type="button" aria-label="Bài ghim trước" onClick={() => setActiveIndex(current => (current - 1 + items.length) % items.length)}><ChevronLeft size={18} /></button>
        <button type="button" aria-label="Bài ghim tiếp theo" onClick={() => setActiveIndex(current => (current + 1) % items.length)}><ChevronRight size={18} /></button>
      </div>
      <div className="pinned-carousel-dots" aria-label="Chọn bài ghim">{items.map((item, itemIndex) => <button key={item.code} type="button" className={itemIndex === index ? 'active' : ''} aria-label={'Hiển thị bài ghim ' + (itemIndex + 1)} aria-current={itemIndex === index ? 'true' : undefined} onClick={() => setActiveIndex(itemIndex)} />)}</div>
    </>}
  </section>
}
