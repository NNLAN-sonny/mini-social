import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { Clock, Search, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { apiRequest } from '@/features/identity/auth-api'
import { useIdentity, syncSession } from '@/features/identity/identity'
import { invalidateSearchSuggestions, searchSuggestionCache as cache, searchSuggestionRevision, subscribeSearchSuggestions } from './search-suggestion-cache'

export type SearchArticle = {
  coverUrl?: string | null
  articleType?:string|null
  code: number
  url: string
  title: string
  descriptionSnippet: string
  publishedByDisplayName: string
  publishedAt?: string
  pinnedAt?: string | null
  product?: { id: string; name: string } | null
  module?: { id: string; name: string } | null
  tags?: { id: string; name: string }[]
  appliedVersions?: string | null
}
export type SearchResponse = {
  results: SearchArticle[]
  directArticle: SearchArticle | null
  codeLookupStatus: string | null
  nextCursor: string | null
  totalCandidates?: number
}

const RECENT_LIMIT = 5
let pauseUntil = 0

useIdentity.subscribe((next, previous) => {
  if (next.remoteUser?.id !== previous.remoteUser?.id || next.remoteStatus !== previous.remoteStatus || next.epoch !== previous.epoch) {
    pauseUntil = 0
    invalidateSearchSuggestions()
  }
})

function recentKey(userId?: string) {
  return userId ? `vacom.search.recent.${userId}` : ''
}

export function loadRecent(userId?: string): string[] {
  const key = recentKey(userId)
  if (!key) return []
  try {
    const raw = window.localStorage.getItem(key)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, RECENT_LIMIT) : []
  } catch {
    return []
  }
}

function persistRecent(userId: string | undefined, items: string[]) {
  const key = recentKey(userId)
  if (!key) return
  try {
    if (items.length) window.localStorage.setItem(key, JSON.stringify(items.slice(0, RECENT_LIMIT)))
    else window.localStorage.removeItem(key)
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  window.dispatchEvent(new Event('vacom:recent-searches'))
}

export function removeRecent(userId: string | undefined, term: string) {
  persistRecent(userId, loadRecent(userId).filter(item => item !== term))
}

function foldVietnamese(text: string): { folded: string; map: number[] } {
  const nfc = text.normalize('NFC')
  let folded = ''
  const map: number[] = []
  for (let i = 0; i < nfc.length; i++) {
    const ch = nfc[i]
    const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
    for (let j = 0; j < base.length; j++) {
      folded += base[j]
      map.push(i)
    }
  }
  return { folded, map }
}

function highlightText(text: string, query: string): ReactNode {
  const trimmed = query.trim()
  if (!trimmed || trimmed.startsWith('#')) return text
  const nfc = text.normalize('NFC')
  const { folded, map } = foldVietnamese(nfc)
  const tokens = [...new Set(foldVietnamese(trimmed).folded.split(/\s+/).filter((t) => t.length >= 2))]
  if (!tokens.length) return text

  const ranges: { start: number; end: number }[] = []
  for (const token of tokens) {
    let idx = folded.indexOf(token)
    while (idx !== -1) {
      const start = map[idx]
      const end = map[idx + token.length - 1] + 1
      ranges.push({ start, end })
      idx = folded.indexOf(token, idx + token.length)
    }
  }
  if (!ranges.length) return text

  ranges.sort((a, b) => a.start - b.start || b.end - a.end)
  const merged: { start: number; end: number }[] = []
  for (const r of ranges) {
    const last = merged[merged.length - 1]
    if (!last || r.start > last.end) merged.push({ ...r })
    else if (r.end > last.end) last.end = r.end
  }

  const nodes: ReactNode[] = []
  let cursor = 0
  merged.forEach((r, i) => {
    if (r.start > cursor) nodes.push(nfc.slice(cursor, r.start))
    nodes.push(<mark key={i} className="search-highlight">{nfc.slice(r.start, r.end)}</mark>)
    cursor = r.end
  })
  if (cursor < nfc.length) nodes.push(nfc.slice(cursor))
  return nodes
}

export function SearchCombobox({
  value,
  onChange,
  filters,
  onSubmit,
  variant = 'default',
}: {
  value: string
  onChange: (value: string) => void
  filters: URLSearchParams
  onSubmit: () => void
  variant?: 'default' | 'header'
}) {
  const id = useId()
  const navigate = useNavigate()
  const location = useLocation()
  const userId = useIdentity((s) => s.remoteUser?.id)
  const cacheRevision = useSyncExternalStore(subscribeSearchSuggestions,searchSuggestionRevision,searchSuggestionRevision)
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<SearchArticle[]>([])
  const [recent, setRecent] = useState<string[]>(() => loadRecent(userId))
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState(-1)
  const [message, setMessage] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const composition = useRef(false)
  const generation = useRef(0)
  const filterKey = filters.toString()
  const query = value.trim()

  const showRecent = open && query.length === 0 && recent.length > 0
  const showLive = open && query.length > 0
  const showSuggestions = showRecent || showLive
  const optionCount = showRecent ? recent.length : items.length

  useEffect(() => {
    const update = () => setRecent(loadRecent(userId))
    update()
    window.addEventListener('vacom:recent-searches', update)
    window.addEventListener('storage', update)
    return () => {
      window.removeEventListener('vacom:recent-searches', update)
      window.removeEventListener('storage', update)
    }
  }, [userId])

  useEffect(() => {
    if (variant === 'header' && location.pathname === '/search') return
    function onGlobalKeyDown(event: KeyboardEvent) {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      event.preventDefault()
      input.current?.focus()
      setOpen(true)
    }
    window.addEventListener('keydown', onGlobalKeyDown)
    return () => window.removeEventListener('keydown', onGlobalKeyDown)
  }, [variant, location.pathname])

  function close() {
    generation.current++
    setOpen(false)
    setSelected(-1)
    setLoading(false)
  }

  function recordRecent(term: string) {
    const clean = term.trim()
    if (clean.length < 2) return
    setRecent((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, RECENT_LIMIT)
      persistRecent(userId, next)
      return next
    })
  }

  function submit() {
    if (composition.current) return
    if (query) recordRecent(query)
    close()
    onSubmit()
  }

  function choose(article: SearchArticle) {
    if (query) recordRecent(query)
    const target = new URLSearchParams(filters)
    target.set('q', query)
    target.delete('cursor')
    close()
    navigate(article.url, { state: { from: '/search?' + target, origin: location.pathname + location.search } })
  }

  function chooseRecent(term: string) {
    onChange(term)
    setSelected(-1)
    input.current?.focus()
    setOpen(true)
  }

  function removeRecentItem(term: string) {
    removeRecent(userId, term)
    setSelected(-1)
    input.current?.focus()
  }

  function clearAllRecent() {
    setRecent([])
    persistRecent(userId, [])
    setSelected(-1)
    input.current?.focus()
  }

  function clearInput() {
    generation.current++
    setItems([])
    setSelected(-1)
    setMessage('')
    setLoading(false)
    onChange('')
    input.current?.focus()
  }

  useEffect(() => {
    setItems([])
    setSelected(-1)
    setMessage('')
    setLoading(false)
    const current = ++generation.current
    if (!open || !userId || query.length < 2 || query.length > 300 || (query.startsWith('#') && !/^#[1-9][0-9]*$/.test(query))) {
      return
    }
    const controller = new AbortController()
    const params = new URLSearchParams(filterKey)
    params.delete('cursor')
    params.delete('attempt')
    params.set('q', query)
    params.set('pageSize', '5')
    const key = userId + ':' + params
    const valid = () => !controller.signal.aborted && current === generation.current && cacheRevision===searchSuggestionRevision()

    const saved = cache.get(key)
    if (saved && Date.now() - saved.at < 60000) {
      setItems(saved.items)
      setMessage(saved.items.length ? '' : 'Chưa có gợi ý phù hợp. Nhấn Tra cứu để tìm đầy đủ.')
      return
    }

    if (Date.now() < pauseUntil) {
      setMessage('Gợi ý đang tạm nghỉ. Bạn có thể nhấn Tra cứu để thử tìm.')
      return
    }

    setLoading(true)
    setMessage('')
    void (async () => {
      if (!valid()) return
      try {
        const response = await apiRequest('search?' + params, { signal: controller.signal })
        if (!valid()) return
        if (response.status === 401) {
          void syncSession()
          throw new Error('Phiên đăng nhập cần được kiểm tra lại.')
        }
        if (response.status === 429) {
          const retry = response.headers.get('Retry-After')
          const delay = retry ? (/^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - Date.now()) : 60000
          pauseUntil = Date.now() + (Number.isFinite(delay) && delay > 0 ? delay : 60000)
          throw new Error('Gợi ý đang tạm nghỉ. Bạn có thể nhấn Tra cứu để thử tìm.')
        }
        if (!response.ok) throw new Error('Chưa lấy được gợi ý. Bạn vẫn có thể nhấn Tra cứu.')
        const data: SearchResponse = await response.json()
        if (!valid()) return
        const unique = [...new Map([...(data.directArticle ? [data.directArticle] : []), ...data.results].map((item) => [item.code, item])).values()].slice(0, 5)
        if (cache.size >= 30) cache.delete(cache.keys().next().value!)
        cache.set(key, { at: Date.now(), items: unique })
        setItems(unique)
        setMessage(unique.length ? '' : 'Chưa có gợi ý phù hợp. Nhấn Tra cứu để tìm đầy đủ.')
      } catch (error) {
        if (valid()) setMessage((error as Error).message)
      } finally {
        if (valid()) setLoading(false)
      }
    })()

    return () => {
      controller.abort()
    }
    // A whitespace-only edit still invalidates the previous generation and must restart it.
  }, [value, filterKey, open, userId, cacheRevision])

  return (
    <div
      className={'search-combobox' + (variant === 'header' ? ' header-search' : '')}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) close()
      }}
    >
      <div className="search-input-wrap">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
          className="search-form"
          role="search"
          onClick={(event) => {
            if (!(event.target instanceof Element) || !event.target.closest('input, button')) input.current?.focus()
          }}
        >
          <Search size={20} aria-hidden="true" />
          <label className="sr-only" htmlFor={id}>
            Nhập mã bài, triệu chứng hoặc mã lỗi
          </label>
          <Input
            ref={input}
            id={id}
            role="combobox"
            autoComplete="off"
            maxLength={300}
            value={value}
            placeholder={variant === 'header' ? 'Tra cứu mã bài, triệu chứng, mã lỗi' : 'Nhập mã bài, triệu chứng hoặc mã lỗi'}
            aria-autocomplete="list"
            aria-expanded={showSuggestions}
            aria-controls={showSuggestions ? id + '-list' : undefined}
            aria-activedescendant={showSuggestions && selected >= 0 ? id + '-option-' + selected : undefined}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onCompositionStart={() => {
              composition.current = true
            }}
            onCompositionUpdate={(event) => {
              onChange(event.currentTarget.value)
              setOpen(true)
            }}
            onCompositionEnd={(event) => {
              composition.current = false
              onChange(event.currentTarget.value)
            }}
            onBlur={() => {
              composition.current = false
            }}
            onChange={(e) => {
              generation.current++
              setItems([])
              setSelected(-1)
              onChange(e.target.value)
              setOpen(true)
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || composition.current) {
                if (e.key === 'Enter') e.preventDefault()
                return
              }
              if (e.key === 'Escape') {
                e.preventDefault()
                close()
              }
              if (e.key === 'ArrowDown' && optionCount > 0) {
                e.preventDefault()
                setOpen(true)
                setSelected((n) => Math.min(n + 1, optionCount - 1))
              }
              if (e.key === 'ArrowUp' && optionCount > 0) {
                e.preventDefault()
                setSelected((n) => Math.max(-1, n - 1))
              }
              if (e.key === 'Enter' && showSuggestions && selected >= 0) {
                if (showRecent && recent[selected]) {
                  e.preventDefault()
                  chooseRecent(recent[selected])
                } else if (showLive && items[selected]) {
                  e.preventDefault()
                  choose(items[selected])
                }
              }
            }}
          />
          {value && (
            <Button type="button" variant="ghost" className="search-clear" aria-label="Xóa từ khóa" onClick={clearInput}>
              <X size={20} strokeWidth={2.25} aria-hidden="true" />
            </Button>
          )}
          {variant !== 'header' && <Button type="submit">Tra cứu</Button>}
        </form>

        {showRecent && (
          <div className="search-suggestions">
            <div className="search-suggestions-head">
              <p className="muted search-hint">Tìm kiếm gần đây</p>
              <Button type="button" variant="ghost" onMouseDown={(e) => e.preventDefault()} onClick={clearAllRecent}>
                Xóa lịch sử
              </Button>
            </div>
            <div id={id + '-list'} role="listbox" aria-label="Tìm kiếm gần đây">
              {recent.map((term, index) => (
                <div
                  key={term}
                  id={id + '-option-' + index}
                  role="option"
                  aria-selected={selected === index}
                  className={'search-option search-option-recent' + (selected === index ? ' selected' : '')}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseMove={() => setSelected(index)}
                  onClick={() => chooseRecent(term)}
                >
                  <span className="search-recent-label">
                    <Clock size={15} aria-hidden="true" />
                    <span>{term}</span>
                  </span>
                  <button
                    type="button"
                    className="search-recent-remove"
                    aria-label={`Xóa "${term}" khỏi lịch sử`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation()
                      removeRecentItem(term)
                    }}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {showLive && (
          <div className="search-suggestions">
            <p className="muted search-hint">Gợi ý theo nội dung và bộ lọc đang chọn</p>
            <div id={id + '-list'} role="listbox" aria-label="Bài hướng dẫn gợi ý">
              {loading && (
                <div className="search-skeletons" role="status" aria-label="Đang tìm gợi ý">
                  {[0, 1, 2].map((row) => (
                    <div key={row} className="search-skeleton-item">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  ))}
                </div>
              )}
              {!loading &&
                items.map((item, index) => (
                  <div
                    key={item.code}
                    id={id + '-option-' + index}
                    role="option"
                    aria-selected={selected === index}
                    className={'search-option' + (selected === index ? ' selected' : '')}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseMove={() => setSelected(index)}
                    onClick={() => choose(item)}
                  >
                    <strong>{highlightText(item.title, query)}</strong>
                    {item.descriptionSnippet && (
                      <p className="search-option-snippet">{highlightText(item.descriptionSnippet, query)}</p>
                    )}
                    <span className="muted">
                      #{item.code} | {item.product?.name || 'Chưa phân loại'}
                      {item.module ? ' | ' + item.module.name : ''}
                    </span>
                  </div>
                ))}
            </div>
            {!loading && (
              <p role="status" className="muted search-hint">
                {query.length < 2
                  ? 'Nhập ít nhất 2 ký tự để xem gợi ý.'
                  : query.startsWith('#') && !/^#[1-9][0-9]*$/.test(query)
                    ? 'Nhập mã bài dạng #123.'
                    : message}
              </p>
            )}
            <Button type="button" variant="ghost" onClick={submit}>
              Xem kết quả tra cứu
            </Button>
          </div>
        )}
      </div>

    </div>
  )
}
