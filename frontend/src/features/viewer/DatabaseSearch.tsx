import { ArticleNewsCard } from '@/components/shared/ArticleNewsCard'
import { State } from '@/components/shared/State'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { type SearchArticle, type SearchResponse } from './SearchCombobox'
import { apiRequest } from '@/features/identity/auth-api'
import { syncSession, useIdentity } from '@/features/identity/identity'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/shared/SelectField'
import { Skeleton } from '@/components/ui/skeleton'

type Option = { id: string; name?: string; displayName?: string; productId?: string }
type Catalog = Record<'products' | 'modules' | 'tags' | 'publishers', Option[]>
type Card = SearchArticle
type Result = SearchResponse
type ArticlePage = { items: Card[]; total: number; page: number; pageSize: number }
const searchCache = new Map<string, { at: number; value: Result }>()

useIdentity.subscribe((next, previous) => {
  if (next.remoteUser?.id !== previous.remoteUser?.id || next.remoteStatus !== previous.remoteStatus) searchCache.clear()
})

const selectors = [
  ['productId', 'Sản phẩm', 'products'],
  ['moduleId', 'Phân hệ', 'modules'],
  ['tagId', 'Nhãn', 'tags'],
  ['publishedByUserId', 'Người xuất bản', 'publishers'],
] as const

function hasSearchCriteria(query: string, params: URLSearchParams) {
  return Boolean(
    query.trim() ||
      selectors.some(([key]) => Boolean(params.get(key))) ||
      params.get('publishedFrom') ||
      params.get('publishedTo'),
  )
}

async function load<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await apiRequest(path, { signal })
  if (response.status === 401) void syncSession()
  if (!response.ok) {
    const problem = await response.json().catch(() => ({}))
    throw Object.assign(new Error(problem.title || 'Tra cứu đang tạm gián đoạn.'), { status: response.status })
  }
  return response.json()
}

async function loadSearch(path: string, signal: AbortSignal): Promise<Result> {
  const userId = useIdentity.getState().remoteUser?.id
  const key = userId ? userId + ':' + path : ''
  const cached = key && searchCache.get(key)
  if (cached && Date.now() - cached.at < 60000) return cached.value
  const value = await load<Result>(path, signal)
  if (key && !signal.aborted) {
    if (searchCache.size >= 30) searchCache.delete(searchCache.keys().next().value!)
    searchCache.set(key, { at: Date.now(), value })
  }
  return value
}

function SearchCard({ card }: { card: Card }) {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <ArticleNewsCard
        article={card}
        state={{ from: location.pathname + location.search }}
        onClick={(event) => {
          if (event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
            event.preventDefault()
            navigate(card.url, {
              state: {
                from: location.pathname + location.search,
                searchPages: location.state?.searchPages ?? 1,
                searchScroll: window.scrollY,
              },
            })
          }
        }}
      />
  )
}

function SearchCardSkeleton() {
  return (
    <div className="stack" role="status" aria-label="Đang tra cứu">
      {[0, 1, 2].map((index) => (
        <div key={index} className="panel public-article-link article-card-with-cover search-result-skeleton">
          <Skeleton className="article-cover" />
          <div className="stack compact">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function DatabaseSearchFilters({
  params,
  change,
  disabled = false,
  children,
}: {
  params: URLSearchParams
  change: (name: string, value: string) => void
  disabled?: boolean
  children?: ReactNode
}) {
  const count = [...selectors.map(([key]) => key), 'publishedFrom', 'publishedTo', 'includeUnclassified'].filter((key) =>
    Boolean(params.get(key)),
  ).length
  const [catalog, setCatalog] = useState<Catalog>()
  const [catalogError, setCatalogError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setCatalogError('')
    void load<Catalog>('catalog', controller.signal)
      .then(setCatalog)
      .catch((e) => {
        if (!controller.signal.aborted) setCatalogError(e.message)
      })
    return () => controller.abort()
  }, [retry])

  const publishedFrom = params.get('publishedFrom') ?? ''
  const publishedTo = params.get('publishedTo') ?? ''

  const selectField = (key: (typeof selectors)[number][0], label: string, list: (typeof selectors)[number][2]) => (
    <label key={key}>
      {label}
      <SelectField aria-label={label} value={params.get(key) ?? ''} onValueChange={value => change(key, value)}
        options={[{ value: '', label: 'Tất cả' }, ...(catalog?.[list]
          .filter((x) => list !== 'modules' || !params.get('productId') || params.get('productId') === x.productId)
          .map((x) => ({ value: x.id, label: x.name ?? x.displayName ?? x.id })) ?? [])]} />
    </label>
  )

  return (
    <div className="stack compact">
      {catalogError && (
        <p role="alert">
          {catalogError} <Button onClick={() => setRetry((n) => n + 1)}>Tải lại bộ lọc</Button>
        </p>
      )}
      <fieldset className="filters" disabled={disabled}>
        <legend className="sr-only">Điều kiện lọc</legend>
        {selectors.slice(0, 2).map(([key, label, list]) => selectField(key, label, list))}
      </fieldset>
      <details className="search-filter-disclosure">
        <summary>
          Bộ lọc nâng cao{count > 0 ? ' (' + count + ' điều kiện đang chọn)' : ''}
          <ChevronDown size={18} aria-hidden="true" />
        </summary>
        <fieldset className="filters" disabled={disabled}>
          <legend className="sr-only">Điều kiện lọc nâng cao</legend>
          {selectors.slice(2).map(([key, label, list]) => selectField(key, label, list))}
          <label>
            Từ ngày
            <Input
              type="date"
              value={publishedFrom}
              max={publishedTo || undefined}
              onChange={(e) => change('publishedFrom', e.target.value)}
            />
          </label>
          <label>
            Đến ngày
            <Input
              type="date"
              value={publishedTo}
              min={publishedFrom || undefined}
              onChange={(e) => change('publishedTo', e.target.value)}
            />
          </label>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={params.get('includeUnclassified') === 'true'}
              onChange={(e) => change('includeUnclassified', e.target.checked ? 'true' : '')}
            />{' '}
            Gồm bài chưa phân loại
          </label>
        </fieldset>
      </details>
      {count > 0 && !disabled && (
        <div className="actions filter-chips" aria-label="Bộ lọc đang chọn">
          {[
            ...selectors.map(([key, label, list]) => ({
              key,
              label,
              value:
                catalog?.[list].find((x) => x.id === params.get(key))?.name ??
                catalog?.[list].find((x) => x.id === params.get(key))?.displayName ??
                'Đã chọn',
            })),
            { key: 'publishedFrom', label: 'Từ ngày', value: publishedFrom },
            { key: 'publishedTo', label: 'Đến ngày', value: publishedTo },
            { key: 'includeUnclassified', label: 'Gồm bài chưa phân loại', value: '' },
          ]
            .filter((item) => params.get(item.key))
            .map((item) => (
              <Button
                type="button"
                variant="outline"
                key={item.key}
                onClick={() => change(item.key, '')}
                aria-label={'Bỏ lọc ' + item.label}
              >
                {item.label}
                {item.value ? ': ' + item.value : ''} ×
              </Button>
            ))}
        </div>
      )}
      {children && <div className="mt-4">{children}</div>}
    </div>
  )
}

export function DatabaseSearchPanel() {
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const [current] = useSearchParams()
  const query = current.get('q') ?? ''
  const filters = new URLSearchParams(current)
  ;['q', 'cursor', 'attempt', 'pageSize'].forEach(key => filters.delete(key))
  const exact = query.trim().startsWith('#')

  function changeFilter(name: string, value: string) {
    const next = new URLSearchParams(current)
    ;['cursor', 'attempt', 'pageSize'].forEach(key => next.delete(key))
    if (value) next.set(name, value)
    else next.delete(name)
    if (name === 'productId') next.delete('moduleId')
    const from = next.get('publishedFrom') ?? ''
    const to = next.get('publishedTo') ?? ''
    if (from && to && from > to) {
      setError('Ngày bắt đầu không được lớn hơn ngày kết thúc.')
      return
    }
    setError('')
    navigate(next.size ? '/search?' + next : '/search')
  }

  function clearAllFilters() {
    setError('')
    navigate(query.trim() ? '/search?q=' + encodeURIComponent(query.trim()) : '/search')
  }

  return (
    <section className="panel stack" aria-label="Bộ lọc tra cứu">
      <DatabaseSearchFilters params={filters} change={changeFilter} disabled={exact} />
      {exact && <p className="muted search-hint">Tra mã bài chính xác bỏ qua bộ lọc nội dung.</p>}
      {filters.size > 0 && !exact && (
        <Button variant="ghost" type="button" onClick={clearAllFilters}>
          Xóa tất cả bộ lọc
        </Button>
      )}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
    </section>
  )
}

export function DatabaseSearch() {
  const [params] = useSearchParams()
  return (
    <div className="stack">
      <h1 className="page-title">Tra cứu hướng dẫn</h1>
      <DatabaseSearchPanel />
      {hasSearchCriteria(params.get('q') ?? '', params)
        ? <SearchResults key={params.toString()} params={params} />
        : <AllArticlesResults />}
    </div>
  )
}

function AllArticlesResults() {
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<ArticlePage>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [retry, setRetry] = useState(0)

  function changePage(next: number) {
    setResult(undefined)
    setPage(next)
  }

  useEffect(() => {
    const controller = new AbortController()
    setPending(true)
    setError('')
    void load<ArticlePage>(`articles?page=${page}&pageSize=6`, controller.signal)
      .then(setResult)
      .catch((cause: Error) => { if (!controller.signal.aborted) setError(cause.message) })
      .finally(() => { if (!controller.signal.aborted) setPending(false) })
    return () => controller.abort()
  }, [page, retry])

  return <div className="stack" aria-label="Danh sách bài viết">
    {result && <p className="muted">Tất cả bài viết — {result.total} bài</p>}
    {pending && !result && <SearchCardSkeleton />}
    {error && <State title={error} error><Button onClick={() => setRetry(value => value + 1)}>Thử lại</Button></State>}
    {result?.items.map(card => <SearchCard key={card.code} card={card} />)}
    {result && result.items.length === 0 && <State title="Chưa có bài viết đã xuất bản" />}
    {result && result.total > result.pageSize && <nav className="article-pagination" aria-label="Phân trang bài viết">
      <button type="button" disabled={pending || page === 1} onClick={() => changePage(page - 1)}>Trước</button>
      {Array.from({ length: Math.ceil(result.total / result.pageSize) }, (_, index) => index + 1).map(number =>
        <button key={number} type="button" className={number === page ? 'active' : undefined}
          aria-current={number === page ? 'page' : undefined} aria-label={`Trang ${number}`}
          disabled={pending} onClick={() => changePage(number)}>{number}</button>)}
      <button type="button" disabled={pending || page >= Math.ceil(result.total / result.pageSize)} onClick={() => changePage(page + 1)}>Sau</button>
    </nav>}
  </div>
}

function SearchResults({ params }: { params: URLSearchParams }) {
  const location = useLocation()
  const navigate = useNavigate()
  const restore = useRef({
    pages: Math.min(10, Math.max(1, Number(location.state?.searchPages) || 1)),
    scroll: Number(location.state?.searchScroll) || 0,
  })
  const loadedPages = useRef(0)
  const [result, setResult] = useState<Result>()
  const [cursor, setCursor] = useState<string | null>(null)
  const [error, setError] = useState<{ message: string; status?: number }>()
  const [retry, setRetry] = useState(0)
  const [pending, setPending] = useState(false)
  const active = hasSearchCriteria(params.get('q') ?? '', params)

  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    const search = new URLSearchParams(params)
    if (cursor) search.set('cursor', cursor)
    setPending(true)
    setError(undefined)
    void (async () => {
      let value = cursor
        ? await load<Result>('search?' + search, controller.signal)
        : await loadSearch('search?' + search, controller.signal)
      let pages = 1
      if (!cursor) {
        while (pages < restore.current.pages && value.nextCursor && !controller.signal.aborted) {
          search.set('cursor', value.nextCursor)
          const next = await load<Result>('search?' + search, controller.signal)
          value = { ...next, results: [...value.results, ...next.results] }
          pages++
        }
      }
      if (controller.signal.aborted) return
      loadedPages.current = cursor ? loadedPages.current + 1 : pages
      setResult((previous) => (cursor && previous ? { ...value, results: [...previous.results, ...value.results] } : value))
      navigate(location.pathname + location.search, { replace: true, state: { ...location.state, searchPages: loadedPages.current } })
      if (!cursor && restore.current.scroll > 0) {
        const y = restore.current.scroll
        restore.current.scroll = 0
        requestAnimationFrame(() => {
          if (!controller.signal.aborted) window.scrollTo(0, y)
        })
      }
      restore.current.pages = 1
    })()
      .catch((e) => {
        if (!controller.signal.aborted) setError(e)
      })
      .finally(() => {
        if (!controller.signal.aborted) setPending(false)
      })
    return () => controller.abort()
  }, [params, cursor, retry, active])

  const otherResults = result?.results.filter((card) => card.code !== result.directArticle?.code) ?? []

  return (
    <div className="stack">
      {!active && (
        <State title="Nhập từ khóa hoặc chọn bộ lọc để tra cứu">
          <p>Bạn có thể tìm theo triệu chứng, mã lỗi hoặc mã bài dạng #123.</p>
        </State>
      )}
      {active && (
        <p className="muted">
          Kết quả{params.get('q') ? ' cho “' + params.get('q') + '”' : ''}
          {result && otherResults.length > 0
            ? ` — Hiển thị ${otherResults.length}${
                typeof result.totalCandidates === 'number' && result.totalCandidates > otherResults.length
                  ? ` / ${result.totalCandidates}`
                  : ''
              } bài phù hợp`
            : ''}
        </p>
      )}
      {pending && !result && <SearchCardSkeleton />}
      {error && (
        <State title={error.message} error>
          {error.status !== 422 && (
            <Button
              onClick={() => {
                if (error.status === 409) {
                  restore.current.pages = 1
                  setResult(undefined)
                  setCursor(null)
                }
                setRetry((n) => n + 1)
              }}
            >
              Thử lại
            </Button>
          )}
        </State>
      )}
      {result?.directArticle && (
        <section className="stack compact" aria-label={'Bài có mã ' + result.directArticle.code}>
          <h2>Bài có mã {result.directArticle.code}</h2>
          <SearchCard card={result.directArticle} />
        </section>
      )}
      {otherResults.map((card) => (
        <SearchCard key={card.code} card={card} />
      ))}
      {result && !result.directArticle && !result.results.length && (
        <State title="Không tìm thấy bài phù hợp">
          <p>
            {result.codeLookupStatus === 'archived' ? (
              <>
                Bài viết đã ngừng áp dụng.{' '}
                <Link className="text-link" to={'/articles/' + params.get('q')?.replace('#', '')}>
                  Xem thông tin bài
                </Link>
              </>
            ) : result.codeLookupStatus === 'not_found' && params.get('q')?.startsWith('#') ? (
              'Không tìm thấy bài có thể truy cập.'
            ) : (
              'Thử mô tả thao tác gặp lỗi, chọn sản phẩm hoặc nhập mã lỗi chính xác.'
            )}
          </p>
        </State>
      )}
      {result?.nextCursor && (
        <Button disabled={pending || !!error} onClick={() => setCursor(result.nextCursor)}>
          {pending ? 'Đang tải thêm…' : 'Tải thêm'}
        </Button>
      )}
    </div>
  )
}
