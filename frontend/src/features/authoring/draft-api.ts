import { apiRequest, writeWithCsrf } from '@/features/identity/auth-api'
import { metadataLines } from '@/features/catalog/catalog'
import type { Draft as WorkspaceDraft } from './workspace'
import type { RichDocument } from '@/components/shared/richText'

export type ArticleStatus = 'draft' | 'published' | 'archived'
type Metadata = { productId: string | null; moduleId: string | null; tagIds: string[]; appliedVersions: string | null
  errorCodes: string[]; alternativePhrases: string[] }
type AttachmentRef = { name?: string; mime?: string; attachmentId: string; section: 'description' | 'resolution'; position: number; caption: string | null }
type Content = { title: string; descriptionDoc: RichDocument; resolutionDoc: RichDocument }
export type DraftForm = Content & {attachmentRefs:AttachmentRef[]} & Pick<WorkspaceDraft,'productId'|'moduleId'|'tagIds'|'error'|'alternativePhrases'|'version'>
type Draft = Content & { id: string; draftVersion: string; richTextVersion: number; metadata: Metadata; attachmentRefs: AttachmentRef[] }
export type EditorArticle = { code: number; state: ArticleStatus; articleVersion: string; draft: Draft | null
  currentPublicSummary: { title: string } | null }
export type ListItem = { pinnedAt:string|null; articleVersion:string; code: number; state: ArticleStatus; title: string; hasDraft: boolean }
export type ArticlePage = { items: ListItem[]; page: number; pageSize: number; total: number }

export class DraftApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message) }
}
const endpoint = 'admin/articles'
const articlePath = (code: number) => endpoint + '/' + code

async function checked(response: Response) {
  if (!response.ok) {
    const problem = await response.json().catch(() => ({})) as { code?: string; title?: string }
    throw new DraftApiError(response.status, problem.code ?? '', problem.title ?? 'Chưa thể tải dữ liệu bài viết.')
  }
  return response
}
async function read<T>(response: Promise<Response>): Promise<T> {
  return (await checked(await response)).json() as Promise<T>
}

export function listDraftArticles(q: string, state: string, page: number, signal: AbortSignal, pinFilter = '') {
  const query = new URLSearchParams({ q, page: String(page) })
  if (state) query.set('state',state)
  if (pinFilter === 'true') query.set('pinnedOnly','true')
  if (pinFilter === 'false') query.set('unpinnedOnly','true')
  return read<ArticlePage>(apiRequest(endpoint+'?'+query,{signal}))
}

export function toggleArticlePin(article:ListItem,key:string) {
  return read<Pick<ListItem,'code'|'pinnedAt'|'articleVersion'>>(writeWithCsrf(articlePath(article.code)+(article.pinnedAt?'/unpin':'/pin'),
    'POST',{articleVersion:article.articleVersion},article.pinnedAt?undefined:{'Idempotency-Key':key}))
}

export function getDraftArticle(code: number, signal?: AbortSignal) {
  return read<EditorArticle>(apiRequest(articlePath(code),{signal}))
}

export function createDraftArticle(title: string, key: string) {
  return read<EditorArticle>(writeWithCsrf(endpoint,'POST',{title},{'Idempotency-Key':key}))
}

export function startDraft(article: EditorArticle) {
  return read<EditorArticle>(writeWithCsrf(articlePath(article.code)+'/draft/from-current',
    'POST',{articleVersion:article.articleVersion}))
}

function versions(article: EditorArticle) {
  if (!article.draft) throw new Error('No draft')
  return { draftId:article.draft.id,draftVersion:article.draft.draftVersion,articleVersion:article.articleVersion }
}

export function saveDraft(article: EditorArticle, form: DraftForm) {
  return read<EditorArticle>(writeWithCsrf(articlePath(article.code)+'/draft','PUT',{
    ...versions(article),title:form.title,descriptionDoc:form.descriptionDoc,resolutionDoc:form.resolutionDoc,richTextVersion:article.draft!.richTextVersion,
    metadata:{productId:form.productId||null,moduleId:form.moduleId||null,tagIds:form.tagIds,appliedVersions:form.version||null,
      errorCodes:metadataLines(form.error),alternativePhrases:metadataLines(form.alternativePhrases)},attachmentRefs:form.attachmentRefs,
  }))
}

export async function discardDraft(article: EditorArticle) {
  await checked(await writeWithCsrf(articlePath(article.code)+'/draft','DELETE',versions(article)))
}
