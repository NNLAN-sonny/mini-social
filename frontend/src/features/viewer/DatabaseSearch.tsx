import { ArticleCover } from '@/components/shared/ArticleCover'
import { State } from '@/components/shared/State'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { SearchCombobox, type SearchArticle, type SearchResponse } from './SearchCombobox'
import { apiRequest } from '@/features/identity/auth-api'
import { syncSession } from '@/features/identity/identity'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'

type Option = { id: string; name?: string; displayName?: string; productId?: string }
type Catalog = Record<'products' | 'modules' | 'tags' | 'publishers', Option[]>
type Card = SearchArticle
type Result = SearchResponse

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

function validateSearchInput(query: string, params: URLSearchParams) {
  const trimmed = query.trim()
  if (trimmed.startsWith('#') && (!/^#[1-9][0-9]*$/.test(trimmed) || Number(trimmed.slice(1)) > 2147483647)) {
    return 'Nhập mã bài là số nguyên dương sau dấu #.'
  }
  const from = params.get('publishedFrom') ?? ''
  const to = params.get('publishedTo') ?? ''
  if (from && to && from > to) {
    return 'Ngày bắt đầu không được lớn hơn ngày kết thúc.'
  }
  if (!hasSearchCriteria(trimmed, params)) {
    return 'Nhập mã bài, triệu chứng hoặc chọn ít nhất một bộ lọc.'
  }
  return ''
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

function SearchCard({ card }: { card: Card }) {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <article>
      <Link
        className="panel public-article-link article-card-with-cover"
        to={card.url}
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
      >
        <ArticleCover code={card.code} />
        <div className="stack compact">
          <p className="eyebrow">Mã bài {card.code}</p>
          <h3>{card.title}</h3>
          <p>{card.descriptionSnippet}</p>
          <p className="metadata">
            <span>{card.product?.name || 'Chưa phân loại'}</span>
            {card.module && <span>{card.module.name}</span>}
            {card.appliedVersions && <span>Phiên bản {card.appliedVersions}</span>}
          </p>
          <p className="muted">{card.publishedByDisplayName}</p>
        </div>
      </Link>
    </article>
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
      <select aria-label={label} value={params.get(key) ?? ''} onChange={(e) => change(key, e.target.value)}>
        <option value="">Tất cả</option>
        {catalog?.[list]
          .filter((x) => list !== 'modules' || !params.get('productId') || params.get('productId') === x.productId)
          .map((x) => (
            <option value={x.id} key={x.id}>
              {x.name ?? x.displayName}
            </option>
          ))}
      </select>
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

export function DatabaseSearchPanel({ initial = new URLSearchParams() }: { initial?: URLSearchParams }) {
  const [query, setQuery] = useState(initial.get('q') ?? '')
  const [filters, setFilters] = useState(() => {
    const value = new URLSearchParams(initial)
    ;['q', 'cursor', 'attempt', 'pageSize'].forEach((key) => value.delete(key))
    return value
  })
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  const [current] = useSearchParams()
  const currentKey = current.toString()
  const onSearchPage = location.pathname === '/search'
  const exact = query.trim().startsWith('#')

  useEffect(() => {
    const next = new URLSearchParams(currentKey)
    setQuery(next.get('q') ?? '')
    ;['q', 'cursor', 'attempt', 'pageSize'].forEach(key => next.delete(key))
    setFilters(next)
  }, [currentKey])

  function applyNavigation(nextQuery: string, nextFilters: URLSearchParams, forceRefresh = false) {
    const next = new URLSearchParams(nextFilters)
    if (nextQuery.trim()) next.set('q', nextQuery.trim())
    const validationError = validateSearchInput(nextQuery, next)
    if (validationError) {
      setError(validationError)
      return false
    }
    setError('')
    if (forceRefresh && next.toString() === current.toString()) next.set('attempt', String(Date.now()))
    navigate('/search?' + next)
    return true
  }

  function submit() {
    applyNavigation(query, filters, true)
  }

  function changeFilter(name: string, value: string) {
    const next = new URLSearchParams(filters)
    if (value) next.set(name, value)
    else next.delete(name)
    if (name === 'productId') next.delete('moduleId')
    setFilters(next)
    setError('')
    if (hasSearchCriteria(query, next)) applyNavigation(query, next)
    else if (onSearchPage) navigate('/search')
  }

  function clearAllFilters() {
    const empty = new URLSearchParams()
    setFilters(empty)
    setError('')
    if (onSearchPage) {
      if (query.trim()) applyNavigation(query, empty)
      else navigate('/search')
    }
  }

  return (
    <section className="panel stack" aria-label="Tra cứu hướng dẫn">
      <SearchCombobox
        value={query}
        onChange={(value) => {
          setQuery(value)
          setError('')
        }}
        filters={filters}
        onSubmit={submit}
      />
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
      <p className="muted search-hint">
        {onSearchPage
          ? 'Bộ lọc áp dụng ngay; nhập hoặc sửa từ khóa rồi nhấn Tra cứu.'
          : 'Nhấn Tra cứu để áp dụng từ khóa và bộ lọc.'}
      </p>
    </section>
  )
}

export function DatabaseSearch() {
  const [params] = useSearchParams()
  return (
    <div className="stack">
      <Link className="back-link" to="/">
        ← Về cẩm nang
      </Link>
      <SearchResults key={params.toString()} params={params} />
    </div>
  )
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
      let value = await load<Result>('search?' + search, controller.signal)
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
      navigate(location.pathname + location.search, { replace: true, state: { searchPages: loadedPages.current } })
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
      <h1>Kết quả tra cứu</h1>
      <DatabaseSearchPanel initial={params} />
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
