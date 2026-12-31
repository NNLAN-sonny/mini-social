import { useLocation, useSearchParams } from 'react-router'
import { safeReturnTo } from '@/features/identity/identity'

export function useArticlePage() {
  const [params, setParams] = useSearchParams()
  const page = Number(params.get('page'))
  function setPage(value: number) {
    const next = new URLSearchParams(params)
    if (value > 1) next.set('page', String(value))
    else next.delete('page')
    setParams(next, { replace: true })
  }
  return [Number.isSafeInteger(page) && page > 0 ? page : 1, setPage] as const
}

export function useAdminArticleList() {
  const from = safeReturnTo(useLocation().state?.from)
  return from.split('?')[0] === '/admin/articles' ? from : '/admin/articles'
}

export function articleReturnLink(source?: string) {
  const from = safeReturnTo(source)
  switch (from.split(/[?#]/)[0]) {
    case '/search': return { to: from, label: 'Về kết quả tra cứu' }
    case '/incidents': return { to: from, label: 'Về sự cố đang diễn ra' }
    case '/admin/articles': return { to: from, label: 'Về quản lý bài' }
    case '/': return { to: from, label: 'Về cẩm nang' }
    default: if(/^\/questions\/[1-9]\d*$/.test(from.split(/[?#]/)[0]))return {to:from,label:'Về câu hỏi'}
      return { to: '/', label: 'Về cẩm nang' }
  }
}
