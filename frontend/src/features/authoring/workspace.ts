import { create } from 'zustand'
import { articles, type Article, type Attachment } from '@/mocks/articles'
import { defaultIncident, type Incident } from '@/mocks/incidents'
import { isAdmin } from '@/features/identity/identity'
import { documentText, fromLines, richTextVersion, type RichDocument } from '@/components/shared/richText'

export type Section = 'description' | 'resolution'
export type Upload = Attachment & {
  id: string
  size: number
  status: 'pending' | 'ready' | 'rejected' | 'failed'
  reason?: string
  simulated?: boolean
}
export type Draft = {
  title: string
  description: string
  resolution: string
  descriptionList: boolean
  resolutionList: boolean
  richTextVersion: number
  descriptionDoc: RichDocument
  resolutionDoc: RichDocument
  descriptionFiles: Upload[]
  resolutionFiles: Upload[]
  productId: string
  moduleId: string
  version: string
  tagIds: string[]
  error: string
  alternativePhrases: string
}

export function draftFromArticle(article?: Article): Draft {
  const asUploads = (files?: Attachment[]): Upload[] =>
    (files || []).map((file) => ({ ...file, id: crypto.randomUUID(), size: file.size ?? 0, status: 'ready' }))
  return {
    title: article?.title ?? '', description: article?.description ?? '', resolution: article?.steps.join('\n') ?? '',
    descriptionList: article?.descriptionList ?? false, resolutionList: article?.resolutionList ?? true,
    richTextVersion,
    descriptionDoc: article?.descriptionDoc ?? fromLines((article?.description ?? '').split('\n'), article?.descriptionList ?? false),
    resolutionDoc: article?.resolutionDoc ?? fromLines(article?.steps ?? [], article?.resolutionList ?? true),
    descriptionFiles: asUploads(article?.descriptionFiles), resolutionFiles: asUploads(article?.resolutionFiles),
    productId: article?.productId ?? '', moduleId: article?.moduleId ?? '', version: article?.version ?? '',
    tagIds: [...(article?.tagIds ?? [])], error: article?.error ?? '', alternativePhrases: article?.alternativePhrases ?? '',
  }
}

export function articleFromDraft(code: number, draft: Draft): Article {
  const { resolution, descriptionFiles, resolutionFiles, ...fields } = draft
  const ready = (files: Upload[]) => files.filter((file) => file.status === 'ready')
    .map(({ name, src, caption, kind, size }) => ({ name, src, caption, kind, size }))
  return {
    ...fields, code, state: 'draft', published: '', title: draft.title.trim(),
    description: documentText(draft.descriptionDoc),
    steps: documentText(draft.resolutionDoc).split('\n').map((line) => line.trim()).filter(Boolean),
    descriptionFiles: ready(descriptionFiles), resolutionFiles: ready(resolutionFiles),
  }
}

type SavedDraft = { content: Draft; version: number; updatedAt: number; restoredFrom?: number }
export type ArticleRevision = { number: number; article: Article; restoredFrom?: number }
type SaveResult = { code: number; version: number } | null
type Workspace = {
  items: Article[]
  drafts: Record<number, SavedDraft>
  revisions: Record<number, ArticleRevision[]>
  incidents: Incident[]
  nextIncidentId: number
  nextDraftVersion: number
  indexing: Record<number, number>
  nextCode: number
  epoch: number
  dirty: boolean
  save(code: number | undefined, expected: number, content: Draft): SaveResult
  publish(code: number, expected: number, content: Draft, waitForIndex: boolean, confirmRestore: boolean): boolean
  archive(code: number, replacement?: number): boolean
  restoreRevision(code: number, number: number): 'ok' | 'draft-exists' | 'unavailable'
  discardDraft(code: number, expected: number): boolean
  simulateConflict(code: number, expected: number): void
  setDirty(dirty: boolean): void
  reset(): void
}

const initialDrafts = () => Object.fromEntries(articles.filter((item) => item.state === 'draft')
  .map((item) => [item.code, { content: draftFromArticle(item), version: 1, updatedAt: 0 }]))
const initialRevisions = (): Workspace['revisions'] => Object.fromEntries(articles.filter((item) => item.published)
  .map((item) => [item.code, [{ number: 1, article: { ...structuredClone(item), state: 'published', replacement: undefined } }]]))
const objectUrls = new Set<string>()

export function uploadUrl(file: File) {
  const url = URL.createObjectURL(file)
  objectUrls.add(url)
  return url
}

export const useWorkspace = create<Workspace>((set, get) => ({
  items: articles, drafts: initialDrafts(), indexing: {}, nextCode: Math.max(...articles.map((item) => item.code)) + 1,
  revisions: initialRevisions(), incidents: [defaultIncident], nextIncidentId: 2, nextDraftVersion: 2,
  epoch: 0, dirty: false,
  setDirty: (dirty) => set({ dirty }),
  save(code, expected, content) {
    if (!isAdmin()) return null
    const state = get()
    const saved = code === undefined ? undefined : state.drafts[code]
    if ((saved?.version ?? 0) !== expected) return null
    const assigned = code ?? state.nextCode
    const version = state.nextDraftVersion
    const existing = state.items.some((item) => item.code === assigned)
    set({
      drafts: { ...state.drafts, [assigned]: { content, version, updatedAt: Date.now(), restoredFrom: saved?.restoredFrom } },
      items: existing ? state.items : [...state.items, articleFromDraft(assigned, content)],
      nextDraftVersion: version + 1,
      nextCode: code === undefined ? assigned + 1 : state.nextCode,
    })
    return { code: assigned, version }
  },
  publish(code, expected, content, waitForIndex, confirmRestore) {
    if (!isAdmin()) return false
    const state = get()
    const item = state.items.find((article) => article.code === code)
    if (!item || (item.state === 'archived' && !confirmRestore)) return false
    if (state.drafts[code]?.version !== expected || !expected) return false
    const { [code]: publishedDraft, ...drafts } = state.drafts
    if (!publishedDraft) return false
    const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short' }).format(new Date())
    const marker = Date.now()
    const next: Article = { ...articleFromDraft(code, content), state: 'published', published: date, publishedAt: marker, verifiedBy: 'Nguyễn Minh Anh' }
    const previous = state.revisions[code] ?? []
    const revision = { number: (previous[0]?.number ?? 0) + 1, article: structuredClone(next), restoredFrom: publishedDraft.restoredFrom }
    set({ drafts, items: state.items.map((item) => item.code === code ? next : item),
      revisions: { ...state.revisions, [code]: [revision, ...previous] },
      indexing: waitForIndex ? { ...state.indexing, [code]: marker } : state.indexing })
    if (waitForIndex) window.setTimeout(() => {
      set((current) => {
        if (current.indexing[code] !== marker) return current
        const { [code]: completed, ...indexing } = current.indexing
        return completed === marker ? { indexing } : current
      })
    }, 8000)
    return true
  },
  archive(code, replacement) {
    if (!isAdmin()) return false
    const state = get()
    const article = state.items.find((item) => item.code === code)
    if (!article || article.state === 'archived') return false
    if (replacement !== undefined && (!article.published ||
      !state.items.some((item) => item.code === replacement && item.code !== code && item.state === 'published'))) return false
    const now = Date.now()
    set({
      items: state.items.map((item) => item.code === code ? { ...item, state: 'archived', replacement } : item),
      incidents: state.incidents.map((incident) => incident.code === code && incident.pinnedAt !== null
        ? { ...incident, pinnedAt: null, updatedAt: now, version: incident.version + 1 } : incident),
    })
    return true
  },
  restoreRevision(code, number) {
    if (!isAdmin()) return 'unavailable'
    const state = get()
    const revision = state.revisions[code]?.find((item) => item.number === number)
    if (!revision) return 'unavailable'
    if (state.drafts[code]) return 'draft-exists'
    set({
      drafts: { ...state.drafts, [code]: { content: draftFromArticle(revision.article),
        version: state.nextDraftVersion, updatedAt: Date.now(), restoredFrom: number } },
      nextDraftVersion: state.nextDraftVersion + 1,
    })
    return 'ok'
  },
  discardDraft(code, expected) {
    if (!isAdmin()) return false
    const state = get()
    const { [code]: current, ...drafts } = state.drafts
    if (current?.version !== expected) return false
    set({ drafts })
    return true
  },
  simulateConflict(code, expected) {
    const state = get()
    const saved = state.drafts[code]
    if (!saved || saved.version !== expected) return
    set({ nextDraftVersion: state.nextDraftVersion + 1, drafts: { ...state.drafts, [code]: {
      ...saved, version: state.nextDraftVersion, updatedAt: Date.now(),
      content: { ...saved.content, title: 'Tiêu đề đã được quản trị viên khác cập nhật' },
    } } })
  },
  reset() {
    objectUrls.forEach((url) => URL.revokeObjectURL(url))
    objectUrls.clear()
    set((state) => ({ items: articles, drafts: initialDrafts(), indexing: {}, dirty: false, revisions: initialRevisions(),
      incidents: [defaultIncident], nextIncidentId: 2, nextDraftVersion: 2,
      nextCode: Math.max(...articles.map((item) => item.code)) + 1, epoch: state.epoch + 1 }))
  },
}))
