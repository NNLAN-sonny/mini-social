import { apiRequest, writeWithCsrf } from '@/features/identity/auth-api'
import { metadataLines } from '@/features/catalog/catalog'
import type { Draft as WorkspaceDraft } from './workspace'
import type { RichDocument } from '@/components/shared/richText'

export type ArticleStatus = 'draft' | 'published' | 'archived'
export type FreeformMetadata = {articleType?:string|null} & Pick<WorkspaceDraft,'productId'|'moduleId'|'tagIds'|'error'|'alternativePhrases'|'version'>
type Metadata = { articleType?: string | null; productId: string | null; moduleId: string | null; tagIds: string[]; appliedVersions: string | null
  errorCodes: string[]; alternativePhrases: string[] }
export type AttachmentRef = { name?: string; mime?: string; byteSize?:number; attachmentId: string; section: 'description' | 'resolution'; position: number; caption: string | null }
type Content = { articleFormat?:'structured'|'freeform'; contentDoc?:RichDocument; title: string; descriptionDoc: RichDocument; resolutionDoc: RichDocument }
export type DraftForm = Content & {attachmentRefs:AttachmentRef[]} & Pick<WorkspaceDraft,'productId'|'moduleId'|'tagIds'|'error'|'alternativePhrases'|'version'>
type Draft = Content & { articleFormat?: 'structured'|'freeform'; contentDoc?: RichDocument; id: string; draftVersion: string; richTextVersion: number; metadata: Metadata; attachmentRefs: AttachmentRef[] }
export type EditorArticle = { articleId?:string; code: number; state: ArticleStatus; articleVersion: string; draft: Draft | null
  currentPublicSummary: { title: string; articleType?:string|null; articleFormat?:'structured'|'freeform' } | null }
export type ListItem = { coverUrl?:string|null; articleType?:string|null; pinnedAt:string|null; articleVersion:string; code: number; state: ArticleStatus; title: string; hasDraft: boolean }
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

export function listDraftArticles(q: string, state: string, page: number, signal: AbortSignal, pinFilter = '', articleType = '', scope = 'all') {
  const query = new URLSearchParams({ q, page: String(page), pageSize: '12' })
  query.set('scope',scope)
  if (articleType) query.set('articleType',articleType)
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

export function createDraftArticle(title: string, key: string, articleFormat?: 'freeform', clientDraftId?:string) {
  return read<EditorArticle>(writeWithCsrf(endpoint,'POST',{title,...(articleFormat ? {articleFormat} : {}),...(clientDraftId ? {clientDraftId} : {})},{'Idempotency-Key':key}))
}

export function saveFreeformDraft(article:EditorArticle, title:string, contentDoc:RichDocument, attachmentRefs:AttachmentRef[], metadata?:FreeformMetadata) {
  return read<EditorArticle>(writeWithCsrf(articlePath(article.code)+'/draft','PUT',{
    ...versions(article),articleFormat:'freeform',richTextVersion:2,title,contentDoc,
    metadata:metadata ? {articleType:metadata.articleType||null,productId:metadata.productId||null,moduleId:metadata.moduleId||null,tagIds:metadata.tagIds,appliedVersions:metadata.version||null,errorCodes:metadataLines(metadata.error),alternativePhrases:metadataLines(metadata.alternativePhrases)} : article.draft!.metadata,attachmentRefs,
  }))
}

// Classify the persisted draft without sending unsaved editor content.
export function classifyIssueDraft(article:EditorArticle) {
  const draft=article.draft
  if (!draft || draft.articleFormat!=='freeform') throw new Error('Chưa có bản nháp tự do.')
  return read<EditorArticle>(writeWithCsrf(articlePath(article.code)+'/draft','PUT',{
    ...versions(article),articleFormat:'freeform',richTextVersion:2,title:draft.title,
    contentDoc:draft.contentDoc,attachmentRefs:draft.attachmentRefs,metadata:{...draft.metadata,articleType:'issue'},
  }))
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

export function convertLegacyDraft(article:EditorArticle) {
 return read<EditorArticle>(writeWithCsrf(articlePath(article.code)+'/draft/convert','POST',versions(article)))
}
