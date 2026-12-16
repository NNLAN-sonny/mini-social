import { Download } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router'
import type { Article, Attachment } from '@/mocks/articles'
import { categoryLabel, useCatalog } from '@/features/catalog/catalog'
import { useDemo } from '@/mocks/demo'
import { authPath, sessionStatus, touchSession, useIdentity } from '@/features/identity/identity'

function AttachmentList({ files }: { files?: Attachment[] }) {
  const navigate = useNavigate()
  const location = useLocation()
  function authorizeFile(event: React.MouseEvent<HTMLAnchorElement>) {
    const role = useDemo.getState().role
    const status = sessionStatus(useIdentity.getState())
    const next = location.pathname + location.search
    if (role === 'Guest' || (role === 'Account' && status !== 'ready')) {
      event.preventDefault()
      navigate(authPath(status === 'change-password' ? '/change-password' : '/login', next, role === 'Account'), { replace: true })
    } else if (role === 'Account') touchSession(next)
  }
  return files?.map((file, index) => file.kind === 'image'
    ? <figure key={index}>
      <a href={file.src} target="_blank" rel="noreferrer" aria-label={`Mở ảnh: ${file.name}`} onClick={authorizeFile}><img src={file.src} alt={file.name} /></a>
      {file.caption && <figcaption>{file.caption}</figcaption>}
    </figure>
    : <a className="attachment" key={index} href={file.src} download={file.name} onClick={authorizeFile}>
      <Download size={20} /><div><strong>{file.name}</strong>{file.caption && <p>{file.caption}</p>}</div>
    </a>)
}

export function ArticleSummary({ article }: { article: Article }) {
  const { products, modules, tags } = useCatalog()
  const product = categoryLabel(products, article.productId)
  const module = categoryLabel(modules, article.moduleId)
  return <>
    <div className="eyebrow">{article.code ? `Mã bài ${article.code}` : 'Chưa cấp mã bài'}</div>
    <h1>{article.title || 'Bài chưa có tiêu đề'}</h1>
    <div className="metadata"><span>{product || 'Chưa phân loại'}</span>{module && <span>{module}</span>}
      <span>Phiên bản {article.version || 'chưa xác định'}</span>
      {article.error && <span>Mã lỗi {article.error}</span>}
      {article.tagIds?.map((id) => <span key={id}>{categoryLabel(tags, id)}</span>)}
    </div>
  </>
}

function SectionText({ lines, list }: { lines: string[]; list: boolean }) {
  const visible = lines.map((line) => line.trim()).filter(Boolean)
  if (!visible.length) return null
  return list
    ? <ol>{visible.map((line, index) => <li key={index}>{line}</li>)}</ol>
    : visible.map((line, index) => <p key={index}>{line}</p>)
}

export function ArticleBody({ article }: { article: Article }) {
  return <>
    <section className="stack compact"><h2>Mô tả lỗi</h2>
      <p>Đối chiếu triệu chứng và phiên bản áp dụng trước khi làm theo hướng dẫn.</p>
      <SectionText lines={article.description.split('\n')} list={article.descriptionList ?? false} />
      <AttachmentList files={article.descriptionFiles} />
    </section>
    <section className="stack compact"><h2>Phương án xử lý</h2>
      <SectionText lines={article.steps} list={article.resolutionList ?? true} />
      <AttachmentList files={article.resolutionFiles} />
    </section>
  </>
}
