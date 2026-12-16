import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, ArrowRight, BellRing, BookOpen, ChevronRight, Clipboard, Download, FileText, Search as SearchIcon, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { State } from '@/components/shared/State'
import { articles, formatDate, modules, pinned, products, publishedArticles, tags } from '@/mocks/articles'
import { useDemo } from '@/mocks/demo'
import { searchArticles, validateQuery } from './search'

export function SearchForm({ initial = '', filters }: { initial?: string; filters?: URLSearchParams }) {
  const [query, setQuery] = useState(initial)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const location = useLocation()

  function submit(event: FormEvent) {
    event.preventDefault()
    const trimmed = query.trim()
    const message = validateQuery(trimmed)
    setError(message)
    if (message) return
    const next = new URLSearchParams(filters)
    next.set('q', trimmed)
    if (location.pathname === '/search' && next.toString() === params.toString()) {
      next.set('attempt', String(Number(params.get('attempt') || 0) + 1))
      setParams(next, { replace: true })
    } else {
      next.delete('attempt')
      navigate({ pathname: '/search', search: next.toString() })
    }
  }

  return <form onSubmit={submit} noValidate>
    <label className="sr-only" htmlFor="query">Nhập mã bài, triệu chứng hoặc mã lỗi</label>
    <div className="search-form">
      <SearchIcon size={20} aria-hidden="true" />
      <Input id="query" value={query} placeholder="Nhập mã bài, triệu chứng hoặc mã lỗi" aria-invalid={!!error}
        aria-describedby={error ? 'query-error' : undefined} onChange={(event) => { setQuery(event.target.value); setError('') }} />
      <Button type="submit">Tra cứu</Button>
    </div>
    {error && <p id="query-error" className="field-error" role="alert">{error}</p>}
  </form>
}

type Published = (typeof publishedArticles)[number]
function ArticleCard({ article, from }: { article: Published; from?: string }) {
  return <Link className="panel article-card" to={`/articles/${article.code}`} state={from ? { from } : undefined}>
    <span className="icon-tile"><FileText size={19} /></span>
    <div>
      <div className="eyebrow">Mã bài {article.code}</div>
      <h3>{article.title}</h3>
      <p>{article.description}</p>
      <div className="metadata"><span>{article.product || 'Chưa phân loại'}</span>
        {article.version && <span>Phiên bản {article.version}</span>}
        <span>Xác minh {formatDate(article.published)}</span>
      </div>
    </div>
    <ChevronRight className="card-arrow" size={18} />
  </Link>
}

export function Home() {
  const scenario = useDemo((state) => state.scenario)
  return <div className="stack">
    <section className="panel intro">
      <span className="icon-tile"><BookOpen size={24} /></span>
      <h1>Kho hướng dẫn xử lý sự cố</h1>
      <p>Tra cứu hướng dẫn nội bộ theo triệu chứng, mã lỗi hoặc mã bài.</p>
      <SearchForm />
    </section>
    {scenario !== 'unpinned' && scenario !== 'empty' && <section className="notice">
      <div className="notice-heading"><BellRing size={19} /><h2>Sự cố đang diễn ra</h2></div>
      <Link className="notice-link" to={`/articles/${pinned.code}`}>
        <div><strong>{pinned.title}</strong><p>{pinned.summary}</p>
          <div className="metadata"><span>Mã bài {pinned.code}</span><span>{pinned.scope}</span><span>{pinned.updated}</span></div></div>
        <ArrowRight size={18} />
      </Link>
    </section>}
    <section className="stack compact">
      <h2>Bài cập nhật gần đây</h2>
      {scenario === 'empty'
        ? <State title="Chưa có bài hướng dẫn"><p>Bài đã xuất bản sẽ xuất hiện tại đây.</p></State>
        : publishedArticles.map((article) => <ArticleCard key={article.code} article={article} />)}
    </section>
  </div>
}

function Results({ query, params, scenario, onRetry }: {
  query: string; params: URLSearchParams; scenario: string; onRetry?: () => void
}) {
  const [loading, setLoading] = useState(true)
  const location = useLocation()
  useEffect(() => {
    const timer = window.setTimeout(() => setLoading(false), 320)
    return () => window.clearTimeout(timer)
  }, [])
  const error = validateQuery(query)
  if (error) return <State title="Kiểm tra câu tìm kiếm"><p>{error}</p></State>
  if (loading) return <section className="panel stack" role="status" aria-label="Đang tra cứu">
    <Skeleton className="w-1/3" /><Skeleton /><Skeleton className="w-2/3" />
  </section>
  if (onRetry && !query.startsWith('#')) return <State title="Chưa thể tải kết quả" error>
    <p>Dịch vụ tra cứu đang gián đoạn. Mã tra soát DEMO-503.</p>
    <Button onClick={onRetry}>Thử lại</Button>
  </State>

  const result = searchArticles(query, params, scenario)
  const from = location.pathname + location.search
  return <div className="stack compact" aria-live="polite">
    {result.invalidFilter && !result.exact && <State title="Bộ lọc chưa hợp lệ"><p>Chọn phân hệ thuộc sản phẩm tương ứng hoặc xóa bộ lọc.</p></State>}
    {scenario === 'degraded' && !result.exact && <div className="notice"><p>Kết quả có thể chưa đầy đủ. Bạn vẫn có thể tra bằng mã bài hoặc mã lỗi.</p></div>}
    {result.direct && <section className="stack compact"><h2>Bài có mã {result.direct.code}</h2>
      <ArticleCard article={result.direct} from={from} />
    </section>}
    {result.archived && <State title="Bài đã ngừng áp dụng">
      <Link className="text-link" to={`/articles/${result.archived.code}`} state={{ from }}>Xem thông tin bài {result.archived.code}</Link>
    </State>}
    {!result.exact && result.matches.length > 0 && <section className="stack compact">
      <h2>Kết quả phù hợp</h2>
      {result.matches.map((article) => <ArticleCard key={article.code} article={article} from={from} />)}
    </section>}
    {!result.direct && !result.archived && result.matches.length === 0 && !result.invalidFilter && <State
      title={result.exact ? 'Không tìm thấy bài có thể truy cập' : result.vague ? 'Cần thêm chi tiết để tra cứu' : 'Không có bài phù hợp'}>
      {!result.exact && <p>Thử thêm tên sản phẩm, thao tác hoặc mã lỗi. Bạn cũng có thể bỏ bớt bộ lọc.</p>}
    </State>}
  </div>
}

export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const { scenario, version } = useDemo()
  const [retriedKey, setRetriedKey] = useState('')
  const query = (params.get('q') || '').trim()
  const key = `${version}:${scenario}:${params.toString()}`
  const product = params.get('product') || ''
  const exact = query.startsWith('#')

  function change(name: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    if (name === 'product' && !modules.some((item) => item.name === next.get('module') && (!value || value === item.product))) next.delete('module')
    setParams(next)
  }

  return <div className="stack">
    <section className="panel stack">
      <h1>Kết quả tra cứu</h1>
      <SearchForm key={query} initial={query} filters={params} />
      <fieldset className="filters" disabled={exact}>
        <legend>Bộ lọc</legend>
        <label>Sản phẩm<select value={product} onChange={(event) => change('product', event.target.value)}>
          <option value="">Tất cả</option>{products.map((item) => <option key={item}>{item}</option>)}
        </select></label>
        <label>Phân hệ<select value={params.get('module') || ''} onChange={(event) => change('module', event.target.value)}>
          <option value="">Tất cả</option>{modules.filter((item) => !product || item.product === product).map((item) => <option key={item.name}>{item.name}</option>)}
        </select></label>
        <label>Nhãn<select value={params.get('tag') || ''} onChange={(event) => change('tag', event.target.value)}>
          <option value="">Tất cả</option>{tags.map((item) => <option key={item}>{item}</option>)}
        </select></label>
        <label className="checkbox"><input type="checkbox" checked={params.get('unclassified') === '1'}
          onChange={(event) => change('unclassified', event.target.checked ? '1' : '')} /> Thêm bài chưa phân loại</label>
        <Button variant="ghost" onClick={() => setParams({ q: query })}>Xóa bộ lọc</Button>
      </fieldset>
      {exact && <p className="muted">Tra mã bài chính xác bỏ qua bộ lọc nội dung.</p>}
    </section>
    <Results key={key + String(retriedKey === key)} query={query} params={params} scenario={scenario}
      onRetry={scenario === 'error' && retriedKey !== key ? () => setRetriedKey(key) : undefined} />
  </div>
}

function AttachmentList({ files }: { files: Published['descriptionFiles'] }) {
  return files?.map((file) => file.kind === 'image'
    ? <figure key={file.src}>
      <a href={file.src} target="_blank" rel="noreferrer" aria-label={`Mở ảnh: ${file.name}`}><img src={file.src} alt={file.name} /></a>
      <figcaption>{file.caption}</figcaption>
    </figure>
    : <a className="attachment" key={file.src} href={file.src} download={file.name}>
      <Download size={20} /><div><strong>{file.name}</strong><p>{file.caption}</p></div>
    </a>)
}

export function ArticlePage() {
  const { code } = useParams()
  const location = useLocation()
  const scenario = useDemo((state) => state.scenario)
  const [copied, setCopied] = useState('')
  const [manual, setManual] = useState('')
  const article = scenario === 'empty' || !/^\d+$/.test(code || '') ? undefined : articles.find((item) => item.code === Number(code))
  const replacement = publishedArticles.find((item) => item.code === article?.replacement)
  const back = typeof location.state?.from === 'string' && location.state.from.startsWith('/search?') ? location.state.from : '/'
  useEffect(() => { setCopied(''); setManual('') }, [code])

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(`Đã sao chép ${label}.`)
      setManual('')
    } catch {
      setCopied('Chọn và sao chép nội dung bên dưới.')
      setManual(value)
    }
  }

  return <div className="stack">
    <Link to={back} className="back-link"><ArrowLeft size={17} />{back === '/' ? 'Về kho hướng dẫn' : 'Về kết quả tra cứu'}</Link>
    {(!article || article.state === 'draft') && <State title="Không tìm thấy bài có thể truy cập"><p>Kiểm tra mã bài hoặc quay về kho hướng dẫn.</p></State>}
    {article?.state === 'archived' && <State title="Bài đã ngừng áp dụng">
      <p>Mã bài {article.code}</p>
      {replacement && <Link className="text-link" to={`/articles/${replacement.code}`}>Mở bài thay thế #{replacement.code} · {replacement.title}</Link>}
    </State>}
    {article?.state === 'published' && <article className="panel detail stack">
      <header className="stack compact">
        <div className="eyebrow">Mã bài {article.code}</div>
        <h1>{article.title}</h1>
        <div className="metadata"><span>{article.product || 'Chưa phân loại'}</span>{article.module && <span>{article.module}</span>}
          <span>Phiên bản {article.version || 'chưa xác định'}</span></div>
        <p className="muted">Xác minh {formatDate(article.published)} · {article.verifiedBy}</p>
        <div className="actions">
          <Button variant="outline" onClick={() => void copy(String(article.code), 'mã bài')}><Clipboard size={16} />Sao chép mã</Button>
          <Button variant="outline" onClick={() => void copy(new URL(`/articles/${article.code}`, locationOrigin()).href, 'liên kết')}><Clipboard size={16} />Sao chép liên kết</Button>
        </div>
        {copied && <p role="status">{copied}</p>}
        {manual && <Input aria-label="Nội dung để sao chép" value={manual} readOnly onFocus={(event) => event.target.select()} />}
      </header>
      {article.code === pinned.code && scenario !== 'unpinned' && <div className="notice notice-heading"><BellRing size={18} />Sự cố đang diễn ra · {pinned.updated}</div>}
      <section className="stack compact"><h2>Mô tả lỗi</h2>
        <p>Đối chiếu triệu chứng và phiên bản áp dụng trước khi làm theo hướng dẫn.</p>
        <p>{article.description}</p><AttachmentList files={article.descriptionFiles} />
      </section>
      <section className="stack compact"><h2>Phương án xử lý</h2>
        <ol>{article.steps.map((step) => <li key={step}>{step}</li>)}</ol>
        <AttachmentList files={article.resolutionFiles} />
      </section>
      <section className="handoff stack compact"><h2><TriangleAlert size={19} /> Nếu vẫn gặp lỗi</h2>
        <p>Gửi mã bài, sản phẩm và phiên bản, thao tác vừa thực hiện, thời điểm, mã lỗi và ảnh đã che thông tin khách hàng qua kênh hỗ trợ kỹ thuật hiện tại.</p>
        <p><strong>Dành cho kỹ thuật:</strong> Kiểm tra nhật ký hệ thống và trạng thái xử lý theo thời điểm được cung cấp.</p>
      </section>
    </article>}
  </div>
}

function locationOrigin() {
  return window.location.origin
}
