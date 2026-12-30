import { useGridView } from '@/components/shared/AdminGrid'
import { useArticlePage } from '@/features/authoring/article-navigation'
import { Pagination } from '@/components/shared/Pagination'
import { ArticleTypeField } from '@/features/authoring/article-types'
import { ArticleNewsCard } from '@/components/shared/ArticleNewsCard'
import { State } from '@/components/shared/State'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { type SearchArticle, type SearchResponse } from './SearchCombobox'
import { apiRequest } from '@/features/identity/auth-api'
import { syncSession, useIdentity } from '@/features/identity/identity'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/shared/SelectField'
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'

type Option = { id: string; name?: string; displayName?: string; productId?: string }
type Catalog = Record<'products' | 'modules' | 'tags' | 'publishers', Option[]>
type Card = SearchArticle
type Result = SearchResponse
type ArticlePage = { items: Card[]; total: number; page: number; pageSize: number }
const selectors = [
  ['productId', 'Sản phẩm', 'products'],
  ['moduleId', 'Phân hệ', 'modules'],
  ['tagId', 'Nhãn', 'tags'],
  ['publishedByUserId', 'Người xuất bản', 'publishers'],
] as const

function hasSearchCriteria(query: string, params: URLSearchParams) {
  return Boolean(
    query.trim() ||
      Boolean(params.get('articleType')) || selectors.some(([key]) => Boolean(params.get(key))) ||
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
  const userId = useIdentity(state => state.remoteUser?.id)
  const catalogQuery = useQuery({
    queryKey: ['search-catalog', userId],
    enabled: Boolean(userId),
    staleTime: 60_000,
    queryFn: ({ signal }) => load<Catalog>('catalog', signal),
  })
  const catalog = catalogQuery.data
  const catalogError = catalogQuery.error instanceof Error ? catalogQuery.error.message : ''
  const filterMenu = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    function closeOnOutsideClick(event: PointerEvent) {
      if (filterMenu.current?.open && !filterMenu.current.contains(event.target as Node)) {
        filterMenu.current.open = false
      }
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape' && filterMenu.current?.open) filterMenu.current.open = false
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [])
  const publishedFrom = params.get('publishedFrom') ?? ''
  const publishedTo = params.get('publishedTo') ?? ''
  const optionsFor = (list: (typeof selectors)[number][2]) => catalog?.[list]
    .filter((item) => list !== 'modules' || !params.get('productId') || params.get('productId') === item.productId)
    .map((item) => ({ value: item.id, label: item.name ?? item.displayName ?? item.id })) ?? []

  const selectField = (key: (typeof selectors)[number][0], label: string, list: (typeof selectors)[number][2]) => (
    <label key={key}>
      {label}
      <SelectField aria-label={label} value={params.get(key) ?? ''} onValueChange={value => change(key, value)}
        options={[{ value: '', label: 'Tất cả' }, ...optionsFor(list)]} />
    </label>
  )

  return (
    <div className="search-filter-bar">
      <ArticleTypeField filter hideLabel disabled={disabled} value={params.get('articleType')??''} onChange={value=>change('articleType',value)}/>
      {selectors.slice(0, 3).map(([key, label, list]) => {
        const selected = params.get(key) ?? ''
        const options = optionsFor(list)
        const selectedLabel = options.find((option) => option.value === selected)?.label ?? (selected ? 'Đã chọn' : 'Tất cả')
        return <Select key={key} value={selected || '__all__'} disabled={disabled}
          onValueChange={(value) => change(key, value === '__all__' ? '' : value)}>
          <SelectTrigger size="sm" className={'search-filter-chip' + (selected ? ' is-active' : '')} aria-label={`Lọc ${label}`}>
            <span title={selected ? selectedLabel : undefined}>{label}{selected && <>: <strong>{selectedLabel}</strong></>}</span>
          </SelectTrigger>
          <SelectContent className="app-select-content search-filter-options">
            <SelectItem value="__all__">Tất cả</SelectItem>
            {options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
          </SelectContent>
        </Select>
      })}
      <details ref={filterMenu} className="search-filter-menu">
        <summary>
          Bộ lọc khác <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <div className="search-filter-menu-content stack compact">
          {catalogError && (
            <p role="alert">
              {catalogError} <Button onClick={() => void catalogQuery.refetch()}>Tải lại bộ lọc</Button>
            </p>
          )}
          <fieldset className="filters search-filter-fields" disabled={disabled}>
            <legend className="sr-only">Điều kiện lọc</legend>
            {selectors.slice(3).map(([key, label, list]) => selectField(key, label, list))}
            <label className="checkbox">
              <input type="checkbox" checked={params.get('includeUnclassified') === 'true'}
                onChange={(e) => change('includeUnclassified', e.target.checked ? 'true' : '')} />{' '}
              Gồm bài chưa phân loại
            </label>
            <label>
              Từ ngày
              <Input type="date" value={publishedFrom} max={publishedTo || undefined}
                onChange={(e) => change('publishedFrom', e.target.value)} />
            </label>
            <label>
              Đến ngày
              <Input type="date" value={publishedTo} min={publishedFrom || undefined}
                onChange={(e) => change('publishedTo', e.target.value)} />
            </label>
          </fieldset>
        </div>
      </details>
      {children}
    </div>
  )
}

export function DatabaseSearchPanel({count, toggle}: {count?: string; toggle?: ReactNode}) {
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const [current] = useSearchParams()
  const query = current.get('q') ?? ''
  const filters = new URLSearchParams(current)
  ;['q', 'cursor', 'attempt', 'page', 'pageSize'].forEach(key => filters.delete(key))
  const exact = query.trim().startsWith('#')

  function changeFilter(name: string, value: string) {
    const next = new URLSearchParams(current)
    ;['cursor', 'attempt', 'page', 'pageSize'].forEach(key => next.delete(key))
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
    <section className="search-filter-section" aria-label="Bộ lọc tra cứu">
      <DatabaseSearchFilters params={filters} change={changeFilter} disabled={exact}>
        {filters.size > 0 && !exact && (
          <Button variant="ghost" type="button" onClick={clearAllFilters}>Xóa lọc</Button>
        )}
        <div className="search-result-count actions">{count && <p className="muted" role="status">{count}</p>}{toggle}</div>
      </DatabaseSearchFilters>
      {exact && <p className="muted search-hint">Tra mã bài chính xác bỏ qua bộ lọc nội dung.</p>}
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

      {hasSearchCriteria(params.get('q') ?? '', params)
        ? <SearchResults key={params.toString()} params={params} />
        : <AllArticlesResults />}
    </div>
  )
}

function AllArticlesResults() {
  const {grid, toggle} = useGridView('search')
  const [page, setPage] = useArticlePage()
  const userId = useIdentity(state => state.remoteUser?.id)
  const articles = useQuery({
    queryKey: ['all-articles', userId, page],
    enabled: Boolean(userId),
    staleTime: 30_000,
    queryFn: ({ signal }) => load<ArticlePage>(`articles?page=${page}&pageSize=6`, signal),
  })
  const result = articles.data
  const error = articles.error instanceof Error ? articles.error.message : ''
  const pending = articles.isFetching
  function changePage(next: number) { setPage(next) }

  return <div className="stack" aria-label="Danh sách bài viết">
    <DatabaseSearchPanel toggle={toggle} count={result ? result.total + " Kết quả" : undefined} />
    {pending && !result && <SearchCardSkeleton />}
    {error && <State title={error} error><Button onClick={() => void articles.refetch()}>Thử lại</Button></State>}
    {result?.items.length ? <div className={grid ? 'public-grid recent-grid' : 'stack'}>
      {result.items.map(card => <SearchCard key={card.code} card={card} />)}
    </div> : null}
    {result && result.items.length === 0 && <State title="Chưa có bài viết đã xuất bản" />}
    {result && <Pagination page={page} total={result.total} size={result.pageSize} onPage={changePage}
      disabled={pending} label="Phân trang bài viết" />}
  </div>
}

function SearchResults({ params }: { params: URLSearchParams }) {
  const {grid, toggle} = useGridView('search')
  const location = useLocation()
  const navigate = useNavigate()
  const restore = useRef({
    pages: Math.min(10, Math.max(1, Number(location.state?.searchPages) || 1)),
    scroll: Number(location.state?.searchScroll) || 0,
  })
  const userId = useIdentity(state => state.remoteUser?.id)
  const client = useQueryClient()
  const searchKey = params.toString()
  const searchQuery = useInfiniteQuery({
    queryKey: ['search-results', userId, searchKey],
    enabled: Boolean(userId),
    initialPageParam: null as string | null,
    staleTime: 60_000,
    retry: (failureCount, error) => (error as { status?: number }).status !== 409 && failureCount < 1,
    queryFn: ({ pageParam, signal }) => {
      const search = new URLSearchParams(searchKey)
      if (pageParam) search.set('cursor', pageParam)
      return load<Result>('search?' + search, signal)
    },
    getNextPageParam: lastPage => lastPage.nextCursor || undefined,
  })
  const pages = searchQuery.data?.pages ?? []
  const result: Result | undefined = pages.length ? {
    ...pages[pages.length - 1],
    directArticle: pages[0].directArticle,
    codeLookupStatus: pages[0].codeLookupStatus,
    totalCandidates: pages[0].totalCandidates,
    results: pages.flatMap(page => page.results),
  } : undefined
  const error = searchQuery.error as { message: string; status?: number } | null
  const pending = searchQuery.isFetching
  const active = hasSearchCriteria(params.get('q') ?? '', params)

  useEffect(() => {
    if (!result) return
    navigate(location.pathname + location.search, {
      replace: true, state: { ...location.state, searchPages: pages.length },
    })
    if (pages.length >= restore.current.pages) {
      if (restore.current.scroll > 0) {
        const y = restore.current.scroll
        restore.current.scroll = 0
        requestAnimationFrame(() => window.scrollTo(0, y))
      }
      restore.current.pages = 1
    } else if (searchQuery.hasNextPage && !searchQuery.isFetchingNextPage) {
      void searchQuery.fetchNextPage()
    }
  }, [pages.length, result?.nextCursor])

  const otherResults = result?.results.filter((card) => card.code !== result.directArticle?.code) ?? []

  return (
    <div className="stack">
      {!active && (
        <State title="Nhập từ khóa hoặc chọn bộ lọc để tra cứu">
          <p>Bạn có thể tìm theo triệu chứng, mã lỗi hoặc mã bài dạng #123.</p>
        </State>
      )}
      <DatabaseSearchPanel toggle={toggle} count={active ? (result
        ? (result.totalCandidates ?? otherResults.length) + ' Kết quả'
        : 'Đang tra cứu…') : undefined} />
      {pending && !result && <SearchCardSkeleton />}
      {error && (
        <State title={error.message} error>
          {error.status !== 422 && (
            <Button
              onClick={() => {
                if (error.status === 409) {
                  restore.current.pages = 1
                  void client.resetQueries({ queryKey: ['search-results', userId, searchKey] })
                } else {
                  void searchQuery.refetch()
                }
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
      {otherResults.length > 0 && <div className={grid ? 'public-grid recent-grid' : 'stack'}>
        {otherResults.map(card => <SearchCard key={card.code} card={card} />)}
      </div>}
      {result && !result.directArticle && !result.results.length && (
        <State title="Không tìm thấy bài phù hợp">
          <p>
            {result.codeLookupStatus === 'archived' ? (
              <>
                Bài viết đã ngừng áp dụng.{' '}
                <Link className="text-link" state={{from:location.pathname+location.search}} to={'/articles/' + params.get('q')?.replace('#', '')}>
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
        <Button disabled={pending || !!error} onClick={() => void searchQuery.fetchNextPage()}>
          {pending ? 'Đang tải thêm…' : 'Tải thêm'}
        </Button>
      )}
    </div>
  )
}
