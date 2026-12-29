import { ArticleTypeBadge } from '@/features/authoring/article-types'
import { Globe, Pin } from 'lucide-react'
import { Link, type LinkProps } from 'react-router'
import { ArticleCover } from './ArticleCover'
import { demoCoverFor } from './demoCover'

export type ArticleNewsCardData = {
  coverUrl?: string | null
  articleType?:string|null
  code: number
  url: string
  title: string
  descriptionSnippet: string
  publishedByDisplayName: string
  publishedAt?: string
  pinnedAt?: string | null
  product?: { name: string } | null
  module?: { name: string } | null
  tags?: { id: string; name: string }[]
}

function publishedTime(value?: string) {
  if (!value) return ''
  const time = new Date(value).getTime()
  if (!Number.isFinite(time)) return ''
  const minutes = Math.max(0, Math.floor((Date.now() - time) / 60_000))
  if (minutes < 1) return 'vừa xong'
  if (minutes < 60) return `${minutes} phút trước`
  if (minutes < 1_440) return `khoảng ${Math.floor(minutes / 60)} giờ trước`
  if (minutes < 10_080) return `${Math.floor(minutes / 1_440)} ngày trước`
  return new Date(value).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
}

export function ArticleBadges({ article, linkToIncidents = false, historical = false }: {
  article: Pick<ArticleNewsCardData, 'articleType' | 'pinnedAt'>
  linkToIncidents?: boolean
  historical?: boolean
}) {
  const pin = <><Pin size={13} aria-hidden="true" />Đã ghim</>
  return <span className="news-card-badges">
    <ArticleTypeBadge value={article.articleType} />
    {!historical && article.pinnedAt && (linkToIncidents
      ? <Link className="news-card-badge news-card-badge-pinned" to="/incidents" title="Xem sự cố đang diễn ra">{pin}</Link>
      : <span className="news-card-badge news-card-badge-pinned">{pin}</span>)}
    {!historical && <span className="news-card-badge news-card-badge-public"><Globe size={13} aria-hidden="true" />Công khai</span>}
  </span>
}

export function ArticleNewsCard({ article, state, onClick }: {
  article: ArticleNewsCardData
  state?: LinkProps['state']
  onClick?: LinkProps['onClick']
}) {
  const chips = article.tags?.length ? article.tags.map(tag => ({ key: tag.id, name: tag.name })) : [
    article.product && { key: 'product', name: article.product.name },
    article.module && { key: 'module', name: article.module.name },
  ].filter((chip): chip is { key: string; name: string } => Boolean(chip))
  const time = publishedTime(article.publishedAt)

  return <article className="panel news-card">
    <Link className="news-card-link" to={article.url} state={state} onClick={onClick}>
      <ArticleCover src={article.coverUrl ?? undefined} fallbackSrc={demoCoverFor(article.code)} />
      <div className="news-card-content">
        <div className="news-card-topline">
          <ArticleBadges article={article} />
          <span className="news-card-byline">{article.publishedByDisplayName}{time && <> · {time}</>}</span>
        </div>
        <h3>{article.title}</h3>
        <p className="news-card-summary">{article.descriptionSnippet}</p>
        {chips.length > 0 && <div className="news-card-tags">{chips.map(chip => <span key={chip.key}>#{chip.name}</span>)}</div>}
      </div>
    </Link>
  </article>
}
