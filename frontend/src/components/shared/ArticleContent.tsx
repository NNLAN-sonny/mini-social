import { ArticleTypeBadge } from '@/features/authoring/article-types'
import { PrivateAttachment } from './PrivateAttachment'
import { FreeformContent } from './FreeformContent'
import { Download } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router'
import type { Article, Attachment } from '@/mocks/articles'
import { categoryLabel, useCatalog, type Category } from '@/features/catalog/catalog'
import { authPath, sessionStatus, touchSession, useIdentity } from '@/features/identity/identity'
import { createElement, Fragment, type ReactNode } from 'react'
import { safeLink, type RichDocument } from './richText'

/* Code cũ: tải tệp trực tiếp bằng cookie.
function AttachmentList({ files }: { files?: Attachment[] }) {
  const navigate = useNavigate()
  const location = useLocation()
  function authorizeFile(event: React.MouseEvent<HTMLAnchorElement>) {
    const status = sessionStatus(useIdentity.getState())
    const next = location.pathname + location.search
    if (status !== 'ready') {
      event.preventDefault()
      navigate(authPath(status === 'change-password' ? '/change-password' : '/login', next, !!useIdentity.getState().session), { replace: true })
    } else touchSession()
  }
  return files?.map((file, index) => file.kind === 'image'
    ? <figure key={index}>
      <a href={file.src} target="_blank" rel="noreferrer" aria-label={`Mở ảnh: ${file.name}`} onClick={authorizeFile}><img src={file.thumbnailUrl ?? file.src} alt={file.name} /></a>
      {file.caption && <figcaption>{file.caption}</figcaption>}
    </figure>
    : <a className="attachment" key={index} href={file.src} download={file.name} onClick={authorizeFile}>
      <Download size={20} /><div><strong>{file.name}</strong>{file.caption && <p>{file.caption}</p>}</div>
    </a>)
}

*/
function AttachmentList({ files }: { files?: Attachment[] }) {
  return files?.map((file, index) => <PrivateAttachment key={index} file={file} />)
}

export function ArticleSummary({ article, catalog }: { article: Article; catalog?: Record<'products'|'modules'|'tags',Category[]> }) {
  const local = useCatalog()
  const { products, modules, tags } = catalog ?? local
  const product = categoryLabel(products, article.productId)
  const module = categoryLabel(modules, article.moduleId)
  return <>
    <div className="eyebrow">{article.code ? `Mã bài ${article.code}` : 'Chưa cấp mã bài'}</div>
    <h1>{article.title || 'Bài chưa có tiêu đề'}</h1>
    <div className="metadata"><ArticleTypeBadge value={article.articleType}/><span>{product || 'Chưa phân loại'}</span>{module && <span>{module}</span>}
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

function renderDocument(node: RichDocument, key: string): ReactNode {
  const children = node.content?.map((child, index) => renderDocument(child, key + '-' + index))
  if (node.type === 'doc') return <Fragment key={key}>{children}</Fragment>
  if (node.type === 'text') {
    let content: ReactNode = node.text ?? ''
    for (const mark of node.marks ?? []) {
      if (mark.type === 'bold') content = <strong>{content}</strong>
      else if (mark.type === 'italic') content = <em>{content}</em>
      else if (mark.type === 'underline') content = <u>{content}</u>
      else if (mark.type === 'strike') content = <s>{content}</s>
      else if (mark.type === 'code') content = <code>{content}</code>
      else if (mark.type === 'textSize' && ['small', 'large'].includes(mark.attrs?.size)) {
        content = <span className={'rich-size-' + mark.attrs?.size}>{content}</span>
      } else if (mark.type === 'link') {
        const href = safeLink(mark.attrs?.href)
        if (href) content = <a href={href} target="_blank" rel="noreferrer noopener">{content}</a>
      }
    }
    return <span key={key}>{content}</span>
  }
  if (node.type === 'hardBreak') return <br key={key} />
  const tags: Record<string, string> = { paragraph: 'p', bulletList: 'ul', orderedList: 'ol', listItem: 'li' }
  const tag = node.type === 'heading' ? (node.attrs?.level === 3 ? 'h3' : 'h2') : tags[node.type ?? '']
  return tag ? createElement(tag, { key }, children) : <span key={key}>{children}</span>
}

export function ArticleBody({ article }: { article: Article }) {
  if (article.articleFormat==='freeform' && article.contentDoc) return <FreeformContent document={article.contentDoc} files={[...(article.descriptionFiles??[]),...(article.resolutionFiles??[])]} />
  return <>
    <section id="error-description" className="stack compact"><h2>Mô tả lỗi</h2>
      <p>Đối chiếu triệu chứng và phiên bản áp dụng trước khi làm theo hướng dẫn.</p>
      {article.descriptionDoc
        ? <div className="rich-content">{renderDocument(article.descriptionDoc, 'description')}</div>
        : <SectionText lines={article.description.split('\n')} list={article.descriptionList ?? false} />}
      <AttachmentList files={article.descriptionFiles} />
    </section>
    <section id="resolution" className="stack compact"><h2>Phương án xử lý</h2>
      {article.resolutionDoc
        ? <div className="rich-content">{renderDocument(article.resolutionDoc, 'resolution')}</div>
        : <SectionText lines={article.steps} list={article.resolutionList ?? true} />}
      <AttachmentList files={article.resolutionFiles} />
    </section>
  </>
}
