import { Button } from '@/components/ui/button'

type PaginationProps = {
  page: number
  total: number
  size: number
  onPage: (page: number) => void
  disabled?: boolean
  label?: string
  showSummary?: boolean
}

export function Pagination({page,total,size,onPage,disabled=false,label='Phân trang bài viết',showSummary=false}:PaginationProps) {
  const pageCount = Math.ceil(total / size)
  if (size <= 0 || pageCount <= 1) return null
  const pages = [...new Set([1,page-1,page,page+1,pageCount])]
    .filter(value => value >= 1 && value <= pageCount).sort((a,b) => a-b)

  return <nav className="article-pagination" aria-label={label}>
    <Button type="button" variant="outline" aria-label="Trang trước" disabled={disabled || page <= 1}
      onClick={() => onPage(page-1)}>Trước</Button>
    {showSummary && <span className="muted">Trang {page} / {pageCount}</span>}
    {pages.map((value,index) => <span key={value} className="pagination-slot">
      {index > 0 && value-pages[index-1] > 1 && <span className="pagination-ellipsis" aria-hidden="true">…</span>}
      <Button type="button" variant="outline" className={value === page ? 'active' : undefined}
        aria-label={'Trang '+value} aria-current={value === page ? 'page' : undefined} disabled={disabled}
        onClick={() => onPage(value)}>{value}</Button>
    </span>)}
    <Button type="button" variant="outline" aria-label="Trang sau" disabled={disabled || page >= pageCount}
      onClick={() => onPage(page+1)}>Sau</Button>
  </nav>
}
